-- TEMPORARY STUB TABLE: drop when the Invoices module arrives.
-- Price Books, Services and Parts, Tax, Contacts, Assets, Requests, Estimates and Service Appointments are real modules now;
-- only Invoices does not exist yet, so Companies / Work Orders read this minimal table through ERP/includes/lookup_adapters.php.

USE `zoho_fsm`;

CREATE TABLE IF NOT EXISTS `stub_invoices` (
  `invoice_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `org_id` INT UNSIGNED NOT NULL,
  `work_order_id` INT UNSIGNED NULL,
  `company_id` INT UNSIGNED NULL,
  `invoice_no` VARCHAR(40) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Draft',
  `grand_total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`invoice_id`),
  KEY `idx_si_org` (`org_id`, `work_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
