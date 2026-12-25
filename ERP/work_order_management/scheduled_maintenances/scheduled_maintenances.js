// Client-side controller for Scheduled Maintenances list & Run Now generator.

(function ($) {
  'use strict';

  const ep = window.APP_CONFIG.baseUrl + '/work_order_management/scheduled_maintenances/scheduled_maintenances.php';
  const viewUrl = window.APP_CONFIG.baseUrl + '/work_order_management/scheduled_maintenances/scheduled_maintenances_view.php';
  const cfg = window.SM_CFG || {};

  function esc(v) { return $('<div>').text(v == null ? '' : String(v)).html(); }

  function loadPlans() {
    if ($('#smPageRoot').data('hasRecords') != 1) return;
    $.getJSON(ep, {
      action: 'list',
      status: $('#smFilterStatus').val() || '',
      frequency: $('#smFilterFreq').val() || '',
      search: $('#smSearch').val().trim()
    }).done(function (res) {
      if (!res.success) return;
      const list = res.data.plans || [];
      const $tb = $('#smTableBody').empty();
      if (!list.length) {
        $tb.append('<tr><td colspan="9" class="text-center py-4 text-muted">No Records Found</td></tr>');
      } else {
        list.forEach(function (r) {
          let acts = '';
          if (cfg.canDelete) acts += '<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-sm-del" data-id="' + r.plan_id + '"><i class="bi bi-trash"></i></button>';
          $tb.append('<tr>'
            + '<td><a href="' + viewUrl + '?id=' + r.plan_id + '" class="fw-medium text-success text-decoration-none">' + esc(r.plan_no) + '</a></td>'
            + '<td><a href="' + viewUrl + '?id=' + r.plan_id + '" class="text-dark text-decoration-none fw-medium">' + esc(r.name) + '</a></td>'
            + '<td><span class="badge bg-light text-dark border">' + esc(r.status) + '</span></td>'
            + '<td>Every ' + esc(r.interval_count) + ' ' + esc(r.frequency) + '</td>'
            + '<td>' + esc(r.next_run_date || '-') + '</td>'
            + '<td>' + esc(r.batches_generated) + '</td>'
            + '<td>' + esc(r.company_name || '-') + '</td>'
            + '<td>' + esc(r.created_time_fmt) + '</td>'
            + '<td class="text-end">' + acts + '</td>'
            + '</tr>');
        });
      }
      $('#smTotalLabel').text('Total Plans : ' + list.length);
    });
  }

  $(function () {
    loadPlans();
    $('#smFilterStatus, #smFilterFreq').on('change', loadPlans);
    let tmr = null;
    $('#smSearch').on('input', function () { clearTimeout(tmr); tmr = setTimeout(loadPlans, 250); });

    $('#btnEmptyCreateSM, #btnOpenCreateSM').on('click', function () {
      $('#smForm')[0].reset();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('smDrawer')).show();
    });

    $('#btnRunMaintNow').on('click', function () {
      window.fsmPost(ep + '?action=run_now', {}).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) loadPlans();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $(document).on('click', '.btn-sm-del', function () {
      if (!confirm('Delete this Scheduled Maintenance plan?')) return;
      window.fsmPost(ep + '?action=delete', { plan_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $('#smForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(ep + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success && res.data && res.data.id) {
          window.location.href = viewUrl + '?id=' + res.data.id;
        }
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });
  });
})(jQuery);
