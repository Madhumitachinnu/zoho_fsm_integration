// Client-side controller for Scheduled Maintenance Detail page.

(function ($) {
  'use strict';

  const listEp = window.APP_CONFIG.baseUrl + '/work_order_management/scheduled_maintenances/scheduled_maintenances.php';
  const viewEp = window.APP_CONFIG.baseUrl + '/work_order_management/scheduled_maintenances/scheduled_maintenances_view.php';
  const planId = $('#smViewRoot').data('planId');

  $(function () {
    $('#btnSmRunNow').on('click', function () {
      window.fsmPost(listEp + '?action=run_now', {}).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#btnSmToggle').on('click', function () {
      window.fsmPost(viewEp + '?action=toggle_status', { plan_id: planId, status: $(this).data('target') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#btnSmDelete').on('click', function () {
      if (!confirm('Delete this Scheduled Maintenance plan?')) return;
      window.fsmPost(listEp + '?action=delete', { plan_id: planId }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.href = listEp;
      });
    });
  });
})(jQuery);
