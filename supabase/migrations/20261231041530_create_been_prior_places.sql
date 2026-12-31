-- Places known to predate the travel log do not need a fabricated trip.
create table public.been_prior_places (
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (code ~ '^[A-Z]{2}$'),
  primary key (user_id,code)
);
alter table public.been_prior_places enable row level security;
revoke all on public.been_prior_places from public, anon, authenticated;
grant select on public.been_prior_places to authenticated;
create policy "Read my earlier places" on public.been_prior_places
  for select to authenticated
  using (user_id=(select auth.uid()) and (select auth.jwt() -> 'app_metadata' ->> 'provider')='google');
