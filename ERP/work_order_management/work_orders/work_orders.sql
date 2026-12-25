-- Module SQL: Work Order Management > Work Orders

CREATE TABLE IF NOT EXISTS `work_orders` (
  `work_order_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `wo_seq` INT UNSIGNED NOT NULL,
  `work_order_no` VARCHAR(32) NOT NULL,
  `summary` VARCHAR(500) NOT NULL,
  `type` ENUM('Service','Inspection','Installation','Maintenance','Emergency','Scheduled Maintenance','Standard') NOT NULL DEFAULT 'Service',
  `priority` ENUM('Low','Medium','Critical','High') NULL DEFAULT NULL,
  `status` ENUM('New','Scheduled Appointment','In Progress','Completed','Closed','Cannot Complete','Cancelled','Terminated') NOT NULL DEFAULT 'New',
  `termination_reason` VARCHAR(500) NULL,
  `billing_status` ENUM('Not yet Invoiced','Non-Billable','Void') NOT NULL DEFAULT 'Not yet Invoiced',
  `due_date` DATE NULL,
  `company_id` INT UNSIGNED NULL,
  `contact_id` INT UNSIGNED NULL,
  `email` VARCHAR(190) NULL,
  `phone` VARCHAR(40) NULL,
  `mobile` VARCHAR(40) NULL,
  `asset_id` INT UNSIGNED NULL,
  `service_address` TEXT NULL,
  `billing_address` TEXT NULL,
  `service_address_id` INT NULL,
  `billing_address_id` INT NULL,
  `territory_id` INT UNSIGNED NULL,
  `preferred_date_1` DATE NULL,
  `preferred_date_2` DATE NULL,
  `preferred_time` VARCHAR(40) NULL,
  `preference_note` TEXT NULL,
  `description` TEXT NULL,
  `price_book_id` INT UNSIGNED NULL,
  `tax_rate_id` INT UNSIGNED NULL,
  `discount_type` ENUM('percent','flat') NOT NULL DEFAULT 'percent',
  `discount_value` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `adjustment` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `sub_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `tax_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `grand_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `source_request_id` INT UNSIGNED NULL,
  `source_estimate_id` INT UNSIGNED NULL,
  `owner_id` INT UNSIGNED NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`work_order_id`),
  UNIQUE KEY `uq_wo_org_id` (`org_id`, `work_order_id`),
  UNIQUE KEY `uq_wo_org_no` (`org_id`, `work_order_no`),
  KEY `idx_wo_org_status` (`org_id`, `status`),
  KEY `idx_wo_org_company` (`org_id`, `company_id`),
  CONSTRAINT `fk_wo_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wo_owner` FOREIGN KEY (`org_id`, `owner_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_order_lines` (
  `line_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `line_type` ENUM('Service','Parts') NOT NULL DEFAULT 'Service',
  `item_id` INT UNSIGNED NULL,
  `item_name` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'Unit',
  `qty` DECIMAL(10,2) NOT NULL DEFAULT 1.00,
  `unit_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `line_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`line_id`),
  KEY `idx_wol_wo` (`org_id`, `work_order_id`),
  CONSTRAINT `fk_wol_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wol_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_order_skills` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `skill_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wos_unique` (`org_id`, `work_order_id`, `skill_id`),
  CONSTRAINT `fk_wos_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wos_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wos_skill` FOREIGN KEY (`org_id`, `skill_id`) REFERENCES `skills` (`org_id`, `skill_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_order_tasks` (
  `task_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  PRIMARY KEY (`task_id`),
  KEY `idx_wot_wo` (`org_id`, `work_order_id`),
  CONSTRAINT `fk_wot_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wot_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_order_notes` (
  `note_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NULL,
  `content` TEXT NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`note_id`),
  KEY `idx_won_wo` (`org_id`, `work_order_id`),
  CONSTRAINT `fk_won_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_won_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_order_timeline` (
  `timeline_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `actor_id` INT UNSIGNED NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`timeline_id`),
  KEY `idx_wotl_wo` (`org_id`, `work_order_id`, `created_at`),
  CONSTRAINT `fk_wotl_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wotl_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
