-- LOCAL TEST DATA ONLY. Loaded by local Supabase (`supabase start` on a fresh database).
-- Never run this against production. It is not a migration and `supabase db push` ignores it.
--
-- Five fake accounts, matching the offline-mode accounts in src/lib/dev-seed.ts.
-- They share the test password from DEV_SEED_PASSWORD in that file.
-- Safe to run more than once: existing rows are left alone.

do $$
declare
  test_password constant text := 'LocalTest123!';
  account record;
begin
  for account in
    select *
    from (values
      ('00000000-0000-4000-8000-00000000a001'::uuid, 'customer@lr.test',  'customer',          'customer', 'Test Customer',            '+264810000001'),
      ('00000000-0000-4000-8000-00000000a002'::uuid, 'runner@lr.test',    'customer,runner',   'runner',   'Test Runner (approved)',   '+264810000002'),
      ('00000000-0000-4000-8000-00000000a003'::uuid, 'newrunner@lr.test', 'customer,runner',   'runner',   'Test Runner (onboarding)', '+264810000003'),
      ('00000000-0000-4000-8000-00000000a004'::uuid, 'business@lr.test',  'customer,business', 'business', 'Test Business',            '+264810000004'),
      ('00000000-0000-4000-8000-00000000a005'::uuid, 'admin@lr.test',     'customer',          'customer', 'Test Admin',               '+264810000005')
    ) as seed(id, email, roles, primary_role, display_name, phone)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change_token_current,
      email_change, phone_change, phone_change_token, reauthentication_token
    )
    values (
      '00000000-0000-0000-0000-000000000000', account.id, 'authenticated', 'authenticated',
      account.email, extensions.crypt(test_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'roles', account.roles,
        'primary_role', account.primary_role,
        'display_name', account.display_name,
        'phone', account.phone,
        'runner_status', case when account.roles like '%runner%' then 'in_progress' end,
        'runner_stage', case when account.roles like '%runner%' then 'documents' end
      ),
      now(), now(), '', '', '', '', '', '', '', ''
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
    )
    values (
      account.id, account.id, account.id::text, 'email',
      jsonb_build_object('sub', account.id::text, 'email', account.email, 'email_verified', true),
      now(), now(), now()
    )
    on conflict do nothing;
  end loop;
end
$$;

-- The signup trigger (handle_new_user) deliberately refuses admin and approval,
-- so the privileged test states are set directly here as the database owner.

update public.profiles
set runner_status = 'approved', runner_stage = 'dashboard', updated_at = now()
where email = 'runner@lr.test';

update public.profiles
set roles = array['admin', 'customer']::text[], primary_role = 'admin', updated_at = now()
where email = 'admin@lr.test';
