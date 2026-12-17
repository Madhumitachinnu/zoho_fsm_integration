<?php
// AJAX endpoint to add a note to a user record and log to user timeline.

declare(strict_types=1);

require_once __DIR__ . '/../../../includes/helpers.php';

require_post_csrf();
require_perm_ajax('notes', 'create', 'own');

$userId  = (int) ($_POST['user_id'] ?? 0);
$title   = trim((string) ($_POST['title'] ?? ''));
$content = trim((string) ($_POST['content'] ?? ''));

if ($userId <= 0 || $content === '') {
    json_response(false, 'Note content is required.', [], 422);
}
if (!org_query('SELECT user_id FROM users WHERE user_id = :uid AND org_id = :org_id LIMIT 1', [':uid' => $userId])->fetch()) {
    json_response(false, 'User not found.', [], 404);
}

$ins = db()->prepare('INSERT INTO user_notes (org_id, user_id, title, content, created_by, created_at) VALUES (?, ?, ?, ?, ?, NOW())');
$ins->execute([active_org_id(), $userId, $title !== '' ? $title : null, $content, (int) current_user()['user_id']]);

log_user_timeline($userId, 'note_added', 'Note added' . ($title !== '' ? ': "' . $title . '"' : ''));

json_response(true, 'Note added.');
