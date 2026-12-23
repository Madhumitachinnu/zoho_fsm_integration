-- Module SQL: Workforce > Equipment

CREATE TABLE IF NOT EXISTS `equipment` (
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

-- Permission definitions for this module (FK check temporarily suspended for pre-seed imports)
SET @OLD_FK_CHECKS := @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

INSERT IGNORE INTO `permission_definitions` (`permission_id`, `org_id`, `module_key`, `module_label`, `section`, `section_order`, `module_order`, `action_key`, `action_label`, `action_order`, `scope`, `ui_type`, `is_view_locked`, `created_by`, `created_at`) VALUES
  (333, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'view', 'View', 1, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (334, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'view', 'View', 1, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (335, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'create', 'Create', 2, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (336, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'create', 'Create', 2, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (337, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'edit', 'Edit', 3, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (338, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'edit', 'Edit', 3, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (339, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'delete', 'Delete', 4, 'all', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (340, 1, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'delete', 'Delete', 4, 'own', 'scoped_actions', 0, 1, '2026-12-02 12:47:00'),
  (738, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'view', 'View', 1, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (739, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'view', 'View', 1, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (740, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'create', 'Create', 2, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (741, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'create', 'Create', 2, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (742, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'edit', 'Edit', 3, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (743, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'edit', 'Edit', 3, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (744, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'delete', 'Delete', 4, 'all', 'scoped_actions', 0, 2, '2026-12-02 12:47:00'),
  (745, 2, 'equipment', 'Equipment', 'Work Force Management', 4, 44, 'delete', 'Delete', 4, 'own', 'scoped_actions', 0, 2, '2026-12-02 12:47:00');

SET FOREIGN_KEY_CHECKS = @OLD_FK_CHECKS;
