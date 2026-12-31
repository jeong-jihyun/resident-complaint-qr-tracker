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

-- 새로 올리기와 고치기를 한 번에. p_me가 없으면 입주민이 보낸 전단지. 지워진 사진 주소를 돌려준다
create function public.kok_news_save(p_me uuid, p_complex uuid, p_id uuid, p_new boolean, p_client uuid, p jsonb, p_keep uuid[], p_paths text[])
returns table (code text, removed text[]) language plpgsql set search_path = '' as $$
declare v_removed text[] := '{}'; v_kept int := 0;
begin
  if p_new then
    if exists (select 1 from public.kok_news n where n.client_key = p_client) then return query select 'SAME'::text, '{}'::text[]; return; end if;
    if p_me is null and (select count(*) from public.kok_news n where n.complex_id = p_complex and n.state = 'wait') >= 50 then return query select 'FULL'::text, '{}'::text[]; return; end if;
    insert into public.kok_news (id, complex_id, kind, title, body, held_at, place, shop, starts, ends, link, is_top, state, staff_id, client_key)
      values (p_id, p_complex, p->>'kind', p->>'title', p->>'body', (p->>'at')::timestamp, p->>'place', p->>'shop', (p->>'from')::date, (p->>'to')::date, p->>'link',
        (p->>'top')::boolean, case when p_me is null then 'wait' else 'on' end, p_me, p_client);
  else
    perform 1 from public.kok_news n where n.id = p_id and n.complex_id = p_complex for update;
    if not found then return query select 'NOT_FOUND'::text, '{}'::text[]; return; end if;
    select count(*) into v_kept from public.kok_news_photos f where f.news_id = p_id and f.id = any(p_keep);
    if v_kept + cardinality(p_paths) > 10 then return query select 'TOO_MANY'::text, '{}'::text[]; return; end if;
    update public.kok_news set kind = p->>'kind', title = p->>'title', body = p->>'body', held_at = (p->>'at')::timestamp, place = p->>'place', shop = p->>'shop',
      starts = (p->>'from')::date, ends = (p->>'to')::date, link = p->>'link', is_top = (p->>'top')::boolean where id = p_id;
    with gone as (delete from public.kok_news_photos f where f.news_id = p_id and not (f.id = any(p_keep)) returning f.path)
      select coalesce(array_agg(g.path), '{}') into v_removed from gone g;
    update public.kok_news_photos f set sort = array_position(p_keep, f.id) where f.news_id = p_id;
  end if;
  insert into public.kok_news_photos (news_id, path, sort) select p_id, u.path, (100 + u.ord)::smallint from unnest(p_paths) with ordinality as u(path, ord);
  return query select 'OK'::text, v_removed;
end $$;

-- 보이기와 지우기
create function public.kok_news_act(p_complex uuid, p_id uuid, p_action text) returns table (code text, removed text[])
language plpgsql set search_path = '' as $$
declare v_removed text[] := '{}';
begin
  perform 1 from public.kok_news n where n.id = p_id and n.complex_id = p_complex for update;
  if not found then return query select 'NOT_FOUND'::text, '{}'::text[]; return; end if;
  if p_action = 'show' then update public.kok_news set state = 'on' where id = p_id;
  else
    select coalesce(array_agg(f.path), '{}') into v_removed from public.kok_news_photos f where f.news_id = p_id;
    delete from public.kok_news where id = p_id;
  end if;
  return query select 'OK'::text, v_removed;
end $$;

do $$ declare f text; begin
  foreach f in array array['kok_news_ended(public.kok_news)','kok_news_list(uuid,boolean)','kok_news_save(uuid,uuid,uuid,boolean,uuid,jsonb,uuid[],text[])','kok_news_act(uuid,uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
