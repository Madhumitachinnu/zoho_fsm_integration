-- TEMPORARY STUB TABLES: drop when the real teammate modules arrive.
-- Provides minimal read-only dependency data for Companies, Work Orders, Trips, Service Reports, and Scheduled Maintenances.

USE `zoho_fsm`;

CREATE TABLE IF NOT EXISTS `stub_price_books` (
  `price_book_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `percent_type` ENUM('Markup','Markdown') NOT NULL DEFAULT 'Markup',
  `percentage` DECIMAL(7,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`price_book_id`),
  KEY `idx_spb_org` (`org_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_catalog_items` (
  `item_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `type` ENUM('Service','Parts') NOT NULL DEFAULT 'Service',
  `name` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'Unit',
  `unit_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `sku` VARCHAR(80) NULL,
  PRIMARY KEY (`item_id`),
  KEY `idx_sci_org` (`org_id`, `type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_price_book_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `price_book_id` INT UNSIGNED NOT NULL,
  `item_id` INT UNSIGNED NOT NULL,
  `custom_rate` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  KEY `idx_spbi_pb` (`org_id`, `price_book_id`, `item_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_tax_rates` (
  `tax_rate_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `tax_name` VARCHAR(120) NOT NULL,
  `tax_percentage` DECIMAL(6,3) NOT NULL DEFAULT 0.000,
  PRIMARY KEY (`tax_rate_id`),
  KEY `idx_str_org` (`org_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_contacts` (
  `contact_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(190) NULL,
  `phone` VARCHAR(40) NULL,
  `mobile` VARCHAR(40) NULL,
  PRIMARY KEY (`contact_id`),
  KEY `idx_sc_org` (`org_id`, `company_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_assets` (
  `asset_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NULL,
  `contact_id` INT UNSIGNED NULL,
  `name` VARCHAR(180) NOT NULL,
  `asset_number` VARCHAR(80) NULL,
  PRIMARY KEY (`asset_id`),
  KEY `idx_sa_org` (`org_id`, `company_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_requests` (
  `request_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NULL,
  `contact_id` INT UNSIGNED NULL,
  `request_no` VARCHAR(40) NOT NULL,
  `summary` VARCHAR(255) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'New',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`request_id`),
  KEY `idx_sr_org` (`org_id`, `company_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_estimates` (
  `estimate_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NULL,
  `contact_id` INT UNSIGNED NULL,
  `estimate_no` VARCHAR(40) NOT NULL,
  `summary` VARCHAR(255) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Draft',
  `grand_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`estimate_id`),
  KEY `idx_se_org` (`org_id`, `company_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_service_appointments` (
  `appointment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NULL,
  `company_id` INT UNSIGNED NULL,
  `contact_id` INT UNSIGNED NULL,
  `assigned_to` INT UNSIGNED NULL,
  `appointment_no` VARCHAR(40) NOT NULL,
  `summary` VARCHAR(255) NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Scheduled',
  `scheduled_start` DATETIME NULL,
  `scheduled_end` DATETIME NULL,
  PRIMARY KEY (`appointment_id`),
  KEY `idx_ssa_org` (`org_id`, `work_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stub_invoices` (
  `invoice_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NULL,
  `company_id` INT UNSIGNED NULL,
  `invoice_no` VARCHAR(40) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Draft',
  `grand_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`invoice_id`),
  KEY `idx_si_org` (`org_id`, `work_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
