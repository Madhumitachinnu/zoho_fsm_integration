<?php
// Shared placeholder view for unbuilt Zoho FSM modules owned by other team members.

declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$moduleName = trim((string) ($_GET['module'] ?? 'Module'));
if ($moduleName === '') {
    $moduleName = 'Module';
}
$isSetup = !empty($_GET['setup']);

render_app_start([
    'title'         => $moduleName . ' | Zoho FSM',
    'parent_crumb'  => $isSetup ? 'Setup' : 'Module',
    'current_crumb' => $moduleName,
    'active_nav'    => strtolower(str_replace(' ', '_', $moduleName)),
    'is_setup'      => $isSetup,
    'setup_active'  => strtolower(str_replace(' ', '_', $moduleName)),
    'back_url'      => $isSetup ? url_for('setup/profiles/index.php') : url_for('home/dashboard.php'),
]);
?>
<div class="fsm-content">
  <div class="fsm-card p-4 p-md-5 text-center mx-auto my-4" style="max-width:560px;">
    <div class="rounded-circle bg-success-subtle text-success d-inline-flex align-items-center justify-content-center mb-3" style="width:64px;height:64px;font-size:28px;">
      <i class="bi bi-diagram-3"></i>
    </div>
    <h5 class="fw-semibold mb-2"><?= e($moduleName) ?></h5>
    <p class="text-muted mb-4">This module is owned by another team member.</p>
    <a href="<?= e($isSetup ? url_for('setup/profiles/index.php') : url_for('home/dashboard.php')) ?>" class="btn fsm-btn-primary">
      <i class="bi bi-arrow-left"></i>
      <span><?= $isSetup ? 'Back to Setup' : 'Back to Dashboard' ?></span>
    </a>
  </div>
</div>
<?php render_app_end(); ?>
