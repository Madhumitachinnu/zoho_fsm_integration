USE zoho_fsm;

CREATE TABLE IF NOT EXISTS business (
  business_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  business_name VARCHAR(150) NOT NULL,
  industry VARCHAR(20) NOT NULL,
  industry_type VARCHAR(100) NOT NULL DEFAULT '',
  country VARCHAR(60) NOT NULL,
  state VARCHAR(100) NOT NULL,
  currency VARCHAR(60) NOT NULL,
  timezone VARCHAR(64) NULL,
  language VARCHAR(120) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_business PRIMARY KEY (business_id),
  CONSTRAINT uq_business_signup UNIQUE (org_id),
  CONSTRAINT fk_business_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
);
