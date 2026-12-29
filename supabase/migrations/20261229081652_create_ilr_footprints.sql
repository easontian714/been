create table public.ilr_footprints (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  code text not null check (code ~ '^[A-Z]{2}$'),
  status text not null check (status in ('visited', 'lived', 'wish')),
  primary key (user_id, code)
);

alter table public.ilr_footprints enable row level security;
revoke all on public.ilr_footprints from public, anon, authenticated;
grant select, insert, update, delete on public.ilr_footprints to authenticated;

create policy "Google users manage their own footprints"
  on public.ilr_footprints for all to authenticated
  using (
    (select auth.uid()) = user_id
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
  )
  with check (
    (select auth.uid()) = user_id
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
  );
