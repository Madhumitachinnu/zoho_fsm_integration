-- Optional demo dataset for Zoho FSM Multi-Org Replica (No extra Administrator; Org 1 + Org 2 demo data)
USE `zoho_fsm`;

-- Org 1 Demo Users (Aishwarya is the ONLY Administrator; employee_no 2..7)
INSERT IGNORE INTO `users` (`user_id`, `org_id`, `employee_no`, `employee_id`, `first_name`, `last_name`, `email`, `mobile`, `phone`, `city`, `state`, `country`, `language`, `profile_id`, `status`, `is_super_admin`, `is_org_admin`, `created_by`, `created_time`) VALUES
(5, 1, 2, 'EMP-102', 'Karthik', 'Rajan', 'karthik.rajan@fieldservice.example', '91-9840011202', '91-9840011202', 'Chennai', 'Tamil Nadu', 'India', 'English - United States', 2, 'Active', 0, NULL, 1, '2026-12-03 09:20:00'),
(6, 1, 3, 'EMP-103', 'Meena', 'Sundaram', 'meena.sundaram@fieldservice.example', '91-9840011203', '91-9840011203', 'Coimbatore', 'Tamil Nadu', 'India', 'English - United States', 3, 'Active', 0, NULL, 1, '2026-12-03 09:25:00'),
(7, 1, 4, 'EMP-104', 'Ravi', 'Kumar', 'ravi.kumar@fieldservice.example', '91-9840011204', '91-9840011204', 'Chennai', 'Tamil Nadu', 'India', 'English - United States', 4, 'Active', 0, NULL, 1, '2026-12-03 09:30:00'),
(8, 1, 5, 'EMP-105', 'Arun', 'Prakash', 'arun.prakash@fieldservice.example', '91-9840011205', '91-9840011205', 'Chennai', 'Tamil Nadu', 'India', 'English - United States', 4, 'Active', 0, NULL, 1, '2026-12-03 09:35:00'),
(9, 1, 6, 'EMP-106', 'Suresh', 'Babu', 'suresh.babu@fieldservice.example', '91-9840011206', '91-9840011206', 'Madurai', 'Tamil Nadu', 'India', 'English - United States', 4, 'Active', 0, NULL, 1, '2026-12-03 09:40:00'),
(10, 1, 7, 'EMP-107', 'Dinesh', 'Verma', 'dinesh.verma@fieldservice.example', '91-9840011207', '91-9840011207', 'Chennai', 'Tamil Nadu', 'India', 'English - United States', 5, 'Active', 0, NULL, 1, '2026-12-03 09:45:00');

UPDATE `organizations` SET `next_employee_no` = 8 WHERE `org_id` = 1;

-- Assign Org 1 Demo Users to Default Territory ("Field Service", territory_id=1)
INSERT IGNORE INTO `user_territories` (`org_id`, `user_id`, `territory_id`, `start_dt`, `end_dt`, `created_by`, `created_at`) VALUES
(1, 5, 1, '2026-12-03 09:20:00', NULL, 1, '2026-12-03 09:20:00'),
(1, 6, 1, '2026-12-03 09:25:00', NULL, 1, '2026-12-03 09:25:00'),
(1, 7, 1, '2026-12-03 09:30:00', NULL, 1, '2026-12-03 09:30:00'),
(1, 8, 1, '2026-12-03 09:35:00', NULL, 1, '2026-12-03 09:35:00'),
(1, 9, 1, '2026-12-03 09:40:00', NULL, 1, '2026-12-03 09:40:00'),
(1, 10, 1, '2026-12-03 09:45:00', NULL, 1, '2026-12-03 09:45:00');

-- Org 1 Demo Timeline Entries
INSERT IGNORE INTO `user_timeline` (`org_id`, `user_id`, `event_type`, `description`, `actor_id`, `actor_name`, `created_by`, `created_at`) VALUES
(1, 5, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:20:00'),
(1, 6, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:25:00'),
(1, 7, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:30:00'),
(1, 8, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:35:00'),
(1, 9, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:40:00'),
(1, 10, 'created', 'Service Resource created', 1, 'Aishwarya Saravanan', 1, '2026-12-03 09:45:00');

-- Demo Skills (Org 1)
INSERT IGNORE INTO `skills` (`skill_id`, `org_id`, `name`, `description`, `created_by`, `created_at`) VALUES
(1, 1, 'Split AC installation', 'Full split-unit air conditioner mounting, copper piping, vacuuming, and commissioning', 1, '2026-12-03 10:00:00'),
(2, 1, 'AC repair', 'Diagnostics, refrigerant charging, compressor & PCB troubleshooting for HVAC units', 1, '2026-12-03 10:05:00');

INSERT IGNORE INTO `user_skills` (`org_id`, `user_id`, `skill_id`, `rating`, `created_by`, `created_at`) VALUES
(1, 7, 1, 5, 1, '2026-12-03 10:10:00'),
(1, 7, 2, 4, 1, '2026-12-03 10:10:00'),
(1, 8, 1, 4, 1, '2026-12-03 10:12:00'),
(1, 9, 2, 5, 1, '2026-12-03 10:15:00');

-- Demo Crew ("Crew Alpha", Org 1)
INSERT IGNORE INTO `crews` (`crew_id`, `org_id`, `name`, `size`, `description`, `lead_user_id`, `is_active`, `created_by`, `created_at`) VALUES
(1, 1, 'Crew Alpha', 3, 'Primary HVAC installation and complex repair team', 7, 1, 1, '2026-12-03 10:30:00');

INSERT IGNORE INTO `crew_territories` (`org_id`, `crew_id`, `territory_id`, `start_dt`, `end_dt`, `created_by`, `created_at`) VALUES
(1, 1, 1, '2026-12-03 10:30:00', NULL, 1, '2026-12-03 10:30:00');

INSERT IGNORE INTO `crew_members` (`org_id`, `crew_id`, `user_id`, `start_dt`, `end_dt`, `is_lead`, `created_by`, `created_at`) VALUES
(1, 1, 7, '2026-12-03 10:30:00', NULL, 1, 1, '2026-12-03 10:30:00'),
(1, 1, 8, '2026-12-03 10:30:00', NULL, 0, 1, '2026-12-03 10:30:00');

INSERT IGNORE INTO `crew_skills` (`org_id`, `crew_id`, `skill_id`, `rating`, `created_by`, `created_at`) VALUES
(1, 1, 1, 5, 1, '2026-12-03 10:35:00'),
(1, 1, 2, 4, 1, '2026-12-03 10:35:00');

-- Demo Equipment (2 items per organization)
INSERT IGNORE INTO `equipment` (`equipment_id`, `org_id`, `name`, `description`, `status`, `type`, `serial_number`, `model_number`, `warranty_status`, `warranty_expiry_date`, `purchase_date`, `created_by`, `created_time`) VALUES
(1, 1, 'Bosch Rotary Hammer Drill', 'Heavy-duty SDS-Plus masonry drill for AC wall core mounting', 'Active', 'Power Tools', 'BSH-RH-2026-01', 'GBH 2-28 F', 'Active', '2028-06-15', '2026-06-15', 1, '2026-12-04 09:00:00'),
(2, 1, 'Service Van TN-01', 'Primary HVAC field service utility van', 'Active', 'Vehicle', 'VIN-TN01-88412', 'Tata Ace Gold', 'Active', '2027-11-30', '2025-11-30', 1, '2026-12-04 09:10:00'),
(3, 2, 'Fluke Digital Multimeter', 'True-RMS industrial clamp & multimeter kit', 'Active', 'Power Tools', 'FLK-87V-44910', 'Fluke 87V', 'Active', '2028-03-20', '2026-03-20', 2, '2026-12-04 10:00:00'),
(4, 2, 'Utility Van KA-02', 'Field dispatch service vehicle for Test Company', 'Under Maintenance', 'Vehicle', 'VIN-KA02-55190', 'Mahindra Bolero', 'Expired', '2026-01-10', '2024-01-10', 2, '2026-12-04 10:15:00');

-- Demo Attendance & Sessions (Org 1 and Org 2)
INSERT IGNORE INTO `attendance` (`attendance_id`, `org_id`, `user_id`, `attendance_code`, `attendance_date`, `first_check_in`, `last_check_out`, `is_checked_in`, `status`, `working_duration_sec`, `actual_duration_sec`, `created_by`, `created_at`) VALUES
(1, 1, 7, 'ATT-0001', '2026-12-16', '2026-12-16 09:00:00', '2026-12-16 17:30:00', 0, 'Present', 30600, 28800, 7, '2026-12-16 09:00:00'),
(2, 1, 8, 'ATT-0002', '2026-12-16', '2026-12-16 09:15:00', '2026-12-16 13:15:00', 0, 'Present', 14400, 14400, 8, '2026-12-16 09:15:00'),
(3, 2, 4, 'ATT-0003', '2026-12-16', '2026-12-16 08:45:00', '2026-12-16 17:00:00', 0, 'Present', 29700, 29700, 4, '2026-12-16 08:45:00');

INSERT IGNORE INTO `attendance_sessions` (`org_id`, `attendance_id`, `user_id`, `check_in_time`, `check_out_time`, `check_in_note`, `check_out_note`, `timezone`, `created_by`, `created_at`) VALUES
(1, 1, 7, '2026-12-16 09:00:00', '2026-12-16 13:00:00', 'Morning shift start', 'Lunch break', 'Asia/Kolkata', 7, '2026-12-16 09:00:00'),
(1, 1, 7, '2026-12-16 13:30:00', '2026-12-16 17:30:00', 'Afternoon shift', 'Completed field visits', 'Asia/Kolkata', 7, '2026-12-16 13:30:00'),
(1, 2, 8, '2026-12-16 09:15:00', '2026-12-16 13:15:00', 'On site with Crew Alpha', 'Half day checkout', 'Asia/Kolkata', 8, '2026-12-16 09:15:00'),
(2, 3, 4, '2026-12-16 08:45:00', '2026-12-16 17:00:00', 'Shift started', 'Shift ended', 'Asia/Kolkata', 4, '2026-12-16 08:45:00');

-- Demo Time Off Rows (Org 1 and Org 2)
INSERT IGNORE INTO `time_off` (`time_off_id`, `org_id`, `time_off_code`, `user_id`, `time_off_type`, `from_datetime`, `to_datetime`, `reason_id`, `comments`, `created_by`, `created_time`) VALUES
(1, 1, 'AB-1', 1, 'DateTime', '2026-12-03 01:00:00', '2026-12-04 00:00:00', 1, 'Planned leave', 1, '2026-12-02 13:17:00'),
(2, 1, 'AB-2', 9, 'Date', '2026-12-18 00:00:00', '2026-12-18 23:59:59', 2, 'Inventory audit support at warehouse', 1, '2026-12-10 11:00:00'),
(3, 2, 'AB-1', 4, 'DateTime', '2026-12-17 09:00:00', '2026-12-17 13:00:00', 3, 'Personal appointment', 2, '2026-12-12 10:00:00');
