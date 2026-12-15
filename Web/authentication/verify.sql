USE zoho_fsm;

CREATE TABLE IF NOT EXISTS otp_verification (
  otp_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  phone_number VARCHAR(10) NOT NULL,
  otp_hash VARCHAR(255) NOT NULL,
  attempts TINYINT NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_otp_verification PRIMARY KEY (otp_id),
  CONSTRAINT fk_otp_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  INDEX idx_otp_signup (signup_id, created_at)
);
