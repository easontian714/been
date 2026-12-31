create table public.been_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  country text not null check (char_length(btrim(country)) between 1 and 120),
  cities text[] not null default '{}',
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  month_only boolean not null default false,
  note text not null default '' check (char_length(note) <= 2000),
  revision integer not null default 1,
  check (not month_only or (extract(day from start_date)=1 and extract(day from end_date)=1))
);
create index been_trips_owner_start on public.been_trips(user_id, start_date);
alter table public.been_trips enable row level security;
revoke all on public.been_trips from public, anon, authenticated;
grant select, insert, update, delete on public.been_trips to authenticated;
create policy "Google users manage their own travel plans" on public.been_trips
  for all to authenticated
  using ((select auth.uid()) = user_id and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google')
  with check ((select auth.uid()) = user_id and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google');
