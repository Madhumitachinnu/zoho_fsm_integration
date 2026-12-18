USE zoho_fsm;

-- Customers > Contacts.
-- Run order: signup.sql, business.sql, services_and_parts.sql, price_books.sql, then this file.
-- Run the whole file once. The two ALTER TABLE statements at the end add constraints and cannot be repeated.
-- No seed data: enter contacts and addresses through the Contacts page.

CREATE TABLE IF NOT EXISTS contacts (
  contact_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  company_id INT NULL,                    -- plain column for now: Companies does not exist yet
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
  CONSTRAINT fk_contacts_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  CONSTRAINT fk_contacts_price_book FOREIGN KEY (price_book_id) REFERENCES price_books (price_book_id) ON DELETE SET NULL,
  INDEX idx_contacts_signup (signup_id),
  INDEX idx_contacts_email (email),
  INDEX idx_contacts_last_name (last_name),
  INDEX idx_contacts_company (company_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS addresses (
  address_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  contact_id INT NOT NULL,
  address_name VARCHAR(100) NOT NULL,
  street_1 VARCHAR(150) NULL,
  street_2 VARCHAR(150) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  zip_code VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_addresses PRIMARY KEY (address_id),
  CONSTRAINT fk_addresses_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  CONSTRAINT fk_addresses_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  INDEX idx_addresses_contact (contact_id)
) ENGINE=InnoDB;

-- contacts and addresses point at each other, so these two are added once addresses exists
ALTER TABLE contacts ADD CONSTRAINT fk_contacts_service_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL;
ALTER TABLE contacts ADD CONSTRAINT fk_contacts_billing_address FOREIGN KEY (billing_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL;
