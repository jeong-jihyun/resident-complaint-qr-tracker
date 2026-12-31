-- 콕접수 5단계: 위치 QR, 단지 설정
alter table public.kok_locations add column building text not null default '공용' check (char_length(building) between 1 and 10);
update public.kok_locations set building = split_part(name, ' ', 1) where name ~ '^\d+동 ';
alter table public.kok_complexes
  add column households int check (households between 1 and 99999),
  add column hours text not null default '평일 09:00~18:00' check (char_length(hours) <= 40),
  add column keep_days int not null default 90 check (keep_days in (30, 90, 180));
update public.kok_complexes set households = 640 where name = '리버뷰 아파트';

create function public.kok_location_save(p_me uuid, p_id uuid, p_building text, p_name text, p_active boolean, p_token text) returns text
language plpgsql set search_path = '' as $$
declare v_complex uuid;
begin
  select m.complex_id into v_complex from public.kok_staff m where m.id = p_me and m.active and m.role = 'boss';
  if v_complex is null then return 'FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended('kokloc:' || v_complex::text, 0));
  if exists (select 1 from public.kok_locations l where l.complex_id = v_complex and l.name = p_name and l.id is distinct from p_id) then return 'DUPLICATE'; end if;
  if p_id is null then
    if (select count(*) from public.kok_locations l where l.complex_id = v_complex) >= 500 then return 'TOO_MANY'; end if;
    insert into public.kok_locations (complex_id, building, name, qr_token) values (v_complex, p_building, p_name, p_token);
    return 'OK';
  end if;
  update public.kok_locations set building = p_building, name = p_name, active = p_active where id = p_id and complex_id = v_complex;
  return case when found then 'OK' else 'NOT_FOUND' end;
end $$;

create function public.kok_locations_list(p_complex uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'building', l.building, 'name', l.name, 'token', l.qr_token, 'active', l.active,
    'total', (select count(*) from public.kok_reports r where r.location_id = l.id),
    'open', (select count(*) from public.kok_reports r where r.location_id = l.id and public.kok_is_open(r.status))) order by l.active desc, l.building, l.name), '[]')
  from public.kok_locations l where l.complex_id = p_complex
$$;

revoke all on function public.kok_location_save(uuid, uuid, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.kok_locations_list(uuid) from public, anon, authenticated;
grant execute on function public.kok_location_save(uuid, uuid, text, text, boolean, text) to service_role;
grant execute on function public.kok_locations_list(uuid) to service_role;
