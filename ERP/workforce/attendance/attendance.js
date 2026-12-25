// Client-side controller for Workforce > Attendance (running timer, Check In/Out, Team Data & My Data).

(function ($) {
  'use strict';

  const cfg = window.APP_CONFIG;
  const endpoint = cfg.baseUrl + '/workforce/attendance/attendance.php';

  function getState() {
    const $root = $('#attendanceRoot');
    return {
      canViewAll: String($root.data('canViewAll')) === '1',
      isCheckedIn: String($root.data('isCheckedIn')) === '1',
      baseSec: parseInt($root.data('baseSec'), 10) || 0,
      openStartTs: parseInt($root.data('openStartTs'), 10) || 0,
      serverNowTs: parseInt($root.data('serverNowTs'), 10) || Math.floor(Date.now() / 1000),
      todayIso: String($root.data('todayIso') || new Date().toISOString().slice(0, 10))
    };
  }

  let st = {};
  let teamDate = '';
  let myDate = '';
  let myMode = 'timeline';
  let timerHandle = null;

  function fmtHms(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function startTimer() {
    if (timerHandle) clearInterval(timerHandle);
    const clientBootMs = Date.now();
    const renderTick = function () {
      let total = st.baseSec || 0;
      if (st.isCheckedIn && st.openStartTs > 0) {
        const elapsedSinceBoot = Math.floor((Date.now() - clientBootMs) / 1000);
        const nowServerApprox = st.serverNowTs + elapsedSinceBoot;
        total += Math.max(0, nowServerApprox - st.openStartTs);
      }
      $('#attTimerDisplay').text(fmtHms(total));
    };
    renderTick();
    if (st.isCheckedIn) {
      timerHandle = setInterval(renderTick, 1000);
    }
  }

  function shiftDate(iso, deltaDays) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  function loadTeamData() {
    if (!st.canViewAll || !$('#attTeamSection').length) return;
    const view = $('#attTeamView').val();
    $.getJSON(endpoint, {
      action: 'list_team',
      view: view,
      date: teamDate,
      crew_id: $('#attCrewFilter').val(),
      search: $('#attTeamSearch').val().trim()
    }, function (res) {
      if (!res.success) return;
      const d = res.data;
      const $thead = $('#attTeamThead').empty();
      const $tbody = $('#attTeamTbody').empty();

      if (d.view === 'week') {
        $('#attDateLabel').text(d.range_text);
        const ths = d.days.map(day => `<th class="text-center">${$('<div>').text(day.label).html()}</th>`).join('');
        $thead.html(`<tr><th>User &amp; ID</th>${ths}</tr>`);
        if (!d.users.length) {
          $tbody.html('<tr><td colspan="8" class="text-center py-5 text-muted">No Records Found</td></tr>');
          return;
        }
        d.users.forEach(function (u) {
          const tds = d.days.map(function (day) {
            const cell = u.days[day.date];
            if (!cell) return '<td class="text-center text-muted">-</td>';
            return `<td class="text-center"><span class="badge ${cell.checked_in ? 'bg-success-subtle text-success' : 'bg-light text-dark border'}">${$('<div>').text(cell.status).html()}</span><div class="small text-muted mt-1">${cell.actual_hms}</div></td>`;
          }).join('');
          $tbody.append(`<tr><td class="fw-medium">${$('<div>').text(u.full_name).html()} <span class="text-muted small">#${u.employee_no}</span></td>${tds}</tr>`);
        });
      } else {
        $('#attDateLabel').text(d.date_label);
        $thead.html('<tr><th>User</th><th>Attendance ID</th><th>First Check In</th><th>Last Check Out</th><th>Is Checked In</th><th>Status</th><th>Working Duration</th><th>Actual Duration</th></tr>');
        if (!d.rows.length) {
          $tbody.html('<tr><td colspan="8" class="text-center py-5 text-muted">No Records Found</td></tr>');
          return;
        }
        d.rows.forEach(function (r) {
          const stCls = r.is_checked_in == 1 ? 'bg-success-subtle text-success' : 'bg-light text-dark border';
          $tbody.append(`
            <tr>
              <td><a href="${cfg.baseUrl}/workforce/users/users_view.php?id=${r.user_id}" class="fw-medium text-dark">${$('<div>').text(r.full_name).html()}</a></td>
              <td>${$('<div>').text(r.attendance_code).html()}</td>
              <td>${$('<div>').text(r.first_in_fmt).html()}</td>
              <td>${$('<div>').text(r.last_out_fmt).html()}</td>
              <td>${r.is_checked_in == 1 ? '<span class="text-success fw-medium">Yes</span>' : 'No'}</td>
              <td><span class="badge ${stCls}">${$('<div>').text(r.status).html()}</span></td>
              <td>${$('<div>').text(r.working_hms).html()}</td>
              <td>${$('<div>').text(r.actual_hms).html()}</td>
            </tr>
          `);
        });
      }
    });
  }

  function loadMyData() {
    const view = $('#attMyView').val();
    $.getJSON(endpoint, { action: 'list_my', view: view, date: myDate }, function (res) {
      if (!res.success) return;
      $('#attMyRangeLabel').text(res.data.range_label);
      const rows = res.data.rows || [];
      const $c = $('#attMyContainer').empty();
      if (!rows.length) {
        $c.html('<div class="text-center py-5 text-muted">No Records Found</div>');
        return;
      }

      if (myMode === 'list') {
        const trs = rows.map(r => `
          <tr>
            <td class="fw-medium">${$('<div>').text(r.date_fmt).html()}</td>
            <td>${$('<div>').text(r.attendance_code).html()}</td>
            <td>${$('<div>').text(r.first_in_fmt).html()}</td>
            <td>${$('<div>').text(r.last_out_fmt).html()}</td>
            <td>${$('<div>').text(r.status).html()}</td>
            <td>${$('<div>').text(r.working_hms).html()}</td>
            <td>${$('<div>').text(r.actual_hms).html()}</td>
          </tr>`).join('');
        $c.html(`<div class="fsm-table-wrap"><div class="table-responsive"><table class="table fsm-table"><thead><tr><th>Date</th><th>Attendance ID</th><th>First Check In</th><th>Last Check Out</th><th>Status</th><th>Working Duration</th><th>Actual Duration</th></tr></thead><tbody>${trs}</tbody></table></div></div>`);
      } else {
        rows.forEach(function (r) {
          const pills = (r.sessions || []).map(s => `<span class="badge bg-success-subtle text-success border border-success-subtle me-2 mb-1">${$('<div>').text(s.in_fmt + ' → ' + s.out_fmt).html()}</span>`).join('');
          $c.append(`
            <div class="border rounded p-3 mb-2 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div>
                <div class="fw-semibold" style="font-size:13.5px;">${$('<div>').text(r.day_name + ' (' + r.date_fmt + ')').html()}</div>
                <div class="mt-1">${pills || '<span class="text-muted small">No sessions</span>'}</div>
              </div>
              <div class="text-end">
                <div class="fw-semibold text-success">${$('<div>').text(r.actual_hms).html()}</div>
                <div class="text-muted small">${$('<div>').text(r.status).html()}</div>
              </div>
            </div>
          `);
        });
      }
    });
  }

  $(function () {
    st = getState();
    teamDate = st.todayIso;
    myDate = st.todayIso;

    startTimer();
    if (st.canViewAll) {
      loadTeamData();
    } else {
      loadMyData();
    }

    $('.att-tab-btn').on('click', function () {
      const tab = $(this).data('tab');
      $('.att-tab-btn').removeClass('fsm-btn-primary').addClass('fsm-btn-secondary');
      $(this).removeClass('fsm-btn-secondary').addClass('fsm-btn-primary');
      if (tab === 'team') {
        $('#attMySection').addClass('d-none');
        $('#attTeamSection').removeClass('d-none');
        loadTeamData();
      } else {
        $('#attTeamSection').addClass('d-none');
        $('#attMySection').removeClass('d-none');
        loadMyData();
      }
    });

    $('#btnAttCheckInOut').on('click', function () {
      const isIn = $(this).data('checked-in') == 1;
      const act = isIn ? 'checkout' : 'checkin';
      window.fsmPost(endpoint + '?action=' + act, {})
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) window.location.reload();
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Action failed', true));
    });

    $('#attTeamSearch').on('input', loadTeamData);
    $('#attCrewFilter, #attTeamView').on('change', loadTeamData);
    $('#attPrevDate').on('click', function () {
      teamDate = shiftDate(teamDate, $('#attTeamView').val() === 'week' ? -7 : -1);
      loadTeamData();
    });
    $('#attNextDate').on('click', function () {
      teamDate = shiftDate(teamDate, $('#attTeamView').val() === 'week' ? 7 : 1);
      loadTeamData();
    });

    $('#attMyView').on('change', loadMyData);
    $('#attMyPrev').on('click', function () {
      myDate = shiftDate(myDate, $('#attMyView').val() === 'month' ? -30 : -7);
      loadMyData();
    });
    $('#attMyNext').on('click', function () {
      myDate = shiftDate(myDate, $('#attMyView').val() === 'month' ? 30 : 7);
      loadMyData();
    });
    $('.att-my-mode').on('click', function () {
      $('.att-my-mode').removeClass('active');
      $(this).addClass('active');
      myMode = $(this).data('mode');
      loadMyData();
    });

    $('#btnOpenAttLogModal').on('click', function () {
      $('#attLogForm')[0].reset();
      bootstrap.Modal.getOrCreateInstance(document.getElementById('attLogModal')).show();
    });

    $('#attLogForm').on('submit', function (e) {
      e.preventDefault();
      window.fsmPost(endpoint + '?action=save_log', $(this).serialize())
        .done(function (res) {
          window.fsmToast(res.message, !res.success);
          if (res.success) {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('attLogModal')).hide();
            loadTeamData();
          }
        })
        .fail(xhr => window.fsmToast((xhr.responseJSON && xhr.responseJSON.message) || 'Failed to save log', true));
    });
  });
})(jQuery);
