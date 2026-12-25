// Client-side controller for Field Level Permissions.

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/setup/profiles/profiles.php';

  $(function () {
    $('.fp-auto-submit').on('change', function () {
      $('#fpFilterForm').trigger('submit');
    });

    $('#fpSearchInput').on('input', function () {
      const q = $(this).val().trim().toLowerCase();
      $('.fp-field-row').each(function () {
        $(this).toggle(!q || String($(this).data('label') || '').includes(q));
      });
    });

    // Save button stays disabled until a radio is changed
    $(document).on('change', '.fp-radio', function () {
      $('#btnSaveFieldPerms').prop('disabled', false);
    });

    $('#btnSaveFieldPerms').on('click', function () {
      const $btn = $(this);
      const updates = {};
      $('.fp-radio:checked').each(function () {
        updates[$(this).data('id')] = $(this).val();
      });
      const profileId = parseInt($('#fieldPermsRoot').data('profileId'), 10) || 0;
      $btn.prop('disabled', true);
      window.fsmPost(endpoint + '?action=save_field_permissions', {
        profile_id: profileId,
        updates_json: JSON.stringify(updates)
      }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (!res.success) $btn.prop('disabled', false);
      }).fail(function (xhr) {
        $btn.prop('disabled', false);
        window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save', true);
      });
    });
  });
})(jQuery);

