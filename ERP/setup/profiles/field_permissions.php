<?php
// Stretch: Setup > Security Control > Field Level Permissions controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Field Level Permissions - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'field_level_permissions',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'Field Level Permissions',
    'extra_styles'  => [module_asset_url('setup/profiles/field_permissions.css')],
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Field Level Permissions.');
}

$profiles = get_all_profiles();
$selectedModule = (string) ($_GET['module'] ?? 'Companies');
$allowedModules = ['Companies', 'Work Orders', 'Service Reports', 'Users', 'Crew', 'Equipment', 'Contacts'];
if (!in_array($selectedModule, $allowedModules, true)) {
    $selectedModule = 'Companies';
}

$selectedProfileId = (int) ($_GET['profile_id'] ?? ($profiles[0]['profile_id'] ?? 1));
$selectedProfile = null;
foreach ($profiles as $p) {
    if ((int) $p['profile_id'] === $selectedProfileId) {
        $selectedProfile = $p;
        break;
    }
}
if (!$selectedProfile && !empty($profiles)) {
    $selectedProfile = $profiles[0];
    $selectedProfileId = (int) $selectedProfile['profile_id'];
}
$isSystem = $selectedProfile ? ((int) $selectedProfile['is_system'] === 1) : true;

if ($selectedProfileId > 0) {
    ensure_field_permissions_for_org(active_org_id(), $selectedProfileId);
}

$subTabsMap = [
    'Companies'       => ['companies' => 'Companies', 'addresses' => 'Addresses'],
    'Work Orders'     => ['work_orders' => 'Work Orders'],
    'Service Reports' => ['service_reports' => 'Service Reports'],
    'Users'           => ['users' => 'Users'],
    'Crew'            => ['crew' => 'Crew'],
    'Equipment'       => ['equipment' => 'Equipment'],
    'Contacts'        => ['contacts' => 'Contacts'],
];
$subTabs = $subTabsMap[$selectedModule];
$activeTab = (string) ($_GET['tab'] ?? array_key_first($subTabs));
if (!isset($subTabs[$activeTab])) {
    $activeTab = array_key_first($subTabs);
}

$fpStmt = org_query(
    'SELECT * FROM field_permissions WHERE org_id = :org_id AND profile_id = :pid AND module = :mod AND sub_tab = :tab ORDER BY is_pii ASC, id ASC',
    [':pid' => $selectedProfileId, ':mod' => $selectedModule, ':tab' => $activeTab]
);
$fields = $fpStmt->fetchAll();

require __DIR__ . '/field_permissions.html';

render_app_end([module_asset_url('setup/profiles/field_permissions.js')]);
