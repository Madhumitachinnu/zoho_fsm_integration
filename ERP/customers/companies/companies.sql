-- Module SQL: Customers > Companies

CREATE TABLE IF NOT EXISTS `companies` (
  `company_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_no` INT UNSIGNED NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `phone` VARCHAR(40) NULL,
  `mobile` VARCHAR(40) NULL,
  `email` VARCHAR(190) NULL,
  `website` VARCHAR(255) NULL,
  `company_type` VARCHAR(60) NULL,
  `price_book_id` INT UNSIGNED NULL,
  `owner_id` INT UNSIGNED NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`company_id`),
  UNIQUE KEY `uq_companies_org_id` (`org_id`, `company_id`),
  UNIQUE KEY `uq_companies_org_no` (`org_id`, `company_no`),
  KEY `idx_companies_org_name` (`org_id`, `name`),
  CONSTRAINT `fk_companies_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_companies_owner` FOREIGN KEY (`org_id`, `owner_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_addresses` (
  `address_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NOT NULL,
  `address_type` ENUM('Service','Billing') NOT NULL DEFAULT 'Service',
  `address_name` VARCHAR(120) NULL,
  `street_1` VARCHAR(200) NULL,
  `street_2` VARCHAR(200) NULL,
  `city` VARCHAR(100) NULL,
  `state` VARCHAR(100) NULL,
  `zip_code` VARCHAR(30) NULL,
  `country` VARCHAR(100) NULL,
  `territory_id` INT UNSIGNED NULL,
  `is_primary` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`address_id`),
  KEY `idx_ca_company` (`org_id`, `company_id`, `address_type`),
  CONSTRAINT `fk_ca_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ca_company` FOREIGN KEY (`org_id`, `company_id`) REFERENCES `companies` (`org_id`, `company_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_notes` (
  `note_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NULL,
  `content` TEXT NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`note_id`),
  KEY `idx_cn_company` (`org_id`, `company_id`),
  CONSTRAINT `fk_cn_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cn_company` FOREIGN KEY (`org_id`, `company_id`) REFERENCES `companies` (`org_id`, `company_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_timeline` (
  `timeline_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `company_id` INT UNSIGNED NOT NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `actor_id` INT UNSIGNED NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`timeline_id`),
  KEY `idx_ct_company_time` (`org_id`, `company_id`, `created_at`),
  CONSTRAINT `fk_ct_company_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ct_company_ref` FOREIGN KEY (`org_id`, `company_id`) REFERENCES `companies` (`org_id`, `company_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
