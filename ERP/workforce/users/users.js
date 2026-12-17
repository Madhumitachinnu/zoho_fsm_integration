// Client-side controller for Workforce > Users list, filters, pagination, and Add User drawer.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const base = cfg.baseUrl + '/workforce/users/ajax';

  const state = {
    status: 'Active',
    headerProfileId: '',
    page: 1,
    perPage: 10,
    totalPages: 1,
    filterMode: 'simple',
    filters: {}
  };

  function collectFilters() {
    const out = {};
    if (state.filterMode === 'simple') {
      $('.simple-filter-input').each(function () {
        const val = ($(this).val() || '').trim();
        if (val !== '') out[$(this).data('field')] = val;
      });
    } else {
      $('.adv-field-check:checked').each(function () {
        const fk = $(this).val();
        const val = ($('.adv-filter-val[data-field="' + fk + '"]').val() || '').trim();
        if (val !== '') out[fk] = val;
      });
    }
    state.filters = out;
  }

  function loadUsers() {
    const params = Object.assign({
      status: state.status,
      header_profile_id: state.headerProfileId,
      page: state.page,
      per_page: state.perPage
    }, state.filters);

    const isInvited = (state.status === 'Unconfirmed');
    $('#thInviteActions').toggle(isInvited);

    $.getJSON(base + '/list.php', params, function (res) {
      if (!res.success) return;
      const d = res.data;
      state.page = d.page;
      state.totalPages = d.total_pages;

      $('#usersTotalLabel').text('Total Users : ' + d.total);
      $('#usersPageNum').text(d.page + ' / ' + d.total_pages);
      $('#btnPrevPage').prop('disabled', d.page <= 1);
      $('#btnNextPage').prop('disabled', d.page >= d.total_pages);

      const $tbody = $('#usersTableBody').empty();
      const rows = d.users || [];
      if (!rows.length) {
        $tbody.html(`<tr><td colspan="${isInvited ? 8 : 7}" class="text-center py-5 text-muted">No Records Found</td></tr>`);
        return;
      }

      rows.forEach(function (u) {
        const viewUrl = cfg.baseUrl + '/workforce/users/view.php?id=' + u.user_id;
        let statusClass = 'text-success';
        if (u.status === 'Unconfirmed') statusClass = 'text-warning';
        else if (u.status === 'Inactive') statusClass = 'text-secondary';
        else if (u.status === 'Deleted') statusClass = 'text-danger';

        const inviteTd = isInvited ? `
          <td class="text-nowrap">
            ${window.USER_PERMS.canAddUser ? `
              <button type="button" class="btn btn-sm fsm-btn-secondary py-0 px-2 me-1 btn-reinvite" data-id="${u.user_id}">Reinvite</button>
              ${u.invite_url ? `<button type="button" class="btn btn-sm fsm-btn-secondary py-0 px-2" data-copy-text="${$('<div>').text(u.invite_url).html()}"><i class="bi bi-link-45deg"></i> Copy invite link</button>` : ''}
            ` : '<span class="text-muted">-</span>'}
          </td>` : '';

        const $tr = $(`
          <tr>
            <td>
              <a href="${viewUrl}" class="d-inline-flex align-items-center gap-2 text-dark fw-medium">
                <span class="fsm-row-avatar"><i class="bi bi-person-fill"></i></span>
                <span>${$('<div>').text(u.full_name).html()}</span>
              </a>
            </td>
            <td>${$('<div>').text(u.employee_id || u.employee_no || '').html()}</td>
            <td>${$('<div>').text(u.email).html()}</td>
            <td>${$('<div>').text(u.profile_name).html()}</td>
            <td><span class="${statusClass} fw-medium">${$('<div>').text(u.status).html()}</span></td>
            <td>${$('<div>').text(u.created_by_name).html()}</td>
            <td>${$('<div>').text(u.created_time_fmt).html()}</td>
            ${inviteTd}
          </tr>
        `);
        $tbody.append($tr);
      });
    });
  }

  $(function () {
    loadUsers();

    // Status view dropdown
    $('.user-status-view').on('click', function () {
      $('.user-status-view').removeClass('active');
      $(this).addClass('active');
      state.status = $(this).data('status');
      $('#userViewLabel').text($(this).data('label'));
      state.page = 1;
      loadUsers();
    });

    // Header profile dropdown
    $('.header-profile-opt').on('click', function () {
      $('.header-profile-opt').removeClass('active');
      $(this).addClass('active');
      state.headerProfileId = $(this).data('id');
      $('#headerProfileLabel').text($(this).data('label'));
      state.page = 1;
      loadUsers();
    });

    // Filter panel toggle (default collapsed on mobile/tablet so table gets full width)
    if (window.innerWidth < 992) {
      $('#userFilterPanel').addClass('is-hidden');
    }
    $('#btnToggleFilter, #btnCollapseFilter').on('click', function () {
      $('#userFilterPanel').toggleClass('is-hidden');
    });

    // Switch simple/advanced filter
    $('#btnToAdvanced').on('click', function () {
      state.filterMode = 'advanced';
      $('#simpleFilterBox').hide();
      $('#advancedFilterBox').show();
    });
    $('#btnToSimple').on('click', function () {
      state.filterMode = 'simple';
      $('#advancedFilterBox').hide();
      $('#simpleFilterBox').show();
    });

    $('#advFieldSearch').on('input', function () {
      const q = $(this).val().trim().toLowerCase();
      $('.adv-field-item').each(function () {
        $(this).toggle(!q || ($(this).data('label') || '').includes(q));
      });
    });

    $('.adv-field-check').on('change', function () {
      const $wrap = $(this).closest('.adv-field-item').find('.adv-field-input-wrap');
      if (this.checked) {
        $wrap.slideDown(100);
      } else {
        $wrap.slideUp(100).find('input, select').val('');
      }
    });

    $('#btnApplyFilter, #btnApplyAdvFilter').on('click', function () {
      collectFilters();
      state.page = 1;
      loadUsers();
    });

    $('#btnClearFilter').on('click', function () {
      $('.simple-filter-input').val('');
      state.filters = {};
      state.page = 1;
      loadUsers();
    });

    $('#btnClearAdvFilter').on('click', function () {
      $('.adv-field-check').prop('checked', false);
      $('.adv-field-input-wrap').hide().find('input, select').val('');
      state.filters = {};
      state.page = 1;
      loadUsers();
    });

    // Pagination
    $('#btnPrevPage').on('click', function () {
      if (state.page > 1) { state.page--; loadUsers(); }
    });
    $('#btnNextPage').on('click', function () {
      if (state.page < state.totalPages) { state.page++; loadUsers(); }
    });
    $('#usersPerPage').on('change', function () {
      state.perPage = parseInt($(this).val(), 10) || 10;
      state.page = 1;
      loadUsers();
    });

    // Add User drawer
    $('#btnNewUser').on('click', function () {
      $('#addUserForm')[0].reset();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('addUserDrawer')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1' && $('#btnNewUser').length) {
      $('#btnNewUser').trigger('click');
    }

    $('#addUserForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(base + '/create.php', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('addUserDrawer')).hide();
            // Switch to Invited Users so the newly invited user & copy link are immediately visible
            $('.user-status-view[data-status="Unconfirmed"]').trigger('click');
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to invite user', true));
    });

    // Reinvite
    $(document).on('click', '.btn-reinvite', function () {
      const uid = $(this).data('id');
      window.fsmPost(base + '/reinvite.php', { user_id: uid })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) loadUsers();
        });
    });
  });
})(jQuery);
