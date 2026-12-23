USE zoho_fsm;

-- Services and Parts. Every row belongs to one signed up user.

CREATE TABLE IF NOT EXISTS catalog_items (
  item_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  type ENUM('Service', 'Goods') NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  unit VARCHAR(50) NOT NULL DEFAULT '',
  qty_mode VARCHAR(50) NOT NULL DEFAULT '',
  unit_price DECIMAL(15,2) NOT NULL DEFAULT 0,
  sku VARCHAR(100) NOT NULL DEFAULT '',
  duration_min INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_catalog_items PRIMARY KEY (item_id),
  CONSTRAINT fk_catalog_items_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_service_tasks (
  task_id INT AUTO_INCREMENT,
  item_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  duration_min INT NOT NULL DEFAULT 0,
  CONSTRAINT pk_catalog_service_tasks PRIMARY KEY (task_id),
  CONSTRAINT fk_catalog_service_tasks_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_job_sheets (
  job_sheet_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  CONSTRAINT pk_catalog_job_sheets PRIMARY KEY (job_sheet_id),
  CONSTRAINT uq_catalog_job_sheets UNIQUE (org_id, name),
  CONSTRAINT fk_catalog_job_sheets_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_item_job_sheets (
  item_id INT NOT NULL,
  job_sheet_id INT NOT NULL,
  CONSTRAINT pk_catalog_item_job_sheets PRIMARY KEY (item_id, job_sheet_id),
  CONSTRAINT fk_catalog_ijs_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE,
  CONSTRAINT fk_catalog_ijs_sheet FOREIGN KEY (job_sheet_id) REFERENCES catalog_job_sheets (job_sheet_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_notes (
  note_id INT AUTO_INCREMENT,
  item_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_catalog_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_catalog_notes_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_attachments (
  attachment_id INT AUTO_INCREMENT,
  item_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name CHAR(32) NOT NULL,
  size INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_catalog_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_catalog_attachments_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE,
  CONSTRAINT fk_catalog_attachments_note FOREIGN KEY (note_id) REFERENCES catalog_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_timeline (
  event_id INT AUTO_INCREMENT,
  item_id INT NOT NULL,
  message VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_catalog_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_catalog_timeline_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS catalog_views (
  view_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  criteria TEXT NOT NULL,
  columns_json TEXT NOT NULL,
  CONSTRAINT pk_catalog_views PRIMARY KEY (view_id),
  CONSTRAINT fk_catalog_views_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
) ENGINE=InnoDB;

