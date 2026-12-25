CREATE DATABASE IF NOT EXISTS zoho_fsm;
USE zoho_fsm;

CREATE TABLE IF NOT EXISTS signup (
  signup_id INT AUTO_INCREMENT,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone_number VARCHAR(10) NOT NULL,
  org_id INT UNSIGNED NULL,            -- the organization of this account, created at the first sign-in (DB/tenant.php)
  fsm_user_id INT UNSIGNED NULL,       -- the account's administrator row in `users`
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_signup PRIMARY KEY (signup_id),
  CONSTRAINT uq_signup_email UNIQUE (email)
);
