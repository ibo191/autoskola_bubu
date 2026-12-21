-- Only the server may exchange an already verified Supabase Auth identity for
-- an admin session. Existing allowlist and RPC authorization stay in force.
create or replace function public.bubu_admin_auth_login(p_email text)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  account bubu_private.admin_users%rowtype;
  session_token text;
  expiry timestamptz := clock_timestamp() + interval '8 hours';
begin
  select * into account from bubu_private.admin_users
    where email = lower(trim(p_email)) and active;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  session_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into bubu_private.admin_sessions(token_hash, email, expires_at)
    values (encode(extensions.digest(session_token, 'sha256'), 'hex'), account.email, expiry);
  return jsonb_build_object(
    'ok', true, 'token', session_token, 'expiresAt', expiry,
    'user', jsonb_build_object('email', account.email, 'name', account.name));
end;
$$;
revoke all on function public.bubu_admin_auth_login(text) from public, anon, authenticated;
grant execute on function public.bubu_admin_auth_login(text) to service_role;
