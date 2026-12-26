-- =============================================================================
-- Sabor y Sazón — avisos a los clientes que tienen la app
--
-- 1. El cliente activa los avisos y su celular queda en suscripciones_push.
-- 2. La base anota cada aviso en `avisos` (estado del pedido, sellos,
--    promociones, "te extrañamos") y despierta a la función `avisos`.
-- 3. La función (supabase/functions/avisos) los manda a los celulares.
--
-- Ejecutar en Supabase: SQL Editor → pegar este archivo → Run.
-- Requiere 0009_sellos_y_cupones.sql. Se puede volver a correr.
-- =============================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Claves de los avisos y dirección del proyecto: los completa la función
-- `avisos` la primera vez que se usa. Solo se leen desde el servidor.
create table if not exists saborsazon.interno (
  clave text primary key,
  valor text not null
);

create table if not exists saborsazon.suscripciones_push (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  cliente_id uuid not null references auth.users (id) on delete cascade,
  promociones boolean not null default true,
  creado_en timestamptz not null default now()
);
create index if not exists suscripciones_push_cliente_idx on saborsazon.suscripciones_push (cliente_id);

create table if not exists saborsazon.avisos (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null, -- pedido, promocion o el id de avisos_automaticos
  titulo text not null,
  texto text not null,
  enlace text not null default '/',
  creado_en timestamptz not null default now(),
  enviado_en timestamptz
);
create index if not exists avisos_pendientes_idx on saborsazon.avisos (id) where enviado_en is null;
create index if not exists avisos_cliente_idx on saborsazon.avisos (cliente_id, tipo, creado_en);

-- Textos que se editan y se apagan desde el panel. {faltan} y {premio} se
-- reemplazan al enviar.
create table if not exists saborsazon.avisos_automaticos (
  id text primary key,
  nombre text not null,
  dias integer check (dias > 0), -- solo los de "hace mucho que no pide"
  titulo text not null check (length(trim(titulo)) > 0),
  texto text not null check (length(trim(texto)) > 0),
  activo boolean not null default true,
  orden integer not null default 0
);
insert into saborsazon.avisos_automaticos (id, nombre, dias, titulo, texto, orden) values
  ('sello', 'Sumó un sello', null, 'Sumaste un sello', 'Te faltan {faltan} para {premio}.', 1),
  ('falta_uno', 'Le falta un sello', null, '¡Te falta un solo sello!', 'Con tu próximo pedido te ganás {premio}.', 2),
  ('completa', 'Completó la tarjeta', null, '¡Te ganaste {premio}!', 'Ya tenés el cupón en la app para tu próximo pedido.', 3),
  ('extrano_1', 'Primer recordatorio', 15, 'Te extrañamos', 'Hace días que no pasás por acá. ¿Sale una arepa?', 4),
  ('extrano_2', 'Segundo recordatorio', 22, 'Tu arepa pregunta por vos', 'Le dijimos que ibas a volver. No la hagas quedar mal.', 5),
  ('extrano_3', 'Tercer recordatorio', 30, 'Un mes sin arepas es mucho', 'Tu tarjeta de sellos te está esperando.', 6)
on conflict (id) do nothing;

alter table saborsazon.interno enable row level security;
alter table saborsazon.suscripciones_push enable row level security;
alter table saborsazon.avisos enable row level security;
alter table saborsazon.avisos_automaticos enable row level security;
revoke all on saborsazon.interno, saborsazon.suscripciones_push, saborsazon.avisos from anon, authenticated;
revoke all on saborsazon.avisos_automaticos from anon;

-- Las promociones las maneja la dueña; recepción no las ve.
create or replace function saborsazon.es_duena()
returns boolean
language sql
stable
security definer
set search_path = saborsazon
as $$
  select exists (select 1 from saborsazon.perfiles where id = auth.uid() and rol = 'duena');
$$;

drop policy if exists "duena ve" on saborsazon.avisos_automaticos;
create policy "duena ve" on saborsazon.avisos_automaticos for select using (saborsazon.es_duena());
drop policy if exists "duena edita" on saborsazon.avisos_automaticos;
create policy "duena edita" on saborsazon.avisos_automaticos for update
  using (saborsazon.es_duena()) with check (saborsazon.es_duena());

-- -----------------------------------------------------------------------------
-- El celular del cliente
-- -----------------------------------------------------------------------------
create or replace function saborsazon.guardar_suscripcion(
  p_endpoint text, p_p256dh text, p_auth text, p_promociones boolean default true
)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if auth.uid() is null then
    raise exception 'Entrá a tu cuenta para recibir avisos.' using errcode = 'P0001';
  end if;
  -- El servidor le escribe a esta dirección: solo se aceptan los servicios de
  -- avisos de Chrome, Safari, Firefox y Edge.
  if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
    or coalesce(length(p_p256dh), 0) not between 80 and 100 or coalesce(length(p_auth), 0) not between 16 and 40
  then
    raise exception 'Este navegador no permite recibir avisos.' using errcode = 'P0001';
  end if;
  insert into saborsazon.suscripciones_push (endpoint, p256dh, auth, cliente_id, promociones)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), coalesce(p_promociones, true))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth,
        cliente_id = excluded.cliente_id, promociones = excluded.promociones;
end;
$$;

create or replace function saborsazon.quitar_suscripcion(p_endpoint text)
returns void
language sql
security definer
set search_path = saborsazon
as $$
  delete from saborsazon.suscripciones_push where endpoint = p_endpoint and cliente_id = auth.uid();
$$;

-- null: este celular no recibe avisos. Si no, si recibe también promociones.
create or replace function saborsazon.ver_suscripcion(p_endpoint text)
returns boolean
language sql
stable
security definer
set search_path = saborsazon
as $$
  select promociones from saborsazon.suscripciones_push where endpoint = p_endpoint and cliente_id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- Despertar a la función cuando hay avisos nuevos
-- -----------------------------------------------------------------------------
create or replace function saborsazon.despertar_avisos()
returns trigger
language plpgsql
security definer
set search_path = saborsazon
as $$
declare
  v_url text;
begin
  select valor into v_url from saborsazon.interno where clave = 'url';
  if v_url is not null and exists (select 1 from nuevos) then
    perform net.http_post(
      url := v_url || '/functions/v1/avisos',
      body := '{"enviar": true}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return null;
exception when others then
  raise warning 'No se pudieron mandar los avisos: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists avisos_despertar on saborsazon.avisos;
create trigger avisos_despertar
  after insert on saborsazon.avisos
  referencing new table as nuevos
  for each statement execute function saborsazon.despertar_avisos();

-- La función toma los pendientes; cada aviso se entrega una sola vez. Los que
-- quedaron más de 6 horas sin salir ya no sirven.
create or replace function saborsazon.tomar_avisos(p_cantidad integer default 200)
returns table (
  aviso_id bigint, tipo text, titulo text, texto text, enlace text, endpoint text, p256dh text, auth text
)
language sql
security definer
set search_path = saborsazon
as $$
  with tomados as (
    update saborsazon.avisos a set enviado_en = now()
    where a.id in (
      select p.id from saborsazon.avisos p where p.enviado_en is null
      order by p.id limit p_cantidad for update skip locked
    )
    returning a.*
  )
  select t.id, t.tipo, t.titulo, t.texto, t.enlace, s.endpoint, s.p256dh, s.auth
  from tomados t
  join saborsazon.suscripciones_push s on s.cliente_id = t.cliente_id
  where t.creado_en > now() - interval '6 hours'
    and (s.promociones or t.tipo in ('pedido', 'sello', 'falta_uno', 'completa'));
$$;

-- -----------------------------------------------------------------------------
-- Avisos del pedido y de los sellos. Corre después de `pedidos_sellar` (los
-- triggers van por orden alfabético), así que el sello ya está contado.
-- -----------------------------------------------------------------------------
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

drop trigger if exists pedidos_zavisar_cliente on saborsazon.pedidos;
create trigger pedidos_zavisar_cliente
  after update of estado, transferencia on saborsazon.pedidos
  for each row execute function saborsazon.avisar_cliente();

-- -----------------------------------------------------------------------------
-- Promociones: la dueña escribe el mensaje y elige a quién.
-- Devuelve a cuántos clientes les llega.
-- -----------------------------------------------------------------------------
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
  select c.cliente_id, 'promocion', left(trim(p_titulo), 80), left(trim(p_texto), 240)
  from (select distinct cliente_id from saborsazon.suscripciones_push where promociones) c
  where case p_destino
    when 'todos' then true
    when 'sin_pedir' then not exists (
      select 1 from saborsazon.pedidos p
      where p.cliente_id = c.cliente_id and p.creado_en > now() - interval '15 days'
    )
    else (select count(*) from saborsazon.sellos s where s.cliente_id = c.cliente_id)
      % saborsazon.sellos_por_tarjeta() = saborsazon.sellos_por_tarjeta() - 1
  end;
  get diagnostics v_cantidad = row_count;
  return v_cantidad;
end;
$$;

-- "Te extrañamos": una vez por día, a quien justo cumple los días sin pedir.
create or replace function saborsazon.avisar_ausentes()
returns void
language sql
security definer
set search_path = saborsazon
as $$
  insert into saborsazon.avisos (cliente_id, tipo, titulo, texto)
  select u.cliente_id, a.id, a.titulo, a.texto
  from (
    select p.cliente_id, max(p.creado_en) as ultimo
    from saborsazon.pedidos p
    where p.cliente_id in (select cliente_id from saborsazon.suscripciones_push where promociones)
    group by p.cliente_id
  ) u
  join saborsazon.avisos_automaticos a
    on a.activo and a.dias = (now() at time zone 'America/Argentina/Buenos_Aires')::date
      - (u.ultimo at time zone 'America/Argentina/Buenos_Aires')::date
  where not exists (
    select 1 from saborsazon.avisos v
    where v.cliente_id = u.cliente_id and v.tipo = a.id and v.creado_en > u.ultimo
  );
$$;

-- Todos los días a las 18:00 de Argentina (21:00 UTC), y limpieza mensual.
select cron.schedule('sabor-ausentes', '0 21 * * *', 'select saborsazon.avisar_ausentes()');
select cron.schedule('sabor-limpiar-avisos', '0 8 1 * *',
  $$delete from saborsazon.avisos where creado_en < now() - interval '90 days'$$);

revoke execute on function
  saborsazon.guardar_suscripcion(text, text, text, boolean),
  saborsazon.quitar_suscripcion(text),
  saborsazon.ver_suscripcion(text),
  saborsazon.lanzar_promocion(text, text, text),
  saborsazon.tomar_avisos(integer),
  saborsazon.avisar_ausentes()
from public, anon, authenticated;
grant execute on function
  saborsazon.guardar_suscripcion(text, text, text, boolean),
  saborsazon.quitar_suscripcion(text),
  saborsazon.ver_suscripcion(text),
  saborsazon.lanzar_promocion(text, text, text)
to authenticated;
grant execute on function saborsazon.tomar_avisos(integer) to service_role;
