// Work Order Management > Dispatch Console
// Everything on this page is plain jQuery. The markup lives in dispatch_console.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Appointment list on the left
//   5. Date bar and the four views (Gantt, Grid, Maps, Calendar)
//   6. Drag and drop scheduling
//   7. Appointment card (dispatch, unassign, open)
//   8. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "dispatch_console.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Settings/Organization/organization.html";
  var DETAIL_PAGE = "../../Work%20Order%20Management/Service%20Appointments/service_appointments.html#/view/";

  var DAY_START = 6;          // the Gantt shows 6 AM ...
  var DAY_END = 21;           // ... to 9 PM
  var HOUR_WIDTH = 90;        // pixels for one hour in the Gantt
  var WORK_HOURS = 8;         // a full day for the utilization number
  var SNAP = 15;              // dropped appointments snap to 15 minutes
  var PER_PAGE = 10;

  var VIEWS = [
    { id: "all", name: "All Service Appointments" },
    { id: "unassigned", name: "Unassigned" },
    { id: "Scheduled", name: "Scheduled" },
    { id: "Dispatched", name: "Dispatched" },
    { id: "In Progress", name: "In Progress" }
  ];

  var user = null;
  var appointments = [];      // every appointment of this account
  var resources = [];         // the service resources (rows of the Gantt)
  var openToast = null;
  var mode = "gantt";         // gantt, grid, map or calendar
  var range = "day";          // day or week
  var day = new Date();       // the date chosen in the date bar
  var view = VIEWS[0];
  var listSearch = "";
  var pageNo = 1;
  var cardId = 0;             // appointment shown in the card
  var dragId = 0;             // appointment being dragged
  var dragOffset = 0;         // minutes between the grab point and the start of the dragged bar
  var map = null;             // the Leaflet map, made the first time it is opened
  var pins = [];
  var liveTimer = null;


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change. A failed call shows a red toast.
  function callApi(action, data, method) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
    } else {
      request = $.ajax({ url: API, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        showToast(res.message || "Something went wrong", true);
        return $.Deferred().reject(res);
      }
      return res;
    }, function () {
      showToast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  function showToast(message, isError) {
    $("#toast_text").text(message);
    $("#toast").toggleClass("error", !!isError).prop("hidden", false);
    $("#toast_icon").attr("class", "ok bi " + (isError ? "bi-exclamation-circle-fill" : "bi-check-circle-fill"));
    clearTimeout(openToast);
    openToast = setTimeout(function () { $("#toast").prop("hidden", true); }, 4000);
  }
  $("#toast_close").on("click", function () { $("#toast").prop("hidden", true); });

  function closePopups() { $(".pop").prop("hidden", true); }
  function openPopup($pop, $anchor, alignRight) {
    closePopups();
    $pop.prop("hidden", false);
    var box = $anchor[0].getBoundingClientRect();
    var left = alignRight ? box.right - $pop.outerWidth() : box.left;
    $pop.css({ left: Math.max(6, left), top: box.bottom + 4 });
  }
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
    if (!$(e.target).closest("#dc_card, .gantt_bar, .cal_event, .grid_open").length) $("#dc_card").prop("hidden", true);
  });

  // ---- dates ----
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function pad(n) { return ("0" + n).slice(-2); }
  function toDate(text) {
    var p = String(text).split(/[- :T]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
  }
  function dayKey(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function sqlTime(date) { return dayKey(date) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes()); }
  function clock(date) {
    var h = date.getHours();
    return pad(h % 12 || 12) + ":" + pad(date.getMinutes()) + (h < 12 ? " AM" : " PM");
  }
  function addDays(date, n) { var x = new Date(date); x.setDate(x.getDate() + n); return x; }
  function weekStart(date) { return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -date.getDay()); }
  function minutesOf(date) { return date.getHours() * 60 + date.getMinutes(); }

  // the days the date bar currently covers
  function shownDays() {
    if (range === "week" || mode === "calendar" && range === "week") {
      var first = weekStart(day), list = [];
      for (var i = 0; i < 7; i++) list.push(addDays(first, i));
      return list;
    }
    return [new Date(day.getFullYear(), day.getMonth(), day.getDate())];
  }
  function appointmentsOn(days) {
    var keys = days.map(dayKey);
    return appointments.filter(function (a) { return a.scheduled_start && keys.indexOf(a.scheduled_start.slice(0, 10)) >= 0; });
  }
  function addressLine(a) {
    var stateZip = [a.state, a.zip_code].filter(Boolean).join(" ");
    return [a.street_1, a.street_2, a.city, stateZip, a.country].filter(Boolean).join(", ");
  }
  function statusClass(s) { return "st_" + s.replace(/\s/g, "_"); }
  function findAppointment(id) {
    var found = null;
    $.each(appointments, function (i, a) { if (a.appointment_id === id) found = a; });
    return found;
  }
  function resourceName(id) {
    var name = "";
    $.each(resources, function (i, r) { if (r.id === id) name = r.full_name; });
    return name;
  }
  function loadAppointments() {
    return callApi("appointments", {}, "GET").then(function (res) {
      appointments = res.rows.map(function (a) {
        a.appointment_id = +a.appointment_id;
        a.assigned_to = a.assigned_to ? +a.assigned_to : 0;
        return a;
      });
    });
  }
  function refreshAll() {
    return loadAppointments().then(function () { drawList(); drawMode(); });
  }

  function showUserEverywhere() {
    if (!user) return;
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }


  /* ==========================================================
     3. PAGE FRAME: sidebar, top bar, panels
     ========================================================== */

  var narrowScreen = window.matchMedia("(max-width: 900px)");
  function applySidebarSize() {
    var small = narrowScreen.matches || localStorage.getItem("fsm_side_small") === "1";
    $("body").toggleClass("side_small", small);
  }
  applySidebarSize();
  narrowScreen.addEventListener("change", applySidebarSize);

  $("#side_toggle").on("click", function () {
    $("body").toggleClass("side_small");
    if (!narrowScreen.matches) localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
  });

  $(".side_menu").on("click", ".side_group", function () {
    var $group = $(this);
    if (!$group.next(".side_sub").children().length) return;
    var wasOpen = $group.hasClass("open");
    $(".side_group").removeClass("open");
    $group.toggleClass("open", !wasOpen);
    if ($("body").hasClass("side_small")) {
      $("body").removeClass("side_small");
      $group.addClass("open");
    }
  });

  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });
  $("#btn_settings").on("click", function () {
    sessionStorage.setItem("fsm_setup_back", location.href);
    location.href = SETTINGS_PAGE;
  });
  $("#btn_bell").on("click", function () { $("#notify_panel").prop("hidden", false); });
  $("#btn_user").on("click", function () { $("#profile_panel").prop("hidden", false); });
  $(".panel_wrap").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $(".panel_wrap .x").on("click", function () { $(this).closest(".panel_wrap").prop("hidden", true); });
  $(".p_chips").on("click", "button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  $("#btn_signout").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });

  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    if ($("#dc_card:visible").length) { $("#dc_card").prop("hidden", true); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. APPOINTMENT LIST ON THE LEFT
     ========================================================== */

  function listRows() {
    var text = listSearch.toLowerCase();
    return appointments.filter(function (a) {
      if (view.id === "unassigned" && a.assigned_to) return false;
      if (view.id !== "all" && view.id !== "unassigned" && a.status !== view.id) return false;
      if (text) {
        var hay = (a.appointment_number + " " + a.work_order_number + " " + a.contact_name + " " + a.work_order_summary).toLowerCase();
        if (hay.indexOf(text) < 0) return false;
      }
      return true;
    });
  }

  function drawList() {
    var rows = listRows();
    var pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    if (pageNo > pages) pageNo = pages;
    var $list = $("#dc_list").empty();
    $.each(rows.slice((pageNo - 1) * PER_PAGE, pageNo * PER_PAGE), function (i, a) {
      var $item = $("<div class='dc_item' draggable='true'></div>").data("id", a.appointment_id).addClass(statusClass(a.status));
      $item.append(
        $("<div class='dc_item_top'></div>").append($("<b></b>").text(a.appointment_number), $("<span class='sa_badge'></span>").addClass(statusClass(a.status)).text(a.status)),
        $("<div class='dc_item_line'></div>").text(a.work_order_summary),
        $("<div class='dc_item_line muted'></div>").text(a.contact_name + (a.assigned_to ? " - " + resourceName(a.assigned_to) : " - Unassigned")),
        $("<div class='dc_item_line muted'></div>").text(a.scheduled_start ? toDate(a.scheduled_start).toDateString().slice(4) + ", " + clock(toDate(a.scheduled_start)) : "Not scheduled")
      );
      $list.append($item);
    });
    $("#dc_list_empty").prop("hidden", rows.length > 0);
    $("#total_count").text(rows.length);
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#view_label").text(view.name);
  }

  $("#btn_view").on("click", function () {
    var $box = $("#view_items").empty();
    $.each(VIEWS, function (i, v) {
      $box.append($("<div class='pop_item view_item'></div>").toggleClass("on", v.id === view.id).data("id", v.id).text(v.name));
    });
    openPopup($("#pop_view"), $(this), false);
  });
  $("#view_items").on("click", ".view_item", function () {
    var id = $(this).data("id");
    $.each(VIEWS, function (i, v) { if (v.id === id) view = v; });
    pageNo = 1;
    closePopups();
    drawList();
  });
  $("#btn_search_toggle").on("click", function () {
    $("#dc_search").prop("hidden", function (i, hidden) { return !hidden; });
    $("#list_search").trigger("focus");
  });
  $("#list_search").on("input", function () { listSearch = $.trim(this.value); pageNo = 1; drawList(); });
  $("#btn_refresh").on("click", function () { refreshAll().then(function () { showToast("Refreshed"); }); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#btn_collapse").on("click", function () { $("#dc_left").prop("hidden", true); $("#btn_show_list").prop("hidden", false); });
  $("#btn_show_list").on("click", function () { $("#dc_left").prop("hidden", false); $(this).prop("hidden", true); });

  // clicking an appointment in the list jumps the views to its day and opens its card
  $("#dc_list").on("click", ".dc_item", function (e) {
    var a = findAppointment($(this).data("id"));
    if (a.scheduled_start) { day = toDate(a.scheduled_start); syncDateBar(); drawMode(); }
    openCard(a.appointment_id, e.clientX, e.clientY);
  });


  /* ==========================================================
     5. DATE BAR AND THE FOUR VIEWS
     ========================================================== */

  function syncDateBar() {
    $("#date_input").val(dayKey(day));
    $("#range_select").val(range);
  }
  $("#date_input").on("change", function () { if (this.value) { day = toDate(this.value); drawMode(); } });
  $("#date_prev, #date_next").on("click", function () {
    var step = this.id === "date_prev" ? -1 : 1;
    day = addDays(day, range === "week" ? 7 * step : step);
    syncDateBar();
    drawMode();
  });
  $("#btn_today").on("click", function () { day = new Date(); syncDateBar(); drawMode(); });
  $("#range_select").on("change", function () { range = this.value; drawMode(); });

  $("#dc_tabs").on("click", ".dc_tab", function () {
    mode = $(this).data("mode");
    $(".dc_tab").removeClass("on");
    $(this).addClass("on");
    drawMode();
  });

  // the live switch refreshes the data every 30 seconds
  function applyLive() {
    clearInterval(liveTimer);
    if ($("#live_toggle").prop("checked")) liveTimer = setInterval(refreshAll, 30000);
  }
  $("#live_toggle").on("change", applyLive);

  function drawMode() {
    // the Gantt shows one day, so the Day / Week choice only matters for the other views
    $("#range_select option[value=week]").prop("disabled", mode === "gantt");
    if (mode === "gantt" && range === "week") { range = "day"; $("#range_select").val("day"); }
    $("#view_gantt").prop("hidden", mode !== "gantt");
    $("#view_grid").prop("hidden", mode !== "grid");
    $("#view_map").prop("hidden", mode !== "map");
    $("#view_calendar").prop("hidden", mode !== "calendar");
    if (mode === "gantt") drawGantt();
    if (mode === "grid") drawGrid();
    if (mode === "map") drawMap();
    if (mode === "calendar") drawCalendar();
  }

  // ---- Gantt: one row for each service resource, hours across the top ----
  function drawGantt() {
    var hours = DAY_END - DAY_START;
    var width = hours * HOUR_WIDTH;
    var today = appointmentsOn([day]);
    var $g = $("#gantt").empty();

    var $head = $("<div class='g_row g_head'></div>");
    $head.append($("<div class='g_name'></div>").html("<b>Service Resource</b>"));
    var $scale = $("<div class='g_track'></div>").css("width", width + "px");
    for (var h = DAY_START; h < DAY_END; h++) {
      $scale.append($("<div class='g_hour'></div>").css({ left: (h - DAY_START) * HOUR_WIDTH, width: HOUR_WIDTH }).text(pad(h % 12 || 12) + " " + (h < 12 ? "AM" : "PM")));
    }
    $head.append($("<div class='g_util_head'></div>").text("Utilization"), $scale);
    $g.append($head);

    $.each(resources, function (i, r) {
      var mine = today.filter(function (a) { return a.assigned_to === r.id && a.status !== "Cancelled" && a.status !== "Terminated"; });
      var busy = 0;
      $.each(mine, function (j, a) { busy += (toDate(a.scheduled_end) - toDate(a.scheduled_start)) / 3600000; });
      var percent = Math.min(100, Math.round(busy / WORK_HOURS * 100));

      var $row = $("<div class='g_row'></div>");
      $row.append($("<div class='g_name'></div>").append($("<span class='avatar sm'></span>").text(r.full_name.charAt(0).toUpperCase()), $("<span></span>").text(r.full_name)));
      $row.append($("<div class='g_util'></div>").append($("<span class='g_util_bar'><i></i></span>").find("i").css("width", percent + "%").end(), $("<small></small>").text(busy.toFixed(1) + " hrs, " + mine.length + " appt")));
      var $track = $("<div class='g_track g_drop'></div>").css("width", width + "px").data("resource", r.id);
      for (var k = 0; k < hours; k++) $track.append($("<div class='g_cell'></div>").css({ left: k * HOUR_WIDTH, width: HOUR_WIDTH }));
      $.each(mine, function (j, a) { $track.append(ganttBar(a)); });
      $row.append($track);
      $g.append($row);
    });

    // a line for "now" when the chosen day is today
    if (dayKey(day) === dayKey(new Date())) {
      var now = new Date();
      var left = (minutesOf(now) - DAY_START * 60) / 60 * HOUR_WIDTH;
      if (left >= 0 && left <= width) $g.find(".g_row:not(.g_head) .g_track").append($("<div class='g_now'></div>").css("left", left));
    }
    if (!resources.length) $g.append("<div class='grid_none'>No service resources</div>");
  }

  function ganttBar(a) {
    var s = toDate(a.scheduled_start), e = toDate(a.scheduled_end);
    var left = (minutesOf(s) - DAY_START * 60) / 60 * HOUR_WIDTH;
    var w = Math.max(24, (e - s) / 3600000 * HOUR_WIDTH);
    var movable = ["Scheduled", "Dispatched", "In Progress"].indexOf(a.status) >= 0;
    var $bar = $("<div class='gantt_bar'></div>").addClass(statusClass(a.status)).css({ left: left, width: w }).data("id", a.appointment_id)
      .attr("draggable", movable).attr("title", a.appointment_number + " " + a.work_order_summary);
    $bar.append($("<b></b>").text(a.appointment_number), $("<span></span>").text(a.contact_name), $("<small></small>").text(clock(s) + " - " + clock(e)));
    return $bar;
  }

  // ---- Grid: a table of the appointments in the chosen range ----
  function drawGrid() {
    var rows = appointmentsOn(shownDays());
    var $body = $("#grid_rows").empty();
    $.each(rows, function (i, a) {
      var s = toDate(a.scheduled_start), e = toDate(a.scheduled_end);
      var $tr = $("<tr></tr>").data("id", a.appointment_id);
      $tr.append($("<td></td>").append($("<a class='link grid_open' href='#'></a>").text(a.appointment_number)));
      $tr.append($("<td></td>").text(a.work_order_number), $("<td></td>").text(a.contact_name));
      $tr.append($("<td></td>").append($("<span class='sa_badge'></span>").addClass(statusClass(a.status)).text(a.status)));
      $tr.append($("<td></td>").text(dayKey(s) + " " + clock(s)), $("<td></td>").text(dayKey(e) + " " + clock(e)));
      $tr.append($("<td></td>").text(a.assigned_to ? resourceName(a.assigned_to) : "Unassigned"));
      $body.append($tr);
    });
    $("#grid_none").prop("hidden", rows.length > 0);
  }
  $("#grid_rows").on("click", ".grid_open", function (e) {
    e.preventDefault();
    openCard($(this).closest("tr").data("id"), e.clientX, e.clientY);
  });

  // ---- Maps: a pin for each appointment that has a location ----
  function drawMap() {
    if (typeof L === "undefined") { $("#map_note").text("The map could not be loaded, check your internet connection.").prop("hidden", false); return; }
    if (!map) {
      map = L.map("map").setView([20.59, 78.96], 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
    }
    $.each(pins, function (i, p) { map.removeLayer(p); });
    pins = [];
    var points = [];
    $.each(appointmentsOn(shownDays()), function (i, a) {
      if (!a.latitude || !a.longitude) return;
      var pin = L.circleMarker([+a.latitude, +a.longitude], { radius: 9, color: "#fff", weight: 2, fillColor: "#089949", fillOpacity: 1 }).addTo(map);
      pin.bindTooltip(a.appointment_number + " - " + a.contact_name);
      pin.on("click", function (ev) { openCard(a.appointment_id, ev.originalEvent.clientX, ev.originalEvent.clientY); });
      pins.push(pin);
      points.push([+a.latitude, +a.longitude]);
    });
    $("#map_note").prop("hidden", points.length > 0);
    // the map needs its size again once its tab becomes visible
    setTimeout(function () {
      map.invalidateSize();
      if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
    }, 50);
  }

  // ---- Calendar: one column for each day, appointments placed by time ----
  function drawCalendar() {
    var days = shownDays();
    var $cal = $("#calendar").empty();
    var $head = $("<div class='cal_head'></div>").append("<div class='cal_gutter'></div>");
    $.each(days, function (i, d) {
      $head.append($("<div class='cal_day_name'></div>").toggleClass("today", dayKey(d) === dayKey(new Date())).text(WEEKDAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()]));
    });
    $cal.append($head);

    var $body = $("<div class='cal_body'></div>");
    var $gutter = $("<div class='cal_gutter'></div>");
    for (var h = DAY_START; h < DAY_END; h++) $gutter.append($("<div class='cal_hour'></div>").text(pad(h % 12 || 12) + " " + (h < 12 ? "AM" : "PM")));
    $body.append($gutter);
    $.each(days, function (i, d) {
      var $col = $("<div class='cal_col'></div>").css("height", (DAY_END - DAY_START) * 48 + "px");
      for (var k = 0; k < DAY_END - DAY_START; k++) $col.append($("<div class='cal_line'></div>").css("top", k * 48));
      $.each(appointmentsOn([d]), function (j, a) {
        var s = toDate(a.scheduled_start), e = toDate(a.scheduled_end);
        var top = (minutesOf(s) - DAY_START * 60) / 60 * 48;
        var $ev = $("<div class='cal_event'></div>").addClass(statusClass(a.status)).data("id", a.appointment_id)
          .css({ top: top, height: Math.max(22, (e - s) / 3600000 * 48 - 2) });
        $ev.append($("<b></b>").text(a.appointment_number + " " + a.contact_name), $("<small></small>").text(clock(s) + " - " + clock(e)));
        $col.append($ev);
      });
      $body.append($col);
    });
    $cal.append($body);
  }

  $("#view_gantt, #calendar").on("click", ".gantt_bar, .cal_event", function (e) {
    openCard($(this).data("id"), e.clientX, e.clientY);
  });


  /* ==========================================================
     6. DRAG AND DROP SCHEDULING
     ========================================================== */

  // dragging an appointment from the list or a bar in the Gantt
  $(document).on("dragstart", ".dc_item, .gantt_bar", function (e) {
    var original = e.originalEvent;
    dragId = $(this).data("id");
    var a = findAppointment(dragId);
    dragOffset = 0;
    if ($(this).hasClass("gantt_bar") && a.scheduled_start) {
      var box = this.getBoundingClientRect();
      dragOffset = Math.round((original.clientX - box.left) / HOUR_WIDTH * 60);
    }
    original.dataTransfer.setData("text/plain", String(dragId));
    original.dataTransfer.effectAllowed = "move";
    $("#dc_card").prop("hidden", true);
    $("body").addClass("dragging");
  });
  $(document).on("dragend", function () {
    dragId = 0;
    $("body").removeClass("dragging");
    $(".g_drop").removeClass("over");
    $("#dc_ghost").prop("hidden", true);
  });

  // the time under the mouse on a Gantt track, snapped to 15 minutes
  function timeAt($track, clientX, offsetMinutes) {
    var box = $track[0].getBoundingClientRect();
    var minutes = DAY_START * 60 + (clientX - box.left) / HOUR_WIDTH * 60 - offsetMinutes;
    minutes = Math.round(minutes / SNAP) * SNAP;
    minutes = Math.max(0, Math.min(minutes, 24 * 60 - SNAP));
    var d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
    return d;
  }

  $("#gantt").on("dragover", ".g_drop", function (e) {
    if (!dragId) return;
    e.preventDefault();
    $(this).addClass("over");
    var a = findAppointment(dragId);
    var start = timeAt($(this), e.originalEvent.clientX, dragOffset);
    var minutes = a.scheduled_start ? (toDate(a.scheduled_end) - toDate(a.scheduled_start)) / 60000 : 60;
    var end = new Date(+start + minutes * 60000);
    var box = this.getBoundingClientRect();
    $("#dc_ghost").css({
      left: box.left + (minutesOf(start) - DAY_START * 60) / 60 * HOUR_WIDTH, top: box.top + 4,
      width: minutes / 60 * HOUR_WIDTH, height: box.height - 8
    }).text(clock(start) + " - " + clock(end)).prop("hidden", false);
  });
  $("#gantt").on("dragleave", ".g_drop", function () { $(this).removeClass("over"); });
  $("#gantt").on("drop", ".g_drop", function (e) {
    e.preventDefault();
    if (!dragId) return;
    var id = dragId;
    var a = findAppointment(id);
    var start = timeAt($(this), e.originalEvent.clientX, dragOffset);
    var minutes = a.scheduled_start ? (toDate(a.scheduled_end) - toDate(a.scheduled_start)) / 60000 : 60;
    var end = new Date(+start + minutes * 60000);
    $(this).removeClass("over");
    $("#dc_ghost").prop("hidden", true);
    callApi("schedule", { appointment_id: id, assigned_to: $(this).data("resource"), scheduled_start: sqlTime(start), scheduled_end: sqlTime(end) }, "POST").then(function (res) {
      showToast(res.message);
      return refreshAll();
    });
  });


  /* ==========================================================
     7. APPOINTMENT CARD
     ========================================================== */

  function openCard(id, x, y) {
    var a = findAppointment(id);
    if (!a) return;
    cardId = id;
    $("#c_number").text(a.appointment_number);
    $("#c_status").attr("class", "sa_badge " + statusClass(a.status)).text(a.status);
    $("#c_wo").text(a.work_order_number + " - " + a.work_order_summary);
    $("#c_contact").text(a.contact_name);
    $("#c_time").text(a.scheduled_start ? dayKey(toDate(a.scheduled_start)) + " " + clock(toDate(a.scheduled_start)) + " - " + clock(toDate(a.scheduled_end)) : "Not scheduled");
    $("#c_resource").text(a.assigned_to ? resourceName(a.assigned_to) : "Unassigned");
    $("#c_address").text(addressLine(a) || "--");
    $("#c_dispatch").prop("hidden", a.status !== "Scheduled").prop("disabled", !a.assigned_to);
    $("#c_unassign").prop("hidden", !(a.status === "Scheduled" && a.assigned_to));
    var $card = $("#dc_card").prop("hidden", false);
    $card.css({
      left: Math.max(8, Math.min(x + 12, window.innerWidth - $card.outerWidth() - 8)),
      top: Math.max(8, Math.min(y + 12, window.innerHeight - $card.outerHeight() - 8))
    });
  }
  $("#c_close").on("click", function () { $("#dc_card").prop("hidden", true); });
  $("#c_open").on("click", function () { location.href = DETAIL_PAGE + cardId; });
  $("#c_dispatch").on("click", function () {
    callApi("dispatch", { appointment_id: cardId }, "POST").then(function (res) {
      $("#dc_card").prop("hidden", true);
      showToast(res.message);
      return refreshAll();
    });
  });
  $("#c_unassign").on("click", function () {
    callApi("unassign", { appointment_id: cardId }, "POST").then(function (res) {
      $("#dc_card").prop("hidden", true);
      showToast(res.message);
      return refreshAll();
    });
  });


  /* ==========================================================
     8. START-UP
     ========================================================== */

  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return callApi("resources", {}, "GET");
  }).then(function (res) {
    resources = res.rows.map(function (r) { return { id: +r.id, full_name: r.full_name }; });
    return loadAppointments();
  }).then(function () {
    syncDateBar();
    drawList();
    drawMode();
    applyLive();
  });

});
