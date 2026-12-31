-- 콕접수 6단계: 아파트 소식(공지, 반상회, 행사)과 마트 소식(전단지)
create table public.kok_news (
  id uuid primary key,
  complex_id uuid not null references public.kok_complexes(id) on delete cascade,
  kind text not null check (kind in ('공지','반상회','행사','마트')),
  title text not null check (char_length(title) between 1 and 40),
  body text not null default '' check (char_length(body) <= 1000),
  held_at timestamp check (held_at is null or kind in ('반상회','행사')),
  place text check (char_length(place) <= 30),
  shop text check (char_length(shop) between 1 and 20),
  starts date,
  ends date,
  link text check (link ~ '^https://' and char_length(link) <= 300),
  is_top boolean not null default false,
  -- 입주민이 보낸 전단지는 관리사무소가 보이기를 누를 때까지 wait
  state text not null default 'on' check (state in ('on','wait')),
  staff_id uuid references public.kok_staff(id) on delete set null,
  client_key uuid not null unique,
  created_at timestamptz not null default now(),
  check (kind <> '마트' or (shop is not null and (link is not null or (starts is not null and ends >= starts)))),
  check (kind not in ('반상회','행사') or (held_at is not null and place is not null))
);
create index kok_news_complex_idx on public.kok_news (complex_id, created_at desc);
create index kok_news_staff_idx on public.kok_news (staff_id);
create table public.kok_news_photos (
  id uuid primary key default gen_random_uuid(),
  news_id uuid not null references public.kok_news(id) on delete cascade,
  path text not null unique,
  sort smallint not null default 0
);
create index kok_news_photos_idx on public.kok_news_photos (news_id, sort);
alter table public.kok_news enable row level security;
alter table public.kok_news_photos enable row level security;
revoke all on public.kok_news, public.kok_news_photos from anon, authenticated;

create function public.kok_news_ended(n public.kok_news) returns boolean language sql stable set search_path = '' as $$
  select coalesce(n.ends, n.held_at::date, 'infinity'::date) < (now() at time zone 'Asia/Seoul')::date
$$;

-- p_all이면 관리사무소용(기다리는 것과 끝난 것까지), 아니면 입주민에게 보일 것만
create function public.kok_news_list(p_complex uuid, p_all boolean) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'state') desc, (x->>'ended')::boolean, (x->>'top')::boolean desc, x->>'posted' desc), '[]') from (
    select jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'at', to_char(n.held_at, 'YYYY-MM-DD"T"HH24:MI'), 'place', n.place,
      'shop', n.shop, 'from', n.starts, 'to', n.ends, 'link', n.link, 'top', n.is_top, 'state', n.state, 'ended', public.kok_news_ended(n),
      'posted', to_char(n.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'paths', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path) order by p.sort), '[]') from public.kok_news_photos p where p.news_id = n.id)) as x
    from public.kok_news n
    where n.complex_id = p_complex and (p_all and n.created_at > now() - interval '180 days' or n.state = 'on' and not public.kok_news_ended(n))
    order by n.created_at desc limit 200
  ) t
$$;

-- 올리기, 고치기, 지우기는 서버 함수 kok-news가 한다
revoke all on function public.kok_news_ended(public.kok_news) from public, anon, authenticated;
revoke all on function public.kok_news_list(uuid, boolean) from public, anon, authenticated;
grant execute on function public.kok_news_ended(public.kok_news) to service_role;
grant execute on function public.kok_news_list(uuid, boolean) to service_role;
