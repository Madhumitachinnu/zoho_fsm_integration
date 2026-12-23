// Client-side controller for Service Report Detail page.

(function ($) {
  'use strict';

  const listEp = window.APP_CONFIG.baseUrl + '/work_order_management/service_reports/service_reports.php';
  const viewEp = window.APP_CONFIG.baseUrl + '/work_order_management/service_reports/service_reports_view.php';
  const repId = $('#srViewRoot').data('reportId');

  $(function () {
    $('#btnSrFinalize').on('click', function () {
      window.fsmPost(viewEp + '?action=mark_status', { report_id: repId, status_action: 'final' }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#btnSrSend').on('click', function () {
      window.fsmPost(viewEp + '?action=mark_status', { report_id: repId, status_action: 'send' }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#btnSrDelete').on('click', function () {
      if (!confirm('Delete this Service Report?')) return;
      window.fsmPost(listEp + '?action=delete', { report_id: repId }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.href = listEp;
      });
    });
  });
})(jQuery);
