-- Module SQL: Work Order Management > Service Reports

CREATE TABLE IF NOT EXISTS `service_reports` (
  `report_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `report_seq` INT UNSIGNED NOT NULL,
  `report_no` VARCHAR(32) NOT NULL,
  `work_order_id` INT UNSIGNED NOT NULL,
  `appointment_id` INT UNSIGNED NULL,
  `problem_statement` TEXT NULL,
  `service_summary` TEXT NULL,
  `end_time` DATETIME NULL,
  `rating` TINYINT UNSIGNED NULL,
  `customer_feedback` TEXT NULL,
  `technician_signature` LONGTEXT NULL,
  `customer_signature` LONGTEXT NULL,
  `status` ENUM('Draft','Final','Sent') NOT NULL DEFAULT 'Draft',
  `sent_at` DATETIME NULL,
  `owner_id` INT UNSIGNED NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`report_id`),
  UNIQUE KEY `uq_sr_org_id` (`org_id`, `report_id`),
  UNIQUE KEY `uq_sr_org_no` (`org_id`, `report_no`),
  KEY `idx_sr_wo` (`org_id`, `work_order_id`),
  CONSTRAINT `fk_sr_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sr_wo` FOREIGN KEY (`org_id`, `work_order_id`) REFERENCES `work_orders` (`org_id`, `work_order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sr_owner` FOREIGN KEY (`org_id`, `owner_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_report_timeline` (
  `timeline_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `report_id` INT UNSIGNED NOT NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `actor_id` INT UNSIGNED NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`timeline_id`),
  KEY `idx_srt_rep` (`org_id`, `report_id`),
  CONSTRAINT `fk_srt_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_srt_rep` FOREIGN KEY (`org_id`, `report_id`) REFERENCES `service_reports` (`org_id`, `report_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
