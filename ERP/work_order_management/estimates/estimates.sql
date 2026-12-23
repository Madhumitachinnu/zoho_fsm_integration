USE zoho_fsm;

-- Work Order Management > Estimates.
-- Run order: signup.sql, business.sql, services_and_parts.sql, price_books.sql, contacts.sql, assets.sql, service_appointments.sql, requests.sql, then this file.
-- Safe to run more than once: it only creates the tables when they are missing.
-- No seed data: enter estimates through the Estimates page.

CREATE TABLE IF NOT EXISTS estimates (
  estimate_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  estimate_number VARCHAR(20) NULL,
  summary TEXT NOT NULL,
  expiry_date DATE NULL,
  status ENUM('New', 'Waiting For Approval', 'Approved', 'Converted to Work Order', 'Rejected', 'Expired', 'Cancelled') NOT NULL DEFAULT 'New',
  status_changed_at DATETIME NULL,
  contact_id INT NOT NULL,
  company_id INT UNSIGNED NULL,           -- the Company (customers/companies) of the contact
  asset_id INT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  mobile VARCHAR(30) NULL,
  service_address_id INT NOT NULL,
  billing_address_id INT NULL,
  price_book_id INT NULL,
  request_id INT NULL,                    -- the request this estimate was made from
  work_order_id INT UNSIGNED NULL,                 -- the work order it was converted to
  discount DECIMAL(15,2) NOT NULL DEFAULT 0,
  discount_type ENUM('Percent', 'Currency') NOT NULL DEFAULT 'Percent',
  adjustment DECIMAL(15,2) NOT NULL DEFAULT 0,
  sub_total DECIMAL(15,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(15,2) NOT NULL DEFAULT 0,
  terms TEXT NULL,
  retainer_invoice TINYINT(1) NOT NULL DEFAULT 0,
  owner_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_estimates PRIMARY KEY (estimate_id),
  CONSTRAINT fk_estimates_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_estimates_owner FOREIGN KEY (owner_id) REFERENCES users (user_id) ON DELETE CASCADE,
  CONSTRAINT fk_estimates_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_estimates_asset FOREIGN KEY (asset_id) REFERENCES assets (asset_id) ON DELETE SET NULL,
  CONSTRAINT fk_estimates_service_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id),
  CONSTRAINT fk_estimates_billing_address FOREIGN KEY (billing_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  CONSTRAINT fk_estimates_price_book FOREIGN KEY (price_book_id) REFERENCES price_books (price_book_id) ON DELETE SET NULL,
  CONSTRAINT fk_estimates_request FOREIGN KEY (request_id) REFERENCES requests (request_id) ON DELETE SET NULL,
  CONSTRAINT fk_estimates_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders (work_order_id) ON DELETE SET NULL,
  INDEX idx_estimates_signup (org_id),
  INDEX idx_estimates_contact (contact_id)
) ENGINE=InnoDB;

-- the Services and Parts lines (optional lines are the "Add Optional Line Item" ones)
CREATE TABLE IF NOT EXISTS estimate_line_items (
  line_id INT AUTO_INCREMENT,
  estimate_id INT NOT NULL,
  kind ENUM('Service', 'Part') NOT NULL,
  is_optional TINYINT(1) NOT NULL DEFAULT 0,
  item_id INT NULL,
  item_name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  quantity DECIMAL(15,2) NOT NULL DEFAULT 1,
  unit VARCHAR(30) NULL,
  quantity_type ENUM('Manual', 'Auto') NOT NULL DEFAULT 'Manual',
  list_price DECIMAL(15,2) NOT NULL DEFAULT 0,
  amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT pk_estimate_line_items PRIMARY KEY (line_id),
  CONSTRAINT fk_estimate_line_items_estimate FOREIGN KEY (estimate_id) REFERENCES estimates (estimate_id) ON DELETE CASCADE,
  CONSTRAINT fk_estimate_line_items_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- the Notes tab
CREATE TABLE IF NOT EXISTS estimate_notes (
  note_id INT AUTO_INCREMENT,
  estimate_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_estimate_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_estimate_notes_estimate FOREIGN KEY (estimate_id) REFERENCES estimates (estimate_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- the Attachments tab (a file may belong to a note); the files themselves are saved in ERP/Settings/Attachments
CREATE TABLE IF NOT EXISTS estimate_attachments (
  attachment_id INT AUTO_INCREMENT,
  estimate_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(64) NOT NULL,
  size INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_estimate_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_estimate_attachments_estimate FOREIGN KEY (estimate_id) REFERENCES estimates (estimate_id) ON DELETE CASCADE,
  CONSTRAINT fk_estimate_attachments_note FOREIGN KEY (note_id) REFERENCES estimate_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- the Timeline tab: one row per thing that happened
CREATE TABLE IF NOT EXISTS estimate_timeline (
  event_id INT AUTO_INCREMENT,
  estimate_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail TEXT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_estimate_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_estimate_timeline_estimate FOREIGN KEY (estimate_id) REFERENCES estimates (estimate_id) ON DELETE CASCADE,
  INDEX idx_estimate_timeline_estimate (estimate_id)
) ENGINE=InnoDB;

-- the "Percentage to be collected" box that shows when the retainer invoice box is ticked
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS retainer_percentage DECIMAL(5,2) NULL AFTER retainer_invoice;
