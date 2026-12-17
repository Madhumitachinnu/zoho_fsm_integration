<?php
// AJAX endpoint for Admin/Dispatcher to create an Attendance Log manually with overlap & future checks.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';
require_once __DIR__ . '/_calc.php';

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

// Check overlapping session intervals for the same user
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

json_response(true, 'Attendance log created successfully.');
