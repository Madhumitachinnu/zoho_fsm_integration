-- Optional, load after seed.sql / seed_demo.sql.
-- A sign-in account for the demo organization (org 1 "Field Service", the workforce user "Aishwarya Saravanan"), so the
-- Workforce / Work Orders demo data can be tested through the normal sign-in instead of bypassing it.
--   Sign in with:  demo@fieldservice.example   /   Demo@12345      (test credentials, local/dev databases only)
-- bind_tenant() (DB/tenant.php) reuses the org_id / fsm_user_id stored here, so no new organization is created.
INSERT IGNORE INTO signup (full_name, email, password_hash, phone_number, org_id, fsm_user_id)
SELECT 'Demo Admin', 'demo@fieldservice.example', '$2y$10$vAfUNYvVYH2QiVxFItUf8e5s2nyL2rwri7YmgcGZKHW1d.Hu7iukG', '9000000001', 1, 1
 WHERE EXISTS (SELECT 1 FROM users WHERE org_id = 1 AND user_id = 1);

-- sign-in refuses accounts whose email was not verified, so record the demo account as verified
INSERT INTO otp_verification (signup_id, email, otp_hash, expires_at, verified_at)
SELECT s.signup_id, s.email, 'demo-account-no-otp', NOW(), NOW()
  FROM signup s
 WHERE s.email = 'demo@fieldservice.example'
   AND NOT EXISTS (SELECT 1 FROM otp_verification o WHERE o.signup_id = s.signup_id AND o.verified_at IS NOT NULL);

-- onboarding (business details, timezone, tax) is already done for the demo organization, so sign-in goes straight to the app
INSERT IGNORE INTO business (org_id, business_name, industry, industry_type, country, state, currency, timezone, language)
SELECT 1, 'Field Service', 'Commercial', 'HVAC', 'India', 'Tamil Nadu', 'INR - Indian Rupee', 'Asia/Kolkata', 'English - United States'
 WHERE EXISTS (SELECT 1 FROM organizations WHERE org_id = 1);
INSERT IGNORE INTO tax_configuration (org_id, collects_tax)
SELECT 1, 'later' WHERE EXISTS (SELECT 1 FROM organizations WHERE org_id = 1);
