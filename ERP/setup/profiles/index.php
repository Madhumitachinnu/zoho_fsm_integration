<?php
// Setup > Security Control > Profiles list (default Setup Home landing page) and Clone a Profile modal.

declare(strict_types=1);

require_once __DIR__ . '/../../includes/layout.php';

render_app_start([
    'title'         => 'Profiles - Security Control | Zoho FSM',
    'is_setup'      => true,
    'setup_active'  => 'profiles',
    'parent_crumb'  => 'Security Control',
    'current_crumb' => 'Profiles',
]);

if (!can_manage_profiles()) {
    render_access_denied_page('Only the Administrator profile can manage Profiles.');
}

$profiles = org_query('SELECT * FROM profiles WHERE org_id = :org_id ORDER BY is_system DESC, profile_id ASC')->fetchAll();
?>
<div class="fsm-card p-4">
  <div class="d-flex justify-content-between align-items-start mb-3">
    <div>
      <h5 class="fw-semibold mb-1" style="color:#111119;">Profiles</h5>
      <p class="text-muted mb-0" style="font-size:13.5px;">Add and manage users of your field service organization here. Manage your field service operations efficiently by assigning Profiles, Crew, Territories and Skills to the users.</p>
    </div>
    <a href="javascript:void(0)" class="fsm-link-green text-nowrap ms-3" onclick="fsmToast('Profiles Help Guide (static)')">
      <i class="bi bi-question-circle me-1"></i>Help
    </a>
  </div>

  <div class="d-flex justify-content-end mb-3">
    <button type="button" class="btn fsm-btn-primary" id="btnNewProfile">New Profile</button>
  </div>

  <div class="fsm-table-wrap">
    <div class="table-responsive">
      <table class="table fsm-table">
        <thead>
          <tr>
            <th>Profile Name</th>
            <th>Description</th>
            <th>Created Time</th>
            <th>Modified Time</th>
            <th style="width:60px;"></th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($profiles as $p): ?>
            <tr class="fsm-profile-row">
              <td>
                <a href="<?= e(url_for('setup/profiles/edit.php?id=' . (int) $p['profile_id'])) ?>" class="fw-medium text-dark fsm-profile-name-link">
                  <?= e($p['name']) ?>
                </a>
                <?php if (!$p['is_system']): ?>
                  <span class="badge bg-success-subtle text-success ms-1" style="font-size:11px;">Custom</span>
                <?php endif; ?>
              </td>
              <td class="text-muted" style="max-width:480px;"><?= e($p['description'] ?: '-') ?></td>
              <td><?= $p['is_system'] ? '-' : e(format_fsm_dt($p['created_at'])) ?></td>
              <td><?= $p['modified_at'] ? e(format_fsm_dt($p['modified_at'])) : '-' ?></td>
              <td class="text-end">
                <div class="dropdown fsm-row-hover-btn">
                  <button type="button" class="btn btn-sm btn-light border rounded-circle p-0" style="width:28px;height:28px;" data-bs-toggle="dropdown">
                    <i class="bi bi-three-dots-vertical"></i>
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end" style="font-size:13.5px;">
                    <li><a class="dropdown-item btn-clone-profile" href="javascript:void(0)" data-id="<?= (int) $p['profile_id'] ?>"><i class="bi bi-copy me-2"></i>Clone</a></li>
                    <li><a class="dropdown-item" href="<?= e(url_for('setup/profiles/edit.php?id=' . (int) $p['profile_id'])) ?>"><i class="bi bi-eye me-2"></i><?= $p['is_system'] ? 'View Permissions' : 'Edit Permissions' ?></a></li>
                  </ul>
                </div>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>

<!-- Clone a Profile Modal -->
<div class="modal fade" id="cloneProfileModal" tabindex="-1">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header border-0 pb-1">
        <div class="d-flex align-items-center gap-2">
          <span class="text-success fs-5"><i class="bi bi-person-plus"></i></span>
          <h6 class="modal-title fw-semibold mb-0">Clone a Profile</h6>
        </div>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <form id="cloneProfileForm">
        <div class="modal-body pt-3">
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Profile to clone</label>
            <div class="col-sm-8">
              <select name="source_profile_id" id="cloneSourceProfile" class="form-select fsm-required" required>
                <option value="">Select</option>
                <?php foreach ($profiles as $p): ?>
                  <option value="<?= (int) $p['profile_id'] ?>"><?= e($p['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="row mb-3 align-items-center">
            <label class="col-sm-4 text-sm-end text-muted" style="font-size:13.5px;">Profile Name</label>
            <div class="col-sm-8">
              <input type="text" name="name" id="cloneProfileName" class="form-control fsm-required" required>
            </div>
          </div>
          <div class="row mb-2 align-items-start">
            <label class="col-sm-4 text-sm-end text-muted pt-1" style="font-size:13.5px;">Description</label>
            <div class="col-sm-8">
              <textarea name="description" id="cloneProfileDesc" class="form-control" rows="3"></textarea>
            </div>
          </div>
        </div>
        <div class="modal-footer border-0">
          <button type="button" class="btn fsm-btn-secondary" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn fsm-btn-primary">Create</button>
        </div>
      </form>
    </div>
  </div>
</div>

<?php render_app_end([url_for('setup/profiles/profiles.js')]); ?>
