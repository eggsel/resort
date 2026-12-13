-- Run AFTER upgrade.sql. Safe to run again (rerun it if you rerun upgrade.sql).
create table if not exists admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table admins enable row level security;

create table if not exists supplies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  quantity numeric not null default 0 check (quantity >= 0),
  unit text,
  reorder_level numeric not null default 0,
  notes text,
  created_at timestamptz default now()
);
alter table supplies enable row level security;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins where user_id = auth.uid()) $$;

grant usage on schema public to authenticated;
do $$ declare t text; begin
  foreach t in array array['villas','experiences','customers','reservations','payments','supplies'] loop
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop policy if exists "admin all" on %I', t);
    execute format('create policy "admin all" on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
