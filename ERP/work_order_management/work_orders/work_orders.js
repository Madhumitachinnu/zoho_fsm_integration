// Client-side controller for Work Orders list, filters, and server-verified pricing drawer.

(function ($) {
  'use strict';

  const ep = window.APP_CONFIG.baseUrl + '/work_order_management/work_orders/work_orders.php';
  const viewUrl = window.APP_CONFIG.baseUrl + '/work_order_management/work_orders/work_orders_view.php';
  const cfg = window.WO_CFG || {};
  const hidden = new Set(cfg.hiddenFields || []);
  const catalog = cfg.catalogItems || [];

  let state = { view: 'all', search: '', f_no: '', f_status: '', f_company: '', page: 1, per_page: 10 };

  function esc(v) { return $('<div>').text(v == null ? '' : String(v)).html(); }

  function collectLines() {
    const lines = [];
    $('#woLinesTable tbody tr').each(function () {
      const itemId = $(this).find('.wo-line-item').val();
      const qty = parseFloat($(this).find('.wo-line-qty').val()) || 1;
      const rate = parseFloat($(this).find('.wo-line-rate').val()) || 0;
      const name = $(this).find('.wo-line-item option:selected').text();
      if (itemId) lines.push({ item_id: parseInt(itemId, 10), item_name: name, qty: qty, unit_price: rate });
    });
    return lines;
  }

  function recalcTotals() {
    const lines = collectLines();
    $('#woLinesJson').val(JSON.stringify(lines));
    window.fsmPost(ep + '?action=calc_preview', {
      price_book_id: $('#woPriceBook').val() || '',
      tax_rate_id: $('#woTaxRate').val() || '',
      discount_type: $('#woDiscType').val() || 'percent',
      discount_value: $('#woDiscVal').val() || 0,
      adjustment: $('#woAdjustment').val() || 0,
      lines_json: JSON.stringify(lines)
    }).done(function (res) {
      if (!res.success) return;
      const d = res.data;
      $('#woSubTotal').text((window.FSM_ORG ? FSM_ORG.symbol : '') + Number(d.sub_total || 0).toFixed(2));
      $('#woGrandTotal').text((window.FSM_ORG ? FSM_ORG.symbol : '') + Number(d.grand_total || 0).toFixed(2));
      const serverLines = d.lines || [];
      $('#woLinesTable tbody tr').each(function (idx) {
        if (serverLines[idx]) {
          $(this).find('.wo-line-rate').val(Number(serverLines[idx].unit_price).toFixed(2));
          $(this).find('.wo-line-total').text(Number(serverLines[idx].line_total).toFixed(2));
        }
      });
    });
  }

  function addLineRow() {
    let opts = '<option value="">Select Service / Part</option>';
    catalog.forEach(it => {
      opts += '<option value="' + it.item_id + '" data-price="' + it.unit_price + '">[' + esc(it.type) + '] ' + esc(it.name) + '</option>';
    });
    const $tr = $('<tr>'
      + '<td><select class="form-select form-select-sm wo-line-item">' + opts + '</select></td>'
      + '<td><input type="number" step="0.01" min="0.01" class="form-control form-control-sm wo-line-qty" value="1"></td>'
      + '<td><input type="number" step="0.01" class="form-control form-control-sm wo-line-rate" value="0.00" readonly></td>'
      + '<td class="text-end align-middle wo-line-total">0.00</td>'
      + '<td class="text-center"><button type="button" class="btn btn-sm btn-link text-danger p-0 btn-rm-line"><i class="bi bi-x-lg"></i></button></td>'
      + '</tr>');
    $('#woLinesTable tbody').append($tr);
  }

  function loadWorkOrders() {
    if ($('#woPageRoot').data('hasRecords') != 1) return;
    $.getJSON(ep, Object.assign({ action: 'list' }, state)).done(function (res) {
      if (!res.success) return;
      const list = res.data.work_orders || [];
      const $tb = $('#woTableBody').empty();
      if (!list.length) {
        $tb.append('<tr><td colspan="12" class="text-center py-4 text-muted">No Records Found</td></tr>');
      } else {
        list.forEach(function (r) {
          let tds = '<td><a href="' + viewUrl + '?id=' + r.work_order_id + '" class="fw-medium text-success text-decoration-none">' + esc(r.work_order_no) + '</a></td>';
          tds += '<td>' + esc(r.summary) + '</td>';
          tds += '<td><span class="badge bg-light text-dark border">' + esc(r.status) + '</span></td>';
          tds += '<td><span class="badge bg-secondary-subtle text-secondary">' + esc(r.billing_status) + '</span></td>';
          if (!hidden.has('priority')) tds += '<td>' + esc(r.priority || '-') + '</td>';
          tds += '<td>' + esc((window.FSM_ORG ? FSM_ORG.symbol : '') + Number(r.grand_total || 0).toFixed(2)) + '</td>';
          if (!hidden.has('territory_id')) tds += '<td>' + esc(r.territory_name || '-') + '</td>';
          tds += '<td>' + esc(r.contact_name || '-') + '</td>';
          if (!hidden.has('company_id')) tds += '<td>' + esc(r.company_name || '-') + '</td>';
          tds += '<td>' + esc(r.owner_name || '-') + '</td>';
          tds += '<td>' + esc(r.created_time_fmt || '') + '</td>';
          let acts = '<td class="text-end">';
          if (cfg.canDelete) acts += '<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-wo-del" data-id="' + r.work_order_id + '"><i class="bi bi-trash"></i></button>';
          acts += '</td>';
          $tb.append('<tr>' + tds + acts + '</tr>');
        });
      }
      $('#woTotalLabel').text('Total Work Orders : ' + (res.data.total || 0));
      $('#woPageNum').text(res.data.page || 1);
      $('#btnWoPrev').prop('disabled', (res.data.page || 1) <= 1);
      $('#btnWoNext').prop('disabled', (res.data.page || 1) >= (res.data.total_pages || 1));
    });
  }

  $(function () {
    loadWorkOrders();

    $('#btnEmptyCreateWO, #btnOpenCreateWO').on('click', function () {
      $('#woForm')[0].reset();
      $('#woLinesTable tbody').empty();
      addLineRow();
      recalcTotals();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('woDrawer')).show();
    });

    $('#btnToggleWOFilter').on('click', () => $('#woFilterPanel').toggleClass('d-none'));
    $('#woViewSelect').on('change', function () { state.view = $(this).val(); state.page = 1; loadWorkOrders(); });

    let stTimer = null;
    $('#woSearchInput').on('input', function () {
      clearTimeout(stTimer);
      stTimer = setTimeout(() => { state.search = $('#woSearchInput').val().trim(); state.page = 1; loadWorkOrders(); }, 250);
    });

    $('#btnWoFilterApply').on('click', function () {
      state.f_no = $('#fWoNo').val().trim();
      state.f_status = $('#fWoStatus').val();
      state.f_company = $('#fWoCompany').val();
      state.page = 1;
      loadWorkOrders();
    });
    $('#btnWoFilterClear').on('click', function () {
      $('#woFilterPanel input, #woFilterPanel select').val('');
      state.f_no = state.f_status = state.f_company = '';
      state.page = 1;
      loadWorkOrders();
    });
    $('#btnWoPrev').on('click', () => { if (state.page > 1) { state.page--; loadWorkOrders(); } });
    $('#btnWoNext').on('click', () => { state.page++; loadWorkOrders(); });
    $('#woPerPage').on('change', function () { state.per_page = parseInt($(this).val(), 10) || 10; state.page = 1; loadWorkOrders(); });

    $('#woCompany').on('change', function () {
      const pb = $(this).find('option:selected').data('pb');
      if (pb) $('#woPriceBook').val(pb);
      recalcTotals();
    });
    $('#woContact').on('change', function () {
      const $o = $(this).find('option:selected');
      $('#woEmail').val($o.data('email') || '');
      $('#woPhone').val($o.data('phone') || '');
      $('#woMobile').val($o.data('mobile') || '');
    });

    $('#btnAddWoLine').on('click', addLineRow);
    $(document).on('click', '.btn-rm-line', function () { $(this).closest('tr').remove(); recalcTotals(); });
    $(document).on('change input', '.wo-line-item, .wo-line-qty, #woPriceBook, #woTaxRate, #woDiscVal, #woDiscType, #woAdjustment', recalcTotals);

    $(document).on('click', '.btn-wo-del', function () {
      if (!confirm('Delete this Work Order?')) return;
      window.fsmPost(ep + '?action=delete', { work_order_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Delete failed', true));
    });

    $('#woForm').on('submit', function (e) {
      e.preventDefault();
      $('#woLinesJson').val(JSON.stringify(collectLines()));
      window.fsmPost(ep + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success && res.data && res.data.id) {
          window.location.href = viewUrl + '?id=' + res.data.id;
        }
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });
  });
})(jQuery);
