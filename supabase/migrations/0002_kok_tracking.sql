-- 콕접수 3단계: 조회 링크로 보는 진행 상황, 다시 요청, 접수 취소
alter table public.kok_photos add column log_id bigint references public.kok_status_logs(id) on delete cascade;
create index kok_photos_log_idx on public.kok_photos (log_id);

-- 입주민이 조회 열쇠로 하는 일. 완료 뒤 7일 안에만 다시 요청, 접수됨일 때만 취소
create function public.kok_resident_action(p_lookup text, p_action text, p_memo text) returns text
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_next text;
  v_done timestamptz;
begin
  select r.id, r.status into v_id, v_status from public.kok_reports r where r.lookup_token = p_lookup for update;
  if v_id is null then return 'NOT_FOUND'; end if;
  if p_action = 'reopen' then
    if v_status <> '완료' then return 'BAD_STATE'; end if;
    select max(l.created_at) into v_done from public.kok_status_logs l where l.report_id = v_id and l.to_status = '완료';
    if v_done is null or v_done < now() - interval '7 days' then return 'REOPEN_EXPIRED'; end if;
    v_next := '재검토 요청';
  elsif p_action = 'cancel' then
    if v_status <> '접수됨' then return 'BAD_STATE'; end if;
    v_next := '취소';
  else
    return 'BAD_ACTION';
  end if;
  update public.kok_reports set status = v_next where id = v_id;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor) values (v_id, v_status, v_next, nullif(p_memo, ''), '입주민');
  return 'OK';
end $$;

-- 검수용: 예시 위치의 민원만 완료까지 넘긴다. 4단계에서 직원 화면이 생기면 지운다. 돌려주는 값은 완료 기록 번호
create function public.kok_demo_complete(p_lookup text) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_log bigint;
begin
  select r.id, r.status into v_id, v_status from public.kok_reports r join public.kok_locations l on l.id = r.location_id
    where r.lookup_token = p_lookup and l.is_demo for update of r;
  if v_id is null or v_status not in ('접수됨', '재검토 요청') then return null; end if;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, created_at) values
    (v_id, v_status, '배정됨', '담당자가 정해졌어요 (예시)', '관리사무소', clock_timestamp());
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, created_at) values
    (v_id, '배정됨', '처리 중', '현장을 확인하고 있어요 (예시)', '관리사무소', clock_timestamp());
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor, created_at) values
    (v_id, '처리 중', '완료', '고장 난 부분을 고쳤어요 (예시)', '관리사무소', clock_timestamp()) returning id into v_log;
  update public.kok_reports set status = '완료' where id = v_id;
  return v_log;
end $$;

revoke all on function public.kok_resident_action(text, text, text) from public, anon, authenticated;
revoke all on function public.kok_demo_complete(text) from public, anon, authenticated;
grant execute on function public.kok_resident_action(text, text, text) to service_role;
grant execute on function public.kok_demo_complete(text) to service_role;
