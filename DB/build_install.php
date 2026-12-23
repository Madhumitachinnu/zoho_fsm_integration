<?php
// Concatenates core schema, module SQL files, and seed.sql in dependency order into DB/install_all.sql.

declare(strict_types=1);

$rootDir = dirname(__DIR__);

$orderedFiles = [
    'DB/schema.sql',
    'Web/SignUp/signup.sql',
    'Web/SignUp/verify/verify.sql',
    'Web/SignIn/ResetPassword/reset_password.sql',
    'ERP/setup/profiles/profiles.sql',
    'ERP/setup/territories/territories.sql',
    'ERP/setup/skills/skills.sql',
    'ERP/workforce/users/users.sql',
    'ERP/workforce/crew/crew.sql',
    'ERP/workforce/equipment/equipment.sql',
    'ERP/workforce/attendance/attendance.sql',
    'ERP/workforce/time_off/time_off.sql',
    'ERP/GettingStarted/Business/business.sql',
    'ERP/Settings/settings.sql',
    'ERP/Tax/tax.sql',
    'ERP/Catalog and Pricing/Services and Parts/services_and_parts.sql',
    'ERP/Catalog and Pricing/Price Books/price_books.sql',
    'ERP/customers/companies/companies.sql',
    'ERP/customers/contacts/contacts.sql',
    'ERP/customers/assets/assets.sql',
    'ERP/work_order_management/work_orders/work_orders.sql',
    'ERP/work_order_management/requests/requests.sql',
    'ERP/work_order_management/estimates/estimates.sql',
    'ERP/work_order_management/service_appointments/service_appointments.sql',
    'ERP/workforce/trips/trips.sql',
    'ERP/work_order_management/service_reports/service_reports.sql',
    'ERP/work_order_management/scheduled_maintenances/scheduled_maintenances.sql',
    'DB/stubs/stub_dependencies.sql',
    'DB/seed.sql',
];

$includeDemo = in_array('--with-demo', $argv ?? [], true);
if ($includeDemo) {
    $orderedFiles[] = 'DB/seed_demo.sql';
}

$output = [];
$output[] = '-- Generated one-shot phpMyAdmin import for Zoho FSM Replica';
$output[] = '-- Built at: ' . date('Y-m-d H:i:s');
$output[] = '-- Source order documented in DB/install_order.md';
$output[] = '';

foreach ($orderedFiles as $idx => $relPath) {
    $fullPath = $rootDir . '/' . $relPath;
    if (!is_file($fullPath)) {
        fwrite(STDERR, "Missing SQL file: {$relPath}\n");
        exit(1);
    }

    $sql = trim((string) file_get_contents($fullPath));
    // Avoid redundant USE statements after DB/schema.sql
    if ($idx > 0) {
        $sql = preg_replace('/^\s*USE\s+`?zoho_fsm`?\s*;\s*$/mi', '', $sql);
    }

    $output[] = '-- =========================================================================';
    $output[] = '-- SECTION ' . ($idx + 1) . ': ' . $relPath;
    $output[] = '-- =========================================================================';
    $output[] = trim((string) $sql);
    $output[] = '';
}

$targetPath = __DIR__ . '/install_all.sql';
file_put_contents($targetPath, implode("\n", $output) . "\n");

fwrite(STDOUT, "Built DB/install_all.sql from " . count($orderedFiles) . " SQL files.\n");

