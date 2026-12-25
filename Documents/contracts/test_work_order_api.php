<?php
// CLI smoke test for create_work_order_from() and mark_work_order_status().

require_once __DIR__ . '/../../ERP/includes/work_order_api.php';

$orgId = 1;
$woId = create_work_order_from($orgId, 'estimate', 999, [
    'summary' => 'Contract Test Work Order from Estimate #999',
    'type' => 'Service',
    'priority' => 'High',
    'contact_id' => 1,
    'price_book_id' => 1,
    'tax_rate_id' => 1,
    'lines' => [
        ['item_id' => 1, 'qty' => 2],
        ['item_id' => 2, 'qty' => 1],
    ],
]);

echo "Created WO ID: {$woId}\n";
$ok = mark_work_order_status($orgId, $woId, 'In Progress', 'Technician started work');
echo "Marked In Progress: " . ($ok ? 'OK' : 'FAIL') . "\n";

$row = db()->query("SELECT work_order_no, status, sub_total, tax_total, grand_total, source_estimate_id FROM work_orders WHERE work_order_id = {$woId}")->fetch();
print_r($row);
