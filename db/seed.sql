-- Fictional, draft-only Payroll approval staging records. No real people, salaries or credentials.
-- Sign-in passwords are unusable random values here; the draft sets them from the ESS_STAGE_TEST_PASSWORD secret.
INSERT INTO public.clients(id,name,code,address,gstin) VALUES
 ('5a6e0000-0000-4000-8000-000000000001','Stage Fixture Works','STAGE','1 Test Lane, Fixture City','00STAGE0000T1Z0'),
 ('5a6e0000-0000-4000-8000-000000000002','Other Fixture Co','OTHER','2 Elsewhere Road, Fixture City',NULL);

INSERT INTO auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,raw_app_meta_data,raw_user_meta_data,confirmation_token,recovery_token,email_change,email_change_token_new)
SELECT '00000000-0000-0000-0000-000000000000',u.id,'authenticated','authenticated',u.email,extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf')),now(),now(),now(),'{"provider":"email","providers":["email"]}','{}','','','',''
FROM (VALUES
 ('5a6e0000-0000-4000-8000-0000000000e1'::uuid,'e001.5a6e0000-0000-4000-8000-000000000001@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000a2'::uuid,'m001.5a6e0000-0000-4000-8000-000000000001@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000b3'::uuid,'h001.5a6e0000-0000-4000-8000-000000000001@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000c4'::uuid,'a001.5a6e0000-0000-4000-8000-000000000001@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000d5'::uuid,'u001.5a6e0000-0000-4000-8000-000000000001@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000f6'::uuid,'x001.5a6e0000-0000-4000-8000-000000000002@employee.pinyx.invalid'),
 ('5a6e0000-0000-4000-8000-0000000000ad'::uuid,'stage-payroll-admin@example.invalid')) u(id,email);

INSERT INTO auth.identities(id,user_id,provider,provider_id,identity_data,created_at,updated_at)
SELECT gen_random_uuid(),id,'email',id::text,jsonb_build_object('sub',id::text,'email',email),now(),now()
FROM auth.users WHERE id::text LIKE '5a6e0000-%';

INSERT INTO public.employees(id,client_id,manager_employee_id,name,emp_code,status,doj) VALUES
 ('5a6e0000-0000-4000-8000-0000000001a2','5a6e0000-0000-4000-8000-000000000001',NULL,'Mira Manager (fictional)','M001','Active','2024-01-01'),
 ('5a6e0000-0000-4000-8000-0000000001e1','5a6e0000-0000-4000-8000-000000000001','5a6e0000-0000-4000-8000-0000000001a2','Esha Employee (fictional)','E001','Active','2025-04-01'),
 ('5a6e0000-0000-4000-8000-0000000001b3','5a6e0000-0000-4000-8000-000000000001',NULL,'Hari HR Level 3 (fictional)','H001','Active','2023-06-01'),
 ('5a6e0000-0000-4000-8000-0000000001c4','5a6e0000-0000-4000-8000-000000000001',NULL,'Asha Accounts (fictional)','A001','Active','2023-06-01'),
 ('5a6e0000-0000-4000-8000-0000000001d5','5a6e0000-0000-4000-8000-000000000001',NULL,'Uday Unassigned (fictional)','U001','Active','2025-04-01'),
 ('5a6e0000-0000-4000-8000-0000000001f6','5a6e0000-0000-4000-8000-000000000002',NULL,'Xavi Other Company (fictional)','X001','Active','2025-04-01');

INSERT INTO public.employee_logins(user_id,employee_id,client_id,login_code,must_change_password) VALUES
 ('5a6e0000-0000-4000-8000-0000000000e1','5a6e0000-0000-4000-8000-0000000001e1','5a6e0000-0000-4000-8000-000000000001','E001',false),
 ('5a6e0000-0000-4000-8000-0000000000a2','5a6e0000-0000-4000-8000-0000000001a2','5a6e0000-0000-4000-8000-000000000001','M001',false),
 ('5a6e0000-0000-4000-8000-0000000000b3','5a6e0000-0000-4000-8000-0000000001b3','5a6e0000-0000-4000-8000-000000000001','H001',false),
 ('5a6e0000-0000-4000-8000-0000000000c4','5a6e0000-0000-4000-8000-0000000001c4','5a6e0000-0000-4000-8000-000000000001','A001',false),
 ('5a6e0000-0000-4000-8000-0000000000d5','5a6e0000-0000-4000-8000-0000000001d5','5a6e0000-0000-4000-8000-000000000001','U001',false),
 ('5a6e0000-0000-4000-8000-0000000000f6','5a6e0000-0000-4000-8000-0000000001f6','5a6e0000-0000-4000-8000-000000000002','X001',false);

-- Fictional company editor (no ESS employee login) who records approver assignments, as in Payroll.
INSERT INTO public.client_access(user_id,client_id,can_edit,email) VALUES
 ('5a6e0000-0000-4000-8000-0000000000ad','5a6e0000-0000-4000-8000-000000000001',true,'stage-payroll-admin@example.invalid');
SELECT set_config('request.jwt.claims','{"sub":"5a6e0000-0000-4000-8000-0000000000ad","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','5a6e0000-0000-4000-8000-0000000000ad',true);
INSERT INTO public.ess_approver_assignments(client_id,user_id,role,active) VALUES
 ('5a6e0000-0000-4000-8000-000000000001','5a6e0000-0000-4000-8000-0000000000b3','HR_ADMIN_3',true),
 ('5a6e0000-0000-4000-8000-000000000001','5a6e0000-0000-4000-8000-0000000000c4','ACCOUNTS',true);
SELECT set_config('request.jwt.claims','',true);
SELECT set_config('request.jwt.claim.sub','',true);
