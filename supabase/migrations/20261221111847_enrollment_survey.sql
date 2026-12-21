create table bubu_private.enrollment_survey (
  submission uuid primary key,
  day date not null default (now() at time zone 'Europe/Prague')::date,
  channel text not null check (channel in ('link','tablet')),
  version smallint not null default 1,
  answers jsonb not null check (jsonb_typeof(answers)='object' and answers ? 'branch')
);
create index enrollment_survey_day on bubu_private.enrollment_survey(day);
alter table bubu_private.enrollment_survey enable row level security;
revoke all on bubu_private.enrollment_survey from public,anon,authenticated;
grant insert,select on bubu_private.enrollment_survey to service_role;

create function public.bubu_survey_submit(p_submission uuid,p_channel text,p_answers jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  insert into bubu_private.enrollment_survey(submission,channel,answers)
    values(p_submission,p_channel,p_answers) on conflict(submission) do nothing;
  return found or exists(select from bubu_private.enrollment_survey
    where submission=p_submission and channel=p_channel and answers=p_answers);
end $$;

create function public.bubu_survey_results(p_from date,p_to date,p_branch integer,p_channel text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with selected as (
    select answers from bubu_private.enrollment_survey
    where version=1 and (p_from is null or day>=p_from) and (p_to is null or day<=p_to)
      and (p_branch is null or (answers->'branch'->>0)::integer=p_branch)
      and (p_channel is null or channel=p_channel)
  ), counts as (
    select q.key as question, a.choice::int as choice, count(*) as n
    from selected s cross join lateral jsonb_each(s.answers) q
    cross join lateral jsonb_array_elements_text(q.value) a(choice)
    group by q.key,a.choice
  )
  select jsonb_build_object('total',(select count(*) from selected),
    'counts',coalesce((select jsonb_agg(to_jsonb(c)) from counts c),'[]'::jsonb))
$$;
revoke all on function public.bubu_survey_submit(uuid,text,jsonb), public.bubu_survey_results(date,date,integer,text) from public,anon,authenticated;
grant execute on function public.bubu_survey_submit(uuid,text,jsonb), public.bubu_survey_results(date,date,integer,text) to service_role;
