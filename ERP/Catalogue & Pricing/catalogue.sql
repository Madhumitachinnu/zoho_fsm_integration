USE zoho_fsm;

-- Catalog & Pricing: services, parts and price books. Every row belongs to one signed up user.

CREATE TABLE IF NOT EXISTS catalog_items (
  item_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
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
  CONSTRAINT fk_catalog_items_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE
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
  signup_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  CONSTRAINT pk_catalog_job_sheets PRIMARY KEY (job_sheet_id),
  CONSTRAINT uq_catalog_job_sheets UNIQUE (signup_id, name),
  CONSTRAINT fk_catalog_job_sheets_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE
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
  signup_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  criteria TEXT NOT NULL,
  columns_json TEXT NOT NULL,
  CONSTRAINT pk_catalog_views PRIMARY KEY (view_id),
  CONSTRAINT fk_catalog_views_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS price_books (
  price_book_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  type ENUM('All Items', 'Individual Items') NOT NULL,
  percent_type ENUM('Markup', 'Markdown') NOT NULL DEFAULT 'Markup',
  percentage DECIMAL(7,2) NOT NULL DEFAULT 0,
  round_off VARCHAR(30) NOT NULL DEFAULT 'No Rounding',
  decimal_places TINYINT NOT NULL DEFAULT 1,
  pricing_scheme ENUM('Unit Pricing', 'Volume Pricing') NOT NULL DEFAULT 'Unit Pricing',
  include_discount TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_price_books PRIMARY KEY (price_book_id),
  CONSTRAINT fk_price_books_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS price_book_items (
  row_id INT AUTO_INCREMENT,
  price_book_id INT NOT NULL,
  item_id INT NOT NULL,
  start_qty DECIMAL(15,2) NULL,
  end_qty DECIMAL(15,2) NULL,
  custom_rate DECIMAL(15,2) NOT NULL DEFAULT 0,
  discount DECIMAL(5,2) NOT NULL DEFAULT 0,
  CONSTRAINT pk_price_book_items PRIMARY KEY (row_id),
  CONSTRAINT fk_price_book_items_book FOREIGN KEY (price_book_id) REFERENCES price_books (price_book_id) ON DELETE CASCADE,
  CONSTRAINT fk_price_book_items_item FOREIGN KEY (item_id) REFERENCES catalog_items (item_id) ON DELETE CASCADE
) ENGINE=InnoDB;
