USE zoho_fsm;

-- Work Order Management > Service Appointments (also used by Work Plan > Dispatch Console).
-- Run after work_orders.sql (work_orders / work_order_lines are owned by the Work Orders module) and contacts.sql.
-- Tenant column is org_id; assigned_to is a workforce user (users.user_id).
-- No seed data: enter appointments through the Service Appointments page.

CREATE TABLE IF NOT EXISTS service_appointments (
  appointment_id INT AUTO_INCREMENT,
  org_id INT UNSIGNED NOT NULL,
  appointment_number VARCHAR(20) NULL,
  work_order_id INT UNSIGNED NOT NULL,
  contact_id INT NOT NULL,
  company_id INT UNSIGNED NULL,
  service_address_id INT NULL,
  assigned_to INT UNSIGNED NULL,           -- the service resource (a workforce user)
  status ENUM('Scheduled', 'Dispatched', 'In Progress', 'Completed', 'Cannot Complete', 'Cancelled', 'Terminated') NOT NULL DEFAULT 'Scheduled',
  summary VARCHAR(255) NULL,
  type VARCHAR(40) NULL,
  asset_id INT NULL,
  schedule_type ENUM('Time-bound', 'All Day') NOT NULL DEFAULT 'Time-bound',
  duration_min INT NOT NULL DEFAULT 0,
  scheduled_start DATETIME NULL,
  scheduled_end DATETIME NULL,
  earliest_start DATETIME NULL,
  due_date DATETIME NULL,
  actual_start DATETIME NULL,
  actual_end DATETIME NULL,
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_service_appointments PRIMARY KEY (appointment_id),
  CONSTRAINT fk_service_appointments_org FOREIGN KEY (org_id) REFERENCES organizations (org_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders (work_order_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  CONSTRAINT fk_service_appointments_resource FOREIGN KEY (assigned_to) REFERENCES users (user_id) ON DELETE SET NULL,
  INDEX idx_service_appointments_org (org_id),
  INDEX idx_service_appointments_start (scheduled_start)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_appointment_timeline (
  event_id INT AUTO_INCREMENT,
  appointment_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_service_appointment_timeline PRIMARY KEY (event_id),
  CONSTRAINT fk_service_appointment_timeline_appointment FOREIGN KEY (appointment_id) REFERENCES service_appointments (appointment_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- the service lines of the work order an appointment covers (work_order_lines, line_type = 'Service')
CREATE TABLE IF NOT EXISTS service_appointment_services (
  appointment_id INT NOT NULL,
  line_id INT UNSIGNED NOT NULL,
  CONSTRAINT pk_sa_services PRIMARY KEY (appointment_id, line_id),
  CONSTRAINT fk_sas_appointment FOREIGN KEY (appointment_id) REFERENCES service_appointments (appointment_id) ON DELETE CASCADE,
  CONSTRAINT fk_sas_line FOREIGN KEY (line_id) REFERENCES work_order_lines (line_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_appointment_notes (
  note_id INT AUTO_INCREMENT,
  appointment_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_sa_notes PRIMARY KEY (note_id),
  CONSTRAINT fk_san_appointment FOREIGN KEY (appointment_id) REFERENCES service_appointments (appointment_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_appointment_attachments (
  attachment_id INT AUTO_INCREMENT,
  appointment_id INT NOT NULL,
  note_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(64) NOT NULL,
  size INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_sa_attachments PRIMARY KEY (attachment_id),
  CONSTRAINT fk_saa_appointment FOREIGN KEY (appointment_id) REFERENCES service_appointments (appointment_id) ON DELETE CASCADE,
  CONSTRAINT fk_saa_note FOREIGN KEY (note_id) REFERENCES service_appointment_notes (note_id) ON DELETE CASCADE
) ENGINE=InnoDB;
