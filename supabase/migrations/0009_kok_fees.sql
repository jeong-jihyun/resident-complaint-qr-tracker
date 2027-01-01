-- 콕접수 8단계: 세대별 관리비. 세대 이름이나 연락처는 받지 않고 동, 호, 전용면적과 금액만 둔다
create table public.kok_homes (
  id uuid primary key default gen_random_uuid(),
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  dong text not null check (dong ~ '^[0-9A-Za-z가-힣]{1,8}$'),
  ho text not null check (ho ~ '^[0-9A-Za-z가-힣-]{1,8}$'),
  area numeric(6,2) check (area > 0),
  -- 우편함 안내문에 다시 인쇄해야 해서 그대로 둔다. 서버 함수만 읽을 수 있다
  code text not null unique check (code ~ '^[2-9A-HJKMNP-Z]{8}$'),
  created_at timestamptz not null default now(),
  unique (complex_id, dong, ho)
);
-- 세대 코드를 넣은 휴대폰. 열쇠는 암호화한 값만 둔다
create table public.kok_home_links (
  key_hash text primary key,
  home_id uuid not null references public.kok_homes(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index kok_home_links_home_idx on public.kok_home_links (home_id);
create table public.kok_fees (
  id uuid primary key default gen_random_uuid(),
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  due date not null,
  items text[] not null check (cardinality(items) between 1 and 40),
  is_open boolean not null default true,
  -- 같은 달을 다시 올리면 번호가 오르고, 번호가 같은 줄만 보인다
  rev int not null default 1,
  homes int not null default 0,
  staff_id uuid references public.kok_staff(id) on delete set null,
  saved_at timestamptz not null default now(),
  unique (complex_id, month)
);
create index kok_fees_staff_idx on public.kok_fees (staff_id);
create table public.kok_fee_rows (
  fee_id uuid not null references public.kok_fees(id) on delete cascade,
  home_id uuid not null references public.kok_homes(id) on delete cascade,
  rev int not null,
  amounts int[] not null,
  total int not null,
  primary key (fee_id, home_id)
);
create index kok_fee_rows_home_idx on public.kok_fee_rows (home_id);
alter table public.kok_homes enable row level security;
alter table public.kok_home_links enable row level security;
alter table public.kok_fees enable row level security;
alter table public.kok_fee_rows enable row level security;
revoke all on public.kok_homes, public.kok_home_links, public.kok_fees, public.kok_fee_rows from anon, authenticated;

-- 헷갈리는 글자(0 O 1 I L)를 뺀 8자리
create function public.kok_home_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(b.v, i) % 31, 1), '') from (select extensions.gen_random_bytes(8) as v) b, generate_series(0, 7) i
$$;

-- p_rows: [[동, 호, 전용면적 또는 null, [금액…], 합계], …]. 금액은 서버 함수가 먼저 확인한다
create function public.kok_fee_save(p_me uuid, p_month date, p_due date, p_items text[], p_rows jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_complex uuid; v_fee uuid; v_rev int; v_n int; v_new int;
begin
  select m.complex_id into v_complex from public.kok_staff m where m.id = p_me and m.active and m.role = 'boss';
  if v_complex is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  perform pg_advisory_xact_lock(hashtextextended('kokfee:' || v_complex::text, 0));
  insert into public.kok_homes (complex_id, dong, ho, area, code)
    select v_complex, r->>0, r->>1, (r->>2)::numeric, public.kok_home_code() from jsonb_array_elements(p_rows) r
    where not exists (select 1 from public.kok_homes h where h.complex_id = v_complex and h.dong = r->>0 and h.ho = r->>1);
  get diagnostics v_new = row_count;
  update public.kok_homes h set area = (r->>2)::numeric from jsonb_array_elements(p_rows) r
    where h.complex_id = v_complex and h.dong = r->>0 and h.ho = r->>1 and r->>2 is not null and h.area is distinct from (r->>2)::numeric;
  insert into public.kok_fees as f (complex_id, month, due, items, staff_id) values (v_complex, p_month, p_due, p_items, p_me)
    on conflict (complex_id, month) do update set due = excluded.due, items = excluded.items, staff_id = excluded.staff_id, rev = f.rev + 1, is_open = true, saved_at = now()
    returning f.id, f.rev into v_fee, v_rev;
  insert into public.kok_fee_rows (fee_id, home_id, rev, amounts, total)
    select v_fee, h.id, v_rev, array(select a.v::int from jsonb_array_elements_text(r->3) with ordinality a(v, n) order by a.n), (r->>4)::int
    from jsonb_array_elements(p_rows) r join public.kok_homes h on h.complex_id = v_complex and h.dong = r->>0 and h.ho = r->>1
    on conflict (fee_id, home_id) do update set rev = excluded.rev, amounts = excluded.amounts, total = excluded.total;
  get diagnostics v_n = row_count;
  update public.kok_fees set homes = v_n where id = v_fee;
  return jsonb_build_object('fee', v_fee, 'rev', v_rev, 'homes', v_n, 'fresh', v_new);
end $$;

-- 한 세대가 볼 수 있는 달과 금액, 같은 면적 평균. 평균은 5세대 이상일 때만 준다
create function public.kok_fee_view(p_home uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('month', to_char(f.month, 'YYYY-MM'), 'due', f.due, 'items', f.items, 'amounts', r.amounts, 'total', r.total, 'avg', a.avg) order by f.month desc), '[]')
  from public.kok_homes h join public.kok_fee_rows r on r.home_id = h.id join public.kok_fees f on f.id = r.fee_id and f.rev = r.rev and f.is_open
  left join lateral (
    select case when count(*) >= 5 then jsonb_build_object('total', round(avg(o.total)),
      'amounts', (select jsonb_agg(x.v order by x.n) from (select u.n, round(avg(u.a)) as v from public.kok_fee_rows o2 join public.kok_homes h2 on h2.id = o2.home_id and h2.area = h.area, unnest(o2.amounts) with ordinality u(a, n) where o2.fee_id = f.id and o2.rev = f.rev group by u.n) x)) end as avg
    from public.kok_fee_rows o join public.kok_homes oh on oh.id = o.home_id where o.fee_id = f.id and o.rev = f.rev and oh.area = h.area
  ) a on true
  where h.id = p_home
$$;

create function public.kok_fee_office(p_complex uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'fees', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'month', to_char(f.month, 'YYYY-MM'), 'due', f.due, 'homes', f.homes, 'on', f.is_open, 'saved', f.saved_at) order by f.month desc) from public.kok_fees f where f.complex_id = p_complex), '[]'),
    'homes', (select count(*) from public.kok_homes h where h.complex_id = p_complex),
    'linked', (select count(distinct l.home_id) from public.kok_home_links l join public.kok_homes h on h.id = l.home_id where h.complex_id = p_complex))
$$;

do $$ declare f text; begin
  foreach f in array array['kok_home_code()','kok_fee_save(uuid,date,date,text[],jsonb)','kok_fee_view(uuid)','kok_fee_office(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
