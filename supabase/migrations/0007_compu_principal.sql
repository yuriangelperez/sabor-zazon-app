-- =============================================================================
-- Sabor y Sazón — el local cierra solo si la compu principal está apagada
--
-- La compu principal (se elige en recepción → Ajustes) avisa cada 30 segundos
-- que está prendida con recepción abierta. Si pasan 2 minutos sin aviso,
-- local_abierto() devuelve false: los clientes ven el local cerrado y
-- crear_pedido() rechaza los pedidos. Al volver la compu, se abre solo.
--
-- Mientras no se elija una compu principal, todo sigue como antes (horario +
-- cierre manual).
--
-- Ejecutar en Supabase: SQL Editor → pegar este archivo → Run.
-- Requiere 0004_horarios.sql. En la base nueva se corrió después de la 0012.
-- =============================================================================

-- Tabla aparte de `configuracion`: esa se transmite en tiempo real a todos los
-- clientes, y mandaría un cambio cada 30 segundos.
create table if not exists saborsazon.compu_principal (
  id smallint primary key default 1 check (id = 1),
  dispositivo text not null,   -- id secreto que guarda el navegador de esa compu
  nombre text not null,
  ultimo_latido timestamptz not null default now()
);

alter table saborsazon.compu_principal enable row level security;
-- Sin políticas: solo se accede con las funciones de abajo.
revoke all on saborsazon.compu_principal from anon, authenticated;

-- ¿Se puede recibir pedidos según la compu? Sí, si no hay ninguna elegida o si
-- dio señales hace menos de 2 minutos.
create or replace function saborsazon.compu_principal_conectada()
returns boolean
language sql
stable
security definer
set search_path = saborsazon
as $$
  select not exists (
    select 1 from saborsazon.compu_principal
    where ultimo_latido <= now() - interval '2 minutes'
  );
$$;

-- Aviso de "sigo prendida". Devuelve false si esta ya no es la principal.
create or replace function saborsazon.latir(p_dispositivo text)
returns boolean
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_staff() then
    raise exception 'Solo recepción puede hacer esto.';
  end if;
  update saborsazon.compu_principal set ultimo_latido = now() where dispositivo = p_dispositivo;
  return found;
end;
$$;

-- Elige esta compu como principal (reemplaza a la anterior).
create or replace function saborsazon.elegir_compu_principal(p_dispositivo text, p_nombre text)
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_staff() then
    raise exception 'Solo recepción puede hacer esto.';
  end if;
  if coalesce(length(p_dispositivo), 0) < 16 then
    raise exception 'No se pudo identificar esta compu.';
  end if;
  insert into saborsazon.compu_principal (id, dispositivo, nombre)
  values (1, p_dispositivo, coalesce(nullif(trim(p_nombre), ''), 'Compu'))
  on conflict (id) do update
    set dispositivo = excluded.dispositivo, nombre = excluded.nombre, ultimo_latido = now();
end;
$$;

-- Deja de depender de una compu (ej. si se rompió): vuelve a horario + cierre manual.
create or replace function saborsazon.quitar_compu_principal()
returns void
language plpgsql
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_staff() then
    raise exception 'Solo recepción puede hacer esto.';
  end if;
  delete from saborsazon.compu_principal where id = 1;
end;
$$;

-- Para Ajustes: null si no hay ninguna elegida.
create or replace function saborsazon.estado_compu_principal(p_dispositivo text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
begin
  if not saborsazon.es_staff() then
    raise exception 'Solo recepción puede hacer esto.';
  end if;
  return (
    select jsonb_build_object(
      'nombre', nombre,
      'esEsta', p_dispositivo is not null and dispositivo = p_dispositivo,
      'conectada', saborsazon.compu_principal_conectada(),
      'ultimoLatido', ultimo_latido
    )
    from saborsazon.compu_principal
  );
end;
$$;

revoke execute on function saborsazon.compu_principal_conectada() from public, anon, authenticated;
revoke execute on function saborsazon.latir(text) from public, anon;
revoke execute on function saborsazon.elegir_compu_principal(text, text) from public, anon;
revoke execute on function saborsazon.quitar_compu_principal() from public, anon;
revoke execute on function saborsazon.estado_compu_principal(text) from public, anon;
grant execute on function saborsazon.latir(text) to authenticated;
grant execute on function saborsazon.elegir_compu_principal(text, text) to authenticated;
grant execute on function saborsazon.quitar_compu_principal() to authenticated;
grant execute on function saborsazon.estado_compu_principal(text) to authenticated;

-- ¿El local está recibiendo pedidos ahora? Igual que en 0004, sumando la compu
-- principal. crear_pedido() ya la consulta, así que no hay que tocarla.
create or replace function saborsazon.local_abierto()
returns boolean
language plpgsql
stable
security definer
set search_path = saborsazon
as $$
declare
  cfg saborsazon.configuracion;
  ahora time;
begin
  select * into cfg from saborsazon.configuracion where id = 1;
  if not found then
    return false;
  end if;
  if cfg.pausado and (cfg.pausado_hasta is null or now() < cfg.pausado_hasta) then
    return false;
  end if;
  if not saborsazon.compu_principal_conectada() then
    return false;
  end if;
  ahora := (now() at time zone cfg.zona_horaria)::time;
  if cfg.horario_apertura <= cfg.horario_cierre then
    return ahora >= cfg.horario_apertura and ahora < cfg.horario_cierre;
  end if;
  -- horario que cruza la medianoche (ej. 18:00 a 02:00)
  return ahora >= cfg.horario_apertura or ahora < cfg.horario_cierre;
end;
$$;
