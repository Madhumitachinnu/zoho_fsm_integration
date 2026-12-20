USE zoho_fsm;

-- Work Order Management > Service Appointments (also used by Work Order Management > Dispatch Console).
-- Run order: signup.sql, business.sql, price_books.sql, contacts.sql, then this file. Safe to run more than once.
-- No seed data: enter work orders and appointments through the Service Appointments page.

-- Minimal work orders table. The full Work Orders module does not exist yet, so the Service Appointments
-- page has a small "New Work Order" form that fills this table.
CREATE TABLE IF NOT EXISTS work_orders (
  work_order_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  work_order_number VARCHAR(20) NULL,
  summary VARCHAR(255) NOT NULL,
  contact_id INT NOT NULL,
  service_address_id INT NULL,
  priority ENUM('Low', 'Medium', 'High') NULL,
  status ENUM('New', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'New',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  CONSTRAINT pk_work_orders PRIMARY KEY (work_order_id),
  CONSTRAINT fk_work_orders_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  CONSTRAINT fk_work_orders_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_work_orders_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  INDEX idx_work_orders_signup (signup_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_appointments (
  appointment_id INT AUTO_INCREMENT,
  signup_id INT NOT NULL,
  appointment_number VARCHAR(20) NULL,
  work_order_id INT NOT NULL,
  contact_id INT NOT NULL,
  service_address_id INT NULL,
  assigned_to INT NULL,                    -- the service resource (a signed-up user)
  status ENUM('Scheduled', 'Dispatched', 'In Progress', 'Completed', 'Cannot Complete', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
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
  CONSTRAINT fk_service_appointments_signup FOREIGN KEY (signup_id) REFERENCES signup (signup_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders (work_order_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_contact FOREIGN KEY (contact_id) REFERENCES contacts (contact_id) ON DELETE CASCADE,
  CONSTRAINT fk_service_appointments_address FOREIGN KEY (service_address_id) REFERENCES addresses (address_id) ON DELETE SET NULL,
  CONSTRAINT fk_service_appointments_resource FOREIGN KEY (assigned_to) REFERENCES signup (signup_id) ON DELETE SET NULL,
  INDEX idx_service_appointments_signup (signup_id),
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
