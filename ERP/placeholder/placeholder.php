<?php
// Shared placeholder module controller for unbuilt Zoho FSM modules owned by other team members.

declare(strict_types=1);

require_once __DIR__ . '/../includes/layout.php';

$moduleName = trim((string) ($_GET['module'] ?? 'Module'));
if ($moduleName === '') {
    $moduleName = 'Module';
}
$isSetup = !empty($_GET['setup']);
$backUrl = $isSetup ? url_for('setup/profiles/profiles.php') : url_for('home/dashboard/dashboard.php');
$backLabel = $isSetup ? 'Back to Setup' : 'Back to Dashboard';

render_app_start([
    'title'         => $moduleName . ' | Zoho FSM',
    'parent_crumb'  => $isSetup ? 'Setup' : 'Module',
    'current_crumb' => $moduleName,
    'active_nav'    => strtolower(str_replace(' ', '_', $moduleName)),
    'is_setup'      => $isSetup,
    'setup_active'  => strtolower(str_replace(' ', '_', $moduleName)),
    'back_url'      => $backUrl,
    'extra_styles'  => [module_asset_url('placeholder/placeholder.css')],
]);

require __DIR__ . '/placeholder.html';

render_app_end([module_asset_url('placeholder/placeholder.js')]);
