<?php
// AJAX endpoint returning chronological timeline events for a user scoped by active_org_id().

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('users', 'view');

$userId    = (int) ($_GET['user_id'] ?? 0);
$eventType = trim((string) ($_GET['event_type'] ?? ''));
$days      = trim((string) ($_GET['days'] ?? 'all'));

$where = ['org_id = :org_id', 'user_id = :uid'];
$params = [':uid' => $userId];

if ($eventType !== '') {
    $where[] = 'event_type = :et';
    $params[':et'] = $eventType;
}
if ($days === '7' || $days === '30') {
    $where[] = 'created_at >= DATE_SUB(NOW(), INTERVAL ' . (int) $days . ' DAY)';
}

$sql = 'SELECT * FROM user_timeline WHERE ' . implode(' AND ', $where) . ' ORDER BY created_at DESC, timeline_id DESC';
$rows = org_query($sql, $params)->fetchAll();

foreach ($rows as &$r) {
    $r['date_fmt'] = format_fsm_date($r['created_at']);
    $r['time_fmt'] = date('h:i A', strtotime($r['created_at']));
}

json_response(true, 'OK', ['events' => $rows]);
