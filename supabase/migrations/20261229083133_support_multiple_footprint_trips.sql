alter table public.ilr_footprints rename column visited_on to visits;
alter table public.ilr_footprints
  alter column visits type jsonb using case
    when visits is null then '[]'::jsonb
    else jsonb_build_array(jsonb_build_object('start', visits, 'end', null))
  end;
alter table public.ilr_footprints
  alter column visits set default '[]'::jsonb,
  alter column visits set not null,
  add constraint visits_is_array check (jsonb_typeof(visits) = 'array');
