<?php
// AJAX endpoint to Check Out the current user's open session and recalculate durations.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';
require_once __DIR__ . '/_calc.php';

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
