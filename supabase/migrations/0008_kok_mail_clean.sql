-- 콕접수 7단계: 이메일 안내와 개인정보 자동 삭제
-- 메일 주소와 민원 글은 여기에 복사하지 않는다. 보낼 때 민원에서 읽고, 지워졌으면 보내지 않는다
alter table public.kok_reports add column erased_at timestamptz;
alter table public.kok_complexes add column cleaned_at timestamptz, add column cleaned_count int not null default 0;

create table public.kok_mails (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.kok_reports(id) on delete cascade,
  kind text not null check (kind in ('접수됨','보류','완료','반려')),
  -- wait 보낼 것, sent 보냄, fail 세 번 실패, skip 주소가 지워짐, test 점검 단지라 보내지 않음
  state text not null default 'wait' check (state in ('wait','sent','fail','skip','test')),
  tries smallint not null default 0,
  next_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index kok_mails_wait_idx on public.kok_mails (next_at) where state = 'wait';
create index kok_mails_report_idx on public.kok_mails (report_id, id desc);
alter table public.kok_mails enable row level security;
revoke all on public.kok_mails from anon, authenticated;

-- 일꾼(kok-jobs)을 깨운다. 아래 열쇠는 브라우저에도 들어 있는 공개 열쇠이고, 일꾼은 밀린 일만 하므로 누가 불러도 같다
create function public.kok_wake(p_job text) returns void language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://vvnbwfkmjaxgwjfrrbvk.supabase.co/functions/v1/kok-jobs/' || p_job, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ2bmJ3ZmttamF4Z3dqZnJyYnZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDM3MzMsImV4cCI6MjExMTY3OTczM30.Hgb2e79aoDSBXoOGgcxa8aG8A7DvAjTVGf5LpH6sDWU'), timeout_milliseconds := 30000)
$$;

create function public.kok_mail_add(p_report uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_test boolean;
begin
  select c.is_test into v_test from public.kok_reports r join public.kok_complexes c on c.id = r.complex_id where r.id = p_report and r.email is not null;
  if not found or (select count(*) from public.kok_mails m where m.report_id = p_report and m.kind = p_kind) >= 3 then return; end if;
  insert into public.kok_mails (report_id, kind, state) values (p_report, p_kind, case when v_test then 'test' else 'wait' end);
  if not v_test then perform public.kok_wake('mail'); end if;
exception when others then
  raise warning 'kok_mail_add %', sqlerrm; -- 메일 때문에 접수나 처리가 막히면 안 된다
end $$;

create function public.kok_log_mail() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.to_status in ('보류','완료','반려') or (new.to_status = '접수됨' and new.from_status is null) then perform public.kok_mail_add(new.report_id, new.to_status); end if;
  return null;
end $$;
create trigger kok_log_mail after insert on public.kok_status_logs for each row execute function public.kok_log_mail();

-- 접수한 뒤 주소를 새로 적거나 고치면 조회 링크를 그 주소로 보낸다
create function public.kok_email_mail() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.kok_mail_add(new.id, '접수됨');
  return null;
end $$;
create trigger kok_email_mail after update of email on public.kok_reports for each row
  when (new.email is not null and new.email is distinct from old.email) execute function public.kok_email_mail();

-- 보낼 메일을 가져간다. 같은 주소로 하루 10통, 전체 하루 200통까지. 가져간 뒤 5분 안에 결과가 없으면 다시 보낸다
create function public.kok_mail_take(p_limit int) returns table (id bigint, kind text, tries smallint, email text, no text, token text, place text, complex text)
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('kokmail', 0));
  update public.kok_mails m set state = 'skip' from public.kok_reports r where r.id = m.report_id and m.state = 'wait' and r.email is null;
  update public.kok_mails m set state = 'fail' where m.state = 'wait' and m.tries >= 3 and m.next_at <= now();
  if (select count(*) from public.kok_mails m where m.sent_at > now() - interval '1 day') >= 200 then return; end if;
  return query
    with pick as (
      select m.id from public.kok_mails m join public.kok_reports r on r.id = m.report_id
      where m.state = 'wait' and m.next_at <= now()
        and (select count(*) from public.kok_mails s join public.kok_reports q on q.id = s.report_id where lower(q.email) = lower(r.email) and s.sent_at > now() - interval '1 day') < 10
      order by m.id limit p_limit
    ), took as (
      update public.kok_mails m set tries = m.tries + 1, next_at = now() + interval '5 minutes' from pick where m.id = pick.id returning m.id, m.kind, m.tries, m.report_id
    )
    select t.id, t.kind, t.tries, r.email, r.no, r.lookup_token, l.name, c.name from took t
      join public.kok_reports r on r.id = t.report_id join public.kok_locations l on l.id = r.location_id join public.kok_complexes c on c.id = r.complex_id order by t.id;
end $$;

-- 보관 기간이 지난 끝난 민원. 마지막 기록에서부터 센다
create function public.kok_expired(p_limit int) returns table (id uuid, complex_id uuid, paths text[])
language sql stable set search_path = '' as $$
  select r.id, r.complex_id, coalesce((select array_agg(p.path) from public.kok_photos p where p.report_id = r.id), '{}')
  from public.kok_reports r join public.kok_complexes c on c.id = r.complex_id
  where r.erased_at is null and r.status in ('완료','반려','취소')
    and (select max(l.created_at) from public.kok_status_logs l where l.report_id = r.id) < now() - make_interval(days => c.keep_days)
  order by r.created_at limit p_limit
$$;

-- 표에 없는 사진 파일. 올리는 중일 수 있어 하루가 지난 것만
create function public.kok_orphans(p_limit int) returns setof text
language sql stable set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'kok-photos' and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.kok_photos p where p.path = o.name) and not exists (select 1 from public.kok_news_photos n where n.path = o.name) limit p_limit
$$;

do $$ declare f text; begin
  foreach f in array array['kok_wake(text)','kok_mail_add(uuid,text)','kok_log_mail()','kok_email_mail()','kok_mail_take(int)','kok_expired(int)','kok_orphans(int)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- 못 보낸 메일은 10분마다, 자동 삭제는 날마다 오전 4시 40분(한국 시간)
select cron.schedule('kok-mail', '*/10 * * * *', $$select public.kok_wake('mail') where exists (select 1 from public.kok_mails where state = 'wait' and next_at <= now())$$);
select cron.schedule('kok-clean', '40 19 * * *', $$select public.kok_wake('clean')$$);
