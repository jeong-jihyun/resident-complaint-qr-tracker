-- 콕접수: 직원 한 명이 여러 로그인(구글, 카카오, 네이버)을 쓸 수 있게 한다
create table public.kok_staff_logins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  staff_id uuid not null references public.kok_staff(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index kok_staff_logins_staff_idx on public.kok_staff_logins (staff_id);
alter table public.kok_staff_logins enable row level security;
revoke all on public.kok_staff_logins from anon, authenticated;

create or replace function public.kok_staff_join(p_hash text, p_user uuid) returns text
language plpgsql set search_path = '' as $$
declare v_staff uuid;
begin
  select i.staff_id into v_staff from public.kok_invites i join public.kok_staff s on s.id = i.staff_id
    where i.code_hash = p_hash and i.expires_at > now() and s.active and s.user_id is null for update of i;
  if v_staff is null then return 'BAD_INVITE'; end if;
  if exists (select 1 from public.kok_staff s where s.user_id = p_user) or exists (select 1 from public.kok_staff_logins g where g.user_id = p_user) then return 'ALREADY'; end if;
  update public.kok_staff set user_id = p_user where id = v_staff;
  delete from public.kok_invites where staff_id = v_staff;
  return 'OK';
end $$;
