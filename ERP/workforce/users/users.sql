-- Module SQL: Workforce > Users

CREATE TABLE IF NOT EXISTS `users` (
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

CREATE TABLE IF NOT EXISTS `user_notes` (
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

CREATE TABLE IF NOT EXISTS `user_timeline` (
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

CREATE TABLE IF NOT EXISTS `user_territories` (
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

CREATE TABLE IF NOT EXISTS `user_skills` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (304, 1, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'add_user', 'Add User', 1, 'none', 'flat_actions', 0, 1, '2026-12-02 12:47:00'),
  (305, 1, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'remove_user', 'Remove User', 2, 'none', 'flat_actions', 0, 1, '2026-12-02 12:47:00'),
  (306, 1, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'change_profile', 'Change Profile', 3, 'none', 'flat_actions', 0, 1, '2026-12-02 12:47:00'),
  (307, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'view', 'View', 1, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (308, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'view', 'View', 1, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (309, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'edit', 'Edit', 2, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (310, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'edit', 'Edit', 2, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (311, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_territory', 'Manage Territory', 3, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (312, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_territory', 'Manage Territory', 3, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (313, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_skills', 'Manage Skills', 4, 'all', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (314, 1, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_skills', 'Manage Skills', 4, 'own', 'multi_scope', 0, 1, '2026-12-02 12:47:00'),
  (315, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'view', 'View', 1, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (316, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'view', 'View', 1, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (317, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'create', 'Create', 2, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (318, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'create', 'Create', 2, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (319, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'edit', 'Edit', 3, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (320, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'edit', 'Edit', 3, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (321, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'delete', 'Delete', 4, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (322, 1, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'delete', 'Delete', 4, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (709, 2, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'add_user', 'Add User', 1, 'none', 'flat_actions', 0, 2, '2026-12-02 12:47:00'),
  (710, 2, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'remove_user', 'Remove User', 2, 'none', 'flat_actions', 0, 2, '2026-12-02 12:47:00'),
  (711, 2, 'user_management', 'User Management', 'Work Force Management', 4, 40, 'change_profile', 'Change Profile', 3, 'none', 'flat_actions', 0, 2, '2026-12-02 12:47:00'),
  (712, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'view', 'View', 1, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (713, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'view', 'View', 1, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (714, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'edit', 'Edit', 2, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (715, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'edit', 'Edit', 2, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (716, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_territory', 'Manage Territory', 3, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (717, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_territory', 'Manage Territory', 3, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (718, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_skills', 'Manage Skills', 4, 'all', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (719, 2, 'users', 'Users', 'Work Force Management', 4, 41, 'manage_skills', 'Manage Skills', 4, 'own', 'multi_scope', 0, 2, '2026-12-02 12:47:00'),
  (720, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'view', 'View', 1, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (721, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'view', 'View', 1, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (722, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'create', 'Create', 2, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (723, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'create', 'Create', 2, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (724, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'edit', 'Edit', 3, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (725, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'edit', 'Edit', 3, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (726, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'delete', 'Delete', 4, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (727, 2, 'user_location', 'User Location', 'Work Force Management', 4, 42, 'delete', 'Delete', 4, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;

-- Display names of workforce users, used by the Requests / Estimates / Service Appointments / Dispatch Console pages
-- (owners, resources, timeline authors).
CREATE OR REPLACE VIEW `user_names` AS
  SELECT `user_id`, `org_id`, TRIM(CONCAT(COALESCE(`first_name`, ''), ' ', COALESCE(`last_name`, ''))) AS `full_name`, `email`, `status`
  FROM `users`;
