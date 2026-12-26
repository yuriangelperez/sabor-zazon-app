-- =============================================================================
-- Sabor y Sazón — panel del local
-- =============================================================================
-- Rellenos con cantidades: carne y pollo por bolsa, queso y porotos en kg,
-- tequeños por unidad. Al aceptar un pedido se descuenta lo que usa y, cuando
-- no alcanza ni para un producto, el ingrediente queda agotado solo.
-- Además: números del tablero, promociones enviadas y qué ve cada rol
-- (recepción no ve las ventas; la dueña sí).
--
-- Cómo correrlo: pegá TODO este archivo en Supabase → SQL Editor → New query →
-- Run, después de 0010. Se puede correr más de una vez.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Rellenos
-- -----------------------------------------------------------------------------
create table if not exists saborsazon.rellenos (
  id text primary key references saborsazon.ingredientes (id) on delete cascade,
  nombre text not null,
  unidad text not null check (unidad in ('bolsa', 'kg', 'unidad')),
  -- null: el local todavía no lo contó. No se descuenta ni se agota solo.
  cantidad numeric(10, 3) check (cantidad >= 0),
  avisar_con numeric(10, 3) not null check (avisar_con >= 0),
  revisado boolean not null default false, -- el local confirmó cuánto rinde
  agotado_solo boolean not null default false, -- lo agotó el conteo, no una persona
  orden integer not null default 0
);

-- Cuánto rinde. Bolsa: cuántos productos salen de una. Kg: gramos que lleva
-- cada producto. Unidad: cuántas trae el producto. `producto_id` es también el
-- id de la opción en los combos ("arepa-pelua"), así que no apunta a productos.
create table if not exists saborsazon.rendimientos (
  relleno_id text not null references saborsazon.rellenos (id) on delete cascade,
  producto_id text not null,
  valor numeric(8, 2) not null check (valor > 0),
  primary key (relleno_id, producto_id)
);

create table if not exists saborsazon.movimientos_rellenos (
  id bigint generated always as identity primary key,
  relleno_id text not null references saborsazon.rellenos (id) on delete cascade,
  cambio numeric(10, 3) not null,
  quedaron numeric(10, 3) not null,
  pedido_id uuid references saborsazon.pedidos (id) on delete set null,
  pedido_numero bigint, -- null: lo contó el local
  creado_en timestamptz not null default now()
);
create index if not exists movimientos_rellenos_fecha_idx on saborsazon.movimientos_rellenos (creado_en desc);

insert into saborsazon.rellenos (id, nombre, unidad, avisar_con, revisado, orden)
select v.id, v.nombre, v.unidad, v.avisar_con, v.revisado, v.orden
from (values
  ('carne-mechada', 'Carne mechada', 'bolsa', 4, true, 1),
  ('pollo', 'Pollo desmechado', 'bolsa', 4, false, 2),
  ('queso', 'Queso blanco', 'kg', 1, false, 3),
  ('porotos', 'Porotos negros', 'kg', 1, false, 4),
  ('queso-llanero', 'Tequeños', 'unidad', 40, true, 5)
) as v (id, nombre, unidad, avisar_con, revisado, orden)
where exists (select 1 from saborsazon.ingredientes i where i.id = v.id)
on conflict (id) do nothing;

-- Los de carne los pasó el local. Pollo, queso y porotos son una estimación
-- para corregir desde el panel (rellenos.revisado = false).
insert into saborsazon.rendimientos (relleno_id, producto_id, valor)
select v.relleno_id, v.producto_id, v.valor
from (values
  ('carne-mechada', 'arepa-carne', 1), ('carne-mechada', 'arepa-pelua', 2), ('carne-mechada', 'arepa-pabellon', 2),
  ('carne-mechada', 'empanada-carne', 2), ('carne-mechada', 'empanada-pelua', 3), ('carne-mechada', 'empanada-pabellon', 6),
  ('pollo', 'arepa-pollo', 1), ('pollo', 'arepa-catira', 2), ('pollo', 'empanada-pollo', 2), ('pollo', 'empanada-catira', 3),
  ('queso', 'arepa-queso', 100), ('queso', 'arepa-pelua', 50), ('queso', 'arepa-catira', 50), ('queso', 'arepa-domino', 50),
  ('queso', 'arepa-pabellon', 30), ('queso', 'empanada-queso', 60), ('queso', 'empanada-pelua', 30),
  ('queso', 'empanada-catira', 30), ('queso', 'empanada-domino', 30), ('queso', 'empanada-pabellon', 25),
  ('porotos', 'arepa-porotos', 100), ('porotos', 'arepa-domino', 80), ('porotos', 'arepa-pabellon', 60),
  ('porotos', 'empanada-porotos', 60), ('porotos', 'empanada-domino', 40), ('porotos', 'empanada-pabellon', 30),
  ('queso-llanero', 'tequenos-promo-8', 8), ('queso-llanero', 'tequenos-fritos-6', 6), ('queso-llanero', 'tequenos-fritos-12', 12),
  ('queso-llanero', 'tequenos-congelados-6', 6), ('queso-llanero', 'tequenos-congelados-12', 12), ('queso-llanero', 'tequenos-20', 20)
) as v (relleno_id, producto_id, valor)
where exists (select 1 from saborsazon.rellenos r where r.id = v.relleno_id)
on conflict (relleno_id, producto_id) do nothing;

alter table saborsazon.rellenos enable row level security;
alter table saborsazon.rendimientos enable row level security;
alter table saborsazon.movimientos_rellenos enable row level security;
revoke all on saborsazon.rellenos, saborsazon.rendimientos, saborsazon.movimientos_rellenos from anon, authenticated;
grant select on saborsazon.rellenos, saborsazon.rendimientos, saborsazon.movimientos_rellenos to authenticated;
-- La cantidad solo cambia con contar_relleno() o al aceptar un pedido.
grant update (avisar_con, revisado) on saborsazon.rellenos to authenticated;
grant update (valor) on saborsazon.rendimientos to authenticated;

drop policy if exists "staff ve" on saborsazon.rellenos;
create policy "staff ve" on saborsazon.rellenos for select using (saborsazon.es_staff());
drop policy if exists "staff edita" on saborsazon.rellenos;
create policy "staff edita" on saborsazon.rellenos for update using (saborsazon.es_staff()) with check (saborsazon.es_staff());
drop policy if exists "staff ve" on saborsazon.rendimientos;
create policy "staff ve" on saborsazon.rendimientos for select using (saborsazon.es_staff());
drop policy if exists "staff edita" on saborsazon.rendimientos;
create policy "staff edita" on saborsazon.rendimientos for update using (saborsazon.es_staff()) with check (saborsazon.es_staff());
drop policy if exists "staff ve" on saborsazon.movimientos_rellenos;
create policy "staff ve" on saborsazon.movimientos_rellenos for select using (saborsazon.es_staff());

-- Guarda la cantidad nueva, anota el movimiento y agota o repone el ingrediente.
create or replace function saborsazon.mover_relleno(
  p_id text, p_cantidad numeric, p_pedido_id uuid default null, p_numero bigint default null
)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_antes saborsazon.rellenos;
  v_minimo numeric; -- lo que lleva el producto que menos usa
begin
  select * into v_antes from saborsazon.rellenos where id = p_id for update;
  if not found then
    raise exception 'Ese relleno no existe.' using errcode = 'P0001';
  end if;

  update saborsazon.rellenos set cantidad = p_cantidad where id = p_id;
  if v_antes.cantidad is distinct from p_cantidad then
    insert into saborsazon.movimientos_rellenos (relleno_id, cambio, quedaron, pedido_id, pedido_numero)
    values (p_id, p_cantidad - coalesce(v_antes.cantidad, 0), p_cantidad, p_pedido_id, p_numero);
  end if;

  select min(case v_antes.unidad when 'bolsa' then 1 / valor when 'kg' then valor / 1000 else valor end)
  into v_minimo from saborsazon.rendimientos where relleno_id = p_id;

  -- El margen perdona el redondeo a tres decimales (un tercio de bolsa).
  if p_cantidad + 0.002 < coalesce(v_minimo, 0) or p_cantidad = 0 then
    update saborsazon.ingredientes set agotado = true where id = p_id and not agotado;
    if found then
      update saborsazon.rellenos set agotado_solo = true where id = p_id;
    end if;
  elsif v_antes.agotado_solo then
    update saborsazon.ingredientes set agotado = false where id = p_id;
    update saborsazon.rellenos set agotado_solo = false where id = p_id;
  end if;
end;
$$;

-- "¿Cuántas bolsas hay ahora?": lo que el local contó.
create or replace function saborsazon.contar_relleno(p_id text, p_cantidad numeric)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_staff() then
    raise exception 'No tenés permiso para cambiar los rellenos.' using errcode = 'P0001';
  end if;
  if p_cantidad is null or p_cantidad < 0 or p_cantidad > 100000 then
    raise exception 'Escribí cuánto hay.' using errcode = 'P0001';
  end if;
  if p_cantidad <> trunc(p_cantidad) and exists (select 1 from saborsazon.rellenos where id = p_id and unidad = 'unidad') then
    raise exception 'Escribí un número entero.' using errcode = 'P0001';
  end if;
  perform saborsazon.mover_relleno(p_id, round(p_cantidad, 3));
end;
$$;

-- Lo que usa un pedido: el producto, lo elegido en los combos y los tequeños
-- que vienen incluidos ("6 tequeños") o de regalo por el cupón.
create or replace function saborsazon.consumo_pedido(p_pedido_id uuid)
returns table (relleno_id text, cantidad numeric)
language sql
stable
security definer
set search_path = saborsazon
as $$
  with items as (
    select * from saborsazon.items_pedido where pedido_id = p_pedido_id
  ), hechos as (
    select producto_id as id, cantidad::numeric as n from items
    union all
    select o ->> 'opcionId', cantidad * coalesce((o ->> 'cantidad')::numeric, 1)
    from items, jsonb_array_elements(opciones) o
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

create or replace function saborsazon.descontar_rellenos()
returns trigger
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v record;
begin
  -- Una sola vez por pedido, aunque vuelva a "por aceptar" y se acepte de nuevo.
  if exists (select 1 from saborsazon.movimientos_rellenos where pedido_id = new.id) then
    return new;
  end if;
  for v in
    select c.relleno_id, greatest(0, r.cantidad - c.cantidad) as quedan
    from saborsazon.consumo_pedido(new.id) c
    join saborsazon.rellenos r on r.id = c.relleno_id
    where r.cantidad is not null
    order by c.relleno_id
    for update of r
  loop
    perform saborsazon.mover_relleno(v.relleno_id, v.quedan, new.id, new.numero);
  end loop;
  return new;
exception when others then
  -- Un problema con el stock nunca tiene que trabar un pedido.
  raise warning 'No se pudo descontar el pedido %: %', new.numero, sqlerrm;
  return new;
end;
$$;

drop trigger if exists pedidos_descontar_rellenos on saborsazon.pedidos;
create trigger pedidos_descontar_rellenos
  after update of estado on saborsazon.pedidos
  for each row
  when (old.estado = 'por_aceptar' and new.estado in ('en_preparacion', 'listo', 'entregado'))
  execute function saborsazon.descontar_rellenos();

revoke execute on function saborsazon.mover_relleno(text, numeric, uuid, bigint) from public, anon, authenticated;
revoke execute on function saborsazon.consumo_pedido(uuid) from public, anon, authenticated;
revoke execute on function saborsazon.contar_relleno(text, numeric) from public, anon;
grant execute on function saborsazon.contar_relleno(text, numeric) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'saborsazon' and tablename = 'rellenos'
    )
  then
    alter publication supabase_realtime add table saborsazon.rellenos;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Tablero: los números de un período. Solo la dueña.
-- p_por: 'hora' o 'dia' (hora de Argentina).
-- -----------------------------------------------------------------------------
create or replace function saborsazon.tablero(p_desde timestamptz, p_hasta timestamptz, p_por text default 'dia')
returns jsonb
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede ver las ventas.' using errcode = 'P0001';
  end if;
  return (
    with todos as (
      select * from saborsazon.pedidos
      where creado_en >= p_desde and creado_en < p_hasta
        and pago_estado::text in ('no_aplica', 'aprobado', 'reembolsado')
    ), v as (
      select *, creado_en at time zone 'America/Argentina/Buenos_Aires' as momento
      from todos where estado not in ('cancelado', 'rechazado')
    )
    select jsonb_build_object(
      'ventas', coalesce((select sum(total) from v), 0),
      'pedidos', (select count(*) from v),
      'cancelados', (select count(*) from todos where estado in ('cancelado', 'rechazado')),
      'serie', coalesce((
        select jsonb_agg(jsonb_build_object('clave', clave, 'ventas', ventas, 'pedidos', n) order by clave)
        from (
          select case when p_por = 'hora' then extract(hour from momento)::integer::text else to_char(momento, 'YYYY-MM-DD') end as clave,
            sum(total) as ventas, count(*) as n
          from v group by 1
        ) s
      ), '[]'::jsonb),
      'masVendidos', coalesce((
        select jsonb_agg(jsonb_build_object('nombre', nombre, 'cantidad', n) order by n desc, nombre)
        from (
          select i.nombre, sum(i.cantidad) as n
          from saborsazon.items_pedido i join v on v.id = i.pedido_id
          where i.producto_id is not null
          group by 1 order by 2 desc, 1 limit 6
        ) t
      ), '[]'::jsonb),
      'pagos', coalesce((
        select jsonb_object_agg(metodo_pago, n) from (select metodo_pago, count(*) as n from v group by 1) t
      ), '{}'::jsonb),
      'entregas', coalesce((
        select jsonb_object_agg(metodo_entrega, n) from (select metodo_entrega, count(*) as n from v group by 1) t
      ), '{}'::jsonb)
    )
  );
end;
$$;
revoke execute on function saborsazon.tablero(timestamptz, timestamptz, text) from public, anon;
grant execute on function saborsazon.tablero(timestamptz, timestamptz, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Promociones: a cuántos les llegaría y cuáles se mandaron.
-- -----------------------------------------------------------------------------
create or replace function saborsazon.publico_promocion(p_destino text)
returns setof uuid
language sql
stable
security definer
set search_path = saborsazon
as $$
  select c.cliente_id
  from (select distinct cliente_id from saborsazon.suscripciones_push where promociones) c
  where case p_destino
    when 'todos' then true
    when 'sin_pedir' then not exists (
      select 1 from saborsazon.pedidos p
      where p.cliente_id = c.cliente_id and p.creado_en > now() - interval '15 days'
    )
    when 'falta_uno' then (select count(*) from saborsazon.sellos s where s.cliente_id = c.cliente_id)
      % saborsazon.sellos_por_tarjeta() = saborsazon.sellos_por_tarjeta() - 1
    else false
  end;
$$;

create or replace function saborsazon.lanzar_promocion(p_titulo text, p_texto text, p_destino text default 'todos')
returns integer
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_cantidad integer;
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede mandar promociones.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_titulo), '') = '' or coalesce(trim(p_texto), '') = '' then
    raise exception 'Escribí el título y el mensaje.' using errcode = 'P0001';
  end if;
  if p_destino is null or p_destino not in ('todos', 'sin_pedir', 'falta_uno') then
    raise exception 'Elegí a quién mandarla.' using errcode = 'P0001';
  end if;

  insert into saborsazon.avisos (cliente_id, tipo, titulo, texto)
  select id, 'promocion', left(trim(p_titulo), 80), left(trim(p_texto), 240)
  from saborsazon.publico_promocion(p_destino) as id;
  get diagnostics v_cantidad = row_count;
  return v_cantidad;
end;
$$;

create or replace function saborsazon.ver_promociones()
returns jsonb
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede ver las promociones.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'publico', jsonb_build_object(
      'todos', (select count(*) from saborsazon.publico_promocion('todos')),
      'sin_pedir', (select count(*) from saborsazon.publico_promocion('sin_pedir')),
      'falta_uno', (select count(*) from saborsazon.publico_promocion('falta_uno'))
    ),
    -- Cada envío entra en una sola transacción: comparten la hora exacta.
    'enviadas', coalesce((
      select jsonb_agg(jsonb_build_object('titulo', titulo, 'texto', texto, 'fecha', creado_en, 'personas', n) order by creado_en desc)
      from (
        select titulo, texto, creado_en, count(*) as n
        from saborsazon.avisos where tipo = 'promocion'
        group by 1, 2, 3 order by creado_en desc limit 10
      ) t
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function saborsazon.publico_promocion(text) from public, anon, authenticated;
revoke execute on function saborsazon.ver_promociones() from public, anon;
grant execute on function saborsazon.ver_promociones() to authenticated;

-- -----------------------------------------------------------------------------
-- Qué ve cada rol
-- -----------------------------------------------------------------------------
-- Recepción: los pedidos en curso y los que se cerraron hace menos de un día.
-- El historial completo (las ventas) es solo de la dueña.
drop policy if exists "staff ve pedidos" on saborsazon.pedidos;
create policy "staff ve pedidos" on saborsazon.pedidos for select using (
  saborsazon.es_duena()
  or (saborsazon.es_staff() and (
    estado in ('por_aceptar', 'en_preparacion', 'listo')
    or coalesce(entregado_en, cancelado_en, creado_en) > now() - interval '1 day'
  ))
);
-- Los productos de un pedido se ven si se ve el pedido.
drop policy if exists "staff ve items" on saborsazon.items_pedido;
create policy "staff ve items" on saborsazon.items_pedido for select using (
  saborsazon.es_staff() and exists (select 1 from saborsazon.pedidos p where p.id = pedido_id)
);

-- Envíos, propina y datos para transferir: solo la dueña. Las funciones del
-- servidor y el SQL Editor no tienen usuario (auth.uid() es null) y siguen igual.
create or replace function saborsazon.cuidar_configuracion()
returns trigger
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if auth.uid() is not null and not saborsazon.es_duena() and (
    new.alias_transferencia, new.cvu, new.titular_cuenta, new.recargo_link_pago, new.propina_activa,
    new.delivery_activo, new.envio_base, new.envio_por_km, new.envio_km_maximo, new.direccion_local
  ) is distinct from (
    old.alias_transferencia, old.cvu, old.titular_cuenta, old.recargo_link_pago, old.propina_activa,
    old.delivery_activo, old.envio_base, old.envio_por_km, old.envio_km_maximo, old.direccion_local
  ) then
    raise exception 'Eso lo cambia solo la dueña.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists configuracion_cuidar on saborsazon.configuracion;
create trigger configuracion_cuidar
  before update on saborsazon.configuracion
  for each row execute function saborsazon.cuidar_configuracion();
