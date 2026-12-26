-- =============================================================================
-- Sabor y Sazón — cuenta del cliente, tarjeta de sellos, cupones y propina
--
-- Cada pedido entregado de un cliente con sesión suma un sello. Con 8 sellos
-- gana un cupón: la primera tarjeta da una arepa, la siguiente 6 tequeños, y
-- así se alternan. El cupón se usa al pedir, junto con otro producto.
--
-- Ejecutar en Supabase: SQL Editor → pegar este archivo → Run.
-- Requiere 0008_transferencia.sql. Se puede volver a correr.
-- =============================================================================

-- La página y la app muestran la propina solo si esto está en true.
alter table saborsazon.configuracion
  add column if not exists propina_activa boolean not null default true;

create table if not exists saborsazon.sellos (
  pedido_id uuid primary key references saborsazon.pedidos (id) on delete cascade, -- uno por pedido
  cliente_id uuid not null references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);
create index if not exists sellos_cliente_idx on saborsazon.sellos (cliente_id);

create table if not exists saborsazon.cupones (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('arepa', 'tequenos')),
  tarjeta integer not null, -- qué tarjeta lo ganó (1, 2, 3...)
  creado_en timestamptz not null default now(),
  usado_en timestamptz,
  pedido_id uuid references saborsazon.pedidos (id) on delete set null,
  unique (cliente_id, tarjeta)
);

-- Sin políticas: el cliente los ve y los usa solo con las funciones de abajo.
alter table saborsazon.sellos enable row level security;
alter table saborsazon.cupones enable row level security;

create or replace function saborsazon.sellos_por_tarjeta()
returns integer language sql immutable as $$ select 8 $$;

-- Arepas que cubre el cupón: carne, pollo, queso, o porotos con queso.
create or replace function saborsazon.arepas_de_regalo()
returns text[] language sql immutable
as $$ select array['arepa-carne', 'arepa-pollo', 'arepa-queso', 'arepa-domino'] $$;

-- Al entregar un pedido suma el sello. Si se cancela o rechaza uno que usó un
-- cupón, el cupón vuelve al cliente.
create or replace function saborsazon.sellar_pedido()
returns trigger
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_total integer;
  v_tarjeta integer;
begin
  if new.estado is not distinct from old.estado then
    return new;
  end if;

  if new.estado in ('cancelado', 'rechazado') then
    update saborsazon.cupones set usado_en = null, pedido_id = null where pedido_id = new.id;
  elsif new.estado = 'entregado' and new.cliente_id is not null then
    -- Dos pedidos del mismo cliente entregados a la vez se cuentan de a uno.
    perform pg_advisory_xact_lock(hashtextextended(new.cliente_id::text, 0));
    insert into saborsazon.sellos (pedido_id, cliente_id) values (new.id, new.cliente_id)
    on conflict do nothing;
    if found then
      select count(*) into v_total from saborsazon.sellos where cliente_id = new.cliente_id;
      if v_total % saborsazon.sellos_por_tarjeta() = 0 then
        v_tarjeta := v_total / saborsazon.sellos_por_tarjeta();
        insert into saborsazon.cupones (cliente_id, tipo, tarjeta)
        values (new.cliente_id, case when v_tarjeta % 2 = 1 then 'arepa' else 'tequenos' end, v_tarjeta)
        on conflict do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists pedidos_sellar on saborsazon.pedidos;
create trigger pedidos_sellar
  after update of estado on saborsazon.pedidos
  for each row execute function saborsazon.sellar_pedido();

-- Todo lo de la cuenta en una sola consulta.
create or replace function saborsazon.mi_cuenta()
returns jsonb
language sql
stable
security definer
set search_path = saborsazon
as $$
  select jsonb_build_object(
    'email', pf.email,
    'nombre', pf.nombre,
    'celular', pf.celular,
    'sellos', s.total % saborsazon.sellos_por_tarjeta(),
    'sellosPorTarjeta', saborsazon.sellos_por_tarjeta(),
    'premio', case when (s.total / saborsazon.sellos_por_tarjeta()) % 2 = 0 then 'arepa' else 'tequenos' end,
    'cupones', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'tipo', c.tipo) order by c.creado_en)
      from saborsazon.cupones c where c.cliente_id = pf.id and c.usado_en is null
    ), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'numero', x.numero, 'codigo', x.codigo_seguimiento, 'creadoEn', x.creado_en
      ) order by x.creado_en desc)
      from (select * from saborsazon.pedidos where cliente_id = pf.id order by creado_en desc limit 20) x
    ), '[]'::jsonb)
  )
  from saborsazon.perfiles pf
  cross join lateral (select count(*)::integer as total from saborsazon.sellos where cliente_id = pf.id) s
  where pf.id = auth.uid();
$$;

create or replace function saborsazon.guardar_mis_datos(p_nombre text, p_celular text)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if auth.uid() is null then
    raise exception 'Entrá a tu cuenta para guardar tus datos.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_nombre), '') = '' or length(regexp_replace(coalesce(p_celular, ''), '\D', '', 'g')) < 8 then
    raise exception 'Escribí tu nombre y un celular válido.' using errcode = 'P0001';
  end if;
  update saborsazon.perfiles
  set nombre = left(trim(p_nombre), 80), celular = left(trim(p_celular), 30)
  where id = auth.uid();
end;
$$;

revoke execute on function saborsazon.mi_cuenta() from public, anon;
revoke execute on function saborsazon.guardar_mis_datos(text, text) from public, anon;
grant execute on function saborsazon.mi_cuenta() to authenticated;
grant execute on function saborsazon.guardar_mis_datos(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- crear_pedido: igual que en 0006, sumando el cupón y la propina.
-- -----------------------------------------------------------------------------
create or replace function saborsazon.crear_pedido(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  cfg saborsazon.configuracion;
  v_pedido saborsazon.pedidos;
  v_item jsonb;
  v_prod saborsazon.productos;
  v_grupo jsonb;
  v_elegida jsonb;
  v_opcion jsonb;
  v_opciones jsonb;
  v_cantidad integer;
  v_cant_opcion integer;
  v_cant_grupo integer;
  v_extra integer;
  v_precio integer;
  v_subtotal integer := 0;
  v_envio integer := 0;
  v_cotizacion saborsazon.cotizaciones_envio;
  v_direccion text;
  v_recargo integer := 0;
  v_entrega saborsazon.metodo_entrega;
  v_pago saborsazon.metodo_pago;
  v_agotados text[];
  v_items jsonb := '[]'::jsonb;
  v_cupon saborsazon.cupones;
  v_descuento integer := 0;
  v_unidades integer := 0;
  v_propina_pct integer := coalesce((p ->> 'propinaPorcentaje')::integer, 0);
  v_propina integer := 0;
begin
  select * into cfg from saborsazon.configuracion where id = 1;
  if not saborsazon.local_abierto() then
    raise exception 'El local no está recibiendo pedidos en este momento.' using errcode = 'P0001';
  end if;

  if coalesce(trim(p ->> 'nombreCliente'), '') = '' or coalesce(trim(p ->> 'celularCliente'), '') = '' then
    raise exception 'Completá tu nombre y tu celular.' using errcode = 'P0001';
  end if;
  if coalesce((p ->> 'terminosAceptados')::boolean, false) is not true then
    raise exception 'Tenés que aceptar los términos y condiciones.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then
    raise exception 'El carrito está vacío.' using errcode = 'P0001';
  end if;

  if v_propina_pct not in (0, 5, 10, 15) or (v_propina_pct > 0 and not cfg.propina_activa) then
    raise exception 'La propina elegida no es válida.' using errcode = 'P0001';
  end if;

  v_entrega := (p ->> 'metodoEntrega')::saborsazon.metodo_entrega;
  v_pago := (p ->> 'metodoPago')::saborsazon.metodo_pago;

  if v_entrega = 'delivery' then
    if not cfg.delivery_activo then
      raise exception 'Por ahora no hacemos delivery: podés retirar en el local.' using errcode = 'P0001';
    end if;
    -- La distancia sale de la cotización que hizo `cotizar-envio`
    -- (OpenStreetMap) y el costo se recalcula acá con la tarifa vigente.
    select * into v_cotizacion from saborsazon.cotizaciones_envio
    where id = (p ->> 'cotizacionEnvioId')::uuid
      and creado_en > now() - interval '1 day';
    if not found then
      raise exception 'Volvé a calcular el envío de tu dirección.' using errcode = 'P0001';
    end if;
    v_envio := saborsazon.costo_envio(v_cotizacion.distancia_m);
    if v_envio is null then
      raise exception 'Tu dirección está a % km y llegamos hasta % km. Podés retirar en el local.',
        saborsazon.km_texto(v_cotizacion.distancia_m / 1000.0), saborsazon.km_texto(cfg.envio_km_maximo)
        using errcode = 'P0001';
    end if;
    -- Lo que escribió el cliente + piso, depto o timbre (no se geocodifica).
    v_direccion := v_cotizacion.direccion_buscada
      || coalesce(' — ' || nullif(trim(coalesce(p ->> 'detalleDireccion', '')), ''), '');
  end if;

  select array_agg(id) into v_agotados from saborsazon.ingredientes where agotado;
  v_agotados := coalesce(v_agotados, '{}');

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    select * into v_prod from saborsazon.productos where id = v_item ->> 'productoId';
    if not found
       or not v_prod.activo
       or (v_prod.desactivado_hasta is not null and v_prod.desactivado_hasta > now())
       or v_prod.ingredientes && v_agotados then
      raise exception '"%" ya no está disponible. Quitalo del carrito para continuar.',
        coalesce(v_prod.nombre, 'Un producto') using errcode = 'P0001';
    end if;

    v_cantidad := (v_item ->> 'cantidad')::integer;
    if v_cantidad is null or v_cantidad < 1 or v_cantidad > 50 then
      raise exception 'Cantidad inválida para "%".', v_prod.nombre using errcode = 'P0001';
    end if;

    -- Opciones elegidas: se buscan en el producto y se arma la foto del ítem
    -- con los nombres y precios de la base de datos.
    v_extra := 0;
    v_opciones := '[]'::jsonb;
    for v_elegida in select * from jsonb_array_elements(coalesce(v_item -> 'opciones', '[]'::jsonb)) loop
      select g, o into v_grupo, v_opcion
      from jsonb_array_elements(v_prod.grupos_opciones) g,
           jsonb_array_elements(g -> 'opciones') o
      where g ->> 'id' = v_elegida ->> 'grupoId'
        and o ->> 'id' = v_elegida ->> 'opcionId';
      if v_opcion is null then
        raise exception 'Una opción de "%" ya no existe. Volvé a armarlo.', v_prod.nombre using errcode = 'P0001';
      end if;
      if exists (
        select 1 from jsonb_array_elements_text(coalesce(v_opcion -> 'ingredientes', '[]'::jsonb)) i
        where i = any (v_agotados)
      ) then
        raise exception '"%" en "%" está agotado.', v_opcion ->> 'nombre', v_prod.nombre using errcode = 'P0001';
      end if;

      v_cant_opcion := case when v_grupo ->> 'tipo' = 'unica' then 1
                            else greatest(1, coalesce((v_elegida ->> 'cantidad')::integer, 1)) end;
      v_extra := v_extra + coalesce((v_opcion ->> 'precioAdicional')::integer, 0) * v_cant_opcion;
      v_opciones := v_opciones || jsonb_build_object(
        'grupoId', v_grupo ->> 'id',
        'grupoNombre', coalesce(v_grupo ->> 'seccion', v_grupo ->> 'nombre'),
        'opcionId', v_opcion ->> 'id',
        'nombre', v_opcion ->> 'nombre',
        'cantidad', v_cant_opcion,
        'precioAdicional', coalesce((v_opcion ->> 'precioAdicional')::integer, 0)
      );
      v_opcion := null;
    end loop;

    -- Cada grupo tiene que respetar su mínimo y máximo (combos completos).
    for v_grupo in select * from jsonb_array_elements(v_prod.grupos_opciones) loop
      select coalesce(sum((o ->> 'cantidad')::integer), 0) into v_cant_grupo
      from jsonb_array_elements(v_opciones) o
      where o ->> 'grupoId' = v_grupo ->> 'id';
      if v_cant_grupo < (v_grupo ->> 'minimo')::integer or v_cant_grupo > (v_grupo ->> 'maximo')::integer then
        raise exception 'Falta completar "%" en "%".',
          coalesce(v_grupo ->> 'seccion', v_grupo ->> 'nombre'), v_prod.nombre using errcode = 'P0001';
      end if;
    end loop;

    v_precio := round(v_prod.precio * (100 - v_prod.descuento_porcentaje) / 100.0)::integer + v_extra;
    v_subtotal := v_subtotal + v_precio * v_cantidad;
    v_unidades := v_unidades + v_cantidad;
    -- La más cara de las arepas que entran en el cupón.
    if v_prod.id = any (saborsazon.arepas_de_regalo()) then
      v_descuento := greatest(v_descuento, v_precio);
    end if;

    v_items := v_items || jsonb_build_object(
      'producto_id', v_prod.id,
      'nombre', v_prod.nombre,
      'cantidad', v_cantidad,
      'precio_unitario', v_precio,
      'opciones', v_opciones,
      'acompanamientos', to_jsonb(v_prod.acompanamientos)
    );
  end loop;

  -- Cupón de la tarjeta de sellos: solo el dueño, una vez, y siempre que el
  -- pedido lleve también otra cosa. "for update" evita usarlo dos veces a la vez.
  if p ->> 'cuponId' is not null then
    select * into v_cupon from saborsazon.cupones
    where id = (p ->> 'cuponId')::uuid and cliente_id = auth.uid() and usado_en is null
    for update;
    if not found then
      raise exception 'Ese cupón ya no está disponible.' using errcode = 'P0001';
    end if;
    if v_cupon.tipo = 'arepa' then
      if v_descuento = 0 then
        raise exception 'El cupón vale para una arepa de carne, pollo, queso, o porotos con queso.' using errcode = 'P0001';
      end if;
      if v_unidades < 2 then
        raise exception 'Para usar el cupón sumá otro producto a tu pedido.' using errcode = 'P0001';
      end if;
    else
      v_descuento := 0;
      v_items := v_items || jsonb_build_object(
        'producto_id', null, 'nombre', '6 tequeños de regalo', 'cantidad', 1, 'precio_unitario', 0,
        'opciones', '[]'::jsonb, 'acompanamientos', '[]'::jsonb
      );
    end if;
  else
    v_descuento := 0;
  end if;

  v_propina := round((v_subtotal - v_descuento) * v_propina_pct / 100.0)::integer;

  -- Recargo por pagar con tarjeta o link de pago (Mercado Pago).
  if v_pago in ('tarjeta', 'billetera_virtual_checkout') then
    v_recargo := round((v_subtotal - v_descuento) * cfg.recargo_link_pago / 100.0)::integer;
  end if;

  -- Recién acá, con todo validado, se crea el pedido. Así un intento fallido
  -- no consume un número de orden y recepción no ve saltos (#1, #4...).
  insert into saborsazon.pedidos (
    cliente_id, nombre_cliente, celular_cliente, metodo_entrega,
    direccion_entrega, direccion_mapa, ubicacion_marcada, distancia_envio_m, entrega_lat, entrega_lng,
    metodo_pago, observaciones, terminos_aceptados,
    costo_envio, subtotal, descuento, propina, recargo, total
  ) values (
    auth.uid(),
    trim(p ->> 'nombreCliente'),
    trim(p ->> 'celularCliente'),
    v_entrega,
    v_direccion,
    v_cotizacion.direccion_encontrada,
    coalesce(v_cotizacion.marcada, false),
    v_cotizacion.distancia_m,
    v_cotizacion.lat,
    v_cotizacion.lng,
    v_pago,
    nullif(trim(coalesce(p ->> 'observaciones', '')), ''),
    true,
    v_envio,
    v_subtotal,
    v_descuento,
    v_propina,
    v_recargo,
    v_subtotal - v_descuento + v_propina + v_envio + v_recargo
  ) returning * into v_pedido;

  insert into saborsazon.items_pedido (pedido_id, producto_id, nombre, cantidad, precio_unitario, opciones, acompanamientos)
  select v_pedido.id,
         i ->> 'producto_id',
         i ->> 'nombre',
         (i ->> 'cantidad')::integer,
         (i ->> 'precio_unitario')::integer,
         i -> 'opciones',
         array(select jsonb_array_elements_text(i -> 'acompanamientos'))
  from jsonb_array_elements(v_items) i;

  if v_cupon.id is not null then
    update saborsazon.cupones set usado_en = now(), pedido_id = v_pedido.id where id = v_cupon.id;
  end if;

  return jsonb_build_object(
    'id', v_pedido.id,
    'numero', v_pedido.numero,
    'codigoSeguimiento', v_pedido.codigo_seguimiento,
    'total', v_pedido.total
  );
end;
$$;

-- Seguimiento: igual que en 0008, sumando descuento y propina.
create or replace function saborsazon.ver_pedido(p_id uuid, p_codigo text)
returns jsonb
language sql
stable
security definer
set search_path = saborsazon
as $$
  select jsonb_build_object(
    'id', pe.id,
    'numero', pe.numero,
    'estado', pe.estado,
    'pagoEstado', pe.pago_estado,
    'transferencia', pe.transferencia,
    'metodoEntrega', pe.metodo_entrega,
    'metodoPago', pe.metodo_pago,
    'direccionEntrega', pe.direccion_entrega,
    'subtotal', pe.subtotal,
    'costoEnvio', pe.costo_envio,
    'descuento', pe.descuento,
    'propina', pe.propina,
    'recargo', pe.recargo,
    'total', pe.total,
    'creadoEn', pe.creado_en,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nombre', i.nombre, 'cantidad', i.cantidad, 'precioUnitario', i.precio_unitario, 'opciones', i.opciones
      ) order by i.id)
      from saborsazon.items_pedido i where i.pedido_id = pe.id
    ), '[]'::jsonb)
  )
  from saborsazon.pedidos pe
  where pe.id = p_id and pe.codigo_seguimiento = p_codigo;
$$;
