USE zoho_fsm;

-- Setup > General > Organization Details (company name, industry, country, state, currency and time zone stay in `business`)
CREATE TABLE IF NOT EXISTS org_settings (
  org_id INT UNSIGNED NOT NULL,
  website VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  mobile VARCHAR(30) NOT NULL DEFAULT '',
  fax VARCHAR(30) NOT NULL DEFAULT '',
  street VARCHAR(255) NOT NULL DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT '',
  zip VARCHAR(20) NOT NULL DEFAULT '',
  date_format VARCHAR(30) NOT NULL DEFAULT 'MMM dd, yyyy',
  time_format VARCHAR(10) NOT NULL DEFAULT '12 Hours',
  distance_unit VARCHAR(12) NOT NULL DEFAULT 'Kilometres',
  logo_name VARCHAR(255) NULL,
  logo_stored VARCHAR(64) NULL,
  logo_type VARCHAR(40) NULL,
  hours_type VARCHAR(10) NOT NULL DEFAULT '24x7',
  week_start VARCHAR(10) NOT NULL DEFAULT '',
  timing_mode VARCHAR(10) NOT NULL DEFAULT 'same',
  hours_json TEXT NULL,
  tz_profiles TEXT NULL,
  fiscal_type VARCHAR(10) NOT NULL DEFAULT 'standard',
  fiscal_month VARCHAR(10) NOT NULL DEFAULT 'January',
  fiscal_format VARCHAR(10) NOT NULL DEFAULT '4-4-5',
  fiscal_start_day TINYINT NOT NULL DEFAULT 1,
  fiscal_start_month VARCHAR(10) NOT NULL DEFAULT 'January',
  fiscal_display VARCHAR(10) NOT NULL DEFAULT 'start',
  fiscal_period_display VARCHAR(20) NOT NULL DEFAULT 'Number by Year',
  fiscal_surplus TINYINT NOT NULL DEFAULT 0,
  fiscal_set_by VARCHAR(100) NULL,
  fiscal_set_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_org_settings PRIMARY KEY (org_id),
  CONSTRAINT fk_org_settings_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
);

-- Setup > General > Currency
CREATE TABLE IF NOT EXISTS org_currencies (
  currency_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  code VARCHAR(3) NOT NULL,
  name VARCHAR(60) NOT NULL,
  exchange_rate DECIMAL(22,9) NOT NULL DEFAULT 1,
  thousand_sep VARCHAR(10) NOT NULL DEFAULT 'Comma',
  decimal_places TINYINT NOT NULL DEFAULT 2,
  decimal_sep VARCHAR(10) NOT NULL DEFAULT 'Period',
  is_base TINYINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_org_currencies PRIMARY KEY (currency_id),
  CONSTRAINT uq_org_currency UNIQUE (org_id, code),
  CONSTRAINT fk_org_currencies_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
);

-- Setup > General > Service Locations
CREATE TABLE IF NOT EXISTS service_locations (
  location_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  street1 VARCHAR(255) NOT NULL DEFAULT '',
  street2 VARCHAR(255) NOT NULL DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT '',
  state VARCHAR(100) NOT NULL DEFAULT '',
  zip VARCHAR(20) NOT NULL DEFAULT '',
  country VARCHAR(100) NOT NULL DEFAULT '',
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_service_locations PRIMARY KEY (location_id),
  CONSTRAINT fk_service_locations_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
);
