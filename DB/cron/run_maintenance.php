<?php
// CLI Cron Script for Windows Task Scheduler: generates due Scheduled Maintenance Work Orders across all organizations.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only.\n");
}

require_once __DIR__ . '/../../ERP/work_order_management/scheduled_maintenances/scheduled_maintenances.php';

$orgs = db()->query('SELECT org_id FROM organizations ORDER BY org_id ASC')->fetchAll(PDO::FETCH_COLUMN);
$totalGenerated = 0;

foreach ($orgs as $orgId) {
    $_SESSION['dev_view_org_id'] = (int) $orgId;
    $res = generate_due_maintenance_jobs((int) $orgId);
    $totalGenerated += (int) $res['generated'];
    echo "[Org {$orgId}] Generated {$res['generated']} job(s).\n";
}

echo "Total generated: {$totalGenerated}\n";
