-- Aggregate only. Never return individual click IDs or landing URLs.
create or replace function public.bubu_admin_sources(p_from timestamptz, p_to timestamptz, p_course text, p_branch text)
returns table(source text, total bigint)
language sql stable security invoker set search_path = '' as $$
  select case
    when a.gclid is not null or a.gbraid is not null or a.wbraid is not null then 'Google Ads'
    when lower(a.utm->>'utm_source') in ('ig','instagram') then 'Instagram'
    when lower(a.utm->>'utm_source') in ('facebook','fb') then 'Facebook'
    when lower(a.utm->>'utm_source') = 'google' then 'Google'
    when lower(a.utm->>'utm_source') = 'tiktok' then 'TikTok'
    when nullif(trim(a.utm->>'utm_source'),'') is not null then 'Ostatní UTM'
    else 'Nezjištěno'
  end as source, count(*) as total
  from public.orders o left join bubu_private.order_ad_attribution a on a.order_id=o.id
  where o.created_at >= p_from and o.created_at < p_to and o.status <> 'cancelled'
    and (p_course is null or o.course=p_course) and (p_branch is null or o.branch=p_branch)
  group by 1 order by 2 desc, 1;
$$;
revoke all on function public.bubu_admin_sources(timestamptz,timestamptz,text,text) from public, anon, authenticated;
grant execute on function public.bubu_admin_sources(timestamptz,timestamptz,text,text) to service_role;
