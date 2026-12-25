// Client-side controller for Customers > Companies list, filters, drawer, and actions.

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/customers/companies/companies.php';
  const viewUrl = window.APP_CONFIG.baseUrl + '/customers/companies/companies_view.php';
  const cfg = window.COMPANIES_CFG || {};
  const hidden = new Set(cfg.hiddenFields || []);

  let state = {
    view: 'all',
    search: '',
    f_name: '',
    f_email: '',
    f_phone: '',
    f_mobile: '',
    f_website: '',
    f_type: '',
    sort: 'created_time',
    dir: 'DESC',
    page: 1,
    per_page: 10
  };
  let rowsById = {};

  function esc(v) {
    return $('<div>').text(v == null ? '' : String(v)).html();
  }

  function openCreateDrawer() {
    $('#compDrawerTitle').text('Create Company');
    $('#companyForm')[0].reset();
    $('#compId').val('');
    $('#compInitialAddressesSection').show();
    bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('companyDrawer')).show();
  }

  function openEditDrawer(row) {
    $('#compDrawerTitle').text('Edit Company');
    $('#compId').val(row.company_id);
    $('#compName').val(row.name || '');
    $('#compWebsite').val(row.website || '');
    $('#compEmail').val(row.email || '');
    $('#compPhone').val(row.phone || '');
    $('#compMobile').val(row.mobile || '');
    $('#compType').val(row.company_type || '');
    $('#compPriceBook').val(row.price_book_id || '');
    $('#compOwner').val(row.owner_id || '');
    $('#compInitialAddressesSection').hide();
    bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('companyDrawer')).show();
  }

  function loadCompanies() {
    if ($('#companiesPageRoot').data('hasRecords') != 1) return;
    $.getJSON(endpoint, Object.assign({ action: 'list' }, state)).done(function (res) {
      if (!res.success) return;
      const list = res.data.companies || [];
      rowsById = {};
      list.forEach(r => { rowsById[r.company_id] = r; });

      const $tb = $('#compTableBody').empty();
      if (!list.length) {
        $tb.append('<tr><td colspan="9" class="text-center py-4 text-muted">No Records Found</td></tr>');
      } else {
        list.forEach(function (r) {
          let tds = '<td><input type="checkbox" class="form-check-input comp-row-chk" value="' + r.company_id + '"></td>';
          tds += '<td><a href="' + viewUrl + '?id=' + r.company_id + '" class="fw-medium text-decoration-none text-success">' + esc(r.name) + '</a></td>';
          if (!hidden.has('mobile')) tds += '<td>' + esc(r.mobile || '-') + '</td>';
          if (!hidden.has('phone')) tds += '<td>' + esc(r.phone || '-') + '</td>';
          if (!hidden.has('website')) tds += '<td>' + esc(r.website || '-') + '</td>';
          tds += '<td>' + esc(r.owner_name || '-') + '</td>';
          if (!hidden.has('company_type')) tds += '<td>' + esc(r.company_type || '-') + '</td>';
          tds += '<td>' + esc(r.created_time_fmt || '') + '</td>';

          let acts = '<td class="text-end text-nowrap">';
          if (cfg.canEdit) {
            acts += '<button type="button" class="btn btn-sm btn-link text-secondary p-0 me-2 btn-comp-edit" data-id="' + r.company_id + '" title="Edit"><i class="bi bi-pencil"></i></button>';
          }
          if (cfg.canDelete) {
            acts += '<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-comp-del" data-id="' + r.company_id + '" title="Delete"><i class="bi bi-trash"></i></button>';
          }
          acts += '</td>';
          $tb.append('<tr>' + tds + acts + '</tr>');
        });
      }

      $('#compTotalLabel').text('Total Companies : ' + (res.data.total || 0));
      $('#compPageNum').text(res.data.page || 1);
      $('#btnCompPrev').prop('disabled', (res.data.page || 1) <= 1);
      $('#btnCompNext').prop('disabled', (res.data.page || 1) >= (res.data.total_pages || 1));
      updateBulkBar();
    });
  }

  function updateBulkBar() {
    const cnt = $('.comp-row-chk:checked').length;
    $('#compSelectedCount').text(cnt + ' Records Selected');
    $('#compBulkBar').toggleClass('d-none', cnt === 0).toggleClass('d-flex', cnt > 0);
  }

  $(function () {
    loadCompanies();

    $('#btnEmptyCreateCompany, #btnOpenCreateCompany').on('click', openCreateDrawer);
    $('#btnToggleCompFilter').on('click', () => $('#compFilterPanel').toggleClass('d-none'));

    $('#compViewSelect').on('change', function () {
      state.view = $(this).val();
      state.page = 1;
      loadCompanies();
    });

    let searchTimer = null;
    $('#compSearchInput').on('input', function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = $('#compSearchInput').val().trim();
        state.page = 1;
        loadCompanies();
      }, 250);
    });

    $('#btnCompFilterApply').on('click', function () {
      state.f_name = $('#fCompName').val().trim();
      state.f_email = ($('#fCompEmail').val() || '').trim();
      state.f_phone = ($('#fCompPhone').val() || '').trim();
      state.f_mobile = ($('#fCompMobile').val() || '').trim();
      state.f_website = ($('#fCompWebsite').val() || '').trim();
      state.f_type = ($('#fCompType').val() || '').trim();
      state.page = 1;
      loadCompanies();
    });

    $('#btnCompFilterClear').on('click', function () {
      $('#compFilterPanel input, #compFilterPanel select').val('');
      state.f_name = state.f_email = state.f_phone = state.f_mobile = state.f_website = state.f_type = '';
      state.page = 1;
      loadCompanies();
    });

    $('.comp-sort').on('click', function () {
      const col = $(this).data('sort');
      if (state.sort === col) state.dir = state.dir === 'ASC' ? 'DESC' : 'ASC';
      else { state.sort = col; state.dir = 'ASC'; }
      loadCompanies();
    });

    $('#btnCompPrev').on('click', () => { if (state.page > 1) { state.page--; loadCompanies(); } });
    $('#btnCompNext').on('click', () => { state.page++; loadCompanies(); });
    $('#compPerPage').on('change', function () { state.per_page = parseInt($(this).val(), 10) || 10; state.page = 1; loadCompanies(); });

    $('#compSelectAll').on('change', function () {
      $('.comp-row-chk').prop('checked', $(this).is(':checked'));
      updateBulkBar();
    });
    $(document).on('change', '.comp-row-chk', updateBulkBar);
    $('#btnCompClearSel').on('click', function () {
      $('#compSelectAll, .comp-row-chk').prop('checked', false);
      updateBulkBar();
    });

    $(document).on('click', '.btn-comp-edit', function () {
      const row = rowsById[$(this).data('id')];
      if (row) openEditDrawer(row);
    });

    $(document).on('click', '.btn-comp-del', function () {
      const id = $(this).data('id');
      if (!confirm('Delete this company?')) return;
      window.fsmPost(endpoint + '?action=delete', { company_id: id }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Delete failed', true));
    });

    $('#companyForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) {
          if (res.data && res.data.id && !$('#compId').val()) {
            window.location.href = viewUrl + '?id=' + res.data.id;
          } else {
            window.location.reload();
          }
        }
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });
  });
})(jQuery);
