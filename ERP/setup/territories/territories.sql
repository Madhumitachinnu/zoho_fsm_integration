-- Module SQL: Setup > Workforce > Territories

CREATE TABLE IF NOT EXISTS `territories` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (288, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'view', 'View', 1, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (289, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'view', 'View', 1, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (290, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (291, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (292, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (293, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (294, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (295, 1, 'territories', 'Territories', 'Work Force Management', 4, 38, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 1, '2026-12-02 12:47:00'),
  (693, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'view', 'View', 1, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (694, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'view', 'View', 1, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (695, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'create', 'Create', 2, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (696, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'create', 'Create', 2, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (697, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'edit', 'Edit', 3, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (698, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'edit', 'Edit', 3, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (699, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'delete', 'Delete', 4, 'all', 'scoped_actions', 1, 2, '2026-12-02 12:47:00'),
  (700, 2, 'territories', 'Territories', 'Work Force Management', 4, 38, 'delete', 'Delete', 4, 'own', 'scoped_actions', 1, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
