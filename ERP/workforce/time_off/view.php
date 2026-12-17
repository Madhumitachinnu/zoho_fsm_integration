<?php
// Workforce > Time Off detail view with Overview tab, Edit, and Delete actions.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

$toId = (int) ($_GET['id'] ?? 0);
$to = org_query(
    "SELECT t.*, r.name AS reason_name,
            TRIM(CONCAT(COALESCE(u.first_name,''), ' ', u.last_name)) AS resource_name,
            u.email AS resource_email,
            TRIM(CONCAT(COALESCE(cb.first_name,''), ' ', COALESCE(cb.last_name,''))) AS created_by_name
     FROM time_off t
     INNER JOIN users u ON u.user_id = t.user_id AND u.org_id = t.org_id
     INNER JOIN time_off_reasons r ON r.reason_id = t.reason_id AND r.org_id = t.org_id
     LEFT JOIN users cb ON cb.user_id = t.created_by AND cb.org_id = t.org_id
     WHERE t.time_off_id = :id AND t.org_id = :org_id LIMIT 1",
    [':id' => $toId]
)->fetch();

render_app_start([
    'title'         => ($to['time_off_code'] ?? 'Time Off') . ' - Time Off | Zoho FSM',
    'parent_crumb'  => 'Time Off',
    'current_crumb' => $to['time_off_code'] ?? 'Detail',
    'active_nav'    => 'time_off',
]);

if (!$to) {
    echo '<div class="fsm-content"><div class="fsm-card p-5 text-center"><h5>Time Off not found</h5><a href="' . e(url_for('workforce/time_off/index.php')) . '" class="btn fsm-btn-primary mt-3">Back to Time Off</a></div></div>';
    render_app_end();
    exit;
}

$isOwn = ((int) $to['user_id'] === (int) current_user()['user_id']);
$scope = $isOwn ? 'own' : 'all';
if (!can('time_off', 'view', $scope)) {
    render_access_denied_page();
}

$canEdit = can('time_off', 'edit', $scope);
$canDel  = can('time_off', 'delete', $scope);
$startDisp = $to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['from_datetime']) : format_fsm_ddmmyy_time($to['from_datetime']);
$endDisp   = $to['time_off_type'] === 'Date' ? format_fsm_ddmmyy($to['to_datetime']) : format_fsm_ddmmyy_time($to['to_datetime']);
?>
<div class="fsm-content">
  <div class="fsm-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
      <div class="d-flex align-items-center gap-3">
        <a href="<?= e(url_for('workforce/time_off/index.php')) ?>" class="btn btn-sm btn-light border rounded-circle" style="width:30px;height:30px;padding:3px;">
          <i class="bi bi-arrow-left"></i>
        </a>
        <div>
          <h5 class="fw-semibold mb-0"><?= e($to['time_off_code']) ?></h5>
          <div class="text-muted mt-1" style="font-size:13px;">
            <span class="me-3"><i class="bi bi-person me-1"></i><?= e($to['resource_name']) ?></span>
            <span><i class="bi bi-calendar-range me-1"></i><?= e($startDisp) ?> &ndash; <?= e($endDisp) ?></span>
          </div>
        </div>
      </div>
      <div class="d-flex gap-2">
        <?php if ($canDel): ?>
          <button type="button" class="btn fsm-btn-secondary btn-sm text-danger" id="btnDelToDetail" data-id="<?= $toId ?>">Delete</button>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <div class="fsm-card p-4">
    <h6 class="fw-semibold mb-3">Time Off Information</h6>
    <div class="row g-3 mb-4" style="font-size:13.5px;">
      <div class="col-md-6">
        <div class="row py-1"><div class="col-5 text-muted">Time Off Name</div><div class="col-7 fw-medium"><?= e($to['time_off_code']) ?></div></div>
        <div class="row py-1"><div class="col-5 text-muted">Service Resource</div><div class="col-7"><a href="<?= e(url_for('workforce/users/view.php?id=' . (int) $to['user_id'])) ?>" class="text-success fw-medium"><?= e($to['resource_name']) ?></a></div></div>
        <div class="row py-1"><div class="col-5 text-muted">Time Off Type</div><div class="col-7"><?= e($to['time_off_type']) ?></div></div>
        <div class="row py-1"><div class="col-5 text-muted">Reason</div><div class="col-7"><?= e($to['reason_name']) ?></div></div>
      </div>
      <div class="col-md-6">
        <div class="row py-1"><div class="col-5 text-muted">Start</div><div class="col-7"><?= e($startDisp) ?></div></div>
        <div class="row py-1"><div class="col-5 text-muted">End</div><div class="col-7"><?= e($endDisp) ?></div></div>
        <div class="row py-1"><div class="col-5 text-muted">Comments</div><div class="col-7"><?= e($to['comments'] ?: '--') ?></div></div>
        <div class="row py-1"><div class="col-5 text-muted">Created By</div><div class="col-7"><?= e($to['created_by_name'] ?: current_user()['full_name']) ?> &bull; <?= e(format_fsm_ddmmyy_time($to['created_time'])) ?></div></div>
      </div>
    </div>
  </div>
</div>

<script>window.DETAIL_TO_ID = <?= $toId ?>;</script>
<?php render_app_end([url_for('workforce/time_off/time_off.js')]); ?>
