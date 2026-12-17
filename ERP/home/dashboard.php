<?php
// Home > Dashboard view replicating Zoho FSM greeting, 4 KPI cards, and 4 empty-state widgets.

declare(strict_types=1);

require_once __DIR__ . '/../includes/layout.php';
require_once __DIR__ . '/../includes/partials/empty_state.php';

$user = current_user();

render_app_start([
    'title'         => 'Home - Dashboard | Zoho FSM',
    'parent_crumb'  => 'Home',
    'current_crumb' => 'Dashboard',
    'active_nav'    => 'dashboard',
]);
?>
<div class="fsm-content">
  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
    <div style="font-size:16px;color:#212129;">
      Welcome <span class="fw-semibold"><?= e($user['full_name']) ?></span>
    </div>
    <select class="form-select form-select-sm" style="width:auto;min-width:130px;font-size:13.5px;" aria-label="Dashboard View">
      <option selected>Overview</option>
      <option>Service Appointment Management</option>
      <option>Request Management</option>
      <option>Technician View</option>
    </select>
  </div>

  <!-- 4 KPI Cards -->
  <div class="row g-3 mb-3">
    <?php
      $kpis = [
        ['Total Work Orders', 'bi-file-earmark-text'],
        ['Completed Work Orders', 'bi-file-earmark-check'],
        ['Total Service Appointments', 'bi-calendar2'],
        ['Completed Service Appointments', 'bi-calendar2-check'],
      ];
      foreach ($kpis as [$title, $icon]):
    ?>
      <div class="col-12 col-sm-6 col-xl-3">
        <div class="fsm-kpi-card">
          <div class="fsm-kpi-title" title="<?= e($title) ?>"><?= e($title) ?></div>
          <div class="d-flex align-items-center gap-2 my-2">
            <span class="fsm-kpi-num">0</span>
            <span class="fsm-kpi-badge">0%</span>
          </div>
          <div style="font-size:13px;">
            <span style="color:#55617a;">Last Month</span>
            <span class="ms-1 text-dark">0</span>
          </div>
          <div class="fsm-kpi-watermark"><i class="bi <?= e($icon) ?>"></i></div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <!-- 4 Empty State Widgets -->
  <div class="row g-3">
    <?php
      $widgets = [
        ['New Requests', 'bi-chat-square-dots', '#eef2ff', '#6366f1'],
        ['New Work Orders', 'bi-file-earmark-text', '#e0f2fe', '#0284c7'],
        ['Approved Estimates', 'bi-calculator', '#e7f5ee', '#089949'],
        ['Estimates Waiting for Approval', 'bi-calculator', '#e7f5ee', '#089949'],
      ];
      foreach ($widgets as [$wTitle, $wIcon, $bg, $fg]):
    ?>
      <div class="col-12 col-lg-6">
        <div class="fsm-widget-card">
          <div class="fsm-widget-header">
            <div class="d-flex align-items-center gap-2">
              <span class="fsm-widget-icon" style="background:<?= e($bg) ?>;color:<?= e($fg) ?>;">
                <i class="bi <?= e($wIcon) ?>"></i>
              </span>
              <span class="fw-semibold" style="font-size:14.5px;color:#212129;"><?= e($wTitle) ?></span>
            </div>
            <button type="button" class="btn btn-sm btn-link text-secondary p-0" title="Refresh" onclick="fsmToast('Widget refreshed')">
              <i class="bi bi-arrow-clockwise"></i>
            </button>
          </div>
          <div class="flex-grow-1 d-flex align-items-center justify-content-center">
            <?php render_empty_state('No Records Found', 'bi-window-x'); ?>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
</div>
<?php render_app_end(); ?>
