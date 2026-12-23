<?php
// Workforce > Crew detail page controller.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';
require_once __DIR__ . '/../../includes/partials/empty_state.php';

$crewId = (int) ($_GET['id'] ?? 0);
$crew = org_query(
    "SELECT c.*, TRIM(CONCAT(COALESCE(lu.first_name,''), ' ', COALESCE(lu.last_name,''))) AS lead_name
     FROM crews c
     LEFT JOIN users lu ON lu.user_id = c.lead_user_id AND lu.org_id = c.org_id
     WHERE c.crew_id = :cid AND c.org_id = :org_id LIMIT 1",
    [':cid' => $crewId]
)->fetch();

render_app_start([
    'title'         => ($crew['name'] ?? 'Crew') . ' - Crew | Zoho FSM',
    'parent_crumb'  => 'Crew',
    'current_crumb' => $crew['name'] ?? 'Crew Detail',
    'active_nav'    => 'crew',
    'extra_styles'  => [module_asset_url('workforce/crew/crew_view.css')],
]);

if (!can('crew', 'view')) {
    render_access_denied_page();
}

if (!$crew) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Crew not found</h5><a href="' . e(url_for('workforce/crew/crew.php')) . '" class="btn fsm-btn-primary mt-3">Back to Crew</a></div></div>';
    render_app_end();
    exit;
}

$canManage = can_manage_crew() && ((int) $crew['is_active'] === 1);
$canDelete = can('crew', 'delete') && can('user_management', 'any') && ((int) $crew['is_active'] === 1);

$crewTerritories = org_query(
    "SELECT ct.*, t.name AS territory_name
     FROM crew_territories ct
     INNER JOIN territories t ON t.territory_id = ct.territory_id AND t.org_id = ct.org_id
     WHERE ct.crew_id = :cid AND ct.org_id = :org_id
     ORDER BY ct.start_dt DESC",
    [':cid' => $crewId]
)->fetchAll();

$activeTerritories = array_values(array_filter($crewTerritories, function ($ct) {
    $now = time();
    $st = strtotime($ct['start_dt']);
    $en = $ct['end_dt'] ? strtotime($ct['end_dt']) : null;
    return $st <= $now && ($en === null || $en >= $now);
}));
$hasTerritoryAssigned = !empty($crewTerritories);
$primaryTerritoryLabel = !empty($activeTerritories) ? $activeTerritories[0]['territory_name'] : (!empty($crewTerritories) ? $crewTerritories[0]['territory_name'] : 'Not Assigned');

$crewMembers = org_query(
    "SELECT cm.*, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name,
            u.email, p.name AS profile_name
     FROM crew_members cm
     INNER JOIN users u ON u.user_id = cm.user_id AND u.org_id = cm.org_id
     INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
     WHERE cm.crew_id = :cid AND cm.org_id = :org_id
     ORDER BY cm.is_lead DESC, cm.start_dt DESC",
    [':cid' => $crewId]
)->fetchAll();

foreach ($crewMembers as &$cm) {
    $cm['is_past_start'] = strtotime($cm['start_dt']) < time();
    $cm['is_active_mem'] = ($cm['end_dt'] === null || strtotime($cm['end_dt']) >= time());
}
unset($cm);

$activeMembers = array_values(array_filter($crewMembers, fn($cm) => $cm['is_active_mem']));

$crewSkills = org_query(
    "SELECT cs.*, s.name AS skill_name
     FROM crew_skills cs
     INNER JOIN skills s ON s.skill_id = cs.skill_id AND s.org_id = cs.org_id
     WHERE cs.crew_id = :cid AND cs.org_id = :org_id
     ORDER BY s.name ASC",
    [':cid' => $crewId]
)->fetchAll();

$terrIds = array_values(array_unique(array_map(fn($ct) => (int) $ct['territory_id'], $crewTerritories)));
$eligibleUsers = [];
if (!empty($terrIds)) {
    $inPh = [];
    $euParams = [];
    foreach ($terrIds as $idx => $tid) {
        $inPh[] = ':t' . $idx;
        $euParams[':t' . $idx] = $tid;
    }
    $inSql = implode(',', $inPh);
    $eligibleUsers = org_query(
        "SELECT DISTINCT u.user_id, TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS full_name, p.name AS profile_name
         FROM users u
         INNER JOIN profiles p ON p.profile_id = u.profile_id AND p.org_id = u.org_id
         INNER JOIN user_territories ut ON ut.user_id = u.user_id AND ut.org_id = u.org_id
         WHERE u.org_id = :org_id AND u.status = 'Active'
           AND p.name IN ('Field Agent', 'Limited Field Agent')
           AND ut.territory_id IN ($inSql)
           AND (ut.end_dt IS NULL OR ut.end_dt >= NOW())
         ORDER BY full_name ASC",
        $euParams
    )->fetchAll();
}

$allTerritories = org_query('SELECT territory_id, name FROM territories WHERE org_id = :org_id AND is_active = 1 ORDER BY name ASC')->fetchAll();
$allSkills      = org_query('SELECT skill_id, name FROM skills WHERE org_id = :org_id ORDER BY name ASC')->fetchAll();

require __DIR__ . '/crew_view.html';

render_app_end([module_asset_url('workforce/crew/crew_view.js')]);

