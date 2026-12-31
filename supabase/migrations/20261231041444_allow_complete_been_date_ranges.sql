alter table public.been_trips
  drop constraint been_trips_check2,
  add constraint been_trips_missing_bound
    check (missing_date is null or (missing_date in ('start','end') and start_date=end_date));
