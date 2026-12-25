-- Module SQL: Workforce > Trips

CREATE TABLE IF NOT EXISTS `trips` (
  `trip_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `trip_seq` INT UNSIGNED NOT NULL,
  `trip_no` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `appointment_id` INT UNSIGNED NULL,
  `status` ENUM('In Progress','Completed','Cancelled') NOT NULL DEFAULT 'Completed',
  `start_time` DATETIME NOT NULL,
  `end_time` DATETIME NULL,
  `start_lat` DECIMAL(10,7) NULL,
  `start_lng` DECIMAL(10,7) NULL,
  `end_lat` DECIMAL(10,7) NULL,
  `end_lng` DECIMAL(10,7) NULL,
  `distance_km` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `description` TEXT NULL,
  `created_by` INT UNSIGNED NULL,
  `created_time` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modified_by` INT UNSIGNED NULL,
  `modified_time` DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`trip_id`),
  UNIQUE KEY `uq_trips_org_id` (`org_id`, `trip_id`),
  UNIQUE KEY `uq_trips_org_no` (`org_id`, `trip_no`),
  KEY `idx_trips_org_user` (`org_id`, `user_id`, `start_time`),
  CONSTRAINT `fk_trips_org` FOREIGN KEY (`org_id`) REFERENCES `organizations` (`org_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_trips_user` FOREIGN KEY (`org_id`, `user_id`) REFERENCES `users` (`org_id`, `user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
