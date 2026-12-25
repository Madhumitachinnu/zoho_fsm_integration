// Client-side controller for Service Reports list and HTML5 signature canvas drawer.

(function ($) {
  'use strict';

  const ep = window.APP_CONFIG.baseUrl + '/work_order_management/service_reports/service_reports.php';
  const viewUrl = window.APP_CONFIG.baseUrl + '/work_order_management/service_reports/service_reports_view.php';
  const cfg = window.SR_CFG || {};
  const hidden = new Set(cfg.hiddenFields || []);

  function esc(v) { return $('<div>').text(v == null ? '' : String(v)).html(); }

  function initSigPad(canvasId, hiddenInputId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return { clear: function () {} };
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2;
    let drawing = false;
    let dirty = false;

    function pos(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: (clientX - rect.left) * (canvas.width / rect.width), y: (clientY - rect.top) * (canvas.height / rect.height) };
    }

    canvas.addEventListener('mousedown', e => { drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); });
    canvas.addEventListener('mousemove', e => { if (!drawing) return; dirty = true; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); });
    window.addEventListener('mouseup', () => { if (drawing) { drawing = false; if (dirty) $('#' + hiddenInputId).val(canvas.toDataURL('image/png')); } });

    return {
      clear: function () {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        dirty = false;
        $('#' + hiddenInputId).val('');
      }
    };
  }

  function loadReports() {
    if ($('#srPageRoot').data('hasRecords') != 1) return;
    $.getJSON(ep, {
      action: 'list',
      status: $('#srFilterStatus').val() || '',
      search: $('#srSearch').val().trim()
    }).done(function (res) {
      if (!res.success) return;
      const list = res.data.reports || [];
      const $tb = $('#srTableBody').empty();
      if (!list.length) {
        $tb.append('<tr><td colspan="9" class="text-center py-4 text-muted">No Records Found</td></tr>');
      } else {
        list.forEach(function (r) {
          let tds = '<td><a href="' + viewUrl + '?id=' + r.report_id + '" class="fw-medium text-success text-decoration-none">' + esc(r.report_no) + '</a></td>';
          tds += '<td>' + esc(r.work_order_no) + '</td>';
          tds += '<td>' + esc(r.appointment_no || '-') + '</td>';
          if (!hidden.has('problem_statement')) tds += '<td>' + esc(r.problem_statement || '-') + '</td>';
          tds += '<td><span class="badge bg-light text-dark border">' + esc(r.status) + '</span></td>';
          if (!hidden.has('customer_rating')) tds += '<td>' + (r.rating != null ? esc(r.rating) + ' / 5' : '-') + '</td>';
          tds += '<td>' + esc(r.company_name || '-') + '</td>';
          tds += '<td>' + esc(r.created_time_fmt) + '</td>';
          let acts = '<td class="text-end">';
          if (cfg.canDelete) acts += '<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-sr-del" data-id="' + r.report_id + '"><i class="bi bi-trash"></i></button>';
          acts += '</td>';
          $tb.append('<tr>' + tds + acts + '</tr>');
        });
      }
      $('#srTotalLabel').text('Total Service Reports : ' + list.length);
    });
  }

  $(function () {
    loadReports();
    const techPad = initSigPad('techSigCanvas', 'srTechSigInput');
    const custPad = initSigPad('custSigCanvas', 'srCustSigInput');

    $('#btnClearTechSig').on('click', () => techPad.clear());
    $('#btnClearCustSig').on('click', () => custPad.clear());

    $('#srFilterStatus').on('change', loadReports);
    let tmr = null;
    $('#srSearch').on('input', function () { clearTimeout(tmr); tmr = setTimeout(loadReports, 250); });

    $('#btnEmptyCreateSR, #btnOpenCreateSR').on('click', function () {
      $('#srForm')[0].reset();
      techPad.clear();
      custPad.clear();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('srDrawer')).show();
    });

    $(document).on('click', '.btn-sr-del', function () {
      if (!confirm('Delete this Service Report?')) return;
      window.fsmPost(ep + '?action=delete', { report_id: $(this).data('id') }).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success) window.location.reload();
      });
    });

    $('#srForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(ep + '?action=save', $(this).serialize()).done(function (res) {
        window.fsmToast(res.message, !res.success);
        if (res.success && res.data && res.data.id) {
          window.location.href = viewUrl + '?id=' + res.data.id;
        }
      }).fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Save failed', true));
    });
  });
})(jQuery);
