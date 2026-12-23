<?php
// Setup > Workforce > Skills controller and JSON action endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

function skills_handle_list(): never
{
    require_perm_ajax('skills', 'view');

    $search = trim((string) ($_GET['search'] ?? ''));
    $sql = "SELECT s.*, s.skill_id AS id,
                   TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name,
                   (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.skill_id AND us.org_id = s.org_id) AS assigned_count
            FROM skills s
            LEFT JOIN users cb ON cb.user_id = s.created_by AND cb.org_id = s.org_id
            WHERE s.org_id = :org_id";
    $params = [];

    if ($search !== '') {
        $sql .= " AND (s.name LIKE :s1 OR s.description LIKE :s2)";
        $like = '%' . $search . '%';
        $params[':s1'] = $like;
        $params[':s2'] = $like;
    }
    $sql .= " ORDER BY s.name ASC";

    $rows = org_query($sql, $params)->fetchAll();

    foreach ($rows as &$r) {
        $r['created_by_name'] = $r['created_by_name'] ?: current_user()['full_name'];
        $r['created_time_fmt'] = format_fsm_dt($r['created_at']);
    }

    json_response(true, 'OK', ['skills' => $rows]);
}

function skills_handle_save(): never
{
    require_post_csrf();

    $id = (int) ($_POST['id'] ?? 0);
    require_perm_ajax('skills', $id > 0 ? 'edit' : 'create');

    $name = trim((string) ($_POST['name'] ?? ''));
    $desc = trim((string) ($_POST['description'] ?? ''));

    if ($name === '') {
        json_response(false, 'Skill Name is required.', [], 422);
    }

    $chk = org_query('SELECT skill_id FROM skills WHERE org_id = :org_id AND name = :name AND skill_id != :sid LIMIT 1', [
        ':name' => $name, ':sid' => $id,
    ])->fetch();
    if ($chk) {
        json_response(false, 'A skill with this name already exists.', [], 422);
    }

    if ($id > 0) {
        org_query('UPDATE skills SET name = :name, description = :descr WHERE skill_id = :sid AND org_id = :org_id', [
            ':name' => $name, ':descr' => $desc, ':sid' => $id,
        ]);
        json_response(true, 'Skill updated successfully.');
    }

    $stmt = db()->prepare('INSERT INTO skills (org_id, name, description, created_by, created_at) VALUES (?, ?, ?, ?, NOW())');
    $stmt->execute([active_org_id(), $name, $desc, (int) current_user()['user_id']]);
    json_response(true, 'Skill created successfully.');
}

function skills_handle_delete(): never
{
    require_post_csrf();
    require_perm_ajax('skills', 'delete');

    $id = (int) ($_POST['id'] ?? 0);
    org_query('DELETE FROM skills WHERE skill_id = :sid AND org_id = :org_id', [':sid' => $id]);

    json_response(true, 'Skill deleted.');
}

$action = trim((string) ($_REQUEST['action'] ?? ''));
if ($action !== '') {
    switch ($action) {
        case 'list':
            skills_handle_list();
        case 'save':
            skills_handle_save();
        case 'delete':
            skills_handle_delete();
        default:
            json_response(false, 'Unknown action.', [], 400);
    }
}

render_app_start([
    'title'         => 'Skills - Setup | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'skills',
    'parent_crumb'  => 'Workforce',
    'current_crumb' => 'Skills',
    'extra_styles'  => [module_asset_url('setup/skills/skills.css')],
]);

if (!can('skills', 'view')) {
    render_access_denied_page();
}

$canCreate = can('skills', 'create');
$canEdit   = can('skills', 'edit');
$canDelete = can('skills', 'delete');

require __DIR__ . '/skills.html';

render_app_end([module_asset_url('setup/skills/skills.js')]);

