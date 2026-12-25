// Client-side controller for User Details page (Timeline, Work Profile, Notes, Edit/Status/Delete).

(function ($) {
  'use strict';

  const endpoint = window.APP_CONFIG.baseUrl + '/workforce/users/users.php';
  let userId = 0;

  function loadTimeline() {
    const eventType = $('#tlEventFilter').val();
    const days = $('#tlTimeFilter').val();
    $.getJSON(endpoint, { action: 'timeline', user_id: userId, event_type: eventType, days: days }, function (res) {
      if (!res.success) return;
      const events = res.data.events || [];
      const $feed = $('#timelineFeed').empty();
      if (!events.length) {
        $feed.html('<div class="text-muted py-4 text-center">No timeline events found.</div>');
        return;
      }

      let lastDate = '';
      events.forEach(function (ev) {
        if (ev.date_fmt !== lastDate) {
          lastDate = ev.date_fmt;
          $feed.append(`<div class="fw-semibold text-dark mt-3 mb-2" style="font-size:13.5px;">${$('<div>').text(lastDate).html()}</div>`);
        }
        $feed.append(`
          <div class="d-flex align-items-start gap-3 ps-2 pb-3 border-start border-2 border-success-subtle ms-2">
            <span class="rounded-circle bg-success-subtle text-success d-inline-flex align-items-center justify-content-center flex-shrink-0" style="width:26px;height:26px;margin-left:-14px;">
              <i class="bi bi-clock-history" style="font-size:12px;"></i>
            </span>
            <div>
              <div style="font-size:14px;color:#111119;">${$('<div>').text(ev.description).html()}</div>
              <div class="text-muted" style="font-size:12.5px;">${$('<div>').text(ev.time_fmt).html()} &bull; ${$('<div>').text(ev.actor_name).html()}</div>
            </div>
          </div>
        `);
      });
    });
  }

  $(function () {
    userId = parseInt($('#usersViewRoot').data('userId'), 10) || 0;
    if (!userId) return;

    loadTimeline();
    $('#tlEventFilter, #tlTimeFilter').on('change', loadTimeline);

    $('#btnOpenEditUser').on('click', function () {
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('editUserDrawer')).show();
    });

    $('#editUserForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=update', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Update failed', true));
    });

    $('#btnReinviteUser').on('click', function () {
      window.fsmPost(endpoint + '?action=reinvite', { user_id: userId })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        });
    });

    $('#btnToggleActive').on('click', function () {
      const nextStatus = $(this).data('status');
      if (!confirm('Are you sure you want to set this user to ' + nextStatus + '?')) return;
      window.fsmPost(endpoint + '?action=toggle_status', { user_id: userId, status: nextStatus })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Status update failed', true));
    });

    $('#btnOpenDeleteUser').on('click', function () {
      bootstrap.Modal.getOrCreateInstance(document.getElementById('deleteUserModal')).show();
    });

    $('#deleteUserForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=delete', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            window.location.href = endpoint;
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Delete failed', true));
    });

    $('#btnAddUserTerr').on('click', function () {
      $('#userTerritoryForm')[0].reset();
      $('#utId').val('');
      $('#utModalTitle').text('Create Territory');
      const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      $('#utStartDt').val(nowLocal);
      bootstrap.Modal.getOrCreateInstance(document.getElementById('userTerritoryModal')).show();
    });

    $('.btn-edit-uterr').on('click', function () {
      $('#utId').val($(this).data('id'));
      $('#utTerritoryId').val($(this).data('terr'));
      $('#utStartDt').val($(this).data('start'));
      $('#utEndDt').val($(this).data('end') || '');
      $('#utModalTitle').text('Edit Territory');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('userTerritoryModal')).show();
    });

    $('#userTerritoryForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save_territory', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save territory', true));
    });

    $('#btnAssignUserSkill').on('click', function () {
      $('#assignSkillForm')[0].reset();
      bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('assignSkillDrawer')).show();
    });

    $('#assignSkillForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save_skill', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to assign skill', true));
    });

    $('.btn-del-uskill').on('click', function () {
      if (!confirm('Remove this skill from user?')) return;
      window.fsmPost(endpoint + '?action=delete_skill', { id: $(this).data('id') })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        });
    });

    $('#btnAddNoteEmpty, #btnAddNoteTop').on('click', function () {
      $('#addNoteForm')[0].reset();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('addNoteModal')).show();
    });

    $('#addNoteForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save_note', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save note', true));
    });

    $('.btn-del-note').on('click', function () {
      if (!confirm('Delete this note?')) return;
      window.fsmPost(endpoint + '?action=delete_note', { id: $(this).data('id') })
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        });
    });
  });
})(jQuery);

