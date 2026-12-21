create table bubu_private.email_challenges (
  challenge uuid primary key,
  subject_hash text not null,
  proof text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table bubu_private.email_challenges enable row level security;
revoke all on bubu_private.email_challenges from public, anon, authenticated;
grant select,insert,update,delete on bubu_private.email_challenges to service_role;

-- The recipient is resolved here, never supplied by a guest.
create function public.bubu_issue_code(p_challenge uuid, p_subject text, p_proof text,
  p_kind text, p_reference text) returns text
language plpgsql security invoker set search_path='' as $$
declare recipient text;
begin
  if p_kind = 'admin' then
    select email into recipient from bubu_private.admin_users where email=p_reference and active;
  elsif p_kind = 'order' then
    select email into recipient from public.orders where public_code=p_reference;
  end if;
  if recipient is null then return null; end if;
  perform pg_advisory_xact_lock(hashtext(p_subject));
  if exists(select from bubu_private.email_challenges where subject_hash=p_subject
    and expires_at > clock_timestamp() + interval '9 minutes') then return null; end if;
  insert into bubu_private.email_challenges(challenge,subject_hash,proof)
    values(p_challenge,p_subject,p_proof);
  return recipient;
end $$;

create function public.bubu_check_code(p_challenge uuid,p_subject text,p_proof text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare matched boolean;
begin
  update bubu_private.email_challenges
    set attempts=case when proof=p_proof then 5 else attempts+1 end
    where challenge=p_challenge and subject_hash=p_subject
      and attempts<5 and expires_at>clock_timestamp()
    returning proof=p_proof into matched;
  return coalesce(matched,false);
end $$;

create function public.bubu_privacy_cleanup() returns integer
language plpgsql security invoker set search_path='' as $$
declare cleaned integer;
begin
  delete from bubu_private.email_challenges where expires_at <= now();
  delete from bubu_private.admin_sessions where expires_at <= now();
  delete from bubu_private.rate_limit_buckets where expires_at <= now();
  delete from public.verification_tokens where expires_at <= now();
  update public.email_events set metadata=metadata-'outboxMessage'
    where status='sent' and sent_at < now()-interval '30 days' and metadata ? 'outboxMessage';
  get diagnostics cleaned = row_count;
  return cleaned;
end $$;

revoke all on function public.bubu_issue_code(uuid,text,text,text,text),
  public.bubu_check_code(uuid,text,text),public.bubu_privacy_cleanup() from public,anon,authenticated;
grant execute on function public.bubu_issue_code(uuid,text,text,text,text),
  public.bubu_check_code(uuid,text,text),public.bubu_privacy_cleanup() to service_role;
