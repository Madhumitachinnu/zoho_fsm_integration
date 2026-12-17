-- the "Does your organization collect Tax?" step of getting started
USE zoho_fsm;

CREATE TABLE IF NOT EXISTS tax_configuration (
  signup_id INT NOT NULL,
  collects_tax ENUM('yes', 'no', 'later') NOT NULL,
  tax_reg_no VARCHAR(50) NULL,
  tax_date DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_tax_configuration PRIMARY KEY (signup_id),
  CONSTRAINT fk_tax_configuration_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE
);

-- taxes typed in during getting started (United States and Australia)
CREATE TABLE IF NOT EXISTS tax_rate (
  tax_rate_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  tax_name VARCHAR(150) NOT NULL,
  tax_percentage DECIMAL(6, 3) NOT NULL,
  tax_authority VARCHAR(200) NULL,
  CONSTRAINT pk_tax_rate PRIMARY KEY (tax_rate_id),
  CONSTRAINT fk_tax_rate_config FOREIGN KEY (signup_id) REFERENCES tax_configuration (signup_id) ON DELETE CASCADE
);

-- people who finished getting started before this step existed are not asked again
INSERT IGNORE INTO tax_configuration (signup_id, collects_tax)
  SELECT signup_id, 'later' FROM business WHERE timezone IS NOT NULL;
