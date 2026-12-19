-- Trust only the JWT email or the authenticated user's profile email.
create or replace function public.auth_runner_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(
    coalesce(
      nullif(trim(auth.jwt() ->> 'email'), ''),
      (select lower(trim(email)) from public.profiles where id = auth.uid() limit 1)
    )
  );
$$;
