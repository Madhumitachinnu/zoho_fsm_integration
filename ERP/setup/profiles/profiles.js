// Client-side controller for Profiles list and Clone a Profile modal.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const endpoint = cfg.baseUrl + '/setup/profiles/profiles.php';

  $(function () {
    $('#btnNewProfile').on('click', function () {
      $('#cloneProfileForm')[0].reset();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('cloneProfileModal')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1' && $('#btnNewProfile').length) {
      $('#btnNewProfile').trigger('click');
    }

    $('.btn-clone-profile').on('click', function () {
      $('#cloneProfileForm')[0].reset();
      $('#cloneSourceProfile').val($(this).data('id'));
      bootstrap.Modal.getOrCreateInstance(document.getElementById('cloneProfileModal')).show();
    });

    $('#cloneProfileForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=clone', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success && res.data && res.data.id) {
            window.location.href = cfg.baseUrl + '/setup/profiles/profiles_view.php?id=' + res.data.id;
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Clone failed', true));
    });
  });
})(jQuery);
