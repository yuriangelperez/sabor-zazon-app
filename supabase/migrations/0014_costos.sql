-- =============================================================================
-- Sabor y Sazón — costos
-- =============================================================================
-- Lo que se compra, lo que se prepara con eso y cuánto cuesta cada cosa, para
-- saber a cuánto vender. Cada carga es un registro; el panel calcula los costos
-- a partir de ellos (packages/utils/src/costos.ts). Solo la dueña.
--
-- La carne, el pollo, los porotos, el queso y los tequeños comparten el conteo
-- de Rellenos: una preparación los suma ahí, no hay dos stocks.
--
-- Cómo correrlo: pegá TODO este archivo en Supabase → SQL Editor → New query →
-- Run, después de 0013. Se puede correr más de una vez.
-- =============================================================================

create table if not exists saborsazon.costos_registros (
  id bigint generated always as identity primary key,
  -- compra: lo que se pagó. costo: un precio sabido, sin comprar.
  -- preparacion: lo que se usó y cuánto salió. conteo: cuánto hay ahora.
  tipo text not null check (tipo in ('compra', 'costo', 'preparacion', 'conteo')),
  lugar text,                    -- compra: dónde
  prepara text,                  -- preparacion: "prep-carne"
  salio numeric(12, 3) check (salio > 0),
  -- [{ "id": "carne", "cantidad": 5, "monto": 60000, "aproximado": true }]
  detalle jsonb not null check (jsonb_typeof(detalle) = 'array'),
  mueve_stock boolean not null default true,
  rellenos jsonb not null default '{}', -- lo que movió en Rellenos, para poder deshacerlo
  creado_en timestamptz not null default now(),
  check ((tipo = 'preparacion') = (prepara is not null and salio is not null))
);

-- Lo que se compra y no está en la lista del panel.
create table if not exists saborsazon.costos_insumos (
  id text primary key,
  nombre text not null,
  unidad text not null check (unidad in ('kg', 'litros', 'unid.'))
);

create table if not exists saborsazon.costos_ajustes (
  id integer primary key default 1 check (id = 1),
  gastos_fijos numeric(12, 2) not null default 0 check (gastos_fijos >= 0), -- por mes
  ventas_mes numeric(14, 2) check (ventas_mes > 0),                         -- null: sale de los pedidos
  comision numeric(5, 2) not null default 50 check (comision between 0 and 90),
  ganancia numeric(5, 2) not null default 20 check (ganancia between 0 and 90)
);
insert into saborsazon.costos_ajustes (id) values (1) on conflict (id) do nothing;

-- A cuánto está cada producto en PedidosYa (los pasó el local el 26/12/2026).
create table if not exists saborsazon.precios_pedidosya (
  producto_id text primary key,
  precio integer not null check (precio > 0)
);
insert into saborsazon.precios_pedidosya (producto_id, precio) values
  ('arepa-pollo', 12999), ('arepa-queso', 11999), ('arepa-domino', 11999), ('arepa-catira', 13699),
  ('arepa-pelua', 14699), ('arepa-pabellon', 14899), ('arepa-viuda', 6499),
  ('empanada-pollo', 6999), ('empanada-queso', 6999), ('empanada-carne', 6999), ('empanada-porotos', 6999),
  ('empanada-domino', 6999), ('empanada-catira', 7499), ('empanada-pelua', 7499), ('empanada-pabellon', 7499),
  ('tequenos-fritos-6', 9999), ('tequenos-fritos-12', 19999), ('tequenos-20', 33299),
  ('tequenos-congelados-12', 19899), ('tequenos-congelados-6', 9899), ('tequenos-promo-8', 13299),
  ('tequenos:5', 7998), ('tequenos:10', 16599), ('tequenos-6-y-2-arepas', 33999),
  ('combo-caracas', 43999), ('combo-zulia', 67999)
on conflict (producto_id) do nothing;

alter table saborsazon.costos_registros enable row level security;
alter table saborsazon.costos_insumos enable row level security;
alter table saborsazon.costos_ajustes enable row level security;
alter table saborsazon.precios_pedidosya enable row level security;
revoke all on saborsazon.costos_registros, saborsazon.costos_insumos, saborsazon.costos_ajustes,
  saborsazon.precios_pedidosya from anon, authenticated;
grant insert on saborsazon.costos_insumos to authenticated;
grant update (gastos_fijos, ventas_mes, comision, ganancia) on saborsazon.costos_ajustes to authenticated;
grant select on saborsazon.costos_ajustes, saborsazon.precios_pedidosya to authenticated;
grant insert, update on saborsazon.precios_pedidosya to authenticated;
drop policy if exists "duena agrega" on saborsazon.costos_insumos;
create policy "duena agrega" on saborsazon.costos_insumos for insert with check (saborsazon.es_duena());
drop policy if exists "duena" on saborsazon.costos_ajustes;
create policy "duena" on saborsazon.costos_ajustes for all using (saborsazon.es_duena()) with check (saborsazon.es_duena());
drop policy if exists "duena" on saborsazon.precios_pedidosya;
create policy "duena" on saborsazon.precios_pedidosya for all using (saborsazon.es_duena()) with check (saborsazon.es_duena());

-- -----------------------------------------------------------------------------
-- Rellenos: lo que entra o sale por una compra o una preparación no es un conteo.
-- mover_relleno e importar_pedidosya son los de 0013 con `costo_id`.
-- -----------------------------------------------------------------------------
alter table saborsazon.movimientos_rellenos add column if not exists costo_id bigint;

drop function if exists saborsazon.mover_relleno(text, numeric, uuid, bigint, text);
create or replace function saborsazon.mover_relleno(
  p_id text, p_cantidad numeric, p_pedido_id uuid default null, p_numero bigint default null, p_pedidosya text default null,
  p_costo bigint default null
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
    insert into saborsazon.movimientos_rellenos (relleno_id, cambio, quedaron, pedido_id, pedido_numero, pedidosya_numero, costo_id)
    values (p_id, p_cantidad - coalesce(v_antes.cantidad, 0), p_cantidad, p_pedido_id, p_numero, p_pedidosya, p_costo);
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
revoke execute on function saborsazon.mover_relleno(text, numeric, uuid, bigint, text, bigint) from public, anon, authenticated;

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
          and m.pedido_numero is null and m.pedidosya_numero is null and m.costo_id is null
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

-- El relleno que es lo mismo que un insumo o una preparación.
create or replace function saborsazon.relleno_de_costo(p_id text)
returns text
language sql
immutable
as $$
  select case p_id
    when 'queso' then 'queso'
    when 'prep-carne' then 'carne-mechada'
    when 'prep-pollo' then 'pollo'
    when 'prep-porotos' then 'porotos'
    when 'prep-tequenos' then 'queso-llanero'
  end;
$$;
revoke execute on function saborsazon.relleno_de_costo(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- registrar_costo: guarda una carga y suma o descuenta los rellenos.
-- -----------------------------------------------------------------------------
create or replace function saborsazon.registrar_costo(
  p_tipo text, p_detalle jsonb, p_lugar text default null, p_prepara text default null,
  p_salio numeric default null, p_mueve_stock boolean default true
)
returns bigint
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_id bigint;
  v record;
  v_queda numeric;
  v_movio jsonb := '{}';
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede cargar costos.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_detalle) is distinct from 'array' or jsonb_array_length(p_detalle) not between 1 and 200 then
    raise exception 'Falta elegir qué cargar.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_detalle) d
    where coalesce(d ->> 'id', '') = ''
      or coalesce((d ->> 'cantidad')::numeric, -1) < 0
      or (p_tipo <> 'conteo' and (d ->> 'cantidad')::numeric = 0)
      or (p_tipo in ('compra', 'costo') and coalesce((d ->> 'monto')::numeric, 0) <= 0)
      or (p_tipo = 'conteo' and saborsazon.relleno_de_costo(d ->> 'id') is not null)
  ) then
    raise exception 'Revisá las cantidades y los precios.' using errcode = 'P0001';
  end if;

  insert into saborsazon.costos_registros (tipo, lugar, prepara, salio, detalle, mueve_stock)
  values (p_tipo, nullif(left(trim(p_lugar), 60), ''), p_prepara, p_salio, p_detalle, p_mueve_stock)
  returning id into v_id;

  if p_mueve_stock and p_tipo in ('compra', 'preparacion') then
    for v in
      select r.id, r.cantidad, r.unidad, sum(c.cambio) as cambio
      from (
        select saborsazon.relleno_de_costo(d ->> 'id') as id,
          (d ->> 'cantidad')::numeric * case p_tipo when 'compra' then 1 else -1 end as cambio
        from jsonb_array_elements(p_detalle) d
        union all
        select saborsazon.relleno_de_costo(p_prepara), p_salio
      ) c
      join saborsazon.rellenos r on r.id = c.id
      where r.cantidad is not null -- sin contar: no se descuenta ni se suma
      group by r.id, r.cantidad, r.unidad
      order by r.id
    loop
      perform 1 from saborsazon.rellenos where id = v.id for update;
      select greatest(0, cantidad + v.cambio) into v_queda from saborsazon.rellenos where id = v.id;
      v_queda := round(v_queda, case v.unidad when 'unidad' then 0 else 3 end);
      select v_movio || jsonb_build_object(v.id, v_queda - cantidad) into v_movio from saborsazon.rellenos where id = v.id;
      perform saborsazon.mover_relleno(v.id, v_queda, null, null, null, v_id);
    end loop;
    update saborsazon.costos_registros set rellenos = v_movio where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function saborsazon.registrar_costo(text, jsonb, text, text, numeric, boolean) from public, anon;
grant execute on function saborsazon.registrar_costo(text, jsonb, text, text, numeric, boolean) to authenticated;

-- Borra una carga y deshace lo que movió en Rellenos.
create or replace function saborsazon.borrar_costo(p_id bigint)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_movio jsonb;
  v record;
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede borrar costos.' using errcode = 'P0001';
  end if;
  delete from saborsazon.costos_registros where id = p_id returning rellenos into v_movio;
  if not found then
    return;
  end if;
  for v in
    select r.id, r.cantidad, (m.value)::numeric as cambio
    from jsonb_each_text(v_movio) m join saborsazon.rellenos r on r.id = m.key
    where r.cantidad is not null
      -- Si se contó después, el conteo ya es lo que hay.
      and not exists (
        select 1 from saborsazon.movimientos_rellenos x
        where x.relleno_id = r.id and x.pedido_numero is null and x.pedidosya_numero is null and x.costo_id is null
          and x.id > coalesce((select max(y.id) from saborsazon.movimientos_rellenos y where y.costo_id = p_id and y.relleno_id = r.id), 0)
      )
    order by r.id for update of r
  loop
    perform saborsazon.mover_relleno(v.id, greatest(0, v.cantidad - v.cambio), null, null, null, p_id);
  end loop;
end;
$$;
revoke execute on function saborsazon.borrar_costo(bigint) from public, anon;
grant execute on function saborsazon.borrar_costo(bigint) to authenticated;

-- Todo lo cargado, del más viejo al más nuevo.
create or replace function saborsazon.ver_costos()
returns jsonb
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_duena() then
    raise exception 'Solo la dueña puede ver los costos.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'registros', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'tipo', tipo, 'lugar', lugar, 'prepara', prepara, 'salio', salio,
        'detalle', detalle, 'mueveStock', mueve_stock, 'creadoEn', creado_en
      ) order by id) from saborsazon.costos_registros
    ), '[]'::jsonb),
    'insumos', coalesce((select jsonb_agg(to_jsonb(i) order by nombre) from saborsazon.costos_insumos i), '[]'::jsonb),
    'ajustes', (
      select jsonb_build_object('gastosFijos', gastos_fijos, 'ventasMes', ventas_mes, 'comision', comision, 'ganancia', ganancia)
      from saborsazon.costos_ajustes
    ),
    'preciosPedidosYa', coalesce((select jsonb_object_agg(producto_id, precio) from saborsazon.precios_pedidosya), '{}'::jsonb)
  );
end;
$$;
revoke execute on function saborsazon.ver_costos() from public, anon;
grant execute on function saborsazon.ver_costos() to authenticated;

-- -----------------------------------------------------------------------------
-- Lo que se vendió en un período, por producto, para restarle lo que costó.
-- `opciones` son los rellenos elegidos en los combos ("arepa-pollo").
-- -----------------------------------------------------------------------------
create or replace function saborsazon.ventas_para_costos(p_desde timestamptz, p_hasta timestamptz)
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
  return jsonb_build_object(
    'pagina', (
      with v as (
        select * from saborsazon.pedidos
        where creado_en >= p_desde and creado_en < p_hasta
          and pago_estado::text in ('no_aplica', 'aprobado', 'reembolsado') and estado not in ('cancelado', 'rechazado')
      ), i as (select it.* from saborsazon.items_pedido it join v on v.id = it.pedido_id)
      select jsonb_build_object(
        'pedidos', (select count(*) from v),
        -- El envío es del repartidor y la propina no es una venta.
        'vendido', coalesce((select sum(total - costo_envio - propina) from v), 0),
        'neto', coalesce((select sum(total - costo_envio - propina) from v), 0),
        'productos', coalesce((select jsonb_object_agg(producto_id, n) from (
          select producto_id, sum(cantidad) as n from i where producto_id is not null group by 1) t), '{}'::jsonb),
        'opciones', coalesce((select jsonb_object_agg(id, n) from (
          select o ->> 'opcionId' as id, sum(i.cantidad * coalesce((o ->> 'cantidad')::numeric, 1)) as n
          from i, jsonb_array_elements(i.opciones) o where o ->> 'opcionId' ~ '^(arepa|empanada)-' group by 1) t), '{}'::jsonb),
        -- De regalo por el cupón de sellos ("6 tequeños").
        'tequenos', coalesce((select sum(cantidad * substring(nombre from '^(\d+) teque')::numeric) from i
          where producto_id is null and nombre ~* '^\d+ teque'), 0),
        'salsas', 0, 'arepas', 0,
        'sinCosto', coalesce((select jsonb_agg(distinct nombre) from i where producto_id is null and nombre !~* '^\d+ teque'), '[]'::jsonb)
      )
    ),
    'pedidosYa', (
      with v as (
        select * from saborsazon.pedidosya_pedidos where fecha >= p_desde and fecha < p_hasta and not cancelado
      ), u as (
        select x ->> 'nombre' as nombre, (x ->> 'cantidad')::numeric as n, m.producto_id
        from v, jsonb_array_elements(v.usos) x left join saborsazon.pedidosya_nombres m on m.nombre = x ->> 'nombre'
      )
      select jsonb_build_object(
        'pedidos', (select count(*) from v),
        'vendido', coalesce((select sum(vendido) from v), 0),
        'neto', coalesce((select sum(neto) from v), 0),
        'productos', coalesce((select jsonb_object_agg(producto_id, n) from (
          select producto_id, sum(n) as n from u where producto_id is not null and nombre not like '% > %' group by 1) t), '{}'::jsonb),
        'opciones', coalesce((select jsonb_object_agg(producto_id, n) from (
          select producto_id, sum(n) as n from u where producto_id is not null and nombre like '% > %' group by 1) t), '{}'::jsonb),
        'tequenos', 0,
        -- Las salsas elegidas solo quedan en el texto: "[1 Asada, 2 Salsa de ajo]".
        'salsas', coalesce((select sum(m[1]::numeric) from v, regexp_matches(v.articulos, '(\d+)\s+salsa', 'gi') m), 0),
        -- "6 tequeños y 2 arepas y 2 salsas": las arepas no son un producto del menú.
        'arepas', coalesce((select sum(n * substring(nombre from '^\d+ tequenos y (\d+) arepas')::numeric) from u
          where nombre ~ '^\d+ tequenos y \d+ arepas' and nombre not like '% > %'), 0),
        'sinCosto', coalesce((select jsonb_agg(distinct nombre) from u where producto_id is null and nombre !~ '^salsa'), '[]'::jsonb)
      )
    )
  );
end;
$$;
revoke execute on function saborsazon.ventas_para_costos(timestamptz, timestamptz) from public, anon;
grant execute on function saborsazon.ventas_para_costos(timestamptz, timestamptz) to authenticated;
