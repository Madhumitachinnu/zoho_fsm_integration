<?php
// Stretch: Setup > Security Control > Field Level Permissions matrix page.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Field Level Permissions - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'field_level_permissions',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'Field Level Permissions',
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Field Level Permissions.');
}

$profiles = get_all_profiles();
$selectedModule = (string) ($_GET['module'] ?? 'Companies');
$allowedModules = ['Companies', 'Contacts'];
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

$subTabs = $selectedModule === 'Companies' ? ['companies' => 'Companies', 'addresses' => 'Addresses'] : ['contacts' => 'Contacts'];
$activeTab = (string) ($_GET['tab'] ?? array_key_first($subTabs));
if (!isset($subTabs[$activeTab])) {
    $activeTab = array_key_first($subTabs);
}

$fpStmt = org_query(
    'SELECT * FROM field_permissions WHERE org_id = :org_id AND profile_id = :pid AND module = :mod AND sub_tab = :tab ORDER BY is_pii ASC, id ASC',
    [':pid' => $selectedProfileId, ':mod' => $selectedModule, ':tab' => $activeTab]
);
$fields = $fpStmt->fetchAll();
?>
<div class="fsm-card p-4">
  <h5 class="fw-semibold mb-1" style="color:#111119;">Field Permissions</h5>
  <p class="text-muted mb-3" style="font-size:13.5px;">
    For a custom profile, manage access control to specific data fields by setting field-level permissions. By carefully managing these permissions, you can ensure that your data is accessible to only the intended users.
  </p>

  <form method="get" class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <div class="d-flex flex-wrap align-items-center gap-2">
      <select name="module" class="form-select form-select-sm" style="width:165px;border-color:#089949;" onchange="this.form.submit()">
        <?php foreach ($allowedModules as $m): ?>
          <option value="<?= e($m) ?>" <?= $selectedModule === $m ? 'selected' : '' ?>><?= e($m) ?></option>
        <?php endforeach; ?>
      </select>
      <select name="profile_id" class="form-select form-select-sm" style="width:190px;" onchange="this.form.submit()">
        <?php foreach ($profiles as $p): ?>
          <option value="<?= (int) $p['profile_id'] ?>" <?= (int) $p['profile_id'] === $selectedProfileId ? 'selected' : '' ?>><?= e($p['name']) ?></option>
        <?php endforeach; ?>
      </select>
      <div class="position-relative" style="width:210px;">
        <i class="bi bi-search position-absolute top-50 translate-middle-y text-muted" style="left:10px;font-size:12px;"></i>
        <input type="text" id="fpSearchInput" class="form-control form-control-sm ps-4" placeholder="Search">
      </div>
    </div>
    <button type="button" id="btnSaveFieldPerms" class="btn fsm-btn-primary" <?= $isSystem ? 'disabled' : '' ?>>Save</button>
  </form>

  <?php if ($isSystem): ?>
    <div class="fsm-system-banner mb-3">
      <i class="bi bi-lock text-secondary"></i>
      <span>System-defined profiles are read-only. Clone a profile first to customize field-level permissions.</span>
    </div>
  <?php endif; ?>

  <?php if (count($subTabs) > 1): ?>
    <div class="btn-group mb-3" role="group">
      <?php foreach ($subTabs as $tk => $tl): ?>
        <a href="?module=<?= urlencode($selectedModule) ?>&profile_id=<?= $selectedProfileId ?>&tab=<?= urlencode($tk) ?>"
           class="btn btn-sm <?= $activeTab === $tk ? 'fsm-btn-primary' : 'fsm-btn-secondary' ?>">
          <?= e($tl) ?>
        </a>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>

  <div class="fsm-table-wrap">
    <table class="table fsm-table">
      <thead>
        <tr>
          <th style="width:40%;">Fields</th>
          <th class="text-center">Read And Write</th>
          <th class="text-center">Read Only</th>
          <th class="text-center">Don't Show</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($fields)): ?>
          <tr><td colspan="4" class="text-center py-4 text-muted">No fields configured for this tab.</td></tr>
        <?php else: ?>
          <?php $piiHeaderShown = false; foreach ($fields as $f): ?>
            <?php if ((int) $f['is_pii'] === 1 && !$piiHeaderShown): $piiHeaderShown = true; ?>
              <tr class="table-light">
                <td colspan="4" class="fw-semibold" style="font-size:13px;">
                  PII Fields <i class="bi bi-info-circle text-muted ms-1" title="Personally Identifiable Information"></i>
                </td>
              </tr>
            <?php endif; ?>
            <tr class="fp-field-row" data-label="<?= e(strtolower($f['field_label'])) ?>">
              <td>
                <span class="<?= (int) $f['is_pii'] === 1 ? 'ps-3' : '' ?>"><?= e($f['field_label']) ?></span>
                <?php if ((int) $f['is_required'] === 1): ?><span class="text-danger ms-1">*</span><?php endif; ?>
              </td>
              <?php foreach (['read_write', 'read_only', 'dont_show'] as $acc): ?>
                <?php $lockedHide = ($acc === 'dont_show' && (int) $f['is_required'] === 1); ?>
                <td class="text-center">
                  <input class="form-check-input fp-radio" type="radio"
                         name="fp_<?= (int) $f['id'] ?>"
                         data-id="<?= (int) $f['id'] ?>"
                         value="<?= e($acc) ?>"
                         <?= $f['access'] === $acc ? 'checked' : '' ?>
                         <?= ($isSystem || $lockedHide) ? 'disabled' : '' ?>>
                </td>
              <?php endforeach; ?>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function () {
  const search = document.getElementById('fpSearchInput');
  if (search) {
    search.addEventListener('input', function () {
      const q = this.value.trim().toLowerCase();
      document.querySelectorAll('.fp-field-row').forEach(function (tr) {
        tr.style.display = (!q || (tr.dataset.label || '').includes(q)) ? '' : 'none';
      });
    });
  }

  $('#btnSaveFieldPerms').on('click', function () {
    const updates = {};
    $('.fp-radio:checked').each(function () {
      updates[$(this).data('id')] = $(this).val();
    });
    window.fsmPost(window.APP_CONFIG.baseUrl + '/setup/profiles/ajax/save_field_permissions.php', {
      profile_id: <?= $selectedProfileId ?>,
      updates_json: JSON.stringify(updates)
    }).done(function (res) {
      window.fsmToast(res.message, !res.success);
    }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save', true));
  });
});
</script>
<?php render_app_end(); ?>
