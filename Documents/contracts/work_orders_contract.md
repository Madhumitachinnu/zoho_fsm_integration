# Work Orders Integration Contract (For Teammate Modules)

Teammate modules (**Requests**, **Estimates**, **Service Appointments**, **Invoices**) may reference the `work_orders` and `work_order_lines` tables or call the PHP helper API in `ERP/includes/work_order_api.php`.

## 1. Tables & Stable Columns
- **Table**: `work_orders`
  - **Primary Key**: `work_order_id` (`INT UNSIGNED AUTO_INCREMENT`)
  - **Tenant Key**: `org_id` (`INT UNSIGNED NOT NULL`)
  - **Record Number**: `work_order_no` (`VARCHAR(32)`, e.g. `WO-1`, unique per `org_id`)
  - **Core Columns**: `summary`, `type` (`Service`, `Inspection`, `Installation`, `Maintenance`, `Emergency`, `Scheduled Maintenance`, `Standard`), `priority` (`Low`, `Medium`, `Critical`, `High`), `status`, `billing_status` (`Not yet Invoiced`, `Non-Billable`, `Void`), `company_id`, `contact_id`, `asset_id`, `territory_id`, `service_address`, `billing_address`, `sub_total`, `tax_total`, `grand_total`, `source_request_id`, `source_estimate_id`, `owner_id`, `created_time`
  - **Allowed `status` Values**:
    `New`, `Scheduled Appointment`, `In Progress`, `Completed`, `Closed`, `Cannot Complete`, `Cancelled`, `Terminated`
- **Table**: `work_order_lines`
  - `line_id` (PK), `org_id`, `work_order_id` (FK -> `work_orders`), `line_type` (`Service` | `Parts`), `item_id`, `item_name`, `description`, `unit`, `qty`, `unit_price`, `line_total`

## 2. PHP Integration API (`ERP/includes/work_order_api.php`)
- `create_work_order_from(int $org_id, string $source_type, int $source_id, array $data): int`
  - `$source_type`: `'request'`, `'estimate'`, or `'maintenance'`
  - Copies contact, company, address, asset, summary, and line items; computes server-side pricing; stores `$source_id` in `source_request_id` or `source_estimate_id`; returns new `work_order_id`.
- `mark_work_order_status(int $org_id, int $work_order_id, string $status, string $reason = ''): bool`
  - Updates `work_orders.status` (and optional `termination_reason`) and logs a `work_order_timeline` entry.
