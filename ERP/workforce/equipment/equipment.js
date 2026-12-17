// Client-side controller for Workforce > Equipment list and detail pages.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const base = cfg.baseUrl + '/workforce/equipment/ajax';
  let cachedRows = [];

  function loadEquipment() {
    if (!$('#eqTableBody').length) return;
    $.getJSON(base + '/list.php', {
      status: $('#eqStatusFilter').val(),
      type: $('#eqTypeFilter').val(),
      search: $('#eqSearch').val().trim()
    }, function (res) {
      if (!res.success) return;
      cachedRows = res.data.equipment || [];
      $('#eqTotalLabel').text('Total Equipment : ' + cachedRows.length);
      const $tbody = $('#eqTableBody').empty();
      const perms = window.EQ_PERMS || {};
      const colSpan = (perms.canEdit || perms.canDelete) ? 9 : 8;
      if (!cachedRows.length) {
        $tbody.html(`<tr><td colspan="${colSpan}" class="text-center py-5 text-muted">No Records Found</td></tr>`);
        return;
      }
      cachedRows.forEach(function (eq) {
        const viewUrl = cfg.baseUrl + '/workforce/equipment/view.php?id=' + eq.equipment_id;
        const badgeCls = eq.status === 'Active' ? 'bg-success-subtle text-success'
          : (eq.status === 'Under Maintenance' ? 'bg-warning-subtle text-dark' : 'bg-secondary-subtle text-secondary');
        const actTd = (perms.canEdit || perms.canDelete) ? `
          <td class="text-end text-nowrap">
            ${perms.canEdit ? `<button type="button" class="btn btn-sm btn-link text-success p-0 me-2 btn-edit-eq" data-id="${eq.equipment_id}">Edit</button>` : ''}
            ${perms.canDelete ? `<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-eq" data-id="${eq.equipment_id}">Delete</button>` : ''}
          </td>` : '';
        $tbody.append(`
          <tr>
            <td><a href="${viewUrl}" class="fw-medium text-success">${$('<div>').text(eq.name).html()}</a></td>
            <td>${$('<div>').text(eq.type || '-').html()}</td>
            <td><span class="badge ${badgeCls}">${$('<div>').text(eq.status).html()}</span></td>
            <td>${$('<div>').text(eq.serial_number || '-').html()}</td>
            <td>${$('<div>').text(eq.model_number || '-').html()}</td>
            <td>${$('<div>').text(eq.warranty_status || '-').html()}</td>
            <td>${$('<div>').text(eq.purchase_date_fmt).html()}</td>
            <td>${$('<div>').text(eq.created_time_fmt).html()}</td>
            ${actTd}
          </tr>
        `);
      });
    });
  }

  $(function () {
    loadEquipment();
    $('#eqStatusFilter, #eqTypeFilter').on('change', loadEquipment);
    $('#eqSearch').on('input', loadEquipment);

    $('#btnCreateEquipmentEmpty, #btnCreateEquipmentHeader').on('click', function () {
      $('#equipmentForm')[0].reset();
      $('#eqId').val('');
      $('#eqStatus').val('Active');
      $('#eqType').val('Power Tools');
      $('#eqWarrantyStatus').val('Active');
      $('#eqDrawerTitle').text('Create Equipment');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1' && $('#equipmentDrawer').length && !window.DETAIL_EQ_ID) {
      $('#btnCreateEquipmentEmpty, #btnCreateEquipmentHeader').first().trigger('click');
    }

    $(document).on('click', '.btn-edit-eq', function () {
      const id = $(this).data('id');
      const eq = cachedRows.find(r => r.equipment_id == id);
      if (!eq) return;
      $('#eqId').val(eq.equipment_id);
      $('#eqName').val(eq.name);
      $('#eqDesc').val(eq.description || '');
      $('#eqStatus').val(eq.status || '');
      $('#eqType').val(eq.type || '');
      $('#eqSerial').val(eq.serial_number || '');
      $('#eqModel').val(eq.model_number || '');
      $('#eqWarrantyStatus').val(eq.warranty_status || '');
      $('#eqWarrantyExpiry').val(eq.warranty_expiry_date || '');
      $('#eqPurchaseDate').val(eq.purchase_date || '');
      $('#eqDrawerTitle').text('Edit Equipment');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).show();
    });

    $(document).on('click', '.btn-del-eq', function () {
      if (!confirm('Delete this equipment record?')) return;
      window.fsmPost(base + '/delete.php', { equipment_id: $(this).data('id') })
        .done(res => {
          window.fsmToast(res.message, !res.success);
          if (res.success) loadEquipment();
        });
    });

    $('#equipmentForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(base + '/save.php', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).hide();
            window.location.reload();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save equipment', true));
    });

    if (window.DETAIL_EQ_ID) {
      $('#btnEditEqDetail').on('click', function () {
        bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).show();
      });
      $('#btnDelEqDetail').on('click', function () {
        if (!confirm('Delete this equipment record?')) return;
        window.fsmPost(base + '/delete.php', { equipment_id: $(this).data('id') })
          .done(res => {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.href = cfg.baseUrl + '/workforce/equipment/index.php';
          });
      });
    }
  });
})(jQuery);
