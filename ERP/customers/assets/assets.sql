USE zoho_fsm;

-- Customers > Assets: things a customer owns that the business services (an AC unit, a generator ...).
-- Run order: signup.sql, business.sql, services_and_parts.sql, price_books.sql, contacts.sql, then this file.
-- Safe to run again: it only creates the tables when they are missing.
-- No seed data: enter assets through the Assets page.

CREATE TABLE IF NOT EXISTS assets (
  asset_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  asset_number VARCHAR(255) NULL,
  item_id INT NULL,                       -- Service And Part, mandatory on the form; NULL only if that item is deleted later
  parent_asset_id INT NULL,
  giai VARCHAR(255) NULL,                 -- Global Individual Asset Identifier
  ordered_date DATE NULL,
  installation_date DATE NULL,
  purchased_date DATE NULL,
  warranty_expiration DATE NULL,
  company_id INT UNSIGNED NULL,           -- the Company (customers/companies) that owns the asset
  contact_id INT NOT NULL,
  address_id INT NULL,                    -- one of the contact's addresses
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_assets PRIMARY KEY (asset_id),
  CONSTRAINT fk_assets_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_assets_company FOREIGN KEY (company_id) REFERENCES companies (company_id) ON DELETE SET NULL,
  CONSTRAINT fk_assets_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE SET NULL,
  CONSTRAINT fk_assets_parent FOREIGN KEY (parent_asset_id) REFERENCES assets (asset_id) ON DELETE SET NULL,
  CONSTRAINT fk_assets_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_assets_address FOREIGN KEY (address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  INDEX idx_assets_signup (org_id),
  INDEX idx_assets_contact (contact_id),
  INDEX idx_assets_parent (parent_asset_id),
  INDEX idx_assets_name (name)
) ENGINE=InnoDB;

-- the Notes tab and the Timeline tab of an asset
CREATE TABLE IF NOT EXISTS asset_notes (
  note_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  asset_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_asset_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_asset_notes_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_asset_notes_asset FOREIGN KEY (asset_id) REFERENCES assets (asset_id) ON DELETE CASCADE,
  INDEX idx_asset_notes_asset (asset_id)
) ENGINE=InnoDB;

-- one row per thing that happened; detail holds extra text shown under the event (e.g. a note's text)
CREATE TABLE IF NOT EXISTS asset_timeline (
  event_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  asset_id INT NOT NULL,
  message VARCHAR(1000) NOT NULL,
  detail TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_asset_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_asset_timeline_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_asset_timeline_asset FOREIGN KEY (asset_id) REFERENCES assets (asset_id) ON DELETE CASCADE,
  INDEX idx_asset_timeline_asset (asset_id)
) ENGINE=InnoDB;

-- the Attachments tab (note_id is set when the file came with a note)
CREATE TABLE IF NOT EXISTS asset_attachments (
  attachment_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  asset_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name CHAR(32) NOT NULL,
  size INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_asset_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_asset_attachments_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_asset_attachments_asset FOREIGN KEY (asset_id) REFERENCES assets (asset_id) ON DELETE CASCADE,
  CONSTRAINT fk_asset_attachments_note FOREIGN KEY (note_id) REFERENCES asset_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- custom views of the asset list
CREATE TABLE IF NOT EXISTS asset_views (
  view_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  criteria TEXT NOT NULL,
  columns_json TEXT NOT NULL,
  CONSTRAINT pk_asset_views PRIMARY KEY (view_id),
  CONSTRAINT fk_asset_views_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- databases made before 22 Dec 2026: Zoho allows 255 characters in Asset Number and GIAI (safe to run again)
ALTER TABLE assets MODIFY asset_number VARCHAR(255) NULL, MODIFY giai VARCHAR(255) NULL;
