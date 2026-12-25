// Client-side controller for PII Fields.

(function ($) {
  'use strict';

  $(function () {
    $('#piiSearchInput').on('input', function () {
      const q = $(this).val().trim().toLowerCase();
      $('.pii-row').each(function () {
        $(this).toggle(!q || String($(this).data('label') || '').includes(q));
      });
    });
  });
})(jQuery);

