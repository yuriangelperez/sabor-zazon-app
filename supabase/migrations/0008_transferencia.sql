-- =============================================================================
-- Sabor y Sazón — confirmar las transferencias
--
-- Un pedido con transferencia nace "pendiente". El cliente toca "Ya transferí"
-- (avisada) y el local revisa su cuenta: "Llegó el pago" (confirmada) o
-- "Todavía no" (no_llego). El cliente lo ve en el seguimiento.
--
-- Ejecutar en Supabase: SQL Editor → pegar este archivo → Run.
-- Requiere 0003_mercadopago.sql. Se puede volver a correr. Los pedidos
-- anteriores quedan en null y se siguen viendo como hasta ahora.
-- =============================================================================

-- null: el pedido no se paga con transferencia (o es de antes de este archivo).
alter table saborsazon.pedidos
  add column if not exists transferencia text
    check (transferencia in ('pendiente', 'avisada', 'no_llego', 'confirmada'));

-- Igual que en 0003, sumando el estado inicial de la transferencia.
create or replace function saborsazon.pago_inicial()
returns trigger
language plpgsql
set search_path = saborsazon
as $$
begin
  new.pago_estado := case
    when new.metodo_pago in ('tarjeta', 'billetera_virtual_checkout') then 'pendiente'
    else 'no_aplica'
  end;
  new.transferencia := case when new.metodo_pago = 'billetera_virtual_alias' then 'pendiente' end;
  return new;
end;
$$;

-- "Ya transferí": lo llama el cliente con el código secreto de su pedido.
-- Solo avisa; el pago lo confirma el local (staff, con su sesión).
-- Devuelve en qué quedó la transferencia, o null si el pedido no existe.
create or replace function saborsazon.avisar_transferencia(p_id uuid, p_codigo text)
returns text
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_estado text;
begin
  update saborsazon.pedidos
  set transferencia = 'avisada'
  where id = p_id
    and codigo_seguimiento = p_codigo
    and estado = 'por_aceptar'
    and transferencia in ('pendiente', 'no_llego');

  select transferencia into v_estado
  from saborsazon.pedidos
  where id = p_id and codigo_seguimiento = p_codigo;
  return v_estado;
end;
$$;

revoke execute on function saborsazon.avisar_transferencia(uuid, text) from public;
grant execute on function saborsazon.avisar_transferencia(uuid, text) to anon, authenticated;

-- Seguimiento: igual que en 0003, sumando la transferencia.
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
