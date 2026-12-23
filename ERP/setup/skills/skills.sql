-- Module SQL: Setup > Workforce > Skills

CREATE TABLE IF NOT EXISTS `skills` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (296, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'view', 'View', 1, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (297, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'view', 'View', 1, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (298, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (299, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (300, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (301, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (302, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (303, 1, 'skills', 'Skills', 'Work Force Management', 4, 39, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (701, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'view', 'View', 1, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (702, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'view', 'View', 1, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (703, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (704, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (705, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (706, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (707, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (708, 2, 'skills', 'Skills', 'Work Force Management', 4, 39, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
