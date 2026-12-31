-- Being a previous destination alone does not imply residence.
alter table public.been_prior_places
  add column is_home boolean not null default false;
