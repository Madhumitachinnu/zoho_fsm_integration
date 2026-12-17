-- Schema for Zoho FSM Multi-Org Replica (InnoDB, utf8mb4, composite tenant foreign keys)

CREATE DATABASE IF NOT EXISTS `zoho_fsm`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `zoho_fsm`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `time_off`;
DROP TABLE IF EXISTS `time_off_reasons`;
DROP TABLE IF EXISTS `attendance_sessions`;
DROP TABLE IF EXISTS `attendance`;
DROP TABLE IF EXISTS `equipment`;
DROP TABLE IF EXISTS `pii_fields`;
DROP TABLE IF EXISTS `field_permissions`;
DROP TABLE IF EXISTS `crew_skills`;
DROP TABLE IF EXISTS `crew_territories`;
DROP TABLE IF EXISTS `crew_members`;
DROP TABLE IF EXISTS `crews`;
DROP TABLE IF EXISTS `user_skills`;
DROP TABLE IF EXISTS `skills`;
DROP TABLE IF EXISTS `user_territories`;
DROP TABLE IF EXISTS `territories`;
DROP TABLE IF EXISTS `user_timeline`;
DROP TABLE IF EXISTS `user_notes`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `profile_permissions`;
DROP TABLE IF EXISTS `permission_definitions`;
DROP TABLE IF EXISTS `profiles`;
DROP TABLE IF EXISTS `organizations`;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `organizations` (
  `org_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `next_employee_no` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`org_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `profiles` (
  `profile_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NULL,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `territory_based` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_at` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`profile_id`),
  UNIQUE KEY `uq_profiles_org_profile` (`org_id`, `profile_id`),
  UNIQUE KEY `uq_profiles_org_name` (`org_id`, `name`),
  CONSTRAINT `fk_profiles_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `permission_definitions` (
  `permission_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `module_key` VARCHAR(64) NOT NULL,
  `module_label` VARCHAR(100) NOT NULL,
  `section` VARCHAR(80) NOT NULL,
  `section_order` INT NOT NULL DEFAULT 1,
  `module_order` INT NOT NULL DEFAULT 1,
  `action_key` VARCHAR(64) NOT NULL,
  `action_label` VARCHAR(100) NOT NULL,
  `action_order` INT NOT NULL DEFAULT 1,
  `scope` ENUM('all','own','none') NOT NULL DEFAULT 'none',
  `ui_type` ENUM('scoped_actions','toggle','scope_only','multi_scope','flat_actions') NOT NULL DEFAULT 'scoped_actions',
  `is_view_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`permission_id`),
  UNIQUE KEY `uq_perm_org_id` (`org_id`, `permission_id`),
  UNIQUE KEY `uq_perm_def` (`org_id`, `module_key`, `action_key`, `scope`),
  KEY `idx_perm_section` (`section_order`, `module_order`, `action_order`),
  CONSTRAINT `fk_perm_def_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `profile_permissions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `profile_id` INT UNSIGNED NOT NULL,
  `permission_id` INT UNSIGNED NOT NULL,
  `allowed` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_profile_perm` (`profile_id`, `permission_id`),
  KEY `idx_pp_org` (`org_id`),
  CONSTRAINT `fk_pp_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_profile` FOREIGN KEY (`org_id`, `profile_id`) REFERENCES `profiles` (`org_id`, `profile_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_perm` FOREIGN KEY (`org_id`, `permission_id`) REFERENCES `permission_definitions` (`org_id`, `permission_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `user_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `employee_no` INT UNSIGNED NOT NULL,
  `employee_id` VARCHAR(64) NULL,
  `first_name` VARCHAR(100) NULL,
  `last_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `mobile` VARCHAR(40) NULL,
  `phone` VARCHAR(40) NULL,
  `street` VARCHAR(200) NULL,
  `city` VARCHAR(100) NULL,
  `state` VARCHAR(100) NULL,
  `country` VARCHAR(100) NULL,
  `zip` VARCHAR(30) NULL,
  `language` VARCHAR(80) NOT NULL DEFAULT 'English - United States',
  `enable_rtl` TINYINT(1) NOT NULL DEFAULT 0,
  `profile_id` INT UNSIGNED NOT NULL,
  `status` ENUM('Active','Unconfirmed','Inactive','Deleted') NOT NULL DEFAULT 'Unconfirmed',
  `is_super_admin` TINYINT(1) NOT NULL DEFAULT 0,
  `is_org_admin` TINYINT NULL DEFAULT NULL,
  `invite_token` VARCHAR(128) NULL,
  `invite_sent_at` DATETIME NULL,
  `invite_expires_at` DATETIME NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_org_user` (`org_id`, `user_id`),
  UNIQUE KEY `uq_users_org_emp_no` (`org_id`, `employee_no`),
  UNIQUE KEY `uq_users_org_emp_id` (`org_id`, `employee_id`),
  UNIQUE KEY `uq_users_org_email` (`org_id`, `email`),
  UNIQUE KEY `uq_users_org_admin` (`org_id`, `is_org_admin`),
  KEY `idx_users_org_status` (`org_id`, `status`),
  KEY `idx_users_invite_token` (`invite_token`),
  CONSTRAINT `fk_users_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_users_profile` FOREIGN KEY (`org_id`, `profile_id`) REFERENCES `profiles` (`org_id`, `profile_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_notes` (
  `note_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NULL,
  `content` TEXT NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`note_id`),
  KEY `idx_un_user` (`org_id`, `user_id`),
  CONSTRAINT `fk_un_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_un_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_timeline` (
  `timeline_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `actor_id` INT UNSIGNED NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`timeline_id`),
  KEY `idx_ut_user_time` (`org_id`, `user_id`, `created_at`),
  CONSTRAINT `fk_ut_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ut_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `territories` (
  `territory_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `street` VARCHAR(200) NULL,
  `city` VARCHAR(100) NULL,
  `state` VARCHAR(100) NULL,
  `zip` VARCHAR(30) NULL,
  `country` VARCHAR(100) NULL,
  `auto_assign_cities` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_at` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`territory_id`),
  UNIQUE KEY `uq_territories_org_terr` (`org_id`, `territory_id`),
  UNIQUE KEY `uq_territories_org_name` (`org_id`, `name`),
  KEY `idx_territories_org` (`org_id`, `is_active`),
  CONSTRAINT `fk_territories_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_territories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `territory_id` INT UNSIGNED NOT NULL,
  `start_dt` DATETIME NOT NULL,
  `end_dt` DATETIME NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_uterr_user` (`org_id`, `user_id`),
  KEY `idx_uterr_territory` (`org_id`, `territory_id`),
  CONSTRAINT `fk_uterr_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_uterr_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_uterr_terr` FOREIGN KEY (`org_id`, `territory_id`) REFERENCES `territories` (`org_id`, `territory_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `skills` (
  `skill_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`skill_id`),
  UNIQUE KEY `uq_skills_org_skill` (`org_id`, `skill_id`),
  UNIQUE KEY `uq_skills_org_name` (`org_id`, `name`),
  CONSTRAINT `fk_skills_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_skills` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `skill_id` INT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `description` TEXT NULL,
  `certificate_id` VARCHAR(100) NULL,
  `issuing_authority` VARCHAR(150) NULL,
  `issue_date` DATE NULL,
  `expiry_date` DATE NULL,
  `renewal_status` VARCHAR(50) NOT NULL DEFAULT 'Not Required',
  `certificate_type` VARCHAR(50) NOT NULL DEFAULT 'Optional',
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_skill` (`org_id`, `user_id`, `skill_id`),
  CONSTRAINT `fk_uskill_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_uskill_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_uskill_skill` FOREIGN KEY (`org_id`, `skill_id`) REFERENCES `skills` (`org_id`, `skill_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `crews` (
  `crew_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `size` INT UNSIGNED NULL,
  `description` TEXT NULL,
  `lead_user_id` INT UNSIGNED NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_at` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`crew_id`),
  UNIQUE KEY `uq_crews_org_crew` (`org_id`, `crew_id`),
  UNIQUE KEY `uq_crews_org_name` (`org_id`, `name`),
  KEY `idx_crews_org_active` (`org_id`, `is_active`),
  CONSTRAINT `fk_crews_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_crews_lead` FOREIGN KEY (`org_id`, `lead_user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `crew_members` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `crew_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `start_dt` DATETIME NOT NULL,
  `end_dt` DATETIME NULL,
  `is_lead` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cm_crew` (`org_id`, `crew_id`),
  KEY `idx_cm_user` (`org_id`, `user_id`),
  CONSTRAINT `fk_cm_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cm_crew` FOREIGN KEY (`org_id`, `crew_id`) REFERENCES `crews` (`org_id`, `crew_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cm_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `crew_territories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `crew_id` INT UNSIGNED NOT NULL,
  `territory_id` INT UNSIGNED NOT NULL,
  `start_dt` DATETIME NOT NULL,
  `end_dt` DATETIME NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ct_crew` (`org_id`, `crew_id`),
  KEY `idx_ct_terr` (`org_id`, `territory_id`),
  CONSTRAINT `fk_ct_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ct_crew` FOREIGN KEY (`org_id`, `crew_id`) REFERENCES `crews` (`org_id`, `crew_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ct_terr` FOREIGN KEY (`org_id`, `territory_id`) REFERENCES `territories` (`org_id`, `territory_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `crew_skills` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `crew_id` INT UNSIGNED NOT NULL,
  `skill_id` INT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_crew_skill` (`org_id`, `crew_id`, `skill_id`),
  CONSTRAINT `fk_cskill_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cskill_crew` FOREIGN KEY (`org_id`, `crew_id`) REFERENCES `crews` (`org_id`, `crew_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cskill_skill` FOREIGN KEY (`org_id`, `skill_id`) REFERENCES `skills` (`org_id`, `skill_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `field_permissions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `profile_id` INT UNSIGNED NOT NULL,
  `module` VARCHAR(64) NOT NULL,
  `sub_tab` VARCHAR(64) NOT NULL DEFAULT 'general',
  `field` VARCHAR(64) NOT NULL,
  `field_label` VARCHAR(100) NOT NULL,
  `is_pii` TINYINT(1) NOT NULL DEFAULT 0,
  `is_required` TINYINT(1) NOT NULL DEFAULT 0,
  `access` ENUM('read_write','read_only','dont_show') NOT NULL DEFAULT 'read_write',
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_field_perm` (`org_id`, `profile_id`, `module`, `sub_tab`, `field`),
  CONSTRAINT `fk_fp_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fp_profile` FOREIGN KEY (`org_id`, `profile_id`) REFERENCES `profiles` (`org_id`, `profile_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `pii_fields` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `module` VARCHAR(64) NOT NULL,
  `label` VARCHAR(100) NOT NULL,
  `data_type` VARCHAR(50) NOT NULL,
  `api_name` VARCHAR(100) NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pii_field` (`org_id`, `module`, `api_name`),
  CONSTRAINT `fk_pii_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Workforce > Equipment
CREATE TABLE `equipment` (
  `equipment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `status` ENUM('Active','Inactive','Out of Service','Under Maintenance') NOT NULL DEFAULT 'Active',
  `type` VARCHAR(80) NULL DEFAULT 'Power Tools',
  `serial_number` VARCHAR(120) NULL,
  `model_number` VARCHAR(120) NULL,
  `warranty_status` VARCHAR(50) NULL DEFAULT 'Active',
  `warranty_expiry_date` DATE NULL,
  `purchase_date` DATE NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`equipment_id`),
  UNIQUE KEY `uq_equipment_org_id` (`org_id`, `equipment_id`),
  KEY `idx_equipment_org_status` (`org_id`, `status`),
  CONSTRAINT `fk_equipment_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Workforce > Attendance
CREATE TABLE `attendance` (
  `attendance_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `attendance_code` VARCHAR(32) NOT NULL,
  `attendance_date` DATE NOT NULL,
  `first_check_in` DATETIME NULL,
  `last_check_out` DATETIME NULL,
  `is_checked_in` TINYINT(1) NOT NULL DEFAULT 0,
  `status` VARCHAR(50) NOT NULL DEFAULT 'Present',
  `working_duration_sec` INT UNSIGNED NOT NULL DEFAULT 0,
  `actual_duration_sec` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`attendance_id`),
  UNIQUE KEY `uq_attendance_org_id` (`org_id`, `attendance_id`),
  UNIQUE KEY `uq_attendance_user_date` (`org_id`, `user_id`, `attendance_date`),
  KEY `idx_attendance_org_date` (`org_id`, `attendance_date`),
  CONSTRAINT `fk_attendance_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attendance_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `attendance_sessions` (
  `session_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `attendance_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `check_in_time` DATETIME NOT NULL,
  `check_out_time` DATETIME NULL,
  `check_in_note` TEXT NULL,
  `check_out_note` TEXT NULL,
  `timezone` VARCHAR(80) NULL,
  `check_in_lat` VARCHAR(40) NULL,
  `check_in_lng` VARCHAR(40) NULL,
  `check_out_lat` VARCHAR(40) NULL,
  `check_out_lng` VARCHAR(40) NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`),
  KEY `idx_as_att` (`org_id`, `attendance_id`),
  KEY `idx_as_user` (`org_id`, `user_id`),
  CONSTRAINT `fk_as_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_as_att` FOREIGN KEY (`org_id`, `attendance_id`) REFERENCES `attendance` (`org_id`, `attendance_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_as_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Workforce > Time Off
CREATE TABLE `time_off_reasons` (
  `reason_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`reason_id`),
  UNIQUE KEY `uq_tor_org_id` (`org_id`, `reason_id`),
  UNIQUE KEY `uq_tor_org_name` (`org_id`, `name`),
  CONSTRAINT `fk_tor_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `time_off` (
  `time_off_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `time_off_code` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `time_off_type` ENUM('DateTime','Date') NOT NULL DEFAULT 'DateTime',
  `from_datetime` DATETIME NOT NULL,
  `to_datetime` DATETIME NOT NULL,
  `reason_id` INT UNSIGNED NOT NULL,
  `comments` TEXT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`time_off_id`),
  UNIQUE KEY `uq_to_org_id` (`org_id`, `time_off_id`),
  KEY `idx_to_org_dates` (`org_id`, `from_datetime`, `to_datetime`),
  KEY `idx_to_user_dates` (`org_id`, `user_id`, `from_datetime`, `to_datetime`),
  CONSTRAINT `fk_to_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_to_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_to_reason` FOREIGN KEY (`org_id`, `reason_id`) REFERENCES `time_off_reasons` (`org_id`, `reason_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
