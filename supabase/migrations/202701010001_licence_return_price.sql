-- The saved quote identifies the tariff. Existing orders retain their original price.
-- drivingBlocks counts optional 90-minute blocks beyond the included driving hours.
alter table public.orders
  drop constraint orders_licence_return_selection_check,
  add constraint orders_licence_return_selection_check
    check (
      course <> 'vraceni' or (
        coalesce(selection->>'transmission', '') in ('manual','automatic')
        and (branch='strizkov' or selection->>'transmission'='manual')
        and case
          when coalesce(selection->>'drivingBlocks', '0') ~ '^(0|[1-9]|1[0-9]|20)$'
          then total_czk =
            case when price_snapshot->>'priceVersion' = 'live-2027-01-01' then 8500 else 7000 end
            + coalesce(selection->>'drivingBlocks', '0')::integer * 1600
          else false
        end
      )
    );
