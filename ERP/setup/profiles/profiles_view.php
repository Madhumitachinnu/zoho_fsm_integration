<?php
// Profile Detail & Permission Matrix Editor controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

$profileId = (int) ($_GET['id'] ?? 0);
$stmt = org_query('SELECT * FROM profiles WHERE profile_id = :pid AND org_id = :org_id LIMIT 1', [':pid' => $profileId]);
$profile = $stmt->fetch();

render_app_start([
    'title'         => 'Profile - ' . ($profile['name'] ?? 'View') . ' | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'profiles',
    'parent_crumb'  => 'Profiles',
    'current_crumb' => $profile['name'] ?? 'Profile',
    'extra_styles'  => [module_asset_url('setup/profiles/profiles_view.css')],
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Profiles.');
}

if (!$profile) {
    echo '<div class="fsm-card p-5 text-center"><h5>Profile not found</h5><a href="' . e(url_for('setup/profiles/profiles.php')) . '" class="btn fsm-btn-primary mt-3">Back to Profiles</a></div>';
    render_app_end();
    exit;
}

$isSystem = ((int) $profile['is_system'] === 1);
$disAttr  = $isSystem ? 'disabled' : '';

$pStmt = org_query(
    'SELECT pd.*, COALESCE(pp.allowed, 0) AS allowed
     FROM permission_definitions pd
     LEFT JOIN profile_permissions pp
       ON pp.permission_id = pd.permission_id AND pp.profile_id = :pid AND pp.org_id = :org_id2
     WHERE pd.org_id = :org_id
     ORDER BY pd.section_order ASC, pd.module_order ASC, pd.action_order ASC, pd.scope ASC',
    [':pid' => $profileId, ':org_id2' => active_org_id()]
);
$rows = $pStmt->fetchAll();

// Group by section -> module and precompute view properties
$sections = [];
foreach ($rows as $r) {
    $sec = $r['section'];
    $mk  = $r['module_key'];
    if (!isset($sections[$sec])) {
        $sections[$sec] = [];
    }
    if (!isset($sections[$sec][$mk])) {
        $sections[$sec][$mk] = [
            'module_key'     => $mk,
            'module_label'   => $r['module_label'],
            'ui_type'        => $r['ui_type'],
            'is_view_locked' => (int) $r['is_view_locked'],
            'actions'        => [],
            'allowed'        => ['all' => [], 'own' => [], 'none' => []],
        ];
    }
    $sections[$sec][$mk]['actions'][$r['action_key']] = $r['action_label'];
    if ((int) $r['allowed'] === 1) {
        $sections[$sec][$mk]['allowed'][$r['scope']][] = $r['action_key'];
    }
}

foreach ($sections as &$mods) {
    foreach ($mods as &$m) {
        $mk = $m['module_key'];
        $ui = $m['ui_type'];
        $allAllowed  = $m['allowed']['all'];
        $ownAllowed  = $m['allowed']['own'];
        $noneAllowed = $m['allowed']['none'];
        $isOn = !empty($allAllowed) || !empty($ownAllowed) || !empty($noneAllowed);

        $activeScope = 'all';
        if ($ui === 'scoped_actions' || $ui === 'scope_only') {
            if (!empty($allAllowed)) {
                $activeScope = 'all';
            } elseif (!empty($ownAllowed)) {
                $activeScope = 'own';
            } elseif ($mk === 'reminders') {
                $activeScope = 'own';
            }
        }

        $activeActions = $activeScope === 'all' ? $allAllowed : $ownAllowed;
        $m['is_on']         = $isOn;
        $m['active_scope']  = $activeScope;
        $m['active_actions'] = $activeActions;
        $m['flat_summary']  = $isOn ? implode(', ', array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $noneAllowed)) : '-Disabled-';
        $m['scoped_summary'] = $isOn ? (implode(', ', array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $activeActions)) ?: 'Select Actions') : '-Disabled-';
        $m['all_summary']   = !empty($allAllowed) ? implode(', ', array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $allAllowed)) : '-Disabled-';
        $m['own_summary']   = !empty($ownAllowed) ? implode(', ', array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $ownAllowed)) : '-Disabled-';
    }
}
unset($mods, $m);

require __DIR__ . '/profiles_view.html';

render_app_end([module_asset_url('setup/profiles/profiles_view.js')]);

