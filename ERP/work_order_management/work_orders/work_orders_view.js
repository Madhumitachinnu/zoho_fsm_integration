// Client-side controller for Work Order Detail page.

(function ($) {
  'use strict';

  const ep = window.APP_CONFIG.baseUrl + '/work_order_management/work_orders/work_orders_view.php';
  const woId = $('#woViewRoot').data('woId');

  $(function () {
    $('.wo-status-opt').on('click', function () {
      const status = $(this).data('status');
      window.fsmPost(ep + '?action=set_status', { work_order_id: woId, status: status }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#terminateForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(ep + '?action=set_status', {
        work_order_id: woId,
        status: 'Terminated',
        reason: $('#terminateReason').val().trim()
      }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('.wo-bill-btn').on('click', function () {
      window.fsmPost(ep + '?action=set_billing_status', {
        work_order_id: woId,
        billing_status: $(this).data('bs')
      }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed', true));
    });

    $('#woNoteForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(ep + '?action=save_note', $(this).serialize() + '&work_order_id=' + woId).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $(document).on('click', '.btn-del-wo-note', function () {
      window.fsmPost(ep + '?action=delete_note', { work_order_id: woId, note_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });
  });
})(jQuery);
