<?php
// AJAX endpoint returning Team Data attendance (Day and Week views) for Admin and Dispatcher.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_perm_ajax('attendance_logs', 'view', 'all');

$view   = (string) ($_GET['view'] ?? 'day');
$date   = trim((string) ($_GET['date'] ?? date('Y-m-d')));
$crewId = (int) ($_GET['crew_id'] ?? 0);
$search = trim((string) ($_GET['search'] ?? ''));

$ts = strtotime($date) ?: time();
$dateSql = date('Y-m-d', $ts);

if ($view === 'week') {
    // Sunday .. Saturday week containing $dateSql
    $dow = (int) date('w', $ts);
    $weekStartTs = strtotime("-{$dow} days", $ts);
    $days = [];
    for ($i = 0; $i < 7; $i++) {
        $dTs = strtotime("+{$i} days", $weekStartTs);
        $days[] = ['date' => date('Y-m-d', $dTs), 'label' => date('D d', $dTs)];
    }
    $startSql = $days[0]['date'];
    $endSql   = $days[6]['date'];

    $uWhere = ["u.org_id = :org_id", "u.status = 'Active'"];
    $uParams = [];
    if ($search !== '') {
        $uWhere[] = "TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) LIKE :s";
        $uParams[':s'] = '%' . $search . '%';
    }
    if ($crewId > 0) {
        $uWhere[] = "EXISTS (SELECT 1 FROM crew_members cm WHERE cm.org_id = u.org_id AND cm.user_id = u.user_id AND cm.crew_id = :cid AND (cm.end_dt IS NULL OR cm.end_dt >= NOW()))";
        $uParams[':cid'] = $crewId;
    }

    $users = org_query(
        "SELECT u.user_id, u.employee_no, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name
         FROM users u WHERE " . implode(' AND ', $uWhere) . " ORDER BY full_name ASC",
        $uParams
    )->fetchAll();

    $attRows = org_query(
        'SELECT * FROM attendance WHERE org_id = :org_id AND attendance_date BETWEEN :ds AND :de',
        [':ds' => $startSql, ':de' => $endSql]
    )->fetchAll();

    $attMap = [];
    foreach ($attRows as $a) {
        $attMap[(int) $a['user_id']][$a['attendance_date']] = [
            'status'      => $a['status'],
            'working_hms' => format_duration_hms((int) $a['working_duration_sec']),
            'actual_hms'  => format_duration_hms((int) $a['actual_duration_sec']),
            'checked_in'  => (int) $a['is_checked_in'] === 1,
        ];
    }

    foreach ($users as &$u) {
        $u['days'] = $attMap[(int) $u['user_id']] ?? [];
    }

    json_response(true, 'OK', [
        'view'       => 'week',
        'range_text' => date('d-m-y', strtotime($startSql)) . ' - ' . date('d-m-y', strtotime($endSql)),
        'days'       => $days,
        'users'      => $users,
    ]);
}

// Day view
$where = ['a.org_id = :org_id', 'a.attendance_date = :dt'];
$params = [':dt' => $dateSql];

if ($search !== '') {
    $where[] = "(TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) LIKE :s1 OR a.attendance_code LIKE :s2)";
    $like = '%' . $search . '%';
    $params[':s1'] = $like;
    $params[':s2'] = $like;
}
if ($crewId > 0) {
    $where[] = "EXISTS (SELECT 1 FROM crew_members cm WHERE cm.org_id = a.org_id AND cm.user_id = a.user_id AND cm.crew_id = :cid AND (cm.end_dt IS NULL OR cm.end_dt >= NOW()))";
    $params[':cid'] = $crewId;
}

$rows = org_query(
    "SELECT a.*, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name
     FROM attendance a
     INNER JOIN users u ON u.user_id = a.user_id AND u.org_id = a.org_id
     WHERE " . implode(' AND ', $where) . "
     ORDER BY a.first_check_in ASC",
    $params
)->fetchAll();

foreach ($rows as &$r) {
    $r['first_in_fmt']  = format_fsm_ddmmyy_time($r['first_check_in']);
    $r['last_out_fmt']  = format_fsm_ddmmyy_time($r['last_check_out']);
    $r['working_hms']   = format_duration_hms((int) $r['working_duration_sec']) . ' Hrs';
    $r['actual_hms']    = format_duration_hms((int) $r['actual_duration_sec']) . ' Hrs';
}

json_response(true, 'OK', [
    'view'       => 'day',
    'date_label' => date('d-m-y', strtotime($dateSql)),
    'rows'       => $rows,
]);
