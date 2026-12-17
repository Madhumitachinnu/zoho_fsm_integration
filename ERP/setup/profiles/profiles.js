// Client-side controller for Profiles list, Clone modal, and live Zoho permission dependency rules.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const base = cfg.baseUrl + '/setup/profiles/ajax';

  function refreshRowSummary($row) {
    const ui = $row.data('ui');
    const mod = $row.data('module');
    if (ui === 'scoped_actions') {
      const isOn = $row.find('.perm-toggle').is(':checked');
      $row.find('.perm-scope-select').css('visibility', isOn ? 'visible' : 'hidden');
      $row.find('.dropdown').css('visibility', isOn ? 'visible' : 'hidden');
      const labels = [];
      $row.find('.perm-action-chk:checked').each(function () {
        labels.push($(this).data('label'));
      });
      $row.find('.perm-summary').text(isOn ? (labels.join(', ') || 'Select Actions') : '-Disabled-');
    } else if (ui === 'flat_actions') {
      const isOn = $row.find('.perm-toggle').is(':checked');
      $row.find('.perm-actions-btn').prop('disabled', !isOn || window.PROFILE_EDITOR.isSystem);
      const labels = [];
      $row.find('.perm-action-chk:checked').each(function () {
        labels.push($(this).data('label'));
      });
      $row.find('.perm-summary').text(isOn ? (labels.join(', ') || '-Disabled-') : '-Disabled-');
    } else if (ui === 'multi_scope') {
      ['all', 'own'].forEach(function (sc) {
        const labels = [];
        $row.find('.perm-action-chk[data-scope="' + sc + '"]:checked').each(function () {
          labels.push($(this).data('label'));
        });
        $row.find('.perm-summary[data-scope="' + sc + '"]').text(labels.join(', ') || '-Disabled-');
      });
    }
  }

  function isActionChecked(mod, act) {
    const $row = $('.perm-module-row[data-module="' + mod + '"]');
    if (!$row.length) return false;
    const ui = $row.data('ui');
    if (ui === 'toggle') return $row.find('.perm-toggle').is(':checked');
    if (ui === 'scoped_actions' || ui === 'flat_actions') {
      if (!$row.find('.perm-toggle').is(':checked')) return false;
    }
    return $row.find('.perm-action-chk[data-action="' + act + '"]:checked').length > 0;
  }

  function setActionChecked(mod, act, checked) {
    const $row = $('.perm-module-row[data-module="' + mod + '"]');
    if (!$row.length) return;
    if ($row.data('ui') === 'toggle') {
      $row.find('.perm-toggle').prop('checked', checked);
    } else {
      if (checked && !$row.find('.perm-toggle').is(':checked')) {
        $row.find('.perm-toggle').prop('checked', true);
      }
      $row.find('.perm-action-chk[data-action="' + act + '"]').each(function () {
        if ($(this).data('locked') != 1) {
          $(this).prop('checked', checked);
        }
      });
      if (!checked && $row.find('.perm-action-chk:checked').length === 0 && $row.data('view-locked') != 1) {
        $row.find('.perm-toggle').prop('checked', false);
      }
    }
    refreshRowSummary($row);
  }

  function disableWholeModule(mod) {
    const $row = $('.perm-module-row[data-module="' + mod + '"]');
    if (!$row.length) return;
    $row.find('.perm-toggle').prop('checked', false);
    $row.find('.perm-action-chk').each(function () {
      if ($(this).data('locked') != 1) $(this).prop('checked', false);
    });
    refreshRowSummary($row);
  }

  // Enforce Zoho FSM dependency rules live in the browser
  function enforceDependencyRules(changedMod, changedAct, changedChecked) {
    if (window.PROFILE_EDITOR && window.PROFILE_EDITOR.isSystem) return;

    // Mutual dependency: Time Sheets Create <-> Service Appointments Start Work
    if (changedMod === 'time_sheets' && changedAct === 'create') {
      setActionChecked('service_appointments', 'start_work', changedChecked);
    } else if (changedMod === 'service_appointments' && changedAct === 'start_work') {
      setActionChecked('time_sheets', 'create', changedChecked);
    }

    // Mutual dependency: Time Sheets Edit <-> Service Appointments Complete Work
    if (changedMod === 'time_sheets' && changedAct === 'edit') {
      setActionChecked('service_appointments', 'complete_work', changedChecked);
    } else if (changedMod === 'service_appointments' && changedAct === 'complete_work') {
      setActionChecked('time_sheets', 'edit', changedChecked);
    }

    if (!isActionChecked('estimates', 'create')) {
      setActionChecked('requests', 'convert_to_estimate', false);
    }
    if (!isActionChecked('work_orders', 'create')) {
      setActionChecked('requests', 'convert_to_work_order', false);
      setActionChecked('estimates', 'convert_to_work_order', false);
      disableWholeModule('dispatch_console');
    }
    if (!isActionChecked('service_appointments', 'create') || !isActionChecked('service_appointments', 'edit')) {
      disableWholeModule('dispatch_console');
    }
    if (!isActionChecked('work_orders', 'edit_line_items')) {
      setActionChecked('service_appointments', 'edit', false);
      disableWholeModule('dispatch_console');
    }
    if (!isActionChecked('show_pricing', 'access')) {
      setActionChecked('requests', 'create', false);
      setActionChecked('estimates', 'create', false);
      setActionChecked('estimates', 'send_estimate', false);
      setActionChecked('services_and_parts', 'create', false);
      disableWholeModule('invoices');
      disableWholeModule('reports');
      disableWholeModule('scheduled_maintenances');
      disableWholeModule('data_export');
      disableWholeModule('webforms');
    }
    const umRow = $('.perm-module-row[data-module="user_management"]');
    if (umRow.length && (!umRow.find('.perm-toggle').is(':checked') || umRow.find('.perm-action-chk:checked').length === 0)) {
      setActionChecked('crew', 'create', false);
      setActionChecked('crew', 'edit', false);
    }
  }

  function collectMatrix() {
    const matrix = {};
    $('.perm-module-row').each(function () {
      const $row = $(this);
      const mod = $row.data('module');
      const ui = $row.data('ui');
      matrix[mod] = {};

      if (ui === 'toggle') {
        matrix[mod].none = { access: $row.find('.perm-toggle').is(':checked') };
      } else if (ui === 'scope_only') {
        const sc = $row.find('.perm-scope-select').val();
        matrix[mod][sc] = { view: true };
      } else if (ui === 'flat_actions') {
        const isOn = $row.find('.perm-toggle').is(':checked');
        matrix[mod].none = {};
        $row.find('.perm-action-chk').each(function () {
          matrix[mod].none[$(this).data('action')] = isOn && $(this).is(':checked');
        });
      } else if (ui === 'scoped_actions') {
        const isOn = $row.find('.perm-toggle').is(':checked');
        const sc = $row.find('.perm-scope-select').val() || 'own';
        matrix[mod][sc] = {};
        $row.find('.perm-action-chk').each(function () {
          matrix[mod][sc][$(this).data('action')] = isOn && $(this).is(':checked');
        });
      } else if (ui === 'multi_scope') {
        const isOn = $row.find('.perm-toggle').is(':checked');
        matrix[mod].all = {};
        matrix[mod].own = {};
        $row.find('.perm-action-chk').each(function () {
          const sc = $(this).data('scope');
          matrix[mod][sc][$(this).data('action')] = isOn && $(this).is(':checked');
        });
      }
    });
    return matrix;
  }

  $(function () {
    // Profiles List: Clone modal
    $('#btnNewProfile').on('click', function () {
      $('#cloneProfileForm')[0].reset();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('cloneProfileModal')).show();
    });

    $('.btn-clone-profile').on('click', function () {
      $('#cloneProfileForm')[0].reset();
      $('#cloneSourceProfile').val($(this).data('id'));
      bootstrap.Modal.getOrCreateInstance(document.getElementById('cloneProfileModal')).show();
    });

    $('#cloneProfileForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(base + '/clone.php', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success && res.data && res.data.id) {
            window.location.href = cfg.baseUrl + '/setup/profiles/edit.php?id=' + res.data.id;
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Clone failed', true));
    });

    // Profile Editor
    if ($('#profileEditorForm').length) {
      $('.perm-toggle').on('change', function () {
        const $row = $(this).closest('.perm-module-row');
        const mod = $row.data('module');
        const checked = $(this).is(':checked');
        if (checked && $row.find('.perm-action-chk:checked').length === 0) {
          $row.find('.perm-action-chk[data-action="view"]').prop('checked', true);
          if ($row.find('.perm-action-chk:checked').length === 0) {
            $row.find('.perm-action-chk').first().prop('checked', true);
          }
        }
        refreshRowSummary($row);
        enforceDependencyRules(mod, 'access', checked);
      });

      $('.perm-action-chk').on('change', function () {
        const $row = $(this).closest('.perm-module-row');
        const mod = $row.data('module');
        const act = $(this).data('action');
        const checked = $(this).is(':checked');
        if ($row.find('.perm-action-chk:checked').length === 0 && $row.data('view-locked') != 1) {
          $row.find('.perm-toggle').prop('checked', false);
        }
        refreshRowSummary($row);
        enforceDependencyRules(mod, act, checked);
      });

      $('#btnSaveProfile').on('click', function () {
        const payload = {
          profile_id: window.PROFILE_EDITOR.profileId,
          name: $('input[name="name"]').val(),
          description: $('textarea[name="description"]').val(),
          territory_based: $('input[name="territory_based"]').is(':checked') ? 1 : 0,
          permissions_json: JSON.stringify(collectMatrix())
        };
        window.fsmPost(base + '/save.php', payload)
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) {
              setTimeout(() => window.location.reload(), 600);
            }
          })
          .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
      });
    }
  });
})(jQuery);
