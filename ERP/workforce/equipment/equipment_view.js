// Client-side controller for Workforce > Equipment detail view.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const endpoint = cfg.baseUrl + '/workforce/equipment/equipment.php';

  $(function () {
    $('#btnEditEqDetail').on('click', function () {
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).show();
    });

    $('#btnDelEqDetail').on('click', function () {
      if (!confirm('Delete this equipment record?')) return;
      window.fsmPost(endpoint + '?action=delete', { equipment_id: $(this).data('id') })
        .done(res => {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.href = endpoint;
        });
    });

    $('#equipmentForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('equipmentDrawer')).hide();
            window.location.reload();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save equipment', true));
    });
  });
})(jQuery);

