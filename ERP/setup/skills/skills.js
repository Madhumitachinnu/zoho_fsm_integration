// Client-side controller for Setup > Workforce > Skills.

(function ($) {
  'use strict';

  const base = window.APP_CONFIG.baseUrl + '/setup/skills/ajax';

  function loadSkills() {
    const search = $('#skillSearch').val().trim();
    $.getJSON(base + '/list.php', { search: search }, function (res) {
      if (!res.success) return;
      const rows = res.data.skills || [];
      if (!rows.length && search === '') {
        $('#skillsListContainer').hide();
        $('#skillsEmptyContainer').show();
        return;
      }
      $('#skillsEmptyContainer').hide();
      $('#skillsListContainer').show();

      const $tbody = $('#skillsTableBody').empty();
      const perms = window.SKILL_PERMS || {};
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
          window.fsmPost(base + '/delete.php', { id: s.id }).done(r => {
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
      window.fsmPost(base + '/save.php', $(this).serialize())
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
