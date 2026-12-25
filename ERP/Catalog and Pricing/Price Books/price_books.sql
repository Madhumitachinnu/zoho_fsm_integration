USE zoho_fsm;

-- Price Books. Run services_and_parts.sql first: price_book_items references catalog_items.

CREATE TABLE IF NOT EXISTS price_books (
  price_book_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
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
  CONSTRAINT fk_price_books_signup FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE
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
