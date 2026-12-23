// Client-side controller for Workforce > Crew list page.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const endpoint = cfg.baseUrl + '/workforce/crew/crew.php';

  function loadCrews() {
    if (!$('#crewTableBody').length) return;
    const isActive = $('#crewStatusFilter').val();
    const search = $('#crewSearch').val().trim();
    $.getJSON(endpoint, { action: 'list', is_active: isActive, search: search }, function (res) {
      if (!res.success) return;
      const rows = res.data.crews || [];
      $('#crewTotalLabel').text('Total Crews : ' + rows.length);
      const $tbody = $('#crewTableBody').empty();
      if (!rows.length) {
        $tbody.html('<tr><td colspan="7" class="text-center py-5 text-muted">No Records Found</td></tr>');
        return;
      }
      rows.forEach(function (c) {
        const viewUrl = cfg.baseUrl + '/workforce/crew/crew_view.php?id=' + c.id;
        const terrHtml = c.territories.length
          ? c.territories.map(t => `<span class="badge bg-success-subtle text-success me-1">${$('<div>').text(t).html()}</span>`).join('')
          : '<span class="text-muted">Not Assigned</span>';
        $tbody.append(`
          <tr>
            <td><a href="${viewUrl}" class="fw-medium text-success">${$('<div>').text(c.name).html()}</a></td>
            <td>${c.lead_name ? `<i class="bi bi-award text-warning me-1"></i>${$('<div>').text(c.lead_name).html()}` : '<span class="text-muted">-</span>'}</td>
            <td>${c.size ? c.size : 'Unlimited'}</td>
            <td>${c.active_member_count}</td>
            <td>${terrHtml}</td>
            <td>${$('<div>').text(c.created_by_name).html()}</td>
            <td>${$('<div>').text(c.created_time_fmt).html()}</td>
          </tr>
        `);
      });
    });
  }

  $(function () {
    loadCrews();
    $('#crewStatusFilter').on('change', loadCrews);
    $('#crewSearch').on('input', loadCrews);

    $('#btnCreateCrewEmpty, #btnCreateCrewHeader').on('click', function () {
      $('#createCrewForm')[0].reset();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('crewDrawer')).show();
    });

    if (new URLSearchParams(window.location.search).get('new') === '1' && $('#crewDrawer').length) {
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('crewDrawer')).show();
    }

    $('#createCrewForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success && res.data && res.data.id) {
            window.location.href = cfg.baseUrl + '/workforce/crew/crew_view.php?id=' + res.data.id;
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to create crew', true));
    });
  });
})(jQuery);
