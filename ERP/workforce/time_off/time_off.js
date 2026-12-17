// Client-side controller for Workforce > Time Off (list, filters, Date/DateTime switching, SR picker).

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const base = cfg.baseUrl + '/workforce/time_off/ajax';
  let cachedRows = [];

  function syncDateInputMode(type, startVal, endVal) {
    const isDateOnly = (type === 'Date');
    $('#lblToStart').text(isDateOnly ? 'Start Date' : 'Start Date Time');
    $('#lblToEnd').text(isDateOnly ? 'End Date' : 'End Date Time');
    $('#toStartInput').attr('type', isDateOnly ? 'date' : 'datetime-local');
    $('#toEndInput').attr('type', isDateOnly ? 'date' : 'datetime-local');
    if (startVal) $('#toStartInput').val(isDateOnly ? startVal.slice(0, 10) : startVal.replace(' ', 'T').slice(0, 16));
    if (endVal) $('#toEndInput').val(isDateOnly ? endVal.slice(0, 10) : endVal.replace(' ', 'T').slice(0, 16));
  }

  function loadTimeOff() {
    if (!$('#toTableBody').length) return;
    $.getJSON(base + '/list.php', {
      scope: $('#toScopeView').val(),
      code: $('#toFilterCode').val().trim(),
      type: $('#toFilterType').val(),
      resource: $('#toFilterResource').val().trim()
    }, function (res) {
      if (!res.success) return;
      cachedRows = res.data.records || [];
      $('#toTotalLabel').text('Total Time Off : ' + cachedRows.length);
      const $tbody = $('#toTableBody').empty();
      if (!cachedRows.length) {
        $tbody.html('<tr><td colspan="10" class="text-center py-5 text-muted">No Records Found</td></tr>');
        return;
      }
      const p = window.TO_PERMS || {};
      cachedRows.forEach(function (r) {
        const isOwn = (r.user_id == p.currentUserId);
        const canEdit = p.canEditAll || (isOwn && p.canEditOwn);
        const canDel  = p.canDelAll || (isOwn && p.canDelOwn);
        const viewUrl = cfg.baseUrl + '/workforce/time_off/view.php?id=' + r.time_off_id;
        $tbody.append(`
          <tr>
            <td><a href="${viewUrl}" class="fw-medium text-success">${$('<div>').text(r.time_off_code).html()}</a></td>
            <td>${$('<div>').text(r.resource_name).html()}</td>
            <td>${$('<div>').text(r.time_off_type).html()}</td>
            <td>${$('<div>').text(r.start_fmt).html()}</td>
            <td>${$('<div>').text(r.end_fmt).html()}</td>
            <td>${$('<div>').text(r.reason_name).html()}</td>
            <td class="text-muted">${$('<div>').text(r.comments || '-').html()}</td>
            <td>${$('<div>').text(r.created_by_name).html()}</td>
            <td>${$('<div>').text(r.created_time_fmt).html()}</td>
            <td class="text-end text-nowrap">
              ${canEdit ? `<button type="button" class="btn btn-sm btn-link text-success p-0 me-2 btn-edit-to" data-id="${r.time_off_id}">Edit</button>` : ''}
              ${canDel ? `<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-to" data-id="${r.time_off_id}">Delete</button>` : ''}
            </td>
          </tr>
        `);
      });
    });
  }

  $(function () {
    loadTimeOff();
    $('#toScopeView').on('change', loadTimeOff);
    $('#btnApplyToFilter').on('click', loadTimeOff);
    $('#btnClearToFilter').on('click', function () {
      $('#toFilterCode, #toFilterResource').val('');
      $('#toFilterType').val('');
      loadTimeOff();
    });

    if (window.innerWidth < 992) $('#toFilterPanel').addClass('is-hidden');
    $('#btnToggleToFilter').on('click', () => $('#toFilterPanel').toggleClass('is-hidden'));

    $('#toType').on('change', function () {
      syncDateInputMode($(this).val());
    });

    $('#btnCreateToEmpty, #btnCreateToHeader').on('click', function () {
      $('#timeOffForm')[0].reset();
      $('#toId').val('');
      $('#toType').val('DateTime');
      syncDateInputMode('DateTime');
      const p = window.TO_PERMS || {};
      if (!p.canCreateAll) {
        $('#toUserId').val(p.currentUserId);
        $('#toUserDisplay').val(p.currentUserName);
      } else {
        $('#toUserId').val('');
        $('#toUserDisplay').val('');
      }
      $('#toDrawerTitle').text('Create Time Off');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('timeOffDrawer')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1' && $('#timeOffDrawer').length) {
      $('#btnCreateToEmpty, #btnCreateToHeader').first().trigger('click');
    }

    // Service Resource Lookup Modal
    $('#btnOpenSrPicker, #toUserDisplay').on('click', function () {
      if (!(window.TO_PERMS && window.TO_PERMS.canCreateAll)) return;
      $('#srPickerSearch').val('');
      $('.sr-pick-row').show();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('srPickerModal')).show();
    });

    $('#srPickerSearch').on('input', function () {
      const q = $(this).val().trim().toLowerCase();
      $('.sr-pick-row').each(function () {
        $(this).toggle(!q || ($(this).data('label') || '').includes(q));
      });
    });

    $('.btn-pick-sr').on('click', function () {
      $('#toUserId').val($(this).data('id'));
      $('#toUserDisplay').val($(this).data('name'));
      if (document.activeElement) document.activeElement.blur();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('srPickerModal')).hide();
    });

    $(document).on('click', '.btn-edit-to', function () {
      const id = $(this).data('id');
      const r = cachedRows.find(x => x.time_off_id == id);
      if (!r) return;
      $('#toId').val(r.time_off_id);
      $('#toUserId').val(r.user_id);
      $('#toUserDisplay').val(r.resource_name);
      $('#toType').val(r.time_off_type);
      syncDateInputMode(r.time_off_type, r.from_datetime, r.to_datetime);
      $('#toReasonId').val(r.reason_id);
      $('#toComments').val(r.comments || '');
      $('#toDrawerTitle').text('Edit Time Off');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('timeOffDrawer')).show();
    });

    $(document).on('click', '.btn-del-to', function () {
      if (!confirm('Delete this Time Off record?')) return;
      window.fsmPost(base + '/delete.php', { time_off_id: $(this).data('id') })
        .done(res => {
          window.fsmToast(res.message, !res.success);
          if (res.success) loadTimeOff();
        });
    });

    $('#timeOffForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(base + '/save.php', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('timeOffDrawer')).hide();
            window.location.reload();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save Time Off', true));
    });

    if (window.DETAIL_TO_ID) {
      $('#btnDelToDetail').on('click', function () {
        if (!confirm('Delete this Time Off record?')) return;
        window.fsmPost(base + '/delete.php', { time_off_id: $(this).data('id') })
          .done(res => {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.href = cfg.baseUrl + '/workforce/time_off/index.php';
          });
      });
    }
  });
})(jQuery);
