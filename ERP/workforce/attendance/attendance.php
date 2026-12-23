<?php
// Workforce > Attendance controller, recalculation helper, and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function recalculate_attendance_row(int $orgId, int $attendanceId): void
{
    $sessions = org_query(
        'SELECT * FROM attendance_sessions WHERE attendance_id = :aid AND org_id = :org_id ORDER BY check_in_time ASC',
        [':aid' => $attendanceId]
    )->fetchAll();

    if (empty($sessions)) {
        return;
    }

    $firstIn = $sessions[0]['check_in_time'];
    $lastOut = null;
    $isCheckedIn = 0;
    $actualSec = 0;

    foreach ($sessions as $s) {
        if ($s['check_out_time'] === null) {
            $isCheckedIn = 1;
        } else {
            if ($lastOut === null || strtotime($s['check_out_time']) > strtotime($lastOut)) {
                $lastOut = $s['check_out_time'];
            }
            $diff = strtotime($s['check_out_time']) - strtotime($s['check_in_time']);
            if ($diff > 0) {
                $actualSec += $diff;
            }
        }
    }

    $workingSec = $actualSec;
    if ($lastOut !== null) {
        $span = strtotime($lastOut) - strtotime($firstIn);
        if ($span > $workingSec) {
            $workingSec = $span;
        }
    }

    $status = $isCheckedIn ? 'Checked In' : 'Present';

    org_query(
        'UPDATE attendance
         SET first_check_in = :fi, last_check_out = :lo, is_checked_in = :ici, status = :st,
             working_duration_sec = :ws, actual_duration_sec = :as_sec, updated_at = NOW()
         WHERE attendance_id = :aid AND org_id = :org_id',
        [
            ':fi' => $firstIn,
            ':lo' => $lastOut,
            ':ici' => $isCheckedIn,
            ':st' => $status,
            ':ws' => $workingSec,
            ':as_sec' => $actualSec,
            ':aid' => $attendanceId,
        ]
    );
}

function attendance_handle_checkin(): never
{
    require_post_csrf();
    require_perm_ajax('attendance_logs', 'checkin_checkout', 'own');

    $orgId = active_org_id();
    $user  = current_user();
    $uid   = (int) $user['user_id'];
    $note  = trim((string) ($_POST['note'] ?? ''));

    $open = org_query(
        'SELECT session_id FROM attendance_sessions WHERE org_id = :org_id AND user_id = :uid AND check_out_time IS NULL LIMIT 1',
        [':uid' => $uid]
    )->fetch();
    if ($open) {
        json_response(false, 'You are already checked in. Please check out before checking in again.', [], 422);
    }

    $today = date('Y-m-d');
    $now   = date('Y-m-d H:i:s');
    $pdo   = db();
    $pdo->beginTransaction();

    try {
        $att = org_query(
            'SELECT attendance_id FROM attendance WHERE org_id = :org_id AND user_id = :uid AND attendance_date = :dt LIMIT 1',
            [':uid' => $uid, ':dt' => $today]
        )->fetch();

        if ($att) {
            $attId = (int) $att['attendance_id'];
        } else {
            $insAtt = $pdo->prepare(
                "INSERT INTO attendance (org_id, user_id, attendance_code, attendance_date, first_check_in, is_checked_in, status, created_by, created_at)
                 VALUES (?, ?, 'TEMP', ?, ?, 1, 'Checked In', ?, NOW())"
            );
            $insAtt->execute([$orgId, $uid, $today, $now, $uid]);
            $attId = (int) $pdo->lastInsertId();
            $code = 'ATT-' . str_pad((string) $attId, 4, '0', STR_PAD_LEFT);
            org_query('UPDATE attendance SET attendance_code = :code WHERE attendance_id = :aid AND org_id = :org_id', [
                ':code' => $code, ':aid' => $attId,
            ]);
        }

        $insSess = $pdo->prepare(
            'INSERT INTO attendance_sessions (org_id, attendance_id, user_id, check_in_time, check_in_note, timezone, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $insSess->execute([$orgId, $attId, $uid, $now, $note !== '' ? $note : null, date_default_timezone_get(), $uid]);

        recalculate_attendance_row($orgId, $attId);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Check In failed: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Checked in successfully.', ['check_in_time' => $now]);
}

function attendance_handle_checkout(): never
{
    require_post_csrf();
    require_perm_ajax('attendance_logs', 'checkin_checkout', 'own');

    $orgId = active_org_id();
    $uid   = (int) current_user()['user_id'];
    $note  = trim((string) ($_POST['note'] ?? ''));

    $open = org_query(
        'SELECT session_id, attendance_id, check_in_time FROM attendance_sessions WHERE org_id = :org_id AND user_id = :uid AND check_out_time IS NULL ORDER BY session_id DESC LIMIT 1',
        [':uid' => $uid]
    )->fetch();

    if (!$open) {
        json_response(false, 'No active check-in session found.', [], 422);
    }

    $now = date('Y-m-d H:i:s');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        org_query(
            'UPDATE attendance_sessions SET check_out_time = :co, check_out_note = :note WHERE session_id = :sid AND org_id = :org_id',
            [':co' => $now, ':note' => $note !== '' ? $note : null, ':sid' => (int) $open['session_id']]
        );
        recalculate_attendance_row($orgId, (int) $open['attendance_id']);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Check Out failed: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Checked out successfully.', ['check_out_time' => $now]);
}

function attendance_handle_list_my(): never
{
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
}

function attendance_handle_list_team(): never
{
    require_perm_ajax('attendance_logs', 'view', 'all');

    $view   = (string) ($_GET['view'] ?? 'day');
    $date   = trim((string) ($_GET['date'] ?? date('Y-m-d')));
    $crewId = (int) ($_GET['crew_id'] ?? 0);
    $search = trim((string) ($_GET['search'] ?? ''));

    $ts = strtotime($date) ?: time();
    $dateSql = date('Y-m-d', $ts);

    if ($view === 'week') {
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
}

function attendance_handle_save_log(): never
{
    require_post_csrf();
    require_perm_ajax('attendance_logs', 'create', 'all');

    $orgId   = active_org_id();
    $userId  = (int) ($_POST['user_id'] ?? 0);
    $inRaw   = trim((string) ($_POST['check_in_time'] ?? ''));
    $outRaw  = trim((string) ($_POST['check_out_time'] ?? ''));
    $inNote  = trim((string) ($_POST['check_in_note'] ?? ''));
    $outNote = trim((string) ($_POST['check_out_note'] ?? ''));
    $tz      = trim((string) ($_POST['timezone'] ?? '')) ?: date_default_timezone_get();
    $inLat   = trim((string) ($_POST['check_in_lat'] ?? '')) ?: null;
    $inLng   = trim((string) ($_POST['check_in_lng'] ?? '')) ?: null;
    $outLat  = trim((string) ($_POST['check_out_lat'] ?? '')) ?: null;
    $outLng  = trim((string) ($_POST['check_out_lng'] ?? '')) ?: null;

    if ($userId <= 0 || $inRaw === '' || $outRaw === '') {
        json_response(false, 'Service Resource, Check In Time, and Check Out Time are required.', [], 422);
    }

    $inTs  = strtotime($inRaw);
    $outTs = strtotime($outRaw);
    if (!$inTs || !$outTs) {
        json_response(false, 'Invalid date/time format.', [], 422);
    }
    if ($inTs > time() || $outTs > time()) {
        json_response(false, 'Future timestamps are not allowed for attendance logs.', [], 422);
    }
    if ($outTs <= $inTs) {
        json_response(false, 'Check Out Time must be after Check In Time.', [], 422);
    }

    if (!org_query("SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id AND status = 'Active' LIMIT 1", [':uid' => $userId])->fetch()) {
        json_response(false, 'Active Service Resource not found in this organization.', [], 404);
    }

    $inSql  = date('Y-m-d H:i:s', $inTs);
    $outSql = date('Y-m-d H:i:s', $outTs);
    $attDate = date('Y-m-d', $inTs);

    $ov = org_query(
        "SELECT session_id FROM attendance_sessions
         WHERE org_id = :org_id AND user_id = :uid
           AND check_in_time < :co
           AND COALESCE(check_out_time, '9999-12-31 23:59:59') > :ci
         LIMIT 1",
        [':uid' => $userId, ':co' => $outSql, ':ci' => $inSql]
    )->fetch();
    if ($ov) {
        json_response(false, 'This attendance log overlaps with an existing check-in/out session for the selected user.', [], 422);
    }

    $actorId = (int) current_user()['user_id'];
    $pdo = db();
    $pdo->beginTransaction();

    try {
        $att = org_query(
            'SELECT attendance_id FROM attendance WHERE org_id = :org_id AND user_id = :uid AND attendance_date = :dt LIMIT 1',
            [':uid' => $userId, ':dt' => $attDate]
        )->fetch();

        if ($att) {
            $attId = (int) $att['attendance_id'];
        } else {
            $insAtt = $pdo->prepare(
                "INSERT INTO attendance (org_id, user_id, attendance_code, attendance_date, first_check_in, is_checked_in, status, created_by, created_at)
                 VALUES (?, ?, 'TEMP', ?, ?, 0, 'Present', ?, NOW())"
            );
            $insAtt->execute([$orgId, $userId, $attDate, $inSql, $actorId]);
            $attId = (int) $pdo->lastInsertId();
            $code = 'ATT-' . str_pad((string) $attId, 4, '0', STR_PAD_LEFT);
            org_query('UPDATE attendance SET attendance_code = :code WHERE attendance_id = :aid AND org_id = :org_id', [
                ':code' => $code, ':aid' => $attId,
            ]);
        }

        $insSess = $pdo->prepare(
            'INSERT INTO attendance_sessions (org_id, attendance_id, user_id, check_in_time, check_out_time, check_in_note, check_out_note, timezone, check_in_lat, check_in_lng, check_out_lat, check_out_lng, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
        );
        $insSess->execute([
            $orgId, $attId, $userId, $inSql, $outSql,
            $inNote !== '' ? $inNote : null, $outNote !== '' ? $outNote : null,
            $tz, $inLat, $inLng, $outLat, $outLng, $actorId,
        ]);

        recalculate_attendance_row($orgId, $attId);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(false, 'Failed to save attendance log: ' . $e->getMessage(), [], 500);
    }

    json_response(true, 'Attendance log saved successfully.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'checkin':
            attendance_handle_checkin();
        case 'checkout':
            attendance_handle_checkout();
        case 'list_my':
            attendance_handle_list_my();
        case 'list_team':
            attendance_handle_list_team();
        case 'save_log':
            attendance_handle_save_log();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Workforce - Attendance | Zoho FSM',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Attendance',
    'active_nav'    => 'attendance',
    'extra_styles'  => [module_asset_url('workforce/attendance/attendance.css')],
]);

if (!can('attendance_logs', 'view', 'own') && !can('attendance_logs', 'view', 'all')) {
    render_access_denied_page();
}

$user = current_user();
$uid  = (int) $user['user_id'];
$canViewAll  = can('attendance_logs', 'view', 'all');
$canAddLog   = can('attendance_logs', 'create', 'all');
$canCheckIn  = can('attendance_logs', 'checkin_checkout', 'own');

$today = date('Y-m-d');
$openSess = org_query(
    'SELECT session_id, check_in_time FROM attendance_sessions WHERE org_id = :org_id AND user_id = :uid AND check_out_time IS NULL ORDER BY session_id DESC LIMIT 1',
    [':uid' => $uid]
)->fetch();

$todayAtt = org_query(
    'SELECT actual_duration_sec FROM attendance WHERE org_id = :org_id AND user_id = :uid AND attendance_date = :dt LIMIT 1',
    [':uid' => $uid, ':dt' => $today]
)->fetch();

$baseSec = (int) ($todayAtt['actual_duration_sec'] ?? 0);
$openStartTs = $openSess ? strtotime($openSess['check_in_time']) : 0;

$crews = org_query('SELECT crew_id, name FROM crews WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$activeUsers = org_query(
    "SELECT user_id, TRIM(CONCAT(COALESCE(first_name,''), ' ', last_name)) AS full_name
     FROM users WHERE org_id = :org_id AND status = 'Active' ORDER BY full_name ASC"
)->fetchAll();

require __DIR__ . '/attendance.html';

render_app_end([module_asset_url('workforce/attendance/attendance.js')]);

