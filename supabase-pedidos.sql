-- Gestión de pedidos de tcgbarnavending.es
-- Pegar entero en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez sin romper nada.
--
-- Cómo funciona la seguridad:
--   · Los pedidos los guarda solo el servidor de la web (api/pedido.mjs) con la clave secreta, que se salta estas reglas.
--   · Desde el navegador nadie puede crear, ver ni borrar pedidos…
--   · …salvo los correos que estén en la tabla «administradores», una vez han iniciado sesión: esos pueden verlos y cambiar su estado.

create table if not exists public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  numero          text not null unique,                 -- BV-1207-K7Q2, el mismo del correo
  creado          timestamptz not null default now(),
  actualizado     timestamptz not null default now(),
  estado          text not null default 'nuevo'
                  check (estado in ('nuevo', 'pendiente-pago', 'pagado', 'enviado', 'entregado', 'cancelado')),

  -- cliente y envío
  nombre          text not null,
  correo          text not null,
  telefono        text not null,
  direccion       text not null,
  cp              text not null,
  ciudad          text not null,
  provincia       text not null,
  notas           text,                                 -- lo que escribe el cliente

  -- lo pedido (precios en céntimos, ya recalculados por el servidor)
  lineas          jsonb not null,                       -- [{ id, nombre, detalle, idioma, cantidad, precio, total }]
  subtotal        integer not null,
  descuento       integer not null default 0,
  codigo          text,
  envio           integer not null default 0,
  total           integer not null,

  -- para ti
  seguimiento     text,                                 -- nº de seguimiento del envío
  notas_internas  text
);

create index if not exists pedidos_creado_idx on public.pedidos (creado desc);
create index if not exists pedidos_estado_idx on public.pedidos (estado);

-- «actualizado» se pone solo al cambiar algo
create or replace function public.pedidos_tocar() returns trigger language plpgsql as $$
begin new.actualizado = now(); return new; end $$;
drop trigger if exists pedidos_tocar on public.pedidos;
create trigger pedidos_tocar before update on public.pedidos for each row execute function public.pedidos_tocar();

-- quién puede entrar en la gestión
create table if not exists public.administradores (email text primary key);
insert into public.administradores (email) values ('tcgbarnavending@gmail.com') on conflict do nothing;

alter table public.pedidos enable row level security;
alter table public.administradores enable row level security;

create or replace function public.es_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.administradores where email = lower(auth.jwt() ->> 'email'))
$$;

drop policy if exists "admins ven pedidos" on public.pedidos;
create policy "admins ven pedidos" on public.pedidos for select to authenticated using (public.es_admin());

drop policy if exists "admins cambian pedidos" on public.pedidos;
create policy "admins cambian pedidos" on public.pedidos for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "admins se ven" on public.administradores;
create policy "admins se ven" on public.administradores for select to authenticated using (public.es_admin());
-- (sin políticas de insert/delete: crear pedidos solo desde el servidor, y borrar solo desde el panel de Supabase)

-- Permisos de tabla (este proyecto no los da solos a las tablas nuevas).
-- Las reglas de arriba siguen decidiendo QUÉ filas ve cada uno; esto solo abre la puerta.
grant usage on schema public to authenticated, service_role;
grant select, update on public.pedidos to authenticated;
grant select on public.administradores to authenticated;
grant execute on function public.es_admin() to authenticated;
grant all on public.pedidos, public.administradores to service_role;
revoke all on public.pedidos, public.administradores from anon;

-- ── Cambio 2 (7/12/2026): más estados e historial de cada pedido ──
alter table public.pedidos add column if not exists historial jsonb not null default '[]'::jsonb;
alter table public.pedidos drop constraint if exists pedidos_estado_check;
alter table public.pedidos add constraint pedidos_estado_check check (estado in
  ('nuevo', 'pendiente-pago', 'pagado', 'preparando', 'enviado', 'en-reparto', 'entregado', 'incidencia', 'cancelado', 'reembolsado'));
-- los pedidos que ya había: su historial empieza con «Recibido» en la fecha en que se hicieron
update public.pedidos set historial = jsonb_build_array(jsonb_build_object('estado', 'nuevo', 'fecha', creado, 'por', 'web', 'mensaje', null, 'avisado', false))
  where historial = '[]'::jsonb;
