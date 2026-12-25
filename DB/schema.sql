-- Core shared schema for Zoho FSM Multi-Org Replica (InnoDB, utf8mb4)

CREATE DATABASE IF NOT EXISTS `zoho_fsm`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `zoho_fsm`;

CREATE TABLE IF NOT EXISTS `organizations` (
  `org_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `next_employee_no` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`org_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
