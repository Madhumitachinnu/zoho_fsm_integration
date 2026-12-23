// Client-side controller for Workforce > Crew detail page.

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/workforce/crew/crew.php';

  $(function () {
    const crewId = parseInt($('#crewViewRoot').data('crewId'), 10) || 0;
    if (!crewId) return;

    $('#btnEditCrew').on('click', function () {
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('editCrewDrawer')).show();
    });

    $('#editCrewForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to update crew', true));
    });

    $('#btnDeactivateCrew').on('click', function () {
      if (!confirm('Deactivate this crew? All active member and territory assignments will be ended as of now.')) return;
      window.fsmPost(endpoint + '?action=deactivate', { crew_id: crewId })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.href = endpoint;
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to deactivate crew', true));
    });

    $('#btnAddCrewMember').on('click', function () {
      $('#crewMemberForm')[0].reset();
      $('#cmId').val('');
      $('#cmErrorBanner').addClass('d-none').text('');
      $('#cmModalTitle').text('Create Member');
      $('#cmUserSelectRow').removeClass('d-none');
      $('#cmUserId').prop('required', true);
      $('#cmUserReadonlyRow').addClass('d-none');
      $('#cmLeadRow').removeClass('d-none');
      $('#cmStartDt').prop('readonly', false);
      const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      $('#cmStartDt').val(nowLocal);
      bootstrap.Modal.getOrCreateInstance(document.getElementById('crewMemberModal')).show();
    });

    $('.btn-edit-member').on('click', function () {
      $('#crewMemberForm')[0].reset();
      $('#cmErrorBanner').addClass('d-none').text('');
      $('#cmId').val($(this).data('id'));
      $('#cmModalTitle').text('Edit Member Period');
      $('#cmUserSelectRow').addClass('d-none');
      $('#cmUserId').prop('required', false);
      $('#cmUserReadonlyRow').removeClass('d-none');
      $('#cmUserReadonlyName').text($(this).data('user-name'));
      $('#cmLeadRow').addClass('d-none');
      $('#cmStartDt').val($(this).data('start')).prop('readonly', $(this).data('past-start') == 1);
      $('#cmEndDt').val($(this).data('end') || '');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('crewMemberModal')).show();
    });

    $('#crewMemberForm').on('submit', function (e) {
      e.preventDefault();
      $('#cmErrorBanner').addClass('d-none').text('');
      window.fsmPost(endpoint + '?action=save_member', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save crew member';
          $('#cmErrorBanner').text(msg).removeClass('d-none');
        });
    });

    $('.btn-make-lead').on('click', function () {
      window.fsmPost(endpoint + '?action=set_lead', { crew_id: crewId, user_id: $(this).data('user-id') })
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
      window.fsmPost(endpoint + '?action=set_lead', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to update lead', true));
    });

    $('#btnAddCrewTerritory').on('click', function () {
      $('#crewTerritoryForm')[0].reset();
      $('#ctErrorBanner').addClass('d-none').text('');
      const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      $('#ctStartDt').val(nowLocal);
      bootstrap.Modal.getOrCreateInstance(document.getElementById('crewTerritoryModal')).show();
    });

    $('#crewTerritoryForm').on('submit', function (e) {
      e.preventDefault();
      $('#ctErrorBanner').addClass('d-none').text('');
      window.fsmPost(endpoint + '?action=save_territory', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.message) || 'Failed to assign territory';
          $('#ctErrorBanner').text(msg).removeClass('d-none');
        });
    });

    $('#btnAssignCrewSkill').on('click', function () {
      $('#crewSkillForm')[0].reset();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('crewSkillModal')).show();
    });

    $('#crewSkillForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save_skill', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to assign skill', true));
    });

    $('.btn-del-cskill').on('click', function () {
      if (!confirm('Remove this skill from the crew?')) return;
      window.fsmPost(endpoint + '?action=delete_skill', { id: $(this).data('id') })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        });
    });
  });
})(jQuery);

