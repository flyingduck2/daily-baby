-- 승우 데일리 가족 동기화 서버 (Supabase / Postgres)
--
-- 구조: 앱이 폰에서 내용을 암호화(AES-GCM)해서 올리고, 서버는 암호문만 저장해요.
--  * 표(babysync.entries)는 API로 노출되지 않는 별도 스키마에 있고, RLS를 켜고 정책을 두지 않아
--    앱의 공개 키(anon)로는 표를 직접 읽거나 쓸 수 없어요.
--  * 앱은 아래 두 함수(baby_sync_push, baby_sync_pull)로만 접근해요.
--  * 가족 방 번호(p_fid)는 앱이 '가족 코드'에서 해시로 만든 64자리 16진수예요.
--    코드는 서버로 전송되지 않아요. (코드를 아는 사람만 같은 방 번호와 암호 키를 만들 수 있어요)
--  * 충돌은 항목별 '마지막으로 고친 쪽이 이김'(t가 큰 쪽)으로 해결해요.

create schema if not exists babysync;
create sequence if not exists babysync.rev_seq;

create table if not exists babysync.entries (
  fid text   not null,                                         -- 가족 방 번호(SHA-256 16진수)
  k   text   not null,                                         -- 항목 이름 (예: r:<기록id>, cd:vax:bcg)
  v   text,                                                    -- 암호문(base64). null이면 삭제 표시
  t   bigint not null,                                         -- 기기에서 고친 시각(ms), 충돌 해결용
  rev bigint not null default nextval('babysync.rev_seq'),     -- 서버 변경 번호(받아가기용)
  primary key (fid, k)
);
create index if not exists entries_fid_rev on babysync.entries (fid, rev);

alter table babysync.entries enable row level security;        -- 정책 없음 = 직접 접근 불가
revoke all on schema babysync from public, anon, authenticated;
revoke all on all tables in schema babysync from public, anon, authenticated;
revoke all on all sequences in schema babysync from public, anon, authenticated;

create or replace function public.baby_sync_push(p_fid text, p_items jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  cnt bigint;
  mx bigint;
begin
  if p_fid is null or p_fid !~ '^[0-9a-f]{64}$' then raise exception 'bad family id'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'items must be an array'; end if;
  n := jsonb_array_length(p_items);
  if n > 500 then raise exception 'too many items'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where (e->>'k') is null or length(e->>'k') > 100 or length(coalesce(e->>'v', '')) > 30000
  ) then raise exception 'bad item'; end if;

  select count(*) into cnt from babysync.entries where fid = p_fid;
  if cnt + n > 60000 then raise exception 'family limit reached'; end if;

  insert into babysync.entries (fid, k, v, t)
  select distinct on (e->>'k') p_fid, e->>'k', e->>'v', (e->>'t')::bigint
  from jsonb_array_elements(p_items) e
  order by e->>'k', (e->>'t')::bigint desc
  on conflict (fid, k) do update
    set v = excluded.v, t = excluded.t, rev = nextval('babysync.rev_seq')
    where excluded.t >= babysync.entries.t;

  select coalesce(max(rev), 0) into mx from babysync.entries where fid = p_fid;
  return mx;
end;
$$;

create or replace function public.baby_sync_pull(p_fid text, p_since bigint default 0, p_limit int default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  res jsonb;
begin
  if p_fid is null or p_fid !~ '^[0-9a-f]{64}$' then raise exception 'bad family id'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', s.k, 'v', s.v, 't', s.t, 'rev', s.rev) order by s.rev), '[]'::jsonb)
    into res
  from (
    select k, v, t, rev from babysync.entries
    where fid = p_fid and rev > coalesce(p_since, 0)
    order by rev
    limit least(greatest(coalesce(p_limit, 500), 1), 1000)
  ) s;
  return res;
end;
$$;

revoke all on function public.baby_sync_push(text, jsonb) from public;
revoke all on function public.baby_sync_pull(text, bigint, int) from public;
grant execute on function public.baby_sync_push(text, jsonb) to anon, authenticated;
grant execute on function public.baby_sync_pull(text, bigint, int) to anon, authenticated;
