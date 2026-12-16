-- Run this LAST when you already had the zoho_fsm database from an older copy of the project
-- (XAMPP / MariaDB). It keeps all your data; it only fixes tables made by older versions.
USE zoho_fsm;

-- versions before 16 Dec 2026 kept the phone number on OTP rows; the app now keeps the email
ALTER TABLE otp_verification ADD COLUMN IF NOT EXISTS email VARCHAR(150) NOT NULL DEFAULT '' AFTER signup_id;
ALTER TABLE otp_verification DROP COLUMN IF EXISTS phone_number;
