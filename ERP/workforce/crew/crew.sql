-- Module SQL: Workforce > Crew

CREATE TABLE IF NOT EXISTS `crews` (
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

CREATE TABLE IF NOT EXISTS `crew_members` (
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

CREATE TABLE IF NOT EXISTS `crew_territories` (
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

CREATE TABLE IF NOT EXISTS `crew_skills` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (280, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'view', 'View', 1, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (281, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'view', 'View', 1, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (282, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (283, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (284, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (285, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (286, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (287, 1, 'crew', 'Crew', 'Work Force Management', 4, 37, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (685, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'view', 'View', 1, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (686, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'view', 'View', 1, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (687, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (688, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (689, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (690, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (691, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (692, 2, 'crew', 'Crew', 'Work Force Management', 4, 37, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
