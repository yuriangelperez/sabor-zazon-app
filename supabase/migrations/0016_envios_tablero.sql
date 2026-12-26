-- Envíos en el Tablero, para mostrar las ventas sin el envío ni la propina.
-- `ventas` sigue siendo todo lo cobrado: la app le resta `envios` y `propinas`
-- (getTablero), así una versión anterior del panel muestra lo mismo que antes.
-- Requiere 0015_propinas_tablero.sql. Se puede volver a correr.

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
      'propinas', coalesce((select sum(propina) from v), 0),
      'conPropina', (select count(*) from v where propina > 0),
      'envios', coalesce((select sum(costo_envio) from v), 0),
      'conEnvio', (select count(*) from v where costo_envio > 0),
      'pedidos', (select count(*) from v),
      'cancelados', (select count(*) from todos where estado in ('cancelado', 'rechazado')),
      'serie', coalesce((
        select jsonb_agg(jsonb_build_object('clave', clave, 'ventas', ventas, 'pedidos', n, 'propinas', propinas, 'envios', envios) order by clave)
        from (
          select case when p_por = 'hora' then extract(hour from momento)::integer::text else to_char(momento, 'YYYY-MM-DD') end as clave,
            sum(total) as ventas, sum(propina) as propinas, sum(costo_envio) as envios, count(*) as n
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
