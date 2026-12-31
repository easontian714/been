-- An edited import keeps its original destination and date key even when
-- the user moves the trip. Existing plans have no source key.
alter table public.been_trips
  add column origin_key text check (char_length(origin_key) between 1 and 512),
  add column missing_date text check (missing_date in ('start','end') and start_date=end_date),
  add constraint been_trips_one_copy_per_user unique (user_id, origin_key);
