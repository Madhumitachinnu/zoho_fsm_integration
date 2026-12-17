// Client-side controller for Workforce > Crew list and detail pages.

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const base = cfg.baseUrl + '/workforce/crew/ajax';

  function loadCrews() {
    if (!$('#crewTableBody').length) return;
    const isActive = $('#crewStatusFilter').val();
    const search = $('#crewSearch').val().trim();
    $.getJSON(base + '/list.php', { is_active: isActive, search: search }, function (res) {
      if (!res.success) return;
      const rows = res.data.crews || [];
      $('#crewTotalLabel').text('Total Crews : ' + rows.length);
      const $tbody = $('#crewTableBody').empty();
      if (!rows.length) {
        $tbody.html('<tr><td colspan="7" class="text-center py-5 text-muted">No Records Found</td></tr>');
        return;
      }
      rows.forEach(function (c) {
        const viewUrl = cfg.baseUrl + '/workforce/crew/view.php?id=' + c.id;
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
      window.fsmPost(base + '/save.php', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success && res.data && res.data.id) {
            window.location.href = cfg.baseUrl + '/workforce/crew/view.php?id=' + res.data.id;
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to create crew', true));
    });

    // Crew Detail handlers
    if (window.DETAIL_CREW_ID) {
      $('#btnEditCrew').on('click', function () {
        bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('editCrewDrawer')).show();
      });

      $('#editCrewForm').on('submit', function (e) {
        e.preventDefault();
        window.fsmPost(base + '/save.php', $(this).serialize())
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          })
          .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to update crew', true));
      });

      $('#btnDeactivateCrew').on('click', function () {
        if (!confirm('Deactivate this crew? All active member and territory assignments will be ended as of now.')) return;
        window.fsmPost(base + '/deactivate.php', { crew_id: window.DETAIL_CREW_ID })
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.href = cfg.baseUrl + '/workforce/crew/index.php';
          })
          .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to deactivate crew', true));
      });

      // Add Member
      $('#btnAddCrewMember').on('click', function () {
        $('#crewMemberForm')[0].reset();
        $('#cmId').val('');
        $('#cmErrorBanner').hide().text('');
        $('#cmModalTitle').text('Create Member');
        $('#cmUserSelectRow').show();
        $('#cmUserId').prop('required', true);
        $('#cmUserReadonlyRow').hide();
        $('#cmLeadRow').show();
        $('#cmStartDt').prop('readonly', false);
        const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        $('#cmStartDt').val(nowLocal);
        bootstrap.Modal.getOrCreateInstance(document.getElementById('crewMemberModal')).show();
      });

      // Edit Member Dates (no removal; set End Date Time; past start dates locked)
      $('.btn-edit-member').on('click', function () {
        $('#crewMemberForm')[0].reset();
        $('#cmErrorBanner').hide().text('');
        $('#cmId').val($(this).data('id'));
        $('#cmModalTitle').text('Edit Member Period');
        $('#cmUserSelectRow').hide();
        $('#cmUserId').prop('required', false);
        $('#cmUserReadonlyRow').show();
        $('#cmUserReadonlyName').text($(this).data('user-name'));
        $('#cmLeadRow').hide();
        $('#cmStartDt').val($(this).data('start')).prop('readonly', $(this).data('past-start') == 1);
        $('#cmEndDt').val($(this).data('end') || '');
        bootstrap.Modal.getOrCreateInstance(document.getElementById('crewMemberModal')).show();
      });

      $('#crewMemberForm').on('submit', function (e) {
        e.preventDefault();
        $('#cmErrorBanner').hide().text('');
        window.fsmPost(base + '/save_member.php', $(this).serialize())
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          })
          .fail(function (xhr) {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save crew member';
            $('#cmErrorBanner').text(msg).show();
          });
      });

      // Make Lead
      $('.btn-make-lead').on('click', function () {
        window.fsmPost(base + '/set_lead.php', { crew_id: window.DETAIL_CREW_ID, user_id: $(this).data('user-id') })
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          });
      });

      $('#btnOpenChangeLead').on('click', function () {
        bootstrap.Modal.getOrCreateInstance(document.getElementById('changeLeadModal')).show();
      });
      $('#changeLeadForm').on('submit', function (e) {
        e.preventDefault();
        window.fsmPost(base + '/set_lead.php', $(this).serialize())
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          })
          .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to update lead', true));
      });

      // Add Territory
      $('#btnAddCrewTerritory').on('click', function () {
        $('#crewTerritoryForm')[0].reset();
        $('#ctErrorBanner').hide().text('');
        const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        $('#ctStartDt').val(nowLocal);
        bootstrap.Modal.getOrCreateInstance(document.getElementById('crewTerritoryModal')).show();
      });

      $('#crewTerritoryForm').on('submit', function (e) {
        e.preventDefault();
        $('#ctErrorBanner').hide().text('');
        window.fsmPost(base + '/save_territory.php', $(this).serialize())
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          })
          .fail(function (xhr) {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Failed to assign territory';
            $('#ctErrorBanner').text(msg).show();
          });
      });

      // Assign / Remove Skill
      $('#btnAssignCrewSkill').on('click', function () {
        $('#crewSkillForm')[0].reset();
        bootstrap.Modal.getOrCreateInstance(document.getElementById('crewSkillModal')).show();
      });

      $('#crewSkillForm').on('submit', function (e) {
        e.preventDefault();
        window.fsmPost(base + '/save_skill.php', $(this).serialize())
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          })
          .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to assign skill', true));
      });

      $('.btn-del-cskill').on('click', function () {
        if (!confirm('Remove this skill from the crew?')) return;
        window.fsmPost(base + '/delete_skill.php', { id: $(this).data('id') })
          .done(function (res) {
            window.fsmToast(res.message, !res.success);
            if (res.success) window.location.reload();
          });
      });
    }
  });
})(jQuery);
