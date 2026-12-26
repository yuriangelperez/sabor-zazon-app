-- Guía para identificar las empanadas: cuando el pedido está listo y lleva
-- empanadas (sueltas o en un combo), el aviso invita a ver los dibujos, que
-- están en el seguimiento del pedido.
-- Requiere 0010_avisos_clientes.sql.

create or replace function saborsazon.lleva_empanadas(p_pedido_id uuid)
returns boolean
language sql
stable
set search_path = saborsazon
as $$
  select exists (
    select 1 from saborsazon.items_pedido i
    where i.pedido_id = p_pedido_id
      and (
        i.nombre ilike 'empanada%'
        or exists (
          select 1 from jsonb_array_elements(coalesce(i.opciones, '[]'::jsonb)) o
          where o ->> 'opcionId' like 'empanada-%'
        )
      )
  );
$$;

revoke all on function saborsazon.lleva_empanadas(uuid) from public, anon, authenticated;

create or replace function saborsazon.avisar_cliente()
returns trigger
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_titulo text;
  v_texto text := 'Pedido #' || new.numero;
  v_enlace text := '/pedido/' || new.id || '?c=' || new.codigo_seguimiento;
  v_tipo text := 'pedido';
  v_total integer;
  v_puestos integer;
  v_premio text;
  v_auto saborsazon.avisos_automaticos;
begin
  if new.cliente_id is null
    or not exists (select 1 from saborsazon.suscripciones_push where cliente_id = new.cliente_id)
  then
    return new;
  end if;

  if new.estado is distinct from old.estado then
    if new.estado = 'en_preparacion' then
      v_titulo := 'Estamos preparando tu pedido';
    elsif new.estado = 'listo' then
      v_titulo := case when new.metodo_entrega = 'delivery'
        then 'Tu pedido está listo para salir' else 'Tu pedido está listo para retirar' end;
      if saborsazon.lleva_empanadas(new.id) then
        v_texto := v_texto || '. Tocá para ver cómo identificar tus empanadas.';
      end if;
    elsif new.estado in ('cancelado', 'rechazado') then
      v_titulo := 'Tu pedido se canceló';
      v_texto := v_texto || '. Si tenés dudas, escribinos por WhatsApp.';
    elsif new.estado = 'entregado' then
      v_titulo := '¡Que lo disfrutes!';
      if exists (select 1 from saborsazon.sellos where pedido_id = new.id) then
        select count(*) into v_total from saborsazon.sellos where cliente_id = new.cliente_id;
        v_puestos := v_total % saborsazon.sellos_por_tarjeta();
        -- Con la tarjeta recién completa, el premio es el de la que se llenó.
        v_premio := case
          when ((v_total - 1) / saborsazon.sellos_por_tarjeta()) % 2 = 0 then 'una arepa gratis'
          else '6 tequeños gratis' end;
        select * into v_auto from saborsazon.avisos_automaticos
        where id = case v_puestos
          when 0 then 'completa' when saborsazon.sellos_por_tarjeta() - 1 then 'falta_uno' else 'sello' end;
        if v_auto.activo then
          v_tipo := v_auto.id;
          v_enlace := '/sellos';
          v_titulo := v_auto.titulo;
          v_texto := v_auto.texto;
          v_titulo := replace(replace(v_titulo, '{premio}', v_premio), '{faltan}', (saborsazon.sellos_por_tarjeta() - v_puestos)::text);
          v_texto := replace(replace(v_texto, '{premio}', v_premio), '{faltan}', (saborsazon.sellos_por_tarjeta() - v_puestos)::text);
        end if;
      end if;
    end if;
  elsif new.transferencia is distinct from old.transferencia then
    if new.transferencia = 'confirmada' then
      v_titulo := 'Confirmamos tu pago';
    elsif new.transferencia = 'no_llego' then
      v_titulo := 'Todavía no nos llegó tu transferencia';
      v_texto := v_texto || '. Fijate si salió bien.';
    end if;
  end if;

  if v_titulo is not null then
    insert into saborsazon.avisos (cliente_id, tipo, titulo, texto, enlace)
    values (new.cliente_id, v_tipo, v_titulo, v_texto, v_enlace);
  end if;
  return new;
exception when others then
  -- Un problema con los avisos nunca tiene que trabar un pedido.
  raise warning 'No se pudo avisar por el pedido %: %', new.numero, sqlerrm;
  return new;
end;
$$;
