USE zoho_fsm;

-- Work Order Management > Requests.
-- Run order: signup.sql, business.sql, services_and_parts.sql, price_books.sql, contacts.sql, assets.sql, service_appointments.sql, then this file.
-- Safe to run more than once: it only creates the tables when they are missing.
-- No seed data: enter requests through the Requests page.

CREATE TABLE IF NOT EXISTS requests (
  request_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  request_number VARCHAR(20) NULL,
  summary TEXT NOT NULL,
  priority ENUM('Low', 'Medium', 'High', 'Critical') NULL,
  due_date DATE NULL,
  status ENUM('Draft', 'New', 'Estimate Created', 'Estimate Rejected', 'Work In Progress', 'Completed', 'Closed', 'Cannot Complete', 'Cancelled', 'Terminated') NOT NULL DEFAULT 'New',
  contact_id INT NOT NULL,
  company_id INT UNSIGNED NULL,           -- the Company (customers/companies) of the contact
  asset_id INT NULL,
  email VARCHAR(150) NULL,
  phone VARCHAR(30) NULL,
  mobile VARCHAR(30) NULL,
  service_address_id INT NULL,
  billing_address_id INT NULL,
  preferred_date_1 DATE NULL,
  preferred_date_2 DATE NULL,
  preferred_time ENUM('Any time', 'Morning', 'Afternoon', 'Evening') NULL,
  preference_note TEXT NULL,
  work_order_id INT UNSIGNED NULL,                 -- the work order this request was converted to
  owner_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_requests PRIMARY KEY (request_id),
  CONSTRAINT fk_requests_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_owner FOREIGN KEY (owner_id) REFERENCES users (user_id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_asset FOREIGN KEY (asset_id) REFERENCES assets (asset_id) ON DELETE SET NULL,
  CONSTRAINT fk_requests_service_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  CONSTRAINT fk_requests_billing_address FOREIGN KEY (billing_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  CONSTRAINT fk_requests_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders (work_order_id) ON DELETE SET NULL,
  INDEX idx_requests_signup (org_id),
  INDEX idx_requests_contact (contact_id)
) ENGINE=InnoDB;

-- the Notes tab
CREATE TABLE IF NOT EXISTS request_notes (
  note_id INT AUTO_INCREMENT,
  request_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_request_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_request_notes_request FOREIGN KEY (request_id) REFERENCES requests (request_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- the Attachments tab (a file may belong to a note); the files themselves are saved in ERP/Settings/Attachments
CREATE TABLE IF NOT EXISTS request_attachments (
  attachment_id INT AUTO_INCREMENT,
  request_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(64) NOT NULL,
  size INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_request_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_request_attachments_request FOREIGN KEY (request_id) REFERENCES requests (request_id) ON DELETE CASCADE,
  CONSTRAINT fk_request_attachments_note FOREIGN KEY (note_id) REFERENCES request_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- the Timeline tab: one row per thing that happened
CREATE TABLE IF NOT EXISTS request_timeline (
  event_id INT AUTO_INCREMENT,
  request_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail TEXT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_request_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_request_timeline_request FOREIGN KEY (request_id) REFERENCES requests (request_id) ON DELETE CASCADE,
  INDEX idx_request_timeline_request (request_id)
) ENGINE=InnoDB;
