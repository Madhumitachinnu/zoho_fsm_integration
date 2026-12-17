<?php
// Stretch: Setup > Security Control > PII Fields read-only view (Contacts).

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'PII Fields - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'pii_fields',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'PII Fields',
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can view PII Fields.');
}

$rows = org_query("SELECT * FROM pii_fields WHERE org_id = :org_id AND module = 'Contacts' ORDER BY id ASC")->fetchAll();
?>
<div class="fsm-card p-4">
  <div class="d-flex justify-content-between align-items-start mb-3">
    <div>
      <h5 class="fw-semibold mb-1" style="color:#111119;">PII Fields</h5>
      <p class="text-muted mb-0" style="font-size:13.5px;">Review Personally Identifiable Information (PII) fields tracked for compliance and field-level access control.</p>
    </div>
    <a href="javascript:void(0)" class="fsm-link-green text-nowrap ms-3" onclick="fsmToast('PII Fields Help Guide (static)')">
      <i class="bi bi-question-circle me-1"></i>Help
    </a>
  </div>

  <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
    <select class="form-select form-select-sm" style="width:165px;border-color:#089949;">
      <option selected>Contacts</option>
    </select>
    <div class="position-relative" style="width:230px;">
      <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12px;"></i>
      <input type="text" id="piiSearchInput" class="form-control form-control-sm ps-4" placeholder="Search">
    </div>
  </div>

  <div class="fsm-table-wrap">
    <table class="table fsm-table">
      <thead>
        <tr>
          <th>Label</th>
          <th>Data Type</th>
          <th>API Name</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($rows as $r): ?>
          <tr class="pii-row" data-label="<?= e(strtolower($r['label'] . ' ' . $r['api_name'])) ?>">
            <td class="fw-medium"><?= e($r['label']) ?></td>
            <td><?= e($r['data_type']) ?></td>
            <td><code><?= e($r['api_name']) ?></code></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function () {
  const input = document.getElementById('piiSearchInput');
  if (!input) return;
  input.addEventListener('input', function () {
    const q = this.value.trim().toLowerCase();
    document.querySelectorAll('.pii-row').forEach(function (tr) {
      tr.style.display = (!q || (tr.dataset.label || '').includes(q)) ? '' : 'none';
    });
  });
});
</script>
<?php render_app_end(); ?>
