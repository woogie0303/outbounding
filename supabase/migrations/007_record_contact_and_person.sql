begin;

create function public.record_contact_and_person(
  p_company text, p_name text, p_note text, p_update_next boolean, p_next date
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  person text := nullif(btrim(p_name), '');
begin
  if actor is null then
    raise exception 'Sign-in required';
  end if;

  if person is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(actor::text || ':' || p_company || ':' || lower(person), 17)
    );
    if not exists (
      select 1 from public.lead_contacts
      where user_id = actor and company_id = p_company and lower(btrim(name)) = lower(person)
    ) then
      insert into public.lead_contacts(user_id, company_id, name)
      values (actor, p_company, person);
    end if;
  end if;

  if p_update_next then
    update public.saved_companies
    set next_contact_on = p_next
    where user_id = actor and company_id = p_company;
    if not found then
      raise exception 'Saved company required';
    end if;
  end if;

  insert into public.lead_contact_history(user_id, company_id, contact_name, note)
  values (actor, p_company, person, p_note);
end;
$$;

revoke all on function public.record_contact_and_person(text, text, text, boolean, date) from public, anon, authenticated;
grant execute on function public.record_contact_and_person(text, text, text, boolean, date) to authenticated;

commit;
