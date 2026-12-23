-- Module SQL: Workforce > Time Off

CREATE TABLE IF NOT EXISTS `time_off_reasons` (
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

CREATE TABLE IF NOT EXISTS `time_off` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (272, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'view', 'View', 1, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (273, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'view', 'View', 1, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (274, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'create', 'Create', 2, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (275, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'create', 'Create', 2, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (276, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'edit', 'Edit', 3, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (277, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'edit', 'Edit', 3, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (278, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'delete', 'Delete', 4, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (279, 1, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'delete', 'Delete', 4, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (677, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'view', 'View', 1, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (678, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'view', 'View', 1, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (679, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'create', 'Create', 2, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (680, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'create', 'Create', 2, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (681, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'edit', 'Edit', 3, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (682, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'edit', 'Edit', 3, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (683, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'delete', 'Delete', 4, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (684, 2, 'time_off', 'Time Off', 'Work Force Management', 4, 36, 'delete', 'Delete', 4, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
