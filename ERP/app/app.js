// Core client-side utilities: CSRF header injection, toast notifications, sidebar toggle, and DEV profile switcher.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG || {};

  // Automatically attach CSRF token to all jQuery POST/AJAX requests
  $.ajaxSetup({
    headers: {
      'X-CSRF-TOKEN': cfg.csrfToken || ''
    }
  });

  window.fsmToast = function (message, isError) {
    const $container = $('#fsmToastContainer');
    if (!$container.length) return;
    const bgClass = isError ? 'text-bg-danger' : 'text-bg-success';
    const icon = isError ? 'bi-exclamation-circle' : 'bi-check-circle';
    const $el = $(`
      <div class="toast align-items-center ${bgClass} border-0 mb-2" role="alert">
        <div class="d-flex">
          <div class="toast-body d-flex align-items-center gap-2">
            <i class="bi ${icon}"></i>
            <span></span>
          </div>
          <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
        </div>
      </div>
    `);
    $el.find('span').text(message);
    $container.append($el);
    const toast = new bootstrap.Toast($el[0], { delay: 3500 });
    toast.show();
    $el.on('hidden.bs.toast', () => $el.remove());
  };

  window.fsmPost = function (url, data) {
    const payload = $.isPlainObject(data) ? Object.assign({}, data, { csrf_token: cfg.csrfToken }) : data;
    return $.ajax({
      url: url,
      type: 'POST',
      data: payload,
      dataType: 'json'
    });
  };

  $(function () {
    // Restore collapsed sidebar preference
    if (localStorage.getItem('fsm_sidebar_collapsed') === '1') {
      $('body').addClass('sidebar-collapsed');
    }

    $('#fsmSidebarToggle').on('click', function () {
      $('body').toggleClass('sidebar-collapsed');
      localStorage.setItem('fsm_sidebar_collapsed', $('body').hasClass('sidebar-collapsed') ? '1' : '0');
    });

    // Mobile & Tablet off-canvas sidebar drawer
    function closeMobileSidebar() {
      $('body').removeClass('mobile-sidebar-open');
    }
    $('#fsmMobileMenuBtn').on('click', function () {
      $('body').toggleClass('mobile-sidebar-open');
    });
    $('#fsmSidebarBackdrop').on('click', closeMobileSidebar);
    $('.fsm-sidebar a').on('click', function () {
      if (window.innerWidth < 992) closeMobileSidebar();
    });

    // Mobile Setup Left Nav toggle
    $('#fsmMobileSetupToggle').on('click', function () {
      $('.fsm-setup-nav').toggleClass('is-mobile-open');
    });

    // Parent menu accordion toggle
    $('.fsm-nav-parent').on('click', function () {
      const $group = $(this).closest('.fsm-nav-group');
      const $sub = $group.find('.fsm-nav-submenu');
      $sub.slideToggle(150);
    });

    // DEV-ONLY "View as profile" switcher
    $('#devViewProfileSelect').on('change', function () {
      const profileId = $(this).val();
      window.fsmPost(cfg.baseUrl + '/setup/profiles/profiles.php?action=switch_dev_profile', { profile_id: profileId })
        .done(function (res) {
          if (res.success) {
            window.location.reload();
          } else {
            window.fsmToast(res.message || 'Failed to switch profile', true);
          }
        })
        .fail(function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Error switching profile';
          window.fsmToast(msg, true);
        });
    });

    // DEV-ONLY Organization switcher
    $('#devViewOrgSelect').on('change', function () {
      const orgId = $(this).val();
      window.fsmPost(cfg.baseUrl + '/setup/profiles/profiles.php?action=switch_dev_org', { org_id: orgId })
        .done(function (res) {
          if (res.success) {
            window.location.reload();
          } else {
            window.fsmToast(res.message || 'Failed to switch organization', true);
          }
        })
        .fail(function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Error switching organization';
          window.fsmToast(msg, true);
        });
    });

    // Generic delegated toast & collapsible card helpers (avoids inline JS in module .html files)
    $(document).on('click', '[data-toast]', function (e) {
      e.preventDefault();
      window.fsmToast($(this).attr('data-toast'));
    });

    $(document).on('click', '.fsm-card-collapse-toggle', function () {
      $(this).next().slideToggle(120);
    });

    $(document).on('click', '.setup-nav-group-toggle', function () {
      const $m = $(this).next();
      $m.slideToggle(120);
      $(this).find('i').toggleClass('bi-caret-right-fill bi-caret-down-fill');
    });

    // Global copy helper
    $(document).on('click', '[data-copy-text]', function () {
      const text = $(this).attr('data-copy-text');
      if (navigator.clipboard && text) {
        navigator.clipboard.writeText(text).then(() => window.fsmToast('Copied to clipboard'));
      }
    });

    // Setup left-nav live search
    $('#setupNavSearch').on('input', function () {
      const q = $(this).val().trim().toLowerCase();
      $('.setup-nav-group').each(function () {
        let anyMatch = false;
        $(this).find('.fsm-setup-nav-item').each(function () {
          const show = !q || ($(this).data('label') || '').includes(q);
          $(this).toggle(show);
          if (show) anyMatch = true;
        });
        $(this).toggle(anyMatch);
        if (q && anyMatch) $(this).children('div').last().show();
      });
    });
  });
})(jQuery);
