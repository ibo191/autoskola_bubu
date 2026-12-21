alter table bubu_private.enrollment_survey
  add column details jsonb not null default '{}'::jsonb
  check (jsonb_typeof(details)='object');

create function public.bubu_survey_submit_details(p_submission uuid,p_channel text,p_answers jsonb,p_details jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  insert into bubu_private.enrollment_survey(submission,channel,answers,details)
    values(p_submission,p_channel,p_answers,p_details) on conflict(submission) do nothing;
  return found or exists(select from bubu_private.enrollment_survey
    where submission=p_submission and channel=p_channel and answers=p_answers and details=p_details);
end $$;

create function public.bubu_survey_results_details(p_from date,p_to date,p_branch integer,p_channel text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with notes as (
    select d.key as option_key,d.value as note,count(*) as n
    from bubu_private.enrollment_survey s cross join lateral jsonb_each_text(s.details) d
    where s.version=1 and (p_from is null or s.day>=p_from) and (p_to is null or s.day<=p_to)
      and (p_branch is null or (s.answers->'branch'->>0)::integer=p_branch)
      and (p_channel is null or s.channel=p_channel)
    group by d.key,d.value
  )
  select public.bubu_survey_results(p_from,p_to,p_branch,p_channel) ||
    jsonb_build_object('details',coalesce((select jsonb_agg(to_jsonb(notes) order by n desc,note) from notes),'[]'::jsonb))
$$;
revoke all on function public.bubu_survey_submit_details(uuid,text,jsonb,jsonb),public.bubu_survey_results_details(date,date,integer,text) from public,anon,authenticated;
grant execute on function public.bubu_survey_submit_details(uuid,text,jsonb,jsonb),public.bubu_survey_results_details(date,date,integer,text) to service_role;
