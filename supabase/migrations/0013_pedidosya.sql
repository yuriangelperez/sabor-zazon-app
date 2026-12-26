-- =============================================================================
-- Sabor y Sazón — pedidos de PedidosYa
-- =============================================================================
-- La dueña sube al panel el informe de pedidos de PedidosYa (orderDetails.csv).
-- Cada pedido se guarda una sola vez, por su número, y descuenta los rellenos
-- que usó. Van en tablas aparte: no son pedidos de la página, así que no suman
-- sellos, ni mandan avisos, ni aparecen en el tablero de recepción.
--
-- Cómo correrlo: pegá TODO este archivo en Supabase → SQL Editor → New query →
-- Run, después de 0012. Se puede correr más de una vez.
-- =============================================================================

create table if not exists saborsazon.pedidosya_pedidos (
  numero text primary key,
  fecha timestamptz not null,
  estado text not null,
  cancelado boolean not null default false,
  preparado boolean not null default false,        -- se llegó a cocinar: usa rellenos
  vendido numeric(12, 2) not null,                 -- lo que pagó el cliente por los productos
  comision numeric(12, 2) not null default 0,      -- servicio por ventas (24%)
  pago_en_linea numeric(12, 2) not null default 0, -- servicio de pago en línea
  cargo_plus numeric(12, 2) not null default 0,    -- "Descuento financiado por usted": pedidos con Plus
  impuestos numeric(12, 2) not null default 0,     -- IVA de esos cargos
  neto numeric(12, 2) not null,                    -- lo que deposita PedidosYa
  articulos text not null,
  -- [{ "nombre": "combo caracas", "cantidad": 1 }, { "nombre": "combo caracas > pollo", "cantidad": 2 }]
  usos jsonb not null check (jsonb_typeof(usos) = 'array'),
  stock_revisado_en timestamptz,                   -- ya descontó (o no correspondía)
  importado_en timestamptz not null default now()
);
create index if not exists pedidosya_pedidos_fecha_idx on saborsazon.pedidosya_pedidos (fecha desc);

-- Cómo se llama cada producto en PedidosYa. `producto_id` es el del menú o el de
-- la opción de un combo ("arepa-porotos"), o "tequenos:10" si son tequeños en una
-- cantidad que no está en el menú; null: no usa rellenos.
create table if not exists saborsazon.pedidosya_nombres (
  nombre text primary key,
  producto_id text
);

-- Los del primer informe (20 al 22 de diciembre de 2026) y otros tres del menú de PedidosYa.
insert into saborsazon.pedidosya_nombres (nombre, producto_id) values
  ('tequenos x20', 'tequenos-20'),
  ('tequenos fritos x12', 'tequenos-fritos-12'),
  ('arepa catira', 'arepa-catira'),
  ('arepa de pabellon', 'arepa-pabellon'),
  ('empanada de pabellon', 'empanada-pabellon'),
  ('empanada de porotos y queso', 'empanada-domino'),
  ('empanada de pollo y queso', 'empanada-catira'),
  ('empanada de pollo', 'empanada-pollo'),
  ('empanada de queso', 'empanada-queso'),
  -- Lo que trae cada uno lo pasó el local. Las arepas del combo se descuentan
  -- por el relleno elegido.
  ('tequenos fritos promocion', 'tequenos-promo-8'),
  ('tequenos fritos x10', 'tequenos:10'),
  ('6 tequenos y 2 arepas y 2 salsas', 'tequenos:6'),
  ('6 tequenos y 2 arepas y 2 salsas > pollo', 'arepa-pollo'),
  ('6 tequenos y 2 arepas y 2 salsas > carne', 'arepa-carne'),
  ('6 tequenos y 2 arepas y 2 salsas > carne mechada', 'arepa-carne'),
  ('6 tequenos y 2 arepas y 2 salsas > queso', 'arepa-queso'),
  ('6 tequenos y 2 arepas y 2 salsas > porotos y queso', 'arepa-domino')
on conflict (nombre) do nothing;

-- Se leen y se cargan solo con las funciones de abajo (son ventas: solo la dueña).
alter table saborsazon.pedidosya_pedidos enable row level security;
alter table saborsazon.pedidosya_nombres enable row level security;
revoke all on saborsazon.pedidosya_pedidos, saborsazon.pedidosya_nombres from anon, authenticated;

alter table saborsazon.movimientos_rellenos add column if not exists pedidosya_numero text;

-- -----------------------------------------------------------------------------
-- mover_relleno: igual que en 0011, y ahora anota si fue por PedidosYa.
-- -----------------------------------------------------------------------------
drop function if exists saborsazon.mover_relleno(text, numeric, uuid, bigint);
create or replace function saborsazon.mover_relleno(
  p_id text, p_cantidad numeric, p_pedido_id uuid default null, p_numero bigint default null, p_pedidosya text default null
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
    insert into saborsazon.movimientos_rellenos (relleno_id, cambio, quedaron, pedido_id, pedido_numero, pedidosya_numero)
    values (p_id, p_cantidad - coalesce(v_antes.cantidad, 0), p_cantidad, p_pedido_id, p_numero, p_pedidosya);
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
revoke execute on function saborsazon.mover_relleno(text, numeric, uuid, bigint, text) from public, anon, authenticated;

-- Lo que usa un pedido: cada producto y los tequeños que trae incluidos un combo.
create or replace function saborsazon.consumo_pedidosya(p_numero text)
returns table (relleno_id text, cantidad numeric)
language sql
stable
security definer
set search_path = saborsazon
as $$
  with hechos as (
    select n.producto_id as id, (u ->> 'cantidad')::numeric as n
    from saborsazon.pedidosya_pedidos p, jsonb_array_elements(p.usos) u
    join saborsazon.pedidosya_nombres n on n.nombre = u ->> 'nombre'
    where p.numero = p_numero and n.producto_id is not null
  ), usos as (
    select r.relleno_id, h.n * case s.unidad when 'bolsa' then 1 / r.valor when 'kg' then r.valor / 1000 else r.valor end as n
    from hechos h
    join saborsazon.rendimientos r on r.producto_id = h.id
    join saborsazon.rellenos s on s.id = r.relleno_id
    union all
    select 'queso-llanero', h.n * substring(t from '^(\d+) teque')::numeric
    from hechos h join saborsazon.productos p on p.id = h.id, unnest(p.acompanamientos) t
    where t ~* '^\d+ teque'
    union all
    select 'queso-llanero', h.n * substring(h.id from '^tequenos:(\d+)$')::numeric
    from hechos h where h.id ~ '^tequenos:\d+$'
  )
  select usos.relleno_id, round(sum(n), 3) from usos group by 1;
$$;
revoke execute on function saborsazon.consumo_pedidosya(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- importar_pedidosya: guarda el informe y descuenta los rellenos.
-- Se puede subir el mismo informe otra vez: los pedidos que ya estaban se
-- actualizan (por ejemplo, uno que seguía en camino) y no descuentan de nuevo.
-- -----------------------------------------------------------------------------
create or replace function saborsazon.importar_pedidosya(p_pedidos jsonb, p_nombres jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_total integer;
  v_nuevos integer;
  v_falta text;
  v_pedido record;
  v_uso record;
  v_cantidad numeric;
  v_descontado jsonb := '{}';
  v_ya_contados integer := 0;
  v_salteado boolean;
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede cargar el informe de PedidosYa.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_pedidos) is distinct from 'array' or jsonb_array_length(p_pedidos) not between 1 and 5000 then
    raise exception 'El informe no tiene pedidos o tiene demasiados.' using errcode = 'P0001';
  end if;
  -- Dos cargas a la vez descontarían dos veces.
  perform pg_advisory_xact_lock(hashtext('saborsazon.importar_pedidosya'));

  insert into saborsazon.pedidosya_nombres (nombre, producto_id)
  select key, nullif(value, '') from jsonb_each_text(coalesce(p_nombres, '{}'))
  on conflict (nombre) do update set producto_id = excluded.producto_id;

  select u ->> 'nombre' into v_falta
  from jsonb_array_elements(p_pedidos) p, jsonb_array_elements(p -> 'usos') u
  where not exists (select 1 from saborsazon.pedidosya_nombres n where n.nombre = u ->> 'nombre')
  limit 1;
  if v_falta is not null then
    raise exception 'Falta elegir qué producto es "%".', v_falta using errcode = 'P0001';
  end if;

  v_total := jsonb_array_length(p_pedidos);
  select count(*) into v_nuevos from jsonb_array_elements(p_pedidos) p
  where not exists (select 1 from saborsazon.pedidosya_pedidos y where y.numero = p ->> 'numero');

  insert into saborsazon.pedidosya_pedidos as y (
    numero, fecha, estado, cancelado, preparado, vendido, comision, pago_en_linea, cargo_plus, impuestos, neto, articulos, usos
  )
  select numero, fecha at time zone 'America/Argentina/Buenos_Aires', estado, cancelado, preparado,
    vendido, comision, "pagoEnLinea", "cargoPlus", impuestos, neto, articulos, usos
  from jsonb_to_recordset(p_pedidos) as x (
    numero text, fecha timestamp, estado text, cancelado boolean, preparado boolean, vendido numeric, comision numeric,
    "pagoEnLinea" numeric, "cargoPlus" numeric, impuestos numeric, neto numeric, articulos text, usos jsonb
  )
  on conflict (numero) do update set
    fecha = excluded.fecha, estado = excluded.estado, cancelado = excluded.cancelado,
    preparado = excluded.preparado, vendido = excluded.vendido, comision = excluded.comision,
    pago_en_linea = excluded.pago_en_linea, cargo_plus = excluded.cargo_plus, impuestos = excluded.impuestos,
    neto = excluded.neto, articulos = excluded.articulos, usos = excluded.usos, importado_en = now();

  for v_pedido in
    select numero, fecha from saborsazon.pedidosya_pedidos
    where preparado and stock_revisado_en is null
      and numero in (select p ->> 'numero' from jsonb_array_elements(p_pedidos) p)
    order by fecha, numero
  loop
    v_salteado := false;
    for v_uso in
      select c.relleno_id, c.cantidad as usa, r.cantidad as hay
      from saborsazon.consumo_pedidosya(v_pedido.numero) c
      join saborsazon.rellenos r on r.id = c.relleno_id
      where r.cantidad is not null
      order by c.relleno_id
      for update of r
    loop
      -- Si el local contó ese relleno después del pedido, el conteo ya lo tiene en cuenta.
      if exists (
        select 1 from saborsazon.movimientos_rellenos m
        where m.relleno_id = v_uso.relleno_id and m.creado_en > v_pedido.fecha
          and m.pedido_numero is null and m.pedidosya_numero is null
      ) then
        v_salteado := true;
        continue;
      end if;
      v_cantidad := greatest(0, v_uso.hay - v_uso.usa);
      perform saborsazon.mover_relleno(v_uso.relleno_id, v_cantidad, null, null, v_pedido.numero);
      v_descontado := v_descontado || jsonb_build_object(
        v_uso.relleno_id, coalesce((v_descontado ->> v_uso.relleno_id)::numeric, 0) + v_uso.hay - v_cantidad
      );
    end loop;
    if v_salteado then
      v_ya_contados := v_ya_contados + 1;
    end if;
    update saborsazon.pedidosya_pedidos set stock_revisado_en = now() where numero = v_pedido.numero;
  end loop;

  return jsonb_build_object(
    'nuevos', v_nuevos, 'yaEstaban', v_total - v_nuevos, 'descontado', v_descontado, 'yaContados', v_ya_contados
  );
end;
$$;
revoke execute on function saborsazon.importar_pedidosya(jsonb, jsonb) from public, anon;
grant execute on function saborsazon.importar_pedidosya(jsonb, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Los números de PedidosYa en un período. Los cancelados se cuentan aparte.
-- -----------------------------------------------------------------------------
create or replace function saborsazon.ver_pedidosya(p_desde timestamptz, p_hasta timestamptz)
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
      select * from saborsazon.pedidosya_pedidos where fecha >= p_desde and fecha < p_hasta
    ), v as (select * from todos where not cancelado)
    select jsonb_build_object(
      'pedidos', (select count(*) from v),
      'cancelados', (select count(*) from todos where cancelado),
      'vendido', coalesce((select sum(vendido) from v), 0),
      'comision', coalesce((select sum(comision) from v), 0),
      'pagoEnLinea', coalesce((select sum(pago_en_linea) from v), 0),
      'cargoPlus', coalesce((select sum(cargo_plus) from v), 0),
      'impuestos', coalesce((select sum(impuestos) from v), 0),
      'neto', coalesce((select sum(neto) from v), 0),
      'ultimo', (select max(fecha) from saborsazon.pedidosya_pedidos),
      'lista', coalesce((
        select jsonb_agg(jsonb_build_object(
          'numero', numero, 'fecha', fecha, 'estado', estado, 'cancelado', cancelado,
          'vendido', vendido, 'neto', neto, 'articulos', articulos
        ) order by fecha desc) from todos
      ), '[]'::jsonb)
    )
  );
end;
$$;
revoke execute on function saborsazon.ver_pedidosya(timestamptz, timestamptz) from public, anon;
grant execute on function saborsazon.ver_pedidosya(timestamptz, timestamptz) to authenticated;

-- Los nombres que el panel ya conoce: { "arepa catira": "arepa-catira", … }.
create or replace function saborsazon.nombres_pedidosya()
returns jsonb
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede cargar el informe de PedidosYa.' using errcode = 'P0001';
  end if;
  return coalesce((select jsonb_object_agg(nombre, coalesce(producto_id, '')) from saborsazon.pedidosya_nombres), '{}'::jsonb);
end;
$$;
revoke execute on function saborsazon.nombres_pedidosya() from public, anon;
grant execute on function saborsazon.nombres_pedidosya() to authenticated;
