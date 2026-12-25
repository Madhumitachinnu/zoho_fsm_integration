USE zoho_fsm;

-- Customers > Contacts.
-- Run order: signup.sql, business.sql, services_and_parts.sql, price_books.sql, then this file.
-- Run the whole file once. The two ALTER TABLE statements at the end add constraints and cannot be repeated.
-- No seed data: enter contacts and addresses through the Contacts page.

CREATE TABLE IF NOT EXISTS contacts (
  contact_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  company_id INT UNSIGNED NULL,           -- the Company (customers/companies) this contact works for
  price_book_id INT NULL,
  service_address_id INT NULL,
  billing_address_id INT NULL,
  salutation ENUM('Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.') NULL,
  first_name VARCHAR(40) NULL,
  last_name VARCHAR(80) NOT NULL,
  full_name VARCHAR(140) AS (TRIM(CONCAT_WS(' ', salutation, first_name, last_name))) STORED,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  mobile VARCHAR(30) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_contacts PRIMARY KEY (contact_id),
  CONSTRAINT fk_contacts_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_contacts_company FOREIGN KEY (company_id) REFERENCES companies (company_id) ON DELETE SET NULL,
  CONSTRAINT fk_contacts_price_book FOREIGN KEY (price_book_id) REFERENCES price_books (price_book_id) ON DELETE SET NULL,
  INDEX idx_contacts_signup (org_id),
  INDEX idx_contacts_email (email),
  INDEX idx_contacts_last_name (last_name),
  INDEX idx_contacts_company (company_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS addresses (
  address_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  contact_id INT NOT NULL,
  address_name VARCHAR(100) NOT NULL,
  street_1 VARCHAR(150) NULL,
  street_2 VARCHAR(150) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  zip_code VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  territory VARCHAR(100) NULL,
  territory_id INT UNSIGNED NULL,       -- the org's territory (Workforce > Territories) this address belongs to
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_addresses PRIMARY KEY (address_id),
  CONSTRAINT fk_addresses_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_addresses_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_addresses_territory FOREIGN KEY (territory_id) REFERENCES territories (territory_id) ON DELETE SET NULL,
  INDEX idx_addresses_contact (contact_id)
) ENGINE=InnoDB;

-- contacts and addresses point at each other, so these two are added once addresses exists
ALTER TABLE contacts ADD CONSTRAINT fk_contacts_service_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL;
ALTER TABLE contacts ADD CONSTRAINT fk_contacts_billing_address FOREIGN KEY (billing_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Upgrade for the full Contacts module (email optional, address geo code, notes, attachments,
-- timeline, custom views and import history). Safe to run more than once.
-- ---------------------------------------------------------------------------

ALTER TABLE contacts MODIFY email VARCHAR(150) NULL;
ALTER TABLE addresses MODIFY address_name VARCHAR(100) NULL;

CREATE TABLE IF NOT EXISTS contact_notes (
  note_id INT AUTO_INCREMENT,
  contact_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_contact_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_contact_notes_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_attachments (
  attachment_id INT AUTO_INCREMENT,
  contact_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name CHAR(32) NOT NULL,
  size INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_contact_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_contact_attachments_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_contact_attachments_note FOREIGN KEY (note_id) REFERENCES contact_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_timeline (
  event_id INT AUTO_INCREMENT,
  contact_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_contact_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_contact_timeline_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_views (
  view_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  criteria TEXT NOT NULL,
  columns_json TEXT NOT NULL,
  CONSTRAINT pk_contact_views PRIMARY KEY (view_id),
  CONSTRAINT fk_contact_views_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_imports (
  import_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  module VARCHAR(50) NOT NULL DEFAULT 'Contacts',
  status ENUM('Scheduled', 'Completed', 'Failed') NOT NULL DEFAULT 'Scheduled',
  total INT NOT NULL DEFAULT 0,
  added INT NOT NULL DEFAULT 0,
  updated INT NOT NULL DEFAULT 0,
  skipped INT NOT NULL DEFAULT 0,
  imported_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_contact_imports PRIMARY KEY (import_id),
  CONSTRAINT fk_contact_imports_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;
