-- 콕접수 3단계: 접수한 휴대폰에서만, 관리사무소 확인 전(접수됨)까지 수정과 완전 삭제. 취소는 삭제로 대신한다
-- 접수한 휴대폰은 접수 때 만든 client_key를 가지고 있다. 조회 링크만 받은 사람은 모른다
create or replace function public.kok_resident_action(p_lookup text, p_action text, p_memo text) returns text
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_done timestamptz;
begin
  if p_action <> 'reopen' then return 'BAD_ACTION'; end if;
  select r.id, r.status into v_id, v_status from public.kok_reports r where r.lookup_token = p_lookup for update;
  if v_id is null then return 'NOT_FOUND'; end if;
  if v_status <> '완료' then return 'BAD_STATE'; end if;
  select max(l.created_at) into v_done from public.kok_status_logs l where l.report_id = v_id and l.to_status = '완료';
  if v_done is null or v_done < now() - interval '7 days' then return 'REOPEN_EXPIRED'; end if;
  update public.kok_reports set status = '재검토 요청' where id = v_id;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor) values (v_id, v_status, '재검토 요청', nullif(p_memo, ''), '입주민');
  return 'OK';
end $$;

create function public.kok_edit_report(
  p_lookup text, p_client uuid, p_category text, p_body text, p_unit text, p_email text, p_keep uuid[], p_paths text[]
) returns table (code text, removed text[])
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_removed text[];
  v_kept int;
begin
  select r.id, r.status into v_id, v_status from public.kok_reports r where r.lookup_token = p_lookup and r.client_key = p_client for update;
  if v_id is null then return query select 'NOT_OWNER'::text, null::text[]; return; end if;
  if v_status <> '접수됨' then return query select 'BAD_STATE'::text, null::text[]; return; end if;
  select count(*) into v_kept from public.kok_photos p where p.report_id = v_id and p.kind = 'report' and p.id = any(p_keep);
  if v_kept + cardinality(p_paths) > 10 then return query select 'TOO_MANY_PHOTOS'::text, null::text[]; return; end if;
  with gone as (delete from public.kok_photos p where p.report_id = v_id and p.kind = 'report' and not (p.id = any(p_keep)) returning p.path)
    select coalesce(array_agg(g.path), '{}') into v_removed from gone g;
  update public.kok_photos p set sort = array_position(p_keep, p.id) where p.report_id = v_id and p.kind = 'report';
  insert into public.kok_photos (report_id, path, sort) select v_id, u.path, (100 + u.ord)::smallint from unnest(p_paths) with ordinality as u(path, ord);
  update public.kok_reports set category = p_category, body = p_body, unit = p_unit, email = p_email where id = v_id;
  insert into public.kok_status_logs (report_id, from_status, to_status, memo, actor) values (v_id, '접수됨', '접수됨', '내용을 고쳤어요', '입주민');
  return query select 'OK'::text, v_removed;
end $$;

create function public.kok_delete_report(p_lookup text, p_client uuid) returns table (code text, removed text[])
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_removed text[];
begin
  select r.id, r.status into v_id, v_status from public.kok_reports r where r.lookup_token = p_lookup and r.client_key = p_client for update;
  if v_id is null then return query select 'NOT_OWNER'::text, null::text[]; return; end if;
  if v_status <> '접수됨' then return query select 'BAD_STATE'::text, null::text[]; return; end if;
  select coalesce(array_agg(p.path), '{}') into v_removed from public.kok_photos p where p.report_id = v_id;
  delete from public.kok_reports where id = v_id;
  return query select 'OK'::text, v_removed;
end $$;

revoke all on function public.kok_edit_report(text, uuid, text, text, text, text, uuid[], text[]) from public, anon, authenticated;
revoke all on function public.kok_delete_report(text, uuid) from public, anon, authenticated;
grant execute on function public.kok_edit_report(text, uuid, text, text, text, text, uuid[], text[]) to service_role;
grant execute on function public.kok_delete_report(text, uuid) to service_role;
