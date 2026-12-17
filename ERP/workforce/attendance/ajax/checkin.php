<?php
// AJAX endpoint to Check In the current user (blocks overlapping open check-ins).

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';
require_once __DIR__ . '/_calc.php';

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
