USE zoho_fsm;

CREATE TABLE IF NOT EXISTS password_reset (
  reset_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_password_reset PRIMARY KEY (reset_id),
  CONSTRAINT uq_password_reset_token UNIQUE (token_hash),
  CONSTRAINT fk_password_reset_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  INDEX idx_password_reset_signup (signup_id, created_at)
);
