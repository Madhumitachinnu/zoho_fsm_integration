-- Module SQL: Workforce > Attendance

CREATE TABLE IF NOT EXISTS `attendance` (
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

CREATE TABLE IF NOT EXISTS `attendance_sessions` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (323, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'view', 'View', 1, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (324, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'view', 'View', 1, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (325, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'create', 'Create', 2, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (326, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'create', 'Create', 2, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (327, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'edit', 'Edit', 3, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (328, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'edit', 'Edit', 3, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (329, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'delete', 'Delete', 4, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (330, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'delete', 'Delete', 4, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (331, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'checkin_checkout', 'checkin/checkout', 5, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (332, 1, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'checkin_checkout', 'checkin/checkout', 5, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (728, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'view', 'View', 1, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (729, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'view', 'View', 1, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (730, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'create', 'Create', 2, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (731, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'create', 'Create', 2, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (732, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'edit', 'Edit', 3, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (733, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'edit', 'Edit', 3, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (734, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'delete', 'Delete', 4, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (735, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'delete', 'Delete', 4, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (736, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'checkin_checkout', 'checkin/checkout', 5, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (737, 2, 'attendance_logs', 'Attendance Logs', 'Work Force Management', 4, 43, 'checkin_checkout', 'checkin/checkout', 5, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
