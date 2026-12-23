// Client-side controller for Home > Dashboard.

(function ($) {
  'use strict';

  $(function () {
    $('#dashViewSelect').on('change', function () {
      window.fsmToast('Switched view: ' + $(this).val());
    });
  });
})(jQuery);

