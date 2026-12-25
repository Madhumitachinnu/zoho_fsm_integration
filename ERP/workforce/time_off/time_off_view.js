// Client-side controller for Workforce > Time Off detail view.

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/workforce/time_off/time_off.php';

  $(function () {
    $('#btnDelToDetail').on('click', function () {
      if (!confirm('Delete this Time Off record?')) return;
      window.fsmPost(endpoint + '?action=delete', { time_off_id: $(this).data('id') })
        .done(res => {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.href = endpoint;
        });
    });
  });
})(jQuery);

