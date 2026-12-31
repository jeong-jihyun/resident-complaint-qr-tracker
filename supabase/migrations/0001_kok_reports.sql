-- 콕접수 2단계: 위치, 민원, 사진, 상태 기록
-- 공용 Supabase를 쓰므로 모든 이름 앞에 kok_ 을 붙인다. 브라우저는 표에 직접 접근하지 못하고 서버 함수(kok)만 읽고 쓴다.
create table public.kok_complexes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create table public.kok_locations (
  id uuid primary key default gen_random_uuid(),
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  qr_token text not null unique check (qr_token ~ '^[A-Za-z0-9_-]{4,40}$'),
  is_demo boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (complex_id, name)
);
create table public.kok_counters (
  day date primary key,
  last_no int not null
);
create table public.kok_reports (
  id uuid primary key,
  no text not null unique,
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  location_id uuid not null references public.kok_locations(id),
  category text not null check (category in ('시설','청소','소음','주차','안전','기타')),
  body text not null check (char_length(body) between 1 and 200),
  unit text check (char_length(unit) <= 30),
  email text check (char_length(email) <= 120),
  status text not null default '접수됨' check (status in ('접수됨','확인 중','배정됨','처리 중','보류','재검토 요청','완료','반려','취소')),
  lookup_token text not null unique,
  client_key uuid not null unique,
  agreed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index kok_reports_complex_idx on public.kok_reports (complex_id, created_at desc);
create index kok_reports_location_idx on public.kok_reports (location_id, created_at desc);
create table public.kok_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.kok_reports(id) on delete cascade,
  kind text not null default 'report' check (kind in ('report','result')),
  path text not null unique,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index kok_photos_report_idx on public.kok_photos (report_id, kind, sort);
create table public.kok_status_logs (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.kok_reports(id) on delete cascade,
  from_status text,
  to_status text not null,
  memo text check (char_length(memo) <= 500),
  actor text not null,
  created_at timestamptz not null default now()
);
create index kok_status_logs_report_idx on public.kok_status_logs (report_id, created_at);
-- 짧은 시간에 너무 많이 보내는 것을 막는 기록. 접속 주소는 원문이 아니라 암호화한 값으로 두고 하루 뒤 지운다
create table public.kok_hits (
  who text not null,
  at timestamptz not null default now()
);
create index kok_hits_idx on public.kok_hits (who, at);

alter table public.kok_complexes enable row level security;
alter table public.kok_locations enable row level security;
alter table public.kok_counters enable row level security;
alter table public.kok_reports enable row level security;
alter table public.kok_photos enable row level security;
alter table public.kok_status_logs enable row level security;
alter table public.kok_hits enable row level security;
revoke all on public.kok_complexes, public.kok_locations, public.kok_counters, public.kok_reports, public.kok_photos, public.kok_status_logs, public.kok_hits from anon, authenticated;

-- 민원, 사진, 첫 상태 기록을 한 번에 저장한다. 같은 client_key로 다시 오면 처음 저장한 것을 돌려준다
create function public.kok_create_report(
  p_id uuid, p_location uuid, p_category text, p_body text, p_unit text, p_email text,
  p_lookup text, p_client uuid, p_paths text[]
) returns table (id uuid, no text, lookup_token text, created_at timestamptz, created boolean)
language plpgsql set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_no int;
  v_complex uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('kok:' || p_client::text, 0));
  return query select r.id, r.no, r.lookup_token, r.created_at, false from public.kok_reports r where r.client_key = p_client;
  if found then return; end if;
  select l.complex_id into v_complex from public.kok_locations l where l.id = p_location and l.active;
  if v_complex is null then raise exception 'LOCATION_NOT_FOUND'; end if;
  insert into public.kok_counters as c (day, last_no) values (v_day, 1)
    on conflict (day) do update set last_no = c.last_no + 1 returning c.last_no into v_no;
  insert into public.kok_reports (id, no, complex_id, location_id, category, body, unit, email, lookup_token, client_key)
    values (p_id, to_char(v_day, 'YYMMDD') || '-' || lpad(v_no::text, greatest(3, length(v_no::text)), '0'), v_complex, p_location, p_category, p_body, p_unit, p_email, p_lookup, p_client);
  insert into public.kok_photos (report_id, path, sort) select p_id, u.path, u.ord::smallint from unnest(p_paths) with ordinality as u(path, ord);
  insert into public.kok_status_logs (report_id, to_status, actor) values (p_id, '접수됨', '입주민');
  return query select r.id, r.no, r.lookup_token, r.created_at, true from public.kok_reports r where r.id = p_id;
end $$;

-- 한도를 넘지 않았으면 기록하고 true
create function public.kok_allow(p_who text, p_max int, p_minutes int) returns boolean
language plpgsql set search_path = '' as $$
declare v_n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('kokhit:' || p_who, 0));
  delete from public.kok_hits h where h.at < now() - interval '1 day';
  select count(*) into v_n from public.kok_hits h where h.who = p_who and h.at > now() - make_interval(mins => p_minutes);
  if v_n >= p_max then return false; end if;
  insert into public.kok_hits (who) values (p_who);
  return true;
end $$;

revoke all on function public.kok_create_report(uuid, uuid, text, text, text, text, text, uuid, text[]) from public, anon, authenticated;
revoke all on function public.kok_allow(text, int, int) from public, anon, authenticated;
grant execute on function public.kok_create_report(uuid, uuid, text, text, text, text, text, uuid, text[]) to service_role;
grant execute on function public.kok_allow(text, int, int) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kok-photos', 'kok-photos', false, 1572864, array['image/jpeg']) on conflict (id) do nothing;

-- 5단계에서 실제 위치를 만들기 전까지 쓰는 예시 위치
with c as (insert into public.kok_complexes (name) values ('리버뷰 아파트') returning id)
insert into public.kok_locations (complex_id, name, qr_token, is_demo)
select c.id, v.name, v.token, true from c, (values
  ('지하주차장 B2 · C구역', 'demo'),
  ('103동 엘리베이터 2호기', 'demo-lift'),
  ('105동 분리수거장', 'demo-bins'),
  ('자동 점검', 'kok-autotest')) as v(name, token);
