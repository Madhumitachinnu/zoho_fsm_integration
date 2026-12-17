<?php
// AJAX endpoint returning My Data attendance logs and timeline sessions for the current user.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('attendance_logs', 'view', 'own');

$uid  = (int) current_user()['user_id'];
$view = (string) ($_GET['view'] ?? 'week');
$date = trim((string) ($_GET['date'] ?? date('Y-m-d')));
$ts   = strtotime($date) ?: time();

if ($view === 'month') {
    $startSql = date('Y-m-01', $ts);
    $endSql   = date('Y-m-t', $ts);
    $rangeLabel = date('M Y', $ts);
} else {
    $dow = (int) date('w', $ts);
    $startTs = strtotime("-{$dow} days", $ts);
    $startSql = date('Y-m-d', $startTs);
    $endSql   = date('Y-m-d', strtotime('+6 days', $startTs));
    $rangeLabel = date('d-m-y', strtotime($startSql)) . ' - ' . date('d-m-y', strtotime($endSql));
}

$attRows = org_query(
    'SELECT * FROM attendance WHERE org_id = :org_id AND user_id = :uid AND attendance_date BETWEEN :ds AND :de ORDER BY attendance_date DESC',
    [':uid' => $uid, ':ds' => $startSql, ':de' => $endSql]
)->fetchAll();

$sessRows = org_query(
    'SELECT s.*, a.attendance_date FROM attendance_sessions s
     INNER JOIN attendance a ON a.attendance_id = s.attendance_id AND a.org_id = s.org_id
     WHERE s.org_id = :org_id AND s.user_id = :uid AND a.attendance_date BETWEEN :ds AND :de
     ORDER BY s.check_in_time ASC',
    [':uid' => $uid, ':ds' => $startSql, ':de' => $endSql]
)->fetchAll();

$sessByAtt = [];
foreach ($sessRows as $s) {
    $s['in_fmt']  = date('h:i A', strtotime($s['check_in_time']));
    $s['out_fmt'] = $s['check_out_time'] ? date('h:i A', strtotime($s['check_out_time'])) : 'Active';
    $sessByAtt[(int) $s['attendance_id']][] = $s;
}

foreach ($attRows as &$a) {
    $a['date_fmt']     = format_fsm_ddmmyy($a['attendance_date']);
    $a['day_name']     = date('l d', strtotime($a['attendance_date']));
    $a['first_in_fmt'] = format_fsm_ddmmyy_time($a['first_check_in']);
    $a['last_out_fmt'] = format_fsm_ddmmyy_time($a['last_check_out']);
    $a['working_hms']  = format_duration_hms((int) $a['working_duration_sec']) . ' Hrs';
    $a['actual_hms']   = format_duration_hms((int) $a['actual_duration_sec']) . ' Hrs';
    $a['sessions']     = $sessByAtt[(int) $a['attendance_id']] ?? [];
}

json_response(true, 'OK', [
    'range_label' => $rangeLabel,
    'rows'        => $attRows,
]);
