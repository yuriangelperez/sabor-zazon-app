-- El cliente cancela su pedido desde el seguimiento, también en preparación.
-- Si ya pagó, se anota cuánto hay que devolverle: todo, o el 70% si el pedido ya
-- está listo. Uno sin pagar (efectivo) solo se cancela antes de que lo acepten:
-- después, el cliente le escribe al local y el local decide. La plata la devuelve el local (acá no se mueve nada).
-- Requiere 0009_sellos_y_cupones.sql. Se puede volver a correr.

alter table saborsazon.pedidos
  add column if not exists cancelado_por_cliente boolean not null default false,
  add column if not exists devolver integer not null default 0 check (devolver >= 0),
  add column if not exists cancelacion_vista_en timestamptz; -- el local la vio (y devolvió la plata)

-- `p_estado` es el que el cliente tenía en pantalla: si cambió mientras decidía,
-- puede cambiar lo que se le devuelve, así que tiene que volver a confirmarlo.
create or replace function saborsazon.cancelar_pedido(p_id uuid, p_codigo text, p_estado text)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v saborsazon.pedidos;
  v_pagado boolean;
begin
  select * into v from saborsazon.pedidos where id = p_id and codigo_seguimiento = p_codigo for update;
  if not found then
    raise exception 'No encontramos este pedido.' using errcode = 'P0001';
  end if;
  if v.estado = 'cancelado' then
    return;
  end if;
  if v.estado::text is distinct from p_estado then
    raise exception 'Tu pedido cambió mientras tanto. Fijate cómo está y probá de nuevo.' using errcode = 'P0001';
  end if;
  if v.estado not in ('por_aceptar', 'en_preparacion', 'listo') then
    raise exception 'Este pedido ya no se puede cancelar.' using errcode = 'P0001';
  end if;
  -- Sin pagar en Mercado Pago se cancela con la función mp-pago, que vence el link.
  if v.pago_estado in ('pendiente', 'rechazado') then
    raise exception 'Todavía falta el pago de este pedido. Actualizá la página y probá de nuevo.' using errcode = 'P0001';
  end if;

  -- Con transferencia, si el local ya aceptó dio por bueno el pago.
  v_pagado := v.pago_estado = 'aprobado' or (
    v.metodo_pago = 'billetera_virtual_alias'
    and (v.estado <> 'por_aceptar' or coalesce(v.transferencia, '') in ('avisada', 'confirmada'))
  );
  if v.estado <> 'por_aceptar' and not v_pagado then
    raise exception 'Tu pedido ya se está preparando. Para cancelarlo escribinos por WhatsApp.' using errcode = 'P0001';
  end if;

  update saborsazon.pedidos
  set estado = 'cancelado',
      cancelado_por_cliente = true,
      devolver = case when not v_pagado then 0 when v.estado = 'listo' then round(v.total * 0.7) else v.total end
  where id = v.id;
end;
$$;
revoke execute on function saborsazon.cancelar_pedido(uuid, text, text) from public;
grant execute on function saborsazon.cancelar_pedido(uuid, text, text) to anon, authenticated;

-- El cliente ve cuánto se le devuelve.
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
    'canceladoPorCliente', pe.cancelado_por_cliente,
    'devolver', pe.devolver,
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
