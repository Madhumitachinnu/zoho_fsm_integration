// Client-side controller for Setup > Workforce > Skills.

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/setup/skills/skills.php';

  function getPerms() {
    const $root = $('#skillsRoot');
    return {
      canCreate: String($root.data('canCreate')) === '1',
      canEdit: String($root.data('canEdit')) === '1',
      canDelete: String($root.data('canDelete')) === '1'
    };
  }

  function loadSkills() {
    const search = $('#skillSearch').val().trim();
    $.getJSON(endpoint, { action: 'list', search: search }, function (res) {
      if (!res.success) return;
      const rows = res.data.skills || [];
      if (!rows.length && search === '') {
        $('#skillsListContainer').addClass('d-none');
        $('#skillsEmptyContainer').removeClass('d-none');
        return;
      }
      $('#skillsEmptyContainer').addClass('d-none');
      $('#skillsListContainer').removeClass('d-none');

      const $tbody = $('#skillsTableBody').empty();
      const perms = getPerms();
      const colSpan = (perms.canEdit || perms.canDelete) ? 6 : 5;
      if (!rows.length) {
        $tbody.html(`<tr><td colspan="${colSpan}" class="text-center py-4 text-muted">No Records Found</td></tr>`);
        return;
      }
      rows.forEach(function (s) {
        const actionsHtml = (perms.canEdit || perms.canDelete) ? `
          <td class="text-end">
            ${perms.canEdit ? `<button type="button" class="btn btn-sm btn-link text-success p-0 me-2 btn-edit-skill" data-id="${s.id}">Edit</button>` : ''}
            ${perms.canDelete ? `<button type="button" class="btn btn-sm btn-link text-danger p-0 btn-del-skill" data-id="${s.id}">Delete</button>` : ''}
          </td>` : '';
        const $tr = $(`
          <tr>
            <td class="fw-medium">${$('<div>').text(s.name).html()}</td>
            <td class="text-muted">${$('<div>').text(s.description || '-').html()}</td>
            <td><span class="badge bg-light text-dark border">${s.assigned_count}</span></td>
            <td>${$('<div>').text(s.created_by_name).html()}</td>
            <td>${$('<div>').text(s.created_time_fmt).html()}</td>
            ${actionsHtml}
          </tr>
        `);
        $tr.find('.btn-edit-skill').on('click', function () {
          $('#skillId').val(s.id);
          $('#skillName').val(s.name);
          $('#skillDesc').val(s.description || '');
          $('#skillModalTitle').text('Edit Skill');
          $('#btnSaveSkill').text('Save');
          bootstrap.Modal.getOrCreateInstance(document.getElementById('skillModal')).show();
        });
        $tr.find('.btn-del-skill').on('click', function () {
          if (!confirm('Delete skill "' + s.name + '"?')) return;
          window.fsmPost(endpoint + '?action=delete', { id: s.id }).done(r => {
            window.fsmToast(r.message, !r.success);
            if (r.success) loadSkills();
          });
        });
        $tbody.append($tr);
      });
    });
  }

  function openNewSkill() {
    $('#skillForm')[0].reset();
    $('#skillId').val('');
    $('#skillModalTitle').text('Create Skill');
    $('#btnSaveSkill').text('Create');
    bootstrap.Modal.getOrCreateInstance(document.getElementById('skillModal')).show();
  }

  $(function () {
    loadSkills();
    $('#skillSearch').on('input', loadSkills);
    $('#btnAddSkillHeader, #btnAddSkillEmpty').on('click', openNewSkill);

    if (new URLSearchParams(window.location.search).get('new') === '1') {
      openNewSkill();
    }

    $('#skillForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('skillModal')).hide();
            loadSkills();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Error saving skill', true));
    });
  });
})(jQuery);
