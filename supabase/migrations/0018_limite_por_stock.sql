-- Límite por stock: el carrito no deja pedir más de lo que alcanza con los
-- rellenos que hay, y crear_pedido lo vuelve a controlar al confirmar.
-- Requiere 0014_costos.sql y 0017_cancelar_pedido.sql. Se puede volver a correr.
--
-- crear_pedido solo controla si la página manda `limitarStock`, para no cambiar
-- la página publicada antes de tiempo. Cuando la nueva esté publicada se puede
-- sacar esa condición.

-- ---------------------------------------------------------------------------
-- Lo que usan unos ítems con la forma de items_pedido (producto_id, nombre,
-- cantidad, opciones, acompanamientos): el producto, lo elegido en los combos y
-- los tequeños que vienen incluidos ("6 tequeños") o de regalo por el cupón.
-- ---------------------------------------------------------------------------
create or replace function saborsazon.consumo_items(p_items jsonb)
returns table (relleno_id text, cantidad numeric)
language sql
stable
security definer
set search_path = saborsazon
as $$
  with items as (
    select i ->> 'producto_id' as producto_id, i ->> 'nombre' as nombre, (i ->> 'cantidad')::numeric as cantidad,
           coalesce(i -> 'opciones', '[]'::jsonb) as opciones,
           array(select jsonb_array_elements_text(coalesce(i -> 'acompanamientos', '[]'::jsonb))) as acompanamientos
    from jsonb_array_elements(p_items) i
  ), hechos as (
    select items.producto_id as id, items.cantidad as n from items
    union all
    select o ->> 'opcionId', items.cantidad * coalesce((o ->> 'cantidad')::numeric, 1)
    from items, jsonb_array_elements(items.opciones) o
  ), usos as (
    select r.relleno_id, h.n * case s.unidad when 'bolsa' then 1 / r.valor when 'kg' then r.valor / 1000 else r.valor end as n
    from hechos h
    join saborsazon.rendimientos r on r.producto_id = h.id
    join saborsazon.rellenos s on s.id = r.relleno_id
    union all
    select 'queso-llanero', i.cantidad * substring(t from '^(\d+) teque')::numeric
    from items i, unnest(i.acompanamientos || case when i.producto_id is null then array[i.nombre] else '{}'::text[] end) t
    where t ~* '^\d+ teque'
  )
  select usos.relleno_id, round(sum(n), 3) from usos group by 1;
$$;

create or replace function saborsazon.consumo_pedido(p_pedido_id uuid)
returns table (relleno_id text, cantidad numeric)
language sql
stable
security definer
set search_path = saborsazon
as $$
  select c.relleno_id, c.cantidad
  from saborsazon.consumo_items(coalesce(
    (select jsonb_agg(to_jsonb(i)) from saborsazon.items_pedido i where i.pedido_id = p_pedido_id), '[]'::jsonb
  )) c;
$$;

-- ---------------------------------------------------------------------------
-- Lo que queda para vender: lo contado menos lo de los pedidos por aceptar, que
-- recién se descuenta al aceptarlos. Uno sin pagar guarda su parte 30 minutos.
-- No figura lo que nadie contó, ni lo que el local dejó disponible aunque el
-- conteo diga que no alcanza: ahí no hay límite.
-- ---------------------------------------------------------------------------
create or replace function saborsazon.stock_libre()
returns table (relleno_id text, nombre text, unidad text, libre numeric)
language sql
stable
security definer
set search_path = saborsazon
as $$
  with esperando as (
    select c.relleno_id, sum(c.cantidad) as n
    from saborsazon.pedidos pe, saborsazon.consumo_pedido(pe.id) c
    where pe.estado = 'por_aceptar'
      and not exists (select 1 from saborsazon.movimientos_rellenos m where m.pedido_id = pe.id)
      and (
        pe.creado_en > now() - interval '30 minutes'
        or (pe.pago_estado not in ('pendiente', 'rechazado') and coalesce(pe.transferencia, '') not in ('pendiente', 'no_llego'))
      )
    group by 1
  )
  select r.id, r.nombre, r.unidad::text, greatest(0, r.cantidad - coalesce(e.n, 0))
  from saborsazon.rellenos r
  left join esperando e on e.relleno_id = r.id
  left join saborsazon.ingredientes i on i.id = r.id
  where r.cantidad is not null
    and (
      coalesce(i.agotado, false)
      or r.cantidad + 0.002 >= (
        select coalesce(min(case r.unidad when 'bolsa' then 1 / n.valor when 'kg' then n.valor / 1000 else n.valor end), 0)
        from saborsazon.rendimientos n where n.relleno_id = r.id
      )
    );
$$;

revoke execute on function saborsazon.consumo_items(jsonb) from public, anon, authenticated;
revoke execute on function saborsazon.consumo_pedido(uuid) from public, anon, authenticated;
revoke execute on function saborsazon.stock_libre() from public, anon, authenticated;

-- Lo que necesita el carrito para no pasarse.
create or replace function saborsazon.ver_stock()
returns jsonb
language sql
stable
security definer
set search_path = saborsazon
as $$
  select jsonb_build_object(
    'rellenos', coalesce((
      select jsonb_agg(jsonb_build_object('id', relleno_id, 'nombre', nombre, 'unidad', unidad, 'cantidad', libre) order by relleno_id)
      from saborsazon.stock_libre()
    ), '[]'::jsonb),
    'rendimientos', coalesce((
      select jsonb_agg(jsonb_build_object('rellenoId', relleno_id, 'productoId', producto_id, 'valor', valor))
      from saborsazon.rendimientos
    ), '[]'::jsonb)
  );
$$;
revoke execute on function saborsazon.ver_stock() from public;
grant execute on function saborsazon.ver_stock() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- crear_pedido: igual que en 0009, sumando el control del stock.
-- ---------------------------------------------------------------------------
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
  v_falta text;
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

  -- Que alcance para todo el pedido. Se bloquean los rellenos para que dos
  -- pedidos a la vez no se lleven lo mismo.
  if coalesce((p ->> 'limitarStock')::boolean, false) then
    perform 1 from saborsazon.rellenos order by id for update;
    select s.nombre into v_falta
    from saborsazon.consumo_items(v_items) c
    join saborsazon.stock_libre() s on s.relleno_id = c.relleno_id
    where c.cantidad > s.libre + 0.002
    order by s.nombre limit 1;
    if v_falta is not null then
      raise exception 'No nos alcanza el stock de % para todo tu pedido. Bajá la cantidad en el carrito para continuar.', lower(v_falta)
        using errcode = 'P0001';
    end if;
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
