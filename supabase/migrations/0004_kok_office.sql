-- 콕접수 4단계: 직원, 초대, 배정과 상태 변경
alter table public.kok_complexes
  add column due jsonb not null default '{"시설":48,"청소":24,"소음":24,"주차":24,"안전":4,"기타":48}',
  add column is_test boolean not null default false;
create table public.kok_staff (
  id uuid primary key default gen_random_uuid(),
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 1 and 20),
  job text not null check (char_length(job) between 1 and 20),
  role text not null default 'worker' check (role in ('boss','worker')),
  categories text[] not null default '{}' check (categories <@ array['시설','청소','소음','주차','안전','기타']),
  hours text not null default '' check (char_length(hours) <= 40),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (complex_id, user_id)
);
create index kok_staff_user_idx on public.kok_staff (user_id);
create table public.kok_invites (
  code_hash text primary key,
  staff_id uuid not null references public.kok_staff(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index kok_invites_staff_idx on public.kok_invites (staff_id);
alter table public.kok_reports add column assignee_id uuid references public.kok_staff(id) on delete set null, add column memo text not null default '' check (char_length(memo) <= 1000);
create index kok_reports_assignee_idx on public.kok_reports (assignee_id);
alter table public.kok_status_logs add column staff_id uuid references public.kok_staff(id) on delete set null;
create index kok_status_logs_staff_idx on public.kok_status_logs (staff_id);
alter table public.kok_staff enable row level security;
alter table public.kok_invites enable row level security;
revoke all on public.kok_staff, public.kok_invites from anon, authenticated;

create function public.kok_is_open(s text) returns boolean language sql immutable set search_path = '' as $$ select s not in ('완료','반려','취소') $$;

-- 직원이 볼 수 있는 민원. 관리소장은 단지 전체, 담당자는 맡은 것만
create function public.kok_office_list(p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'late')::boolean desc, (x->>'open')::boolean desc, (x->'assignee' = 'null'::jsonb) desc, x->>'createdAt' desc), '[]')
  from (
    select jsonb_build_object(
      'id', r.id, 'no', r.no, 'location', l.name, 'category', r.category, 'text', r.body, 'status', r.status, 'createdAt', r.created_at,
      'open', public.kok_is_open(r.status), 'due', (c.due->>r.category)::int,
      'late', public.kok_is_open(r.status) and r.status <> '보류' and now() - r.created_at > make_interval(hours => (c.due->>r.category)::int),
      'assignee', case when a.id is null then null else jsonb_build_object('id', a.id, 'name', a.name) end,
      'repeat', (select count(*) from public.kok_reports q where q.location_id = r.location_id and q.category = r.category and q.created_at > now() - interval '30 days'),
      'photoCount', (select count(*) from public.kok_photos p where p.report_id = r.id and p.kind = 'report'),
      'path', (select p.path from public.kok_photos p where p.report_id = r.id and p.kind = 'report' order by p.sort limit 1)) as x
    from public.kok_staff me
    join public.kok_reports r on r.complex_id = me.complex_id and (me.role = 'boss' or r.assignee_id = me.id)
    join public.kok_complexes c on c.id = r.complex_id
    join public.kok_locations l on l.id = r.location_id
    left join public.kok_staff a on a.id = r.assignee_id
    where me.id = p_me and me.active and (public.kok_is_open(r.status) or r.created_at > now() - interval '90 days')
    order by r.created_at desc limit 500
  ) t
$$;

create function public.kok_office_assign(p_me uuid, p_report uuid, p_staff uuid, p_from text) returns text
language plpgsql set search_path = '' as $$
declare
  v_complex uuid;
  v_status text;
  v_old uuid;
  v_job text;
  v_next text;
begin
  select m.complex_id into v_complex from public.kok_staff m where m.id = p_me and m.active and m.role = 'boss';
  if v_complex is null then return 'FORBIDDEN'; end if;
  select s.job into v_job from public.kok_staff s where s.id = p_staff and s.complex_id = v_complex and s.active;
  if v_job is null then return 'NO_STAFF'; end if;
  select r.status, r.assignee_id into v_status, v_old from public.kok_reports r where r.id = p_report and r.complex_id = v_complex for update;
  if v_status is null then return 'NOT_FOUND'; end if;
  if v_status <> p_from or not public.kok_is_open(v_status) then return 'BAD_STATE'; end if;
  if v_old = p_staff then return 'SAME'; end if;
  v_next := case when v_status in ('접수됨','확인 중','재검토 요청') then '배정됨' else v_status end;
  update public.kok_reports set assignee_id = p_staff, status = v_next where id = p_report;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, staff_id)
    values (p_report, v_status, v_next, case when v_old is null then '담당자가 정해졌어요 (' else '담당자가 바뀌었어요 (' end || v_job || ')', '관리사무소', p_me);
  return 'OK';
end $$;

create function public.kok_office_status(p_me uuid, p_report uuid, p_from text, p_to text, p_memo text, p_paths text[]) returns text
language plpgsql set search_path = '' as $$
declare
  v_me public.kok_staff;
  v_status text;
  v_owner uuid;
  v_log bigint;
  v_next jsonb := '{"접수됨":["확인 중","반려"],"확인 중":["보류","반려"],"배정됨":["처리 중","보류"],"처리 중":["완료","보류"],"보류":["처리 중","반려"],"재검토 요청":["처리 중"]}';
begin
  select * into v_me from public.kok_staff m where m.id = p_me and m.active;
  if v_me.id is null then return 'FORBIDDEN'; end if;
  select r.status, r.assignee_id into v_status, v_owner from public.kok_reports r where r.id = p_report and r.complex_id = v_me.complex_id for update;
  if v_status is null or (v_me.role <> 'boss' and v_owner is distinct from p_me) then return 'NOT_FOUND'; end if;
  if v_status <> p_from then return 'BAD_STATE'; end if;
  if not coalesce(v_next->v_status ? p_to, false) then return 'BAD_STATE'; end if;
  if p_to in ('완료','보류','반려') and coalesce(p_memo, '') = '' then return 'MEMO_REQUIRED'; end if;
  update public.kok_reports set status = p_to where id = p_report;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, staff_id)
    values (p_report, v_status, p_to, nullif(p_memo, ''), '관리사무소', p_me) returning id into v_log;
  insert into public.kok_photos (report_id, kind, path, sort, log_id) select p_report, 'result', u.path, u.ord::smallint, v_log from unnest(p_paths) with ordinality as u(path, ord);
  return 'OK';
end $$;

-- 직원 추가와 고치기. 쓰지 않게 하면 맡은 민원은 담당자 없음으로 돌아간다
create function public.kok_staff_save(p_me uuid, p_id uuid, p_name text, p_job text, p_categories text[], p_hours text, p_active boolean) returns text
language plpgsql set search_path = '' as $$
declare v_complex uuid;
begin
  select m.complex_id into v_complex from public.kok_staff m where m.id = p_me and m.active and m.role = 'boss';
  if v_complex is null then return 'FORBIDDEN'; end if;
  if p_id is null then
    if (select count(*) from public.kok_staff s where s.complex_id = v_complex) >= 100 then return 'TOO_MANY'; end if;
    insert into public.kok_staff (complex_id, name, job, categories, hours) values (v_complex, p_name, p_job, p_categories, p_hours);
    return 'OK';
  end if;
  if p_id = p_me and not p_active then return 'SELF'; end if;
  update public.kok_staff set name = p_name, job = p_job, categories = p_categories, hours = p_hours, active = p_active where id = p_id and complex_id = v_complex;
  if not found then return 'NOT_FOUND'; end if;
  if not p_active then
    delete from public.kok_invites where staff_id = p_id;
    with moved as (update public.kok_reports r set assignee_id = null, status = case when r.status = '배정됨' then '확인 중' else r.status end
        from public.kok_reports o where o.id = r.id and r.assignee_id = p_id and public.kok_is_open(r.status) returning r.id, o.status as was, r.status as now_status)
      insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, staff_id)
        select m.id, m.was, m.now_status, '담당자를 다시 정하고 있어요', '관리사무소', p_me from moved m;
  end if;
  return 'OK';
end $$;

create function public.kok_staff_invite(p_me uuid, p_id uuid, p_hash text) returns text
language plpgsql set search_path = '' as $$
declare v_user uuid; v_active boolean;
begin
  select s.user_id, s.active into v_user, v_active from public.kok_staff s join public.kok_staff m on m.complex_id = s.complex_id
    where s.id = p_id and m.id = p_me and m.active and m.role = 'boss';
  if v_active is null then return 'NOT_FOUND'; end if;
  if not v_active then return 'BAD_STATE'; end if;
  if v_user is not null then return 'JOINED'; end if;
  delete from public.kok_invites where staff_id = p_id or expires_at < now();
  insert into public.kok_invites (code_hash, staff_id) values (p_hash, p_id);
  return 'OK';
end $$;

create function public.kok_staff_join(p_hash text, p_user uuid) returns text
language plpgsql set search_path = '' as $$
declare v_staff uuid;
begin
  select i.staff_id into v_staff from public.kok_invites i join public.kok_staff s on s.id = i.staff_id
    where i.code_hash = p_hash and i.expires_at > now() and s.active and s.user_id is null for update of i;
  if v_staff is null then return 'BAD_INVITE'; end if;
  if exists (select 1 from public.kok_staff s where s.user_id = p_user) then return 'ALREADY'; end if;
  update public.kok_staff set user_id = p_user where id = v_staff;
  delete from public.kok_invites where staff_id = v_staff;
  return 'OK';
end $$;

do $$ declare f text; begin
  foreach f in array array['kok_is_open(text)','kok_office_list(uuid)','kok_office_assign(uuid,uuid,uuid,text)','kok_office_status(uuid,uuid,text,text,text,text[])',
    'kok_staff_save(uuid,uuid,text,text,text[],text,boolean)','kok_staff_invite(uuid,uuid,text)','kok_staff_join(text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- 자동 점검은 따로 둔 단지에서만 한다
with t as (insert into public.kok_complexes (name, is_test) values ('자동 점검 단지', true) returning id),
  l as (update public.kok_locations set complex_id = t.id from t where qr_token = 'kok-autotest' returning kok_locations.id, t.id as c),
  r as (update public.kok_reports set complex_id = l.c from l where location_id = l.id)
insert into public.kok_staff (complex_id, name, job, role, categories) select t.id, v.name, v.job, v.role, v.cats from t, (values
  ('점검 소장', '관리소장', 'boss', '{}'::text[]), ('점검 담당', '설비', 'worker', array['시설','안전'])) as v(name, job, role, cats);

-- 첫 관리소장(사용자가 정한 구글 계정)과 예시 담당자
insert into public.kok_staff (complex_id, user_id, name, job, role)
  select c.id, i.user_id, '정지현', '관리소장', 'boss' from public.kok_complexes c, auth.identities i
  where c.name = '리버뷰 아파트' and i.provider = 'google' and lower(i.email) = 'mujuk73@gmail.com';
insert into public.kok_staff (complex_id, name, job, categories, hours)
  select c.id, v.name, v.job, v.cats, v.hours from public.kok_complexes c, (values
    ('김도윤', '설비', array['시설','안전'], '평일 09:00~18:00'), ('이서연', '미화', array['청소'], '평일 08:00~17:00'),
    ('박준호', '경비', array['주차','소음'], '매일 18:00~09:00'), ('최은주', '접수', array['기타'], '평일 09:00~18:00')) as v(name, job, cats, hours)
  where c.name = '리버뷰 아파트';
