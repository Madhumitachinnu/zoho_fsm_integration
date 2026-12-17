<?php
// Profile Detail & Permission Matrix Editor mirroring Zoho FSM's 10 permission sections.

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
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Profiles.');
}

if (!$profile) {
    echo '<div class="fsm-card p-5 text-center"><h5>Profile not found</h5><a href="' . e(url_for('setup/profiles/index.php')) . '" class="btn fsm-btn-primary mt-3">Back to Profiles</a></div>';
    render_app_end();
    exit;
}

$isSystem = ((int) $profile['is_system'] === 1);
$disAttr  = $isSystem ? 'disabled' : '';

// Load all permission definitions + current profile allowed flags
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

// Group by section -> module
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
            'actions'        => [], // [action_key => label]
            'allowed'        => ['all' => [], 'own' => [], 'none' => []],
        ];
    }
    $sections[$sec][$mk]['actions'][$r['action_key']] = $r['action_label'];
    if ((int) $r['allowed'] === 1) {
        $sections[$sec][$mk]['allowed'][$r['scope']][] = $r['action_key'];
    }
}
?>
<div class="fsm-card p-0 overflow-hidden">
  <!-- Sticky Top Action Bar -->
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 px-md-4 py-3 border-bottom bg-white">
    <div class="d-flex align-items-center gap-2">
      <h5 class="fw-semibold mb-0">Profile - <?= e($profile['name']) ?></h5>
      <?php if ($isSystem): ?>
        <span class="badge bg-secondary-subtle text-secondary">System Defined</span>
      <?php else: ?>
        <span class="badge bg-success-subtle text-success">Custom</span>
      <?php endif; ?>
    </div>
    <div class="d-flex gap-2">
      <a href="<?= e(url_for('setup/profiles/index.php')) ?>" class="btn fsm-btn-secondary">Cancel</a>
      <button type="button" id="btnSaveProfile" class="btn fsm-btn-primary" <?= $disAttr ?>>Save</button>
    </div>
  </div>

  <!-- Mobile horizontal section jumps -->
  <div class="d-md-none border-bottom px-3 py-2 bg-light overflow-auto" style="white-space:nowrap;">
    <?php $secIdx = 0; foreach (array_keys($sections) as $secName): $secIdx++; ?>
      <a href="#sec_<?= $secIdx ?>" class="badge rounded-pill text-bg-light border text-dark me-1 py-2 px-2 text-decoration-none"><?= e($secName) ?></a>
    <?php endforeach; ?>
  </div>

  <div class="d-flex">
    <!-- Left Anchor Nav -->
    <div class="border-end p-3 d-none d-md-block" style="width:225px;flex-shrink:0;background:#fcfdfe;">
      <?php $secIdx = 0; foreach (array_keys($sections) as $secName): $secIdx++; ?>
        <a href="#sec_<?= $secIdx ?>" class="d-block py-2 px-2 rounded text-dark profile-anchor-link" style="font-size:13.5px;">
          <?= e($secName) ?>
        </a>
      <?php endforeach; ?>
    </div>

    <!-- Main Form Area -->
    <div class="flex-grow-1 p-4" style="min-width:0;">
      <form id="profileEditorForm">
        <input type="hidden" name="profile_id" value="<?= $profileId ?>">

        <div class="row g-3 align-items-start mb-3">
          <div class="col-md-7">
            <div class="row mb-3 align-items-center">
              <label class="col-sm-4 text-sm-end" style="font-size:13.5px;">Profile Name<span class="text-danger">*</span></label>
              <div class="col-sm-8">
                <input type="text" name="name" class="form-control" value="<?= e($profile['name']) ?>" <?= $disAttr ?> required>
              </div>
            </div>
            <div class="row align-items-start">
              <label class="col-sm-4 text-sm-end pt-1" style="font-size:13.5px;">Description</label>
              <div class="col-sm-8">
                <textarea name="description" class="form-control" rows="3" <?= $disAttr ?>><?= e($profile['description']) ?></textarea>
              </div>
            </div>
          </div>
          <div class="col-md-5 d-flex justify-content-md-end align-items-center pt-2 gap-2">
            <span class="text-muted" style="font-size:13.5px;">Territory Based Permission</span>
            <label class="fsm-switch mb-0">
              <input type="checkbox" name="territory_based" value="1" <?= !empty($profile['territory_based']) ? 'checked' : '' ?> <?= $disAttr ?>>
              <span class="fsm-switch-slider"></span>
            </label>
          </div>
        </div>

        <?php if ($isSystem): ?>
          <div class="fsm-system-banner mb-4">
            <i class="bi bi-lock fs-5 text-secondary"></i>
            <span>This is a system-defined profile and you will not be able to modify its permissions. You can clone this profile or create a new one to customize permissions.</span>
          </div>
        <?php endif; ?>

        <!-- Permission Sections -->
        <?php $secIdx = 0; foreach ($sections as $secName => $mods): $secIdx++; ?>
          <div id="sec_<?= $secIdx ?>" class="mb-4">
            <div class="px-3 py-2 fw-semibold border-bottom mb-2" style="background:#f7fafc;font-size:14px;color:#111119;">
              <?= e($secName) ?>
            </div>

            <?php foreach ($mods as $m): ?>
              <?php
                $mk = $m['module_key'];
                $ui = $m['ui_type'];
                $viewLocked = $m['is_view_locked'] === 1;
                $allAllowed = $m['allowed']['all'];
                $ownAllowed = $m['allowed']['own'];
                $noneAllowed = $m['allowed']['none'];
                $isOn = !empty($allAllowed) || !empty($ownAllowed) || !empty($noneAllowed);

                $activeScope = 'all';
                if ($ui === 'scoped_actions' || $ui === 'scope_only') {
                    if (!empty($allAllowed)) $activeScope = 'all';
                    elseif (!empty($ownAllowed)) $activeScope = 'own';
                    elseif ($mk === 'reminders') $activeScope = 'own';
                }
              ?>

              <?php if ($ui === 'toggle'): ?>
                <div class="row align-items-center py-2 px-3 border-bottom perm-module-row" data-module="<?= e($mk) ?>" data-ui="toggle">
                  <div class="col-md-4 fw-normal" style="font-size:13.5px;"><?= e($m['module_label']) ?></div>
                  <div class="col-md-8">
                    <label class="fsm-switch mb-0">
                      <input type="checkbox" class="perm-toggle" data-module="<?= e($mk) ?>" <?= $isOn ? 'checked' : '' ?> <?= $disAttr ?>>
                      <span class="fsm-switch-slider"></span>
                    </label>
                  </div>
                </div>

              <?php elseif ($ui === 'scope_only'): ?>
                <div class="row align-items-center gy-2 py-2 px-3 border-bottom perm-module-row" data-module="<?= e($mk) ?>" data-ui="scope_only">
                  <div class="col-md-4" style="font-size:13.5px;"><?= e($m['module_label']) ?></div>
                  <div class="col-md-3">
                    <select class="form-select form-select-sm perm-scope-select" data-module="<?= e($mk) ?>" <?= $disAttr ?>>
                      <option value="all" <?= $activeScope === 'all' ? 'selected' : '' ?>>All Records</option>
                      <option value="own" <?= $activeScope === 'own' ? 'selected' : '' ?>>Own Records (Self Only)</option>
                    </select>
                  </div>
                </div>

              <?php elseif ($ui === 'flat_actions'): ?>
                <?php
                  $actLabels = array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $noneAllowed);
                  $summary = $isOn ? implode(', ', $actLabels) : '-Disabled-';
                ?>
                <div class="row align-items-center gy-2 py-2 px-3 border-bottom perm-module-row" data-module="<?= e($mk) ?>" data-ui="flat_actions">
                  <div class="col-md-4" style="font-size:13.5px;"><?= e($m['module_label']) ?></div>
                  <div class="col-md-2">
                    <label class="fsm-switch mb-0">
                      <input type="checkbox" class="perm-toggle" data-module="<?= e($mk) ?>" <?= $isOn ? 'checked' : '' ?> <?= $disAttr ?>>
                      <span class="fsm-switch-slider"></span>
                    </label>
                  </div>
                  <div class="col-md-6">
                    <div class="dropdown">
                      <button type="button" class="btn btn-sm btn-light border w-100 text-start d-flex justify-content-between align-items-center perm-actions-btn"
                              data-bs-toggle="dropdown" data-bs-auto-close="outside" <?= (!$isOn && !$isSystem) ? 'disabled' : '' ?>>
                        <span class="text-truncate perm-summary" data-module="<?= e($mk) ?>" data-scope="none"><?= e($summary) ?></span>
                        <i class="bi bi-caret-down-fill ms-2" style="font-size:10px;"></i>
                      </button>
                      <div class="dropdown-menu p-2 shadow-sm" style="min-width:230px;font-size:13px;">
                        <?php foreach ($m['actions'] as $ak => $al): ?>
                          <div class="form-check">
                            <input class="form-check-input perm-action-chk" type="checkbox"
                                   id="chk_<?= e($mk) ?>_none_<?= e($ak) ?>"
                                   data-module="<?= e($mk) ?>" data-scope="none" data-action="<?= e($ak) ?>"
                                   data-label="<?= e($al) ?>"
                                   <?= in_array($ak, $noneAllowed, true) ? 'checked' : '' ?> <?= $disAttr ?>>
                            <label class="form-check-label" for="chk_<?= e($mk) ?>_none_<?= e($ak) ?>"><?= e($al) ?></label>
                          </div>
                        <?php endforeach; ?>
                      </div>
                    </div>
                  </div>
                </div>

              <?php elseif ($ui === 'scoped_actions'): ?>
                <?php
                  $activeActions = $activeScope === 'all' ? $allAllowed : $ownAllowed;
                  $actLabels = array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $activeActions);
                  $summary = $isOn ? (implode(', ', $actLabels) ?: 'Select Actions') : '-Disabled-';
                ?>
                <div class="row align-items-center gy-2 py-2 px-3 border-bottom perm-module-row" data-module="<?= e($mk) ?>" data-ui="scoped_actions" data-view-locked="<?= $viewLocked ? '1' : '0' ?>">
                  <div class="col-md-4" style="font-size:13.5px;"><?= e($m['module_label']) ?></div>
                  <div class="col-md-2">
                    <label class="fsm-switch mb-0">
                      <input type="checkbox" class="perm-toggle" data-module="<?= e($mk) ?>" <?= $isOn ? 'checked' : '' ?> <?= ($disAttr || $viewLocked) ? 'disabled' : '' ?>>
                      <span class="fsm-switch-slider"></span>
                    </label>
                  </div>
                  <div class="col-md-3">
                    <select class="form-select form-select-sm perm-scope-select" data-module="<?= e($mk) ?>" <?= $disAttr ?> style="<?= $isOn ? '' : 'visibility:hidden;' ?>">
                      <?php if ($mk !== 'reminders'): ?>
                        <option value="all" <?= $activeScope === 'all' ? 'selected' : '' ?>>All Records</option>
                      <?php endif; ?>
                      <option value="own" <?= $activeScope === 'own' ? 'selected' : '' ?>>Own Records</option>
                    </select>
                  </div>
                  <div class="col-md-3">
                    <div class="dropdown" style="<?= $isOn ? '' : 'visibility:hidden;' ?>">
                      <button type="button" class="btn btn-sm btn-light border w-100 text-start d-flex justify-content-between align-items-center perm-actions-btn"
                              data-bs-toggle="dropdown" data-bs-auto-close="outside">
                        <span class="text-truncate perm-summary" data-module="<?= e($mk) ?>" data-scope="active"><?= e($summary) ?></span>
                        <i class="bi bi-caret-down-fill ms-2" style="font-size:10px;"></i>
                      </button>
                      <div class="dropdown-menu p-2 shadow-sm" style="min-width:230px;font-size:13px;">
                        <?php foreach ($m['actions'] as $ak => $al): ?>
                          <?php $locked = ($viewLocked && $ak === 'view'); ?>
                          <div class="form-check">
                            <input class="form-check-input perm-action-chk" type="checkbox"
                                   id="chk_<?= e($mk) ?>_<?= e($ak) ?>"
                                   data-module="<?= e($mk) ?>" data-scope="active" data-action="<?= e($ak) ?>"
                                   data-label="<?= e($al) ?>" data-locked="<?= $locked ? '1' : '0' ?>"
                                   <?= in_array($ak, $activeActions, true) ? 'checked' : '' ?>
                                   <?= ($disAttr || $locked) ? 'disabled' : '' ?>>
                            <label class="form-check-label" for="chk_<?= e($mk) ?>_<?= e($ak) ?>"><?= e($al) ?></label>
                          </div>
                        <?php endforeach; ?>
                      </div>
                    </div>
                  </div>
                </div>

              <?php elseif ($ui === 'multi_scope'): ?>
                <?php
                  $allLabels = array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $allAllowed);
                  $ownLabels = array_map(fn($ak) => $m['actions'][$ak] ?? $ak, $ownAllowed);
                ?>
                <div class="py-2 px-3 border-bottom perm-module-row" data-module="<?= e($mk) ?>" data-ui="multi_scope" data-view-locked="<?= $viewLocked ? '1' : '0' ?>">
                  <div class="row align-items-center gy-2 mb-1">
                    <div class="col-md-4" style="font-size:13.5px;"><?= e($m['module_label']) ?></div>
                    <div class="col-md-2">
                      <label class="fsm-switch mb-0">
                        <input type="checkbox" class="perm-toggle" data-module="<?= e($mk) ?>" <?= $isOn ? 'checked' : '' ?> <?= ($disAttr || $viewLocked) ? 'disabled' : '' ?>>
                        <span class="fsm-switch-slider"></span>
                      </label>
                    </div>
                    <div class="col-md-3 text-muted" style="font-size:13px;">All Records</div>
                    <div class="col-md-3">
                      <div class="dropdown">
                        <button type="button" class="btn btn-sm btn-light border w-100 text-start d-flex justify-content-between align-items-center perm-actions-btn"
                                data-bs-toggle="dropdown" data-bs-auto-close="outside">
                          <span class="text-truncate perm-summary" data-module="<?= e($mk) ?>" data-scope="all"><?= !empty($allLabels) ? e(implode(', ', $allLabels)) : '-Disabled-' ?></span>
                          <i class="bi bi-caret-down-fill ms-2" style="font-size:10px;"></i>
                        </button>
                        <div class="dropdown-menu p-2 shadow-sm" style="min-width:230px;font-size:13px;">
                          <?php foreach ($m['actions'] as $ak => $al): ?>
                            <?php $locked = ($viewLocked && $ak === 'view'); ?>
                            <div class="form-check">
                              <input class="form-check-input perm-action-chk" type="checkbox"
                                     id="chk_<?= e($mk) ?>_all_<?= e($ak) ?>"
                                     data-module="<?= e($mk) ?>" data-scope="all" data-action="<?= e($ak) ?>"
                                     data-label="<?= e($al) ?>" data-locked="<?= $locked ? '1' : '0' ?>"
                                     <?= in_array($ak, $allAllowed, true) ? 'checked' : '' ?>
                                     <?= ($disAttr || $locked) ? 'disabled' : '' ?>>
                              <label class="form-check-label" for="chk_<?= e($mk) ?>_all_<?= e($ak) ?>"><?= e($al) ?></label>
                            </div>
                          <?php endforeach; ?>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="row align-items-center gy-2">
                    <div class="col-md-6"></div>
                    <div class="col-md-3 text-muted" style="font-size:13px;">Own Records</div>
                    <div class="col-md-3">
                      <div class="dropdown">
                        <button type="button" class="btn btn-sm btn-light border w-100 text-start d-flex justify-content-between align-items-center perm-actions-btn"
                                data-bs-toggle="dropdown" data-bs-auto-close="outside">
                          <span class="text-truncate perm-summary" data-module="<?= e($mk) ?>" data-scope="own"><?= !empty($ownLabels) ? e(implode(', ', $ownLabels)) : '-Disabled-' ?></span>
                          <i class="bi bi-caret-down-fill ms-2" style="font-size:10px;"></i>
                        </button>
                        <div class="dropdown-menu p-2 shadow-sm" style="min-width:230px;font-size:13px;">
                          <?php foreach ($m['actions'] as $ak => $al): ?>
                            <?php $locked = ($viewLocked && $ak === 'view'); ?>
                            <div class="form-check">
                              <input class="form-check-input perm-action-chk" type="checkbox"
                                     id="chk_<?= e($mk) ?>_own_<?= e($ak) ?>"
                                     data-module="<?= e($mk) ?>" data-scope="own" data-action="<?= e($ak) ?>"
                                     data-label="<?= e($al) ?>" data-locked="<?= $locked ? '1' : '0' ?>"
                                     <?= in_array($ak, $ownAllowed, true) ? 'checked' : '' ?>
                                     <?= ($disAttr || $locked) ? 'disabled' : '' ?>>
                              <label class="form-check-label" for="chk_<?= e($mk) ?>_own_<?= e($ak) ?>"><?= e($al) ?></label>
                            </div>
                          <?php endforeach; ?>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              <?php endif; ?>
            <?php endforeach; ?>
          </div>
        <?php endforeach; ?>
      </form>
    </div>
  </div>
</div>

<script>
window.PROFILE_EDITOR = {
  profileId: <?= $profileId ?>,
  isSystem: <?= $isSystem ? 'true' : 'false' ?>
};
</script>
<?php render_app_end([url_for('setup/profiles/profiles.js')]); ?>
