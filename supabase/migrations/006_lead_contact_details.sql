begin;

alter table public.lead_contacts
  drop constraint lead_contacts_name_check,
  add column job_title text not null default '' check (length(job_title) <= 120),
  add column team text not null default '' check (length(team) <= 120),
  add constraint lead_contacts_has_details check (
    length(name) <= 120 and btrim(name || phone || job_title || team) <> ''
  );

grant update (job_title, team) on public.lead_contacts to authenticated;

commit;
