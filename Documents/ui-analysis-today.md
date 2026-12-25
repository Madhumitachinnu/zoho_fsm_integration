# Zoho FSM Live UI Analysis (Trial Org `60101286518`)

Captured from live Zoho FSM (`https://fsm.zoho.in/fsm/60101286518`, `Premium Trial`, active). Minimal `ZZ-Sample` records were created to inspect populated lists, filters, detail pages, tabs, and dialogs without sending any emails/notifications.

---

## 1. Setup > Security Control > Field Level Permissions (`#/settings/Field_Level_Permissions`)
- **Heading**: `Field Permissions`
- **Description**: `"For a custom profile, manage access control to specific data fields by setting field-level permissions. By carefully managing these permissions, you can ensure that your data is accessible to only the intended users."`
- **Controls**:
  - **Module dropdown**: `Contacts`, `Companies`, `Requests`, `Estimates`, `Work Orders`, `Service Appointments`, `Services And Parts`, `Assets`
  - **Profile dropdown**: `Administrator`, `Dispatcher`, `Call Center Agent`, `Field Agent`, `Limited Field Agent` (plus custom profiles)
  - **Search** input, **Save** button (disabled for built-in profiles and until a change is made on custom profiles)
- **Built-in profiles**: Locked / read-only (`Save` disabled, radios disabled).
- **Columns**: `Fields`, `Read And Write`, `Read Only`, `Don't Show`
- **Companies Sub-tabs**: `Companies`, `Addresses`
  - `Companies > Companies`: `Mobile`, `Company Type`, `Price Book`, `Service Address`, `Billing Address`, then `PII Fields` group row: `Company Name *` (mandatory — `Don't Show` disabled), `Website`, `Email`, `Phone`
  - `Companies > Addresses`: `Territory`, then `PII Fields` group row: `Address Name`, `Street 1`, `Street 2`, `City`, `State`, `Zip Code`, `Country`
- **Work Orders**: `Summary *`, `Priority`, `Type`, `Due Date`, `Company`, `Contact *`, `Email`, `Phone`, `Mobile`, `Asset`, `Service Address`, `Billing Address`, `Preferred Date 1`, `Preferred Date 2`, `Preferred Time`, `Preference Note`, `Description`

## 2. Setup > Security Control > Profiles (`#/settings/profiles`)
- **Built-in Profiles**: `Administrator`, `Dispatcher`, `Call Center Agent`, `Field Agent`, `Limited Field Agent`
- **Built-in Lock**: Opening any built-in profile shows banner `"This is a system-defined profile and you will not be able to modify its permissions. You can clone this profile or create a new one to customize permissions."` with all checkboxes/toggles disabled and `Save` disabled.
- **Observed Module Permissions**:
  - `Companies`: `All Records` / `Own Records` (`View`, `Create`, `Edit`, `Delete`, `Change Owner`); Field Agent has `All Records` (`View, Create, Edit`); Limited Field Agent has `View, Create` only.
  - `Work Orders`: `All Records` / `Own Records` (`View`, `Create`, `Edit`, `Delete`, `Edit Line Items`, `Complete`, `Close`, `Cancel`, `Terminate`, `Non-Billable`, `Void`, `Change Owner`). Field Agent sees/edits `Own Records` + `Edit Line Items`; Limited Field Agent sees `Own Records` without `Edit Line Items`.
  - `Trips`: `All Trips linked with Service Appointment` / `Own Trips linked with Service Appointment` (`View`, `Create`, `Edit`, `Delete`). Field Agent & Limited Field Agent: Own (`View, Create, Edit`); Admin & Dispatcher: All (`View, Create, Edit, Delete`).
  - `Service Reports` (under Admin Permissions): `All Service Reports linked with Service Appointment` / `Own Service Reports linked with Service Appointment` (`View`, `Create`, `Edit`, `Delete`, `Send`, `Mark as Sent`). All roles including Limited Field Agent can create/send for own appointments; Admin & Dispatcher can edit/delete all; Call Center Agent views/creates all without edit.
  - `Scheduled Maintenances`: `All Records` (`View`, `Create`, `Edit`, `Delete`). Admin & Dispatcher only.

## 3. Customers > Companies (`#/tab/Accounts`)
- **Empty State**: Heading `Companies`, description, `Create Company`, `Import Data` (disabled `"Not in scope yet"` in replica).
- **List View**:
  - Views dropdown: `All Companies`
  - Header controls: `Create`, Filter toggle, Import/Export icon (disabled `"Not in scope yet"`)
  - Filter panel (`Filter Companies`): `Company Name`, `Email`, `Phone`, `Mobile`, `Website`, `Switch to Advanced Filter`
  - Columns: Checkbox, `Company Name`, `Mobile`, `Phone`, `Website`, `Company Owner`, `Company Type`, `Created Time`
  - Bulk action bar: `X Records Selected`, `Clear Selection`, `Delete` (disabled `"Not in scope yet"` if mass delete out of scope or enabled per permissions)
  - Pagination: `Total records : N`, `10 Records per page`
- **Create / Edit Form**:
  - **Company Details**: `Company Name *` (red left border), `Website`, `Email`, `Phone`, `Mobile`, `Company Type` (`-None-`, `Analyst`, `Competitor`, `Customer`, `Distributor`, `Integrator`, `Investor`, `Other`, `Partner`), `Price Book` (via `lookup_price_books` adapter), `Company Owner` (active org users; Change Owner restricted to Admin & Dispatcher).
  - **Address**: Multiple `Service Addresses` (add/edit/delete) + one `Billing Address` (`Address Name`, `Street 1`, `Street 2`, `City`, `State`, `Zip Code`, `Country`, `Territory`).
- **Detail Page**:
  - Header: `Edit`, `...` (`Change Owner`, `Delete`, `Merge Company` disabled `"Not in scope yet"`).
  - Left panel: `Details`, `Address`, `Owner`, `Created By`, `Modified By`.
  - Tabs: `Timeline`, `Insights` (static/summary), `Contacts`, `Addresses`, `Notes`, `Attachments`, `Related List` (`Requests`, `Estimates`, `Work Orders`, `Service Appointments`, `Assets`, `Scheduled Maintenances`, `Tasks`, `Reminders`), `Billing` (`Invoices`).

## 4. Work Order Management > Work Orders (`#/tab/Work_Orders`)
- **Empty State**: Heading `Work Orders`, description, `Create Work Order`.
- **List View**:
  - Views dropdown: `All Work Orders`
  - Filter panel (`Filter Work Orders`): `Work Order Name`, `Status` (`New`, `Scheduled Appointment`, `In Progress`, `Completed`, `Closed`, `Cannot Complete`, `Cancelled`), `Email`, `Contact`, `Company`, `Asset`, `Switch to Advanced Filter`
  - Columns: Checkbox, `Work Order Name` (`WO-1` / `WO1`), `Summary`, `Status`, `Billing Status`, `Priority`, `Grand Total`, `Territory`, `Contact`, `Company`, `Asset`, `Work Order Owner`, `Created Time`
  - Pagination: `10 Records per page`
- **Create / Edit Form**:
  - **Work Order Summary**: `Summary *` (multiline, red left border), `Priority` (`-None-`, `Low`, `Medium`, `Critical`, `High`), `Type *` (`-None-`, `Service`, `Inspection`, `Installation`, `Maintenance`, `Emergency`, `Scheduled Maintenance`, `Standard`, default `Service`), `Due Date`
  - **Contact Details**: `Company`, `Contact *` (via `lookup_contacts`), `Email`, `Phone`, `Mobile`
  - **Asset**: `Asset` (via `lookup_assets`)
  - **Address**: `Service Address`, `Billing Address`
  - **Territory & Preference**: `Territory`, `Preferred Date 1`, `Preferred Date 2`, `Preferred Time`, `Preference Note`, `Description`
  - **Line Items & Totals**: `Services` (`Price Book` override via `lookup_price_books`, `New Line` via `lookup_services_parts`), `Parts` (`New Line`), `Sub Total`, `Discount` (`%` / flat), `Tax` (via `lookup_tax_rates`), `Adjustment`, `Grand Total`, `Service Tasks`, `Skills`.
- **Detail Page**:
  - Header badges: `work_order_no`, `Summary`, `Status`, `Type`, `Billing Status` (`Not yet Invoiced`, `Non-Billable`, `Void`), `Owner`.
  - Header actions: `Cancel`, dropdown (`Terminate` with reason, `Download`, `Print`, `Non Billable`, `Void`), `Edit`, dropdown (`Change Owner`, `Clone`, `Delete`), plus status transitions (`In Progress`, `Completed`, `Closed`).
  - Tabs: `Timeline`, `Services and parts`, `Service appointments` (`lookup_appointments`; `Manage Appointment` disabled `"Not in scope yet"`), `Service Reports` (real table from Part E), `Notes`, `Attachments`, `Invoices` (`Not in scope yet` / adapter).

## 5. Workforce > Trips (`#/tab/Trips`)
- **Empty State**: Heading `Trips`, description, `Create Trip` button.
- **Create Trip Modal (`Trip Information`)**:
  - `Service Appointment` (via `lookup_appointments`, nullable), `Service Resource` (active users), `Start Time`, `Start Coordinates` (`Start Latitude`, `Start Longitude`), `End Time`, `End Coordinates` (`End Latitude`, `End Longitude`), `Distance Travelled` (`KM`), `Description`.
- **ASSUMPTION (Populated List & Detail)**: Because `AP-1`'s `Service Resource` custom `lyte-dropdown` could not be selected via accessibility tree in the live trial, a populated Trip could not be saved in Zoho. List columns (`Trip Name`, `Service Resource`, `Service Appointment`, `Status`, `Start Time`, `End Time`, `Distance`, `Created Time`), filters (`Service Resource`, `Date Range`, `Status`), and detail view (`Trip Information`, `Timeline`) follow the standard Zoho FSM list/detail layout and are marked `ASSUMPTION`.

## 6. Work Order Management > Service Reports (`#/tab/Service_Reports`)
- **Empty State**: Heading `Service Reports`, description, `Create Service Report`.
- **Create Wizard**:
  1. `Choose Service Appointment` (`Select` -> `Proceed`)
  2. `Model Preview` (`Template`: `Standard`, live printable preview) -> `Next`
  3. `Technician Feedback` (`Problem Statement`, `Service Summary`, `Technician Signature` canvas + name) -> `Save & Next`
  4. `Customer Feedback` (`Customer Feedback`, `Customer Rating` 0–5, `Customer Signature` canvas + name) -> `Save & Create`
- **List View**: `All Service Reports`, Filters (`Service Appointment`, `Service Report Name`, `Status`, `Work Order`), Columns (`Service Report Name`, `Service Appointment`, `Problem Statement`, `Status`, `Company`, `Created Time`).
- **Detail Page**:
  - Header: `Service Report`, `REP-1`, `AP-1`, `Edit`, `...` (`Download`, `Clone`, `Delete`), `Send` (opens Send dialog — in replica marks `Sent` & logs timeline without emailing), `...` (`Mark as Sent`, `Add/Edit Customer Feedback`, `Add/Edit Technician Feedback`).
  - Statuses: `Draft`, `Final`, `Sent`.
  - Tabs: `Overview` (printable HTML/PDF preview), `Emails` (sent log).

## 7. Work Order Management > Scheduled Maintenances (`#/tab/Scheduled_Maintenances`)
- **Setup Route**: `Setup > Maintenance Plans > Scheduled Maintenances` redirects to the same module.
- **Empty State**: Heading `Scheduled Maintenances`, description, `Create Scheduled Maintenance`.
- **List View**: `All Scheduled Maintenances`, `0 Failures`, `Upcoming Schedules`, `Create`, Filters (`Name`, `Status`: `Active`/`Inactive`/`Suspended`/`Completed`, `Frequency`), Columns (`Name`, `Description`, `Status`, `Next Batch`, `Created Time`, `Created By`, `Modified Time`, `Modified By`, `Failures`).
- **Create Wizard**:
  - `Name *`, `Description`, `Schedule` (`Daily`, `Weekly`, `Monthly`, `Yearly` + interval), `Create Records On` (`Same Day` / `1 Day(s) Before`), `Start Date`, `Ends` (`On` date / `After N Batches`), `Workorder Template` (customer, asset, summary, priority, line items), `Appointment Template` (metadata for teammate adapter).
- **Detail Page**:
  - Header: Plan Name, badges (`Active`/`Suspended`/`Inactive`/`Completed`, Frequency, Owner, Next Batch), `Edit`, `...` (`Clone`, `Delete`, `Suspend`/`Resume`, `Run Now` DEV trigger).
  - Tabs: `Overview` (`Upcoming` & `History` generated jobs sub-tabs), `Timeline`, `Templates`, `Notes`, `Attachments`, `Related list` (generated Work Orders).
