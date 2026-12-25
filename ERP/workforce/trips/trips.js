// Client-side controller for Workforce > Trips.

(function ($) {
  'use strict';

  const ep = window.APP_CONFIG.baseUrl + '/workforce/trips/trips.php';
  const cfg = window.TRIPS_CFG || {};
  let rowsById = {};

  function esc(v) { return $('<div>').text(v == null ? '' : String(v)).html(); }

  function toInputDt(s) {
    if (!s) return '';
    return String(s).replace(' ', 'T').slice(0, 16);
  }

  function loadTrips() {
    if ($('#tripsPageRoot').data('hasRecords') != 1) return;
    $.getJSON(ep, {
      action: 'list',
      user_id: $('#tripFilterUser').val() || '',
      date_from: $('#tripDateFrom').val() || '',
      date_to: $('#tripDateTo').val() || '',
      status: $('#tripFilterStatus').val() || '',
      search: $('#tripSearch').val().trim()
    }).done(function (res) {
      if (!res.success) return;
      const list = res.data.trips || [];
      rowsById = {};
      list.forEach(r => { rowsById[r.trip_id] = r; });

      const $tb = $('#tripsTableBody').empty();
      if (!list.length) {
        $tb.append('<tr><td colspan="8" class="text-center py-4 text-muted">No Records Found</td></tr>');
      } else {
        list.forEach(function (r) {
          let acts = '';
          if (cfg.canEdit) acts += '<button type="button" class="btn btn-sm btn-link text-secondary p-0 me-2 btn-trip-edit" data-id="' + r.trip_id + '"><i class="bi bi-pencil"></i></button>';
          if (cfg.canDelete) acts += '<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-trip-del" data-id="' + r.trip_id + '"><i class="bi bi-trash"></i></button>';
          $tb.append('<tr>'
            + '<td><a href="javascript:void(0)" class="text-success fw-medium text-decoration-none btn-trip-view" data-id="' + r.trip_id + '">' + esc(r.trip_no) + '</a></td>'
            + '<td>' + esc(r.user_name) + '</td>'
            + '<td>' + esc(r.appointment_no || '-') + '</td>'
            + '<td><span class="badge bg-light text-dark border">' + esc(r.status) + '</span></td>'
            + '<td>' + esc(r.start_fmt) + '</td>'
            + '<td>' + esc(r.end_fmt) + '</td>'
            + '<td>' + Number(r.distance_km || 0).toFixed(2) + '</td>'
            + '<td class="text-end">' + acts + '</td>'
            + '</tr>');
        });
      }
      $('#tripsTotalLabel').text('Total Trips : ' + list.length);
    });
  }

  $(function () {
    loadTrips();
    $('#tripFilterUser, #tripDateFrom, #tripDateTo, #tripFilterStatus').on('change', loadTrips);
    let tmr = null;
    $('#tripSearch').on('input', function () { clearTimeout(tmr); tmr = setTimeout(loadTrips, 250); });

    $('#btnEmptyCreateTrip, #btnOpenCreateTrip').on('click', function () {
      $('#tripDrawerTitle').text('Create Trip');
      $('#tripForm')[0].reset();
      $('#tripId').val('');
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      $('#tripStart').val(now.toISOString().slice(0, 16));
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('tripDrawer')).show();
    });

    $(document).on('click', '.btn-trip-edit', function () {
      const r = rowsById[$(this).data('id')];
      if (!r) return;
      $('#tripDrawerTitle').text('Edit Trip ' + r.trip_no);
      $('#tripId').val(r.trip_id);
      $('#tripAppt').val(r.appointment_id || '');
      $('#tripUser').val(r.user_id);
      $('#tripStart').val(toInputDt(r.start_time));
      $('#tripEnd').val(toInputDt(r.end_time));
      $('#tripSLat').val(r.start_lat ?? '');
      $('#tripSLng').val(r.start_lng ?? '');
      $('#tripELat').val(r.end_lat ?? '');
      $('#tripELng').val(r.end_lng ?? '');
      $('#tripDist').val(r.distance_km ?? 0);
      $('#tripStatus').val(r.status);
      $('#tripDesc').val(r.description || '');
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('tripDrawer')).show();
    });

    $(document).on('click', '.btn-trip-view', function () {
      const r = rowsById[$(this).data('id')];
      if (!r) return;
      $('#tripDetTitle').text('Trip ' + r.trip_no);
      $('#tripDetBody').html(
        '<p><strong>Service Resource:</strong> ' + esc(r.user_name) + '</p>'
        + '<p><strong>Appointment:</strong> ' + esc(r.appointment_no) + '</p>'
        + '<p><strong>Status:</strong> ' + esc(r.status) + '</p>'
        + '<p><strong>Start:</strong> ' + esc(r.start_fmt) + ' (' + esc(r.start_lat ?? '-') + ', ' + esc(r.start_lng ?? '-') + ')</p>'
        + '<p><strong>End:</strong> ' + esc(r.end_fmt) + ' (' + esc(r.end_lat ?? '-') + ', ' + esc(r.end_lng ?? '-') + ')</p>'
        + '<p><strong>Distance:</strong> ' + Number(r.distance_km || 0).toFixed(2) + ' KM</p>'
        + '<p><strong>Description:</strong> ' + esc(r.description || '-') + '</p>'
      );
      bootstrap.Modal.getOrCreateInstance(document.getElementById('tripDetailModal')).show();
    });

    $(document).on('click', '.btn-trip-del', function () {
      if (!confirm('Delete this trip?')) return;
      window.fsmPost(ep + '?action=delete', { trip_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $('#tripForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(ep + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });
  });
})(jQuery);
