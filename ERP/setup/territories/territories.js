// Client-side controller for Setup > Workforce > Territories.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const endpoint = cfg.baseUrl + '/setup/territories/territories.php';
  let currentDetailId = 0;

  function canEditTerr() {
    return String($('#territoriesRoot').data('canEdit')) === '1';
  }

  function loadTerritories() {
    const isActive = $('#terrStatusFilter').val();
    const search = $('#terrSearch').val().trim();
    $.getJSON(endpoint, { action: 'list', is_active: isActive, search: search }, function (res) {
      if (!res.success) return;
      const rows = res.data.territories || [];
      $('#terrTotalCount').text('Total Territories : ' + rows.length);
      const $tbody = $('#terrTableBody').empty();
      if (!rows.length) {
        $tbody.html('<tr><td colspan="5" class="text-center py-5 text-muted">No Records Found</td></tr>');
        return;
      }
      rows.forEach(function (t) {
        const resHtml = (t.active_resources || []).slice(0, 2).map(function (r) {
          return `<span class="d-inline-flex align-items-center gap-1 me-2 mb-1">
            <span class="fsm-row-avatar" style="width:24px;height:24px;font-size:11px;"><i class="bi bi-person-fill"></i></span>
            <span>${$('<div>').text(r.full_name).html()}</span>
            <span class="badge bg-light text-secondary border" style="font-size:11px;">Agent</span>
          </span>`;
        }).join('') + (t.active_resources.length > 2 ? `<span class="text-muted small">+${t.active_resources.length - 2} more</span>` : '');

        const $tr = $(`
          <tr style="cursor:pointer;" data-id="${t.id}">
            <td class="fw-medium text-success"><i class="bi bi-geo-alt me-1 text-secondary"></i>${$('<div>').text(t.name).html()}</td>
            <td class="text-muted">${$('<div>').text(t.description || '-').html()}</td>
            <td>${resHtml || '<span class="text-muted">-</span>'}</td>
            <td>${$('<div>').text(t.created_by_name).html()}</td>
            <td>${$('<div>').text(t.created_time_fmt).html()}</td>
          </tr>
        `);
        $tr.on('click', () => openTerritoryDetail(t.id));
        $tbody.append($tr);
      });
    });
  }

  function openTerritoryDetail(id) {
    currentDetailId = id;
    const drawer = bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('territoryDetailDrawer'));
    drawer.show();
    $('#territoryDetailBody').html('<div class="text-center py-5 text-muted">Loading...</div>');

    $.getJSON(endpoint, { action: 'detail', id: id }, function (res) {
      if (!res.success) return;
      const t = res.data.territory;
      const act = res.data.active_resources || [];
      const inact = res.data.inactive_resources || [];
      const canEdit = canEditTerr();

      const actRows = act.length ? act.map(r => `
        <tr>
          <td><a class="text-success fw-medium" href="${cfg.baseUrl}/workforce/users/users_view.php?id=${r.user_id}">${$('<div>').text(r.full_name).html()}</a></td>
          <td><span class="badge bg-light text-dark border">${$('<div>').text(r.profile_name).html()}</span></td>
          <td>${$('<div>').text(r.start_fmt).html()}</td>
          <td>${$('<div>').text(r.end_fmt).html()}</td>
        </tr>`).join('') : '<tr><td colspan="4" class="text-center py-4 text-muted">No Records Found</td></tr>';

      const inactRows = inact.length ? inact.map(r => `
        <tr>
          <td>${$('<div>').text(r.full_name).html()}</td>
          <td>${$('<div>').text(r.profile_name).html()}</td>
          <td>${$('<div>').text(r.start_fmt).html()}</td>
          <td>${$('<div>').text(r.end_fmt).html()}</td>
        </tr>`).join('') : '<tr><td colspan="4" class="text-center py-4 text-muted">No Records Found</td></tr>';

      $('#territoryDetailBody').html(`
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 pb-3 border-bottom mb-3">
          <div>
            <div class="d-flex align-items-center gap-2">
              <h5 class="fw-semibold mb-0">${$('<div>').text(t.name).html()}</h5>
              <span class="badge ${t.is_active == 1 ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}">
                <i class="bi bi-check-circle me-1"></i>${t.is_active == 1 ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div class="text-muted mt-1" style="font-size:13px;">
              <span class="me-3"><i class="bi bi-people me-1"></i>${String(act.length).padStart(2, '0')}</span>
              <span class="me-3"><i class="bi bi-person me-1"></i>${$('<div>').text(t.created_by_name).html()}</span>
              <span><i class="bi bi-calendar3 me-1"></i>${$('<div>').text(t.created_time_fmt).html()}</span>
            </div>
          </div>
          ${canEdit ? `
            <div class="btn-group">
              <button type="button" class="btn fsm-btn-primary btn-sm" id="btnOpenAddResource">Add Resource</button>
              <button type="button" class="btn fsm-btn-primary btn-sm dropdown-toggle dropdown-toggle-split" data-bs-toggle="dropdown"></button>
              <ul class="dropdown-menu dropdown-menu-end" style="font-size:13.5px;">
                <li><a class="dropdown-item" href="javascript:void(0)" id="btnEditThisTerr">Edit Territory</a></li>
                <li><a class="dropdown-item" href="javascript:void(0)" id="btnToggleThisTerr">${t.is_active == 1 ? 'Deactivate' : 'Activate'}</a></li>
              </ul>
            </div>` : ''}
        </div>

        <ul class="nav nav-tabs mb-3" role="tablist">
          <li class="nav-item"><button class="nav-link active" data-bs-toggle="tab" data-bs-target="#terrResTab" type="button">Resources</button></li>
          <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#terrOverviewTab" type="button">Overview</button></li>
        </ul>

        <div class="tab-content">
          <div class="tab-pane fade show active" id="terrResTab">
            <h6 class="fw-semibold mb-2" style="font-size:13.5px;">Active Resource</h6>
            <div class="fsm-table-wrap mb-4">
              <table class="table fsm-table">
                <thead><tr><th>Full Name</th><th>Type</th><th>Start Date</th><th>End Date</th></tr></thead>
                <tbody>${actRows}</tbody>
              </table>
            </div>
            <h6 class="fw-semibold mb-2" style="font-size:13.5px;">Inactive Resource</h6>
            <div class="fsm-table-wrap">
              <table class="table fsm-table">
                <thead><tr><th>Full Name</th><th>Type</th><th>Start Date</th><th>End Date</th></tr></thead>
                <tbody>${inactRows}</tbody>
              </table>
            </div>
          </div>
          <div class="tab-pane fade" id="terrOverviewTab">
            <div class="row g-3" style="font-size:13.5px;">
              <div class="col-4 text-muted">Description</div><div class="col-8">${$('<div>').text(t.description || '--').html()}</div>
              <div class="col-4 text-muted">Street</div><div class="col-8">${$('<div>').text(t.street || '--').html()}</div>
              <div class="col-4 text-muted">City</div><div class="col-8">${$('<div>').text(t.city || '--').html()}</div>
              <div class="col-4 text-muted">State</div><div class="col-8">${$('<div>').text(t.state || '--').html()}</div>
              <div class="col-4 text-muted">Zip Code</div><div class="col-8">${$('<div>').text(t.zip || '--').html()}</div>
              <div class="col-4 text-muted">Country</div><div class="col-8">${$('<div>').text(t.country || '--').html()}</div>
              <div class="col-4 text-muted">Auto-Assign Cities</div><div class="col-8">${$('<div>').text(t.auto_assign_cities || '--').html()}</div>
            </div>
          </div>
        </div>
      `);

      $('#btnOpenAddResource').on('click', function () {
        $('#addResTerrId').val(t.id);
        $('#addResourceForm')[0].reset();
        const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        $('#addResStart').val(nowLocal);
        bootstrap.Modal.getOrCreateInstance(document.getElementById('addResourceModal')).show();
      });

      $('#btnEditThisTerr').on('click', function () {
        $('#terrId').val(t.id);
        $('#terrName').val(t.name);
        $('#terrDesc').val(t.description || '');
        $('#terrStreet').val(t.street || '');
        $('#terrCity').val(t.city || '');
        $('#terrState').val(t.state || '');
        $('#terrZip').val(t.zip || '');
        $('#terrCountry').val(t.country || '');
        $('#terrCities').val(t.auto_assign_cities || '');
        $('#territoryDrawerTitle').text('Edit Territory');
        $('#btnSaveTerritory').text('Save');
        drawer.hide();
        bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('territoryDrawer')).show();
      });

      $('#btnToggleThisTerr').on('click', function () {
        window.fsmPost(endpoint + '?action=toggle_status', { id: t.id, is_active: t.is_active == 1 ? 0 : 1 })
          .done(function (r) {
            window.fsmToast(r.message, !r.success);
            if (r.success) {
              drawer.hide();
              loadTerritories();
            }
          });
      });
    });
  }

  $(function () {
    loadTerritories();
    $('#terrStatusFilter').on('change', loadTerritories);
    $('#terrSearch').on('input', loadTerritories);

    $('#btnNewTerritory').on('click', function () {
      $('#territoryForm')[0].reset();
      $('#terrId').val('');
      $('#territoryDrawerTitle').text('Create Territory');
      $('#btnSaveTerritory').text('Create');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('territoryDrawer')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1') {
      $('#btnNewTerritory').trigger('click');
    }

    $('#territoryForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('territoryDrawer')).hide();
            loadTerritories();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save territory', true));
    });

    $('#addResourceForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=add_resource', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('addResourceModal')).hide();
            openTerritoryDetail(currentDetailId);
            loadTerritories();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to add resource', true));
    });
  });
})(jQuery);
