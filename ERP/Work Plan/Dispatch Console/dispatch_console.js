// Work Plan > Dispatch Console
// Everything on this page is plain jQuery. The markup lives in dispatch_console.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Appointment and work order list
//   5. Date bar and the four views (Gantt, Grid, Maps, Calendar)
//   6. Hover card
//   7. Drag and drop, create and reschedule
//   8. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "dispatch_console.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Settings/Organization/organization.html";
  var DETAIL_PAGE = "../../work_order_management/service_appointments/service_appointments.html#/view/";

  var SA_API = "../../work_order_management/service_appointments/service_appointments.php";
  var SNAP = 15;              // dropped appointments snap to 15 minutes
  var PER_PAGE = 20;

  var user = null;
  var appointments = [];      // every appointment of this account
  var workOrders = [];        // every work order of this account
  var resources = [];         // the service resources (rows of the Gantt)
  var openToast = null;

  // the list on the left
  var kind = "ap";            // ap = service appointments, wo = work orders
  var view = { ap: "All", wo: "All" };
  var basis = { ap: "Scheduled Time", wo: "Preferred Time" };
  var listDay = new Date();
  var listSearch = "";
  var sortBy = "created_at", sortDir = -1;
  var pageNo = 1, showTotal = false, showHeader = false, collapseTree = false;
  var closed = {}, ticked = {};

  // the views on the right
  var mode = "gantt";         // gantt, grid, map or calendar
  var range = "day";          // day or week
  var day = new Date();
  var live = true, liveTimer = null;
  var businessHours = true, activeOnly = false, showAppointments = true, zoom = 3;
  var resourceSearch = "", scrolledFor = "";
  var dragId = 0, dragKind = "ap", dragOffset = 0, cardTimer = null;
  var map = null, pins = [];


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change. A failed call shows a red toast.
  function callApi(action, data, method) {
    // callApi("name", ...) is this page's backend, callApi(SA_API, {action: ...}) is Service Appointments'
    var url = API, errorsInForm = action === SA_API;
    if (action === SA_API) { url = SA_API; data = $.extend({}, data); action = data.action; delete data.action; }
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      request = $.ajax({
        url: url + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
    } else {
      request = $.ajax({ url: url, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        if (!errorsInForm || !res.errors) showToast(res.message || "Something went wrong", true);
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
  function loadData() {
    return callApi("appointments", {}, "GET").then(function (res) {
      appointments = res.rows.map(function (a) {
        a.appointment_id = +a.appointment_id;
        a.assigned_to = a.assigned_to ? +a.assigned_to : 0;
        return a;
      });
      return callApi("work_orders", {}, "GET");
    }).then(function (res) {
      workOrders = res.rows.map(function (w) { w.work_order_id = +w.work_order_id; return w; });
    });
  }
  function refreshAll() {
    return loadData().then(function () { drawList(); drawMode(); });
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
     4. APPOINTMENT AND WORK ORDER LIST
     ========================================================== */

  var VIEWS = {
    ap: ["All Day", "All", "Cancelled", "Completed", "Dispatched", "In Progress", "New", "Overdue", "Scheduled", "Terminated"],
    wo: ["All", "Cancelled", "Completed", "Dispatched", "In Progress", "New"]
  };
  var BASIS = { ap: ["Actual Time", "Scheduled Time", "Preferred Time"], wo: ["Preferred Time", "Created Time", "Due Date"] };

  function viewName(k, v) { return v + (k === "ap" ? " Service Appointments" : " Work Orders"); }
  function ymd(text) { return text ? String(text).slice(0, 10) : ""; }
  function shortDay(d) { return d.getDate() + " " + MONTHS[d.getMonth()] + ", " + d.getFullYear(); }
  function fullTime(text) {
    if (!text) return "";
    var d = toDate(text);
    return MONTHS[d.getMonth()] + " " + pad(d.getDate()) + ", " + d.getFullYear() + " " + clock(d);
  }
  function dayText(text) { return text ? fullTime(text).slice(0, 12) : ""; }

  // the date (or two) a record is listed under, for the chosen basis
  function basisDates(r) {
    if (basis[kind] === "Scheduled Time") return [r.scheduled_start, r.scheduled_end];
    if (basis[kind] === "Actual Time") return [r.actual_start, r.actual_end];
    if (basis[kind] === "Preferred Time") return [r.preferred_date_1, r.preferred_date_2];
    if (basis[kind] === "Created Time") return [r.created_at];
    return [r.due_date];
  }
  function inView(r) {
    var v = view[kind];
    if (v === "All") return true;
    if (v === "All Day") return r.schedule_type === "All Day";
    if (v === "Overdue") return ["Scheduled", "Dispatched", "In Progress"].indexOf(r.status) >= 0 && !!r.due_date && ymd(r.due_date) < dayKey(new Date());
    return r.status === v;
  }
  function listRows() {
    var text = listSearch.toLowerCase(), key = dayKey(listDay);
    var rows = (kind === "ap" ? appointments : workOrders).filter(function (r) {
      var from = ymd(basisDates(r)[0]), to = ymd(basisDates(r)[1]) || from;
      if (!inView(r) || !from || key < from || key > (basis[kind] === "Preferred Time" ? to : from)) return false;
      var hay = (numberOf(r) + " " + r.summary + " " + r.contact_name).toLowerCase();
      return !text || hay.indexOf(text) >= 0;
    });
    return rows.sort(function (a, b) {
      var x = sortBy === "number" ? numberOf(a) : String(a[sortBy] || ""), y = sortBy === "number" ? numberOf(b) : String(b[sortBy] || "");
      return x.localeCompare(y, undefined, { numeric: true }) * sortDir;
    });
  }
  function numberOf(r) { return r.appointment_number || r.work_order_number; }
  function idOf(r) { return kind === "ap" ? r.appointment_id : r.work_order_id; }

  function drawList() {
    var rows = listRows();
    var pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    pageNo = Math.min(pageNo, pages);
    var $list = $("#dc_list").empty();
    if (showHeader && rows.length) $list.append($("<div class='t_head'></div>").append($("<span></span>").text("Name"), $("<span></span>").text(basis[kind])));
    $.each(rows.slice((pageNo - 1) * PER_PAGE, pageNo * PER_PAGE), function (i, r) {
      var id = idOf(r), open = !closed[kind + id];
      var $row = $("<div class='t_row t_main' draggable='true'></div>").data("id", id);
      var $main = $("<div class='t_name'></div>");
      $main.append($("<button type='button' class='t_fold' aria-label='Expand'></button>").append($("<i class='bi'></i>").addClass(open ? "bi-chevron-down" : "bi-chevron-right")));
      $main.append($("<input type='checkbox' class='t_check' aria-label='Select'>").prop("checked", !!ticked[kind + id]));
      $main.append($("<div></div>").append($("<b></b>").text(numberOf(r)), $("<small></small>").text(r.summary)));
      var dates = basisDates(r);
      var label = { "Scheduled Time": "Scheduled On", "Actual Time": "Actual Time", "Preferred Time": "Preferred On", "Created Time": "Created On", "Due Date": "Due On" }[basis[kind]];
      var date = basis[kind] === "Preferred Time" || basis[kind] === "Due Date" ? dayText : fullTime;
      $row.append($main, $("<div class='t_when'></div>").append($("<small></small>").text(label), $("<span></span>").text(date(dates[0])), $("<span></span>").text(date(dates[1]))));
      $list.append($row);
      if (!open) return;
      $.each(r.services, function (j, l) {
        $list.append($("<div class='t_row t_sub'></div>").append($("<div class='t_name'></div>").text("SVC-" + l.line_id), $("<div class='t_when'></div>").text(l.name)));
        $.each(l.tasks, function (k, t) {
          $list.append($("<div class='t_row t_task'></div>").append($("<div class='t_name'></div>").text("STL-" + t.task_id), $("<div class='t_when'></div>").text(t.name)));
        });
      });
    });
    var name = viewName(kind, view[kind]);
    $("#view_label").text(name);
    $("#dc_list_empty").prop("hidden", rows.length > 0);
    $("#empty_text").text("No " + (kind === "ap" ? "Service Appointment" : "Work Order") + " filtered under Selected Custom View");
    $("#list_day").text(shortDay(listDay));
    $("#list_date").val(dayKey(listDay));
    $("#total_count").text(showTotal ? rows.length : "###");
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#dc_send").prop("hidden", kind !== "ap");
    $("#btn_wo_create").prop("hidden", kind !== "wo");
    $("#send_count").text(toSend().length || "");
  }

  // ---- the pop-up menu shared by every toolbar button ----
  function openMenu($anchor, $content, wide) {
    var $pop = $("#pop_menu").empty().toggleClass("wide", !!wide).append($content);
    openPopup($pop, $anchor, $anchor.offset().left > window.innerWidth / 2);
  }
  function choice(type, name, label, on) {
    return $("<label class='pop_item'></label>").append($("<input>").attr({ type: type, name: name }).prop("checked", on).val(label), $("<span></span>").text(label));
  }

  $("#btn_view").on("click", function () {
    var tabKind = kind;
    var $box = $("<div></div>");
    var $tabs = $("<div class='v_tabs'></div>");
    var $search = $("<input class='inp' placeholder='Search'>");
    var $items = $("<div class='v_items'></div>");
    function draw() {
      $tabs.empty();
      $.each({ ap: "Service Appointments", wo: "Work Orders" }, function (k, label) {
        $tabs.append($("<button type='button'></button>").text(label).toggleClass("on", k === tabKind).on("click", function () { tabKind = k; draw(); }));
      });
      var text = $search.val().toLowerCase();
      $items.empty().append("<div class='pop_title'>Public Views</div>");
      $.each(VIEWS[tabKind], function (i, v) {
        if (viewName(tabKind, v).toLowerCase().indexOf(text) < 0) return;
        $items.append($("<div class='pop_item'></div>").text(viewName(tabKind, v)).toggleClass("on", tabKind === kind && v === view[kind]).on("click", function () {
          kind = tabKind; view[kind] = v; pageNo = 1; ticked = {}; closePopups(); drawList();
        }));
      });
    }
    $search.on("input", draw);
    draw();
    openMenu($(this), $box.append($tabs, $search, $items), true);
  });

  $("#btn_sort").on("click", function () {
    var $box = $("<div class='s_box'></div>").append("<div class='pop_title'>Sort By</div>");
    var $by = $("<select class='inp'><option value='created_at'>Created Time</option><option value='due_date'>Due Date</option><option value='number'>Name</option></select>").val(sortBy);
    $box.append($by, choice("radio", "s_dir", "Asc", sortDir > 0), choice("radio", "s_dir", "Desc", sortDir < 0));
    var $foot = $("<div class='s_foot'></div>");
    $foot.append($("<button type='button' class='btn'>Clear</button>").on("click", function () { sortBy = "created_at"; sortDir = -1; closePopups(); drawList(); }));
    $foot.append($("<button type='button' class='btn green'>Apply</button>").on("click", function () {
      sortBy = $by.val(); sortDir = $box.find("input[value=Asc]").prop("checked") ? 1 : -1; closePopups(); drawList();
    }));
    openMenu($(this), $box.append($foot), true);
  });

  $("#btn_list_set").on("click", function () {
    var $a = choice("checkbox", "l_tree", "Collapse Tree", collapseTree), $b = choice("checkbox", "l_head", "Show Header", showHeader);
    $a.on("change", "input", function () {
      collapseTree = this.checked; closed = {};
      if (collapseTree) $.each(listRows(), function (i, r) { closed[kind + idOf(r)] = true; });
      drawList();
    });
    $b.on("change", "input", function () { showHeader = this.checked; drawList(); });
    openMenu($(this), $("<div></div>").append($a, $b));
  });

  $("#btn_basis").on("click", function () {
    var $box = $("<div></div>");
    $.each(BASIS[kind], function (i, b) { $box.append(choice("radio", "basis", b, b === basis[kind])); });
    $box.on("change", "input", function () { basis[kind] = this.value; pageNo = 1; closePopups(); drawList(); });
    openMenu($(this), $box);
  });

  function setListDay(d) { listDay = d; pageNo = 1; drawList(); }
  $("#list_prev").on("click", function () { setListDay(addDays(listDay, -1)); });
  $("#list_next").on("click", function () { setListDay(addDays(listDay, 1)); });
  $("#list_date").on("change", function () { if (this.value) setListDay(toDate(this.value)); }).on("click", function () { if (this.showPicker) this.showPicker(); });

  $("#btn_search_toggle").on("click", function () {
    $("#dc_search").prop("hidden", function (i, hidden) { return !hidden; });
    $("#list_search").trigger("focus");
  });
  $("#list_search").on("input", function () { listSearch = $.trim(this.value); pageNo = 1; drawList(); });
  $("#btn_refresh, #btn_reload").on("click", function () { refreshAll().then(function () { showToast("Refreshed"); }); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#total_count").on("click", function () { showTotal = !showTotal; drawList(); });
  $("#btn_collapse").on("click", function () { $("#dc_left").prop("hidden", true); $("#btn_show_list").prop("hidden", false); drawMode(); });
  $("#btn_show_list").on("click", function () { $("#dc_left").prop("hidden", false); $(this).prop("hidden", true); drawMode(); });
  $("#dc_list").on("click", ".t_fold", function () {
    var key = kind + $(this).closest(".t_row").data("id");
    closed[key] = !closed[key];
    drawList();
  });
  $("#dc_list").on("change", ".t_check", function () {
    ticked[kind + $(this).closest(".t_row").data("id")] = this.checked;
    $("#send_count").text(toSend().length || "");
  });

  // ---- bulk dispatch: the ticked scheduled appointments, or all listed ones when none is ticked ----
  function toSend() {
    if (kind !== "ap") return [];
    var rows = listRows().filter(function (a) { return a.status === "Scheduled" && a.assigned_to; });
    var chosen = rows.filter(function (a) { return ticked["ap" + a.appointment_id]; });
    return chosen.length ? chosen : rows;
  }
  $("#btn_send").on("click", function () {
    var rows = toSend();
    if (!rows.length) { showToast("There is no scheduled service appointment to dispatch", true); return; }
    var $body = $("#send_rows").empty();
    $.each(rows, function (i, a) {
      $body.append($("<tr></tr>").append($("<td></td>").append($("<input type='checkbox' class='send_one' checked>").val(a.appointment_id)),
        $("<td></td>").text(a.appointment_number), $("<td></td>").text(a.summary), $("<td></td>").text(fullTime(a.scheduled_start))));
    });
    $("#send_all").prop("checked", true);
    countSend();
    $("#send_drawer").prop("hidden", false);
  });
  function countSend() {
    var n = $(".send_one:checked").length;
    $("#send_ok").text("Bulk Dispatch (" + n + ")").prop("disabled", !n);
  }
  $("#send_all").on("change", function () { $(".send_one").prop("checked", this.checked); countSend(); });
  $("#send_rows").on("change", "input", countSend);
  $("#send_ok").on("click", function () {
    var calls = $(".send_one:checked").map(function () { return callApi("dispatch", { appointment_id: this.value }, "POST"); }).get();
    $("#send_drawer").prop("hidden", true);
    $.when.apply($, calls).then(function () { ticked = {}; showToast(calls.length + " Service Appointment(s) dispatched"); refreshAll(); });
  });
  $("#btn_send_more").on("click", function () { openMenu($(this), $("<div class='pop_item'>Bulk Dispatch Log</div>").on("click", function () { closePopups(); showToast("No bulk dispatch log yet"); })); });


  /* ==========================================================
     5. DATE BAR AND THE FOUR VIEWS
     ========================================================== */

  function setDay(d) { day = d; drawMode(); }
  $("#date_input").on("change", function () { if (this.value) setDay(toDate(this.value)); }).on("click", function () { if (this.showPicker) this.showPicker(); });
  $("#date_prev, #date_next").on("click", function () {
    var step = this.id === "date_prev" ? -1 : 1;
    setDay(addDays(day, range === "week" ? 7 * step : step));
  });
  $("#range_select").on("change", function () { range = this.value; drawMode(); });
  $("#mode_select").on("change", function () { live = this.value === "Live"; applyLive(); drawMode(); });
  $("#dc_tabs").on("click", ".dc_tab", function () {
    mode = $(this).data("mode");
    $(".dc_tab").removeClass("on");
    $(this).addClass("on");
    drawMode();
  });

  // "Live" refreshes the data every 30 seconds
  function applyLive() {
    clearInterval(liveTimer);
    if (live) liveTimer = setInterval(refreshAll, 30000);
  }

  $("#btn_show").on("click", function () {
    var $a = choice("checkbox", "show_ap", "Service Appointments", showAppointments);
    $a.on("change", "input", function () { showAppointments = this.checked; drawMode(); });
    openMenu($(this), $a);
  });
  $("#btn_gantt_set").on("click", function () {
    var $a = choice("checkbox", "g_hours", "Show Only Business Hours", businessHours);
    var $b = choice("checkbox", "g_active", "Show only active service appointments", activeOnly);
    var $z = $("<div class='s_zoom'><span>Zoom Level</span><b></b><input type='range' min='1' max='5' aria-label='Zoom Level'></div>");
    $z.find("b").text("Level " + zoom);
    $z.find("input").val(zoom).on("input", function () { zoom = +this.value; $z.find("b").text("Level " + zoom); drawMode(); });
    $a.on("change", "input", function () { businessHours = this.checked; drawMode(); });
    $b.on("change", "input", function () { activeOnly = this.checked; drawMode(); });
    openMenu($(this), $("<div></div>").append($a, $b, $z), true);
  });
  $("#btn_legend").on("click", function () {
    var $box = $("<div></div>").append("<div class='pop_title'>Status colours</div>");
    $.each(["Scheduled", "Cannot Complete", "New", "Dispatched", "Completed", "In Progress", "Cancelled", "Terminated"], function (i, s) {
      $box.append($("<div class='pop_item legend'></div>").append($("<i></i>").addClass(statusClass(s)), $("<span></span>").text(s)));
    });
    openMenu($(this), $box);
    var at = this.getBoundingClientRect(), $pop = $("#pop_menu");
    $pop.css({ left: at.right - $pop.outerWidth(), top: Math.max(8, at.top - $pop.outerHeight() - 6) });
  });

  function drawMode() {
    $.each(["gantt", "grid", "map", "calendar"], function (i, m) { $("#view_" + m).prop("hidden", mode !== m); });
    $("#dc_bar").prop("hidden", mode === "map" || mode === "calendar");
    $("#date_input").val(dayKey(day));
    var days = shownDays();
    $("#date_label").text(days.length > 1 ? shortDay(days[0]) + " - " + shortDay(days[6]) : shortDay(day));
    if (mode === "gantt") drawGantt();
    if (mode === "grid") drawBoard();
    if (mode === "map") drawMap();
    if (mode === "calendar") drawCalendar();
  }
  function shownDays() {
    if (range !== "week") return [day];
    var first = weekStart(day), list = [];
    for (var i = 0; i < 7; i++) list.push(addDays(first, i));
    return list;
  }
  // the appointments of one day that are still on the schedule
  function appointmentsOn(d) {
    if (!showAppointments) return [];
    var key = dayKey(d);
    return appointments.filter(function (a) {
      if (ymd(a.scheduled_start) !== key || a.status === "Cancelled" || a.status === "Terminated") return false;
      return !activeOnly || ["Scheduled", "Dispatched", "In Progress"].indexOf(a.status) >= 0;
    });
  }
  function minutesLong(a) { return a.schedule_type === "All Day" ? +a.duration_min : Math.round((toDate(a.scheduled_end) - toDate(a.scheduled_start)) / 60000); }
  function lengthText(a) {
    var m = minutesLong(a);
    return (m >= 60 ? Math.floor(m / 60) + " Hr " : "") + (m % 60 ? m % 60 + " Min" : "");
  }
  function utilization(list, days) {
    var minutes = 0;
    $.each(list, function (i, a) { minutes += minutesLong(a); });
    var share = minutes / (480 * days);
    return { label: share > 1 ? "Overutilized" : share >= .75 ? "Optimal" : "Underutilized", hours: +(minutes / 60).toFixed(1) + " Hrs", count: list.length };
  }
  function utilBox(u) {
    return $("<div class='u_box'></div>").append($("<span></span>").text(u.label), $("<span></span>").text(u.hours), $("<span></span>").text(u.count));
  }
  // approved time off of a resource that overlaps the day on screen (from the Workforce > Time Off module)
  function leaveOn(r, date) {
    var start = new Date(date.getFullYear(), date.getMonth(), date.getDate()), end = new Date(start.getTime() + 86400000), hit = null;
    $.each(r.time_off || [], function (i, t) {
      var from = new Date(String(t[0]).replace(" ", "T")), to = new Date(String(t[1]).replace(" ", "T"));
      if (from < end && to >= start) { hit = t; return false; }
    });
    return hit;
  }
  function resourceBox(r, count) {
    var meta = [r.crews.join(", "), r.skills.join(", ")].filter(Boolean).join(" . ");
    var $info = $("<div></div>").append($("<b></b>").text(r.full_name), $("<small></small>").text(r.territories.length ? r.territories.join(", ") : "No territory"), $("<em></em>").text(count));
    if (meta) $info.append($("<span class='r_meta'></span>").text(meta).attr("title", meta));
    if (leaveOn(r, day)) $info.append($("<span class='r_leave'></span>").text("On leave"));
    return $("<div class='r_box'></div>").append($("<span class='avatar sm'></span>").text(r.full_name.charAt(0).toUpperCase()), $info);
  }
  function shownResources() {
    var text = resourceSearch.toLowerCase();
    return resources.filter(function (r) { return r.full_name.toLowerCase().indexOf(text) >= 0; });
  }

  // ---- Gantt: resources down the side, half hours (or days) across ----
  var CELL = [70, 90, 110, 140, 180];   // width of half an hour for each zoom level
  function hourRange() { return businessHours ? [9 * 60, 18 * 60] : [0, 24 * 60]; }

  function drawGantt() {
    var days = shownDays(), week = days.length > 1, hours = hourRange();
    var cell = week ? 150 : CELL[zoom - 1];
    var count = week ? 7 : (hours[1] - hours[0]) / 30;
    var width = count * cell;
    var scroll = $("#view_gantt").scrollLeft();
    var $g = $("#gantt").empty();

    var $head = $("<div class='g_row g_head'></div>");
    var $search = $("<input class='inp' placeholder='Service Resource' aria-label='Search service resource'>").val(resourceSearch)
      .on("change", function () { resourceSearch = $.trim(this.value); drawGantt(); });
    var $scale = $("<div class='g_track'></div>").css("width", width);
    for (var i = 0; i < count; i++) {
      var text = week ? WEEKDAYS[days[i].getDay()] + " " + days[i].getDate() + " " + MONTHS[days[i].getMonth()] : clock(new Date(2000, 0, 1, 0, hours[0] + i * 30));
      $scale.append($("<div class='g_hour'></div>").css({ left: i * cell, width: cell }).text(text));
    }
    $scale.append("<span class='g_zone'>Timezone: (GMT +05:30)</span>");
    $g.append($head.append($("<div class='g_name'></div>").append($search), $("<div class='g_util'>AGENT<br>UTILIZATION</div>"), $scale));

    $.each(shownResources(), function (n, r) {
      var mine = [];
      $.each(days, function (i, d) { mine = mine.concat(appointmentsOn(d).filter(function (a) { return a.assigned_to === r.id; })); });
      var $track = $("<div class='g_track g_drop'></div>").css("width", width).data({ resource: r.id, cell: cell });
      for (var k = 0; k < count; k++) $track.append($("<div class='g_cell'></div>").css({ left: k * cell, width: cell }));
      $.each(mine, function (j, a) {
        var s = toDate(a.scheduled_start), left, w;
        if (week) {
          left = s.getDay() * cell + 2;
          w = cell - 4;
        } else {
          left = a.schedule_type === "All Day" ? 0 : (minutesOf(s) - hours[0]) / 30 * cell;
          w = a.schedule_type === "All Day" ? width : minutesLong(a) / 30 * cell;
          if (left + w <= 0 || left >= width) return;
        }
        var movable = ["Scheduled", "Dispatched"].indexOf(a.status) >= 0;
        var $bar = $("<div class='gantt_bar'></div>").addClass(statusClass(a.status)).css({ left: left, width: w }).data("id", a.appointment_id).attr("draggable", movable);
        $track.append($bar.append($("<b></b>").text(a.appointment_number), $("<span></span>").text(lengthText(a)), $("<small>Not yet Invoiced</small>")));
      });
      $g.append($("<div class='g_row'></div>").append($("<div class='g_name'></div>").append(resourceBox(r, mine.length)),
        $("<div class='g_util'></div>").append(utilBox(utilization(mine, days.length))), $track));
    });
    if (!week && live && dayKey(day) === dayKey(new Date())) {
      var left = (minutesOf(new Date()) - hours[0]) / 30 * cell;
      if (left >= 0 && left <= width) $g.find(".g_row:not(.g_head) .g_track").append($("<div class='g_now'></div>").css("left", left));
    }

    // open a new day at its first appointment (or at 9 AM), otherwise stay where the user was
    var key = dayKey(day) + range + zoom + businessHours;
    if (key !== scrolledFor) {
      var first = appointmentsOn(day)[0];
      var minute = first && first.schedule_type !== "All Day" ? minutesOf(toDate(first.scheduled_start)) : 540;
      scroll = week ? 0 : Math.max(0, (minute - hours[0] - 30) / 30 * cell);
      scrolledFor = key;
    }
    $("#view_gantt").scrollLeft(scroll);
  }

  // ---- Grid: one row for each resource, a card for each appointment ----
  function drawBoard() {
    var days = shownDays();
    var $b = $("#board").empty();
    var $head = $("<div class='b_row b_head'></div>").append("<div class='b_res'>Service Resource</div>");
    $.each(days, function (i, d) { $head.append($("<div class='b_cell'></div>").text(d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" }))); });
    $b.append($head);
    $.each(shownResources(), function (n, r) {
      var total = 0, $row = $("<div class='b_row'></div>"), $res = $("<div class='b_res'></div>");
      $row.append($res);
      $.each(days, function (i, d) {
        var mine = appointmentsOn(d).filter(function (a) { return a.assigned_to === r.id; });
        total += mine.length;
        var $cell = $("<div class='b_cell'></div>").append(utilBox(utilization(mine, 1)));
        $.each(mine, function (j, a) {
          var $card = $("<div class='b_card ap_item'></div>").data("id", a.appointment_id);
          $card.append($("<div class='b_card_h'></div>").addClass(statusClass(a.status)).append($("<b></b>").text(a.appointment_number), $("<span></span>").text(a.status)));
          $card.append($("<p></p>").text(a.contact_name), $("<p></p>").text(a.summary), $("<p>Not yet Invoiced</p>"), $("<p></p>").text(lengthText(a)));
          $cell.append($card);
        });
        $row.append($cell);
      });
      $res.append(resourceBox(r, total));
      $b.append($row);
    });
  }

  // ---- Maps: a pin for each record of the chosen day that has a location ----
  function drawMap() {
    $("#layer_ap_day").text("Scheduled Time - " + dayText(dayKey(day)));
    $("#layer_wo_day").text("Preferred Time - " + dayText(dayKey(day)));
    if (typeof L === "undefined") { showToast("The map could not be loaded, check your internet connection", true); return; }
    if (!map) {
      map = L.map("map", { zoomControl: false }).setView([20.59, 78.96], 5);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
    }
    $.each(pins, function (i, p) { map.removeLayer(p); });
    pins = [];
    var points = [], records = [];
    if ($("#layer_ap").prop("checked")) records = appointmentsOn(day);
    if ($("#layer_wo").prop("checked")) records = records.concat(workOrders.filter(function (w) { return ymd(w.preferred_date_1) === dayKey(day); }));
    $.each(records, function (i, r) {
      if (!r.latitude || !r.longitude) return;
      var at = [+r.latitude, +r.longitude];
      pins.push(L.circleMarker(at, { radius: 9, color: "#fff", weight: 2, fillColor: "#089949", fillOpacity: 1 }).addTo(map).bindTooltip(numberOf(r) + " - " + r.contact_name));
      points.push(at);
    });
    setTimeout(function () {
      map.invalidateSize();
      if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
    }, 50);
  }
  $("#layer_ap, #layer_wo").on("change", drawMap);

  // ---- Calendar: a month (or week) of appointments ----
  function drawCalendar() {
    var month = $("#cal_range").val() === "month";
    var first = month ? weekStart(new Date(day.getFullYear(), day.getMonth(), 1)) : weekStart(day);
    var cells = month ? Math.ceil((new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate() + new Date(day.getFullYear(), day.getMonth(), 1).getDay()) / 7) * 7 : 7;
    $("#cal_title").text(day.toLocaleDateString("en-IN", { month: "long" }) + ", " + day.getFullYear());
    var $cal = $("#calendar").empty().toggleClass("week", !month);
    $.each(WEEKDAYS, function (i, w) { $cal.append($("<div class='cal_name'></div>").text(w)); });
    for (var i = 0; i < cells; i++) {
      var d = addDays(first, i);
      var $cell = $("<div class='cal_cell'></div>").toggleClass("out", month && d.getMonth() !== day.getMonth()).toggleClass("today", dayKey(d) === dayKey(new Date()));
      $cell.append($("<span></span>").text(d.getDate()));
      $.each(appointmentsOn(d), function (j, a) {
        var time = a.schedule_type === "All Day" ? "All Day" : clock(toDate(a.scheduled_start)).slice(0, 5);
        $cell.append($("<div class='cal_event ap_item'></div>").addClass(statusClass(a.status)).data("id", a.appointment_id).text(a.appointment_number + " / " + time));
      });
      $cal.append($cell);
    }
  }
  $("#cal_prev, #cal_next").on("click", function () {
    var step = this.id === "cal_prev" ? -1 : 1;
    setDay($("#cal_range").val() === "month" ? new Date(day.getFullYear(), day.getMonth() + step, 1) : addDays(day, 7 * step));
  });
  $("#cal_range").on("change", drawCalendar);


  /* ==========================================================
     6. HOVER CARD
     ========================================================== */

  var ON_CARD = ".gantt_bar, .b_card, .cal_event";
  function openCard(a, anchor) {
    var $c = $("#dc_card").empty();
    $c.append($("<div class='c_head'></div>").append($("<b></b>").text(a.appointment_number),
      $("<a aria-label='Open' title='Open'><i class='bi bi-box-arrow-up-right'></i></a>").attr("href", DETAIL_PAGE + a.appointment_id)));
    $c.append($("<p></p>").text(a.summary));
    $c.append($("<div class='c_tags'></div>").append($("<span></span>").addClass(statusClass(a.status)).text(a.status), $("<span class='bill'>Not yet Invoiced</span>")));
    $.each([["bi-clock", "Scheduled Time", [a.schedule_type, fullTime(a.scheduled_start), fullTime(a.scheduled_end)]], ["bi-person-circle", "Contact", [a.contact_name]],
      ["bi-building", "Company", []], ["bi-person", "Service Resource", [a.assigned_to ? resourceName(a.assigned_to) : "Unassigned"]]], function (i, row) {
      var $r = $("<div class='c_row'></div>").append($("<i class='bi'></i>").addClass(row[0]), $("<div></div>").append($("<label></label>").text(row[1])));
      $.each(row[2], function (j, v) { $r.find("div").append($("<span></span>").text(v)); });
      $c.append($r);
    });
    $c.prop("hidden", false);
    var box = anchor.getBoundingClientRect(), w = $c.outerWidth();
    var left = box.left - w - 8 > 0 ? box.left - w - 8 : Math.min(box.right + 8, window.innerWidth - w - 8);
    $c.css({ left: left, top: Math.max(8, Math.min(box.top - 60, window.innerHeight - $c.outerHeight() - 8)) });
  }
  function hideCardSoon() { cardTimer = setTimeout(function () { $("#dc_card").prop("hidden", true); }, 200); }
  $(document).on("mouseenter", ON_CARD, function () {
    clearTimeout(cardTimer);
    if (!dragId) openCard(findAppointment($(this).data("id")), this);
  });
  $(document).on("mouseleave", ON_CARD + ", #dc_card", hideCardSoon);
  $("#dc_card").on("mouseenter", function () { clearTimeout(cardTimer); });
  $(document).on("dblclick", ON_CARD, function () { location.href = DETAIL_PAGE + $(this).data("id"); });


  /* ==========================================================
     7. DRAG AND DROP, CREATE AND RESCHEDULE
     ========================================================== */

  $(document).on("dragstart", ".t_main, .gantt_bar", function (e) {
    var original = e.originalEvent;
    dragKind = $(this).hasClass("gantt_bar") ? "ap" : kind;
    dragId = $(this).data("id");
    dragOffset = 0;
    if ($(this).hasClass("gantt_bar")) dragOffset = original.clientX - this.getBoundingClientRect().left;
    original.dataTransfer.setData("text/plain", String(dragId));
    original.dataTransfer.effectAllowed = "move";
    $("#dc_card").prop("hidden", true);
    setTimeout(function () { $("body").addClass("dragging"); }, 0);
  });
  $(document).on("dragend", function () {
    dragId = 0;
    $("body").removeClass("dragging");
    $(".g_drop").removeClass("over");
    $("#dc_ghost").prop("hidden", true);
  });

  // the start and end a drop at this place would give, snapped to 15 minutes
  function dropTimes($track, clientX) {
    var box = $track[0].getBoundingClientRect(), cell = $track.data("cell");
    var record = dragKind === "ap" ? findAppointment(dragId) : null;
    var length = record ? minutesLong(record) : 60;
    var x = clientX - box.left - dragOffset, start;
    if (range === "week") {
      var d = shownDays()[Math.max(0, Math.min(6, Math.floor((clientX - box.left) / cell)))];
      var old = record ? toDate(record.scheduled_start) : new Date(2000, 0, 1, 9, 0);
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), old.getHours(), old.getMinutes());
    } else {
      var minutes = Math.round((hourRange()[0] + x / cell * 30) / SNAP) * SNAP;
      start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, Math.max(0, Math.min(minutes, 1440 - SNAP)));
    }
    return { start: start, end: new Date(+start + length * 60000), left: x };
  }
  $("#gantt").on("dragover", ".g_drop", function (e) {
    if (!dragId) return;
    e.preventDefault();
    $(this).addClass("over");
    var t = dropTimes($(this), e.originalEvent.clientX), box = this.getBoundingClientRect();
    $("#dc_ghost").css({ left: e.originalEvent.clientX - dragOffset, top: box.top + 4, width: (t.end - t.start) / 1800000 * $(this).data("cell"), height: box.height - 8 })
      .text(clock(t.start) + " - " + clock(t.end)).prop("hidden", false);
  });
  $("#gantt").on("dragleave", ".g_drop", function () { $(this).removeClass("over"); });
  $("#gantt").on("drop", ".g_drop", function (e) {
    e.preventDefault();
    if (!dragId) return;
    var t = dropTimes($(this), e.originalEvent.clientX), resource = $(this).data("resource"), id = dragId;
    $("#dc_ghost").prop("hidden", true);
    if (dragKind === "wo") { openCreate(id, resource, t); return; }
    var a = findAppointment(id);
    if (["Scheduled", "Dispatched"].indexOf(a.status) < 0) { showToast("A " + a.status.toLowerCase() + " appointment cannot be rescheduled", true); return; }
    openMove(a, resource, t);
  });

  function clearErrors($box) { $box.find(".err").prop("hidden", true).text(""); }
  function showErrors($box, errors) {
    clearErrors($box);
    $.each(errors || {}, function (k, v) { $box.find(".err[data-err='" + k + "']").text(v).prop("hidden", false); });
  }
  function fillResources($select, value) {
    $select.empty().append("<option value=''>Select</option>");
    $.each(resources, function (i, r) { $select.append($("<option></option>").val(r.id).text(r.full_name)); });
    $select.val(value || "");
  }
  function hm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function setSchedule(p, t, type) {
    $("input[name='" + p + "_type'][value='" + type + "']").prop("checked", true);
    $("#" + p + "_start_date").val(dayKey(t.start));
    $("#" + p + "_start_time").val(hm(t.start));
    $("#" + p + "_end_date").val(dayKey(t.end));
    $("#" + p + "_end_time").val(hm(t.end));
    $("." + p + "_time").prop("hidden", type === "All Day");
  }
  function scheduleData(p) {
    var type = $("input[name='" + p + "_type']:checked").val();
    var stamp = function (end) {
      var d = $("#" + p + end + "_date").val(), t = $("#" + p + end + "_time").val();
      return d && t ? d + " " + t : "";
    };
    var length = stamp("_start") && stamp("_end") ? (toDate(stamp("_end")) - toDate(stamp("_start"))) / 60000 : 60;
    return { schedule_type: type, scheduled_start: stamp("_start"), scheduled_end: stamp("_end"), appointment_date: $("#" + p + "_start_date").val(),
      duration_hr: Math.floor(Math.max(length, 15) / 60), duration_min: Math.max(length, 15) % 60, assigned_to: $("#" + p + "_res").val() };
  }
  $.each(["a", "r"], function (i, p) {
    $("input[name='" + p + "_type']").on("change", function () { $("." + p + "_time").prop("hidden", this.value === "All Day"); });
  });

  // ---- create a service appointment from a dropped work order ----
  var createWo = 0;
  function openCreate(id, resource, t) {
    var w = workOrders.filter(function (x) { return x.work_order_id === id; })[0];
    if (w.status !== "New") { showToast("Only new work orders can be scheduled", true); return; }
    callApi(SA_API, { action: "work_order", id: id }, "GET").then(function (res) {
      createWo = id;
      clearErrors($("#create_drawer"));
      $("#a_wo").val(w.work_order_number + "-" + w.summary);
      $("#a_card").empty().append("<b>Work Order Details</b>", $("<p></p>").text(w.work_order_number + "  " + w.summary), $("<small></small>").text(w.status + " . " + w.type + " . " + user.full_name));
      var $s = $("#a_services").empty();
      $.each(res.services, function (i, l) {
        var tasks = l.tasks.map(function (x) { return x.name + " (STL-" + x.task_id + ")"; }).join(", ");
        $s.append($("<label class='svc'></label>").append($("<input type='checkbox' checked>").val(l.line_id),
          $("<span></span>").text(l.name + " (SVC-" + l.line_id + ")"), $("<small></small>").text("New, Quantity: " + Number(l.quantity) + (tasks ? " . " + tasks : ""))));
      });
      $("#a_summary").val(w.summary);
      $("#a_kind").val(w.type);
      var $asset = $("#a_asset").empty().append("<option value=''>Select</option>");
      $.each(res.assets, function (i, a) { $asset.append($("<option></option>").val(a.asset_id).text(a.name)); });
      $asset.val(res.work_order.asset_id || "");
      $("#a_pref").text([w.preferred_date_1 ? "Preferred Date 1: " + dayText(w.preferred_date_1) : "", w.preferred_date_2 ? "Preferred Date 2: " + dayText(w.preferred_date_2) : "",
        w.preference_note ? "Preference Note: " + w.preference_note : ""].filter(Boolean).join("\n"));
      setSchedule("a", t, "Time-bound");
      $("#a_due").val(ymd(w.due_date));
      fillResources($("#a_res"), resource);
      $("#create_drawer").prop("hidden", false);
    });
  }
  function createData(dispatch) {
    return $.extend(scheduleData("a"), { work_order_id: createWo, line_ids: $("#a_services input:checked").map(function () { return this.value; }).get(),
      summary: $("#a_summary").val(), type: $("#a_kind").val(), asset_id: $("#a_asset").val(), due_date: $("#a_due").val(), dispatch: dispatch });
  }
  var confirmAction = null;
  function submitCreate(dispatch) {
    var data = createData(dispatch), $d = $("#create_drawer");
    callApi(SA_API, $.extend({ action: "save", check: true }, data), "POST").then(function () {
      clearErrors($d);
      var when = data.schedule_type === "All Day" ? "on " + dayText(data.appointment_date) + " (All Day)" : "from " + fullTime(data.scheduled_start) + " to " + fullTime(data.scheduled_end);
      $("#confirm_text").text("The Service Appointment is scheduled " + when + "." + (data.assigned_to ? "\n\nIt is assigned to " + resourceName(+data.assigned_to) : ""));
      confirmAction = function () {
        callApi(SA_API, $.extend({ action: "save" }, data), "POST").then(function (res) {
          $d.prop("hidden", true);
          showToast(res.message);
          refreshAll();
        });
      };
      $("#confirm_modal").prop("hidden", false);
    }, function (res) { if (res) showErrors($d, res.errors); });
  }
  $("#a_schedule").on("click", function () { submitCreate(false); });
  $("#a_dispatch").on("click", function () { submitCreate(true); });
  $("#confirm_ok").on("click", function () { $("#confirm_modal").prop("hidden", true); confirmAction(); });
  $("#confirm_cancel").on("click", function () { $("#confirm_modal").prop("hidden", true); });
  $(".drawer_x").on("click", function () { $(this).closest(".drawer_wrap").prop("hidden", true); });

  // ---- reschedule a moved appointment ----
  var moving = null;
  function openMove(a, resource, t) {
    moving = a;
    clearErrors($("#move_drawer"));
    setSchedule("r", t, a.schedule_type);
    fillResources($("#r_res"), resource);
    fillDuration();
    var $asset = $("#r_asset").empty().append("<option value=''>Select</option>");
    callApi(SA_API, { action: "work_order", id: a.work_order_id }, "GET").then(function (res) {
      $.each(res.assets, function (i, x) { $asset.append($("<option></option>").val(x.asset_id).text(x.name)); });
      $asset.val(a.asset_id || "");
    });
    $("#move_drawer").prop("hidden", false);
  }

  // Appointment Date and Scheduled Duration stay in step with the start and end
  function fillDuration() {
    var d = scheduleData("r");
    $("#r_date").val(d.appointment_date);
    $("#r_hr").val(d.duration_hr);
    $("#r_min").val(d.duration_min);
  }
  $("#r_start_date, #r_start_time, #r_end_date, #r_end_time").on("change", fillDuration);
  $("#r_date, #r_hr, #r_min").on("change", function () {
    if (this.id === "r_date") $("#r_start_date").val(this.value);
    if (!$("#r_start_date").val() || !$("#r_start_time").val()) return;
    var start = toDate($("#r_start_date").val() + " " + $("#r_start_time").val());
    var length = (+$("#r_hr").val() || 0) * 60 + (+$("#r_min").val() || 0);
    var end = new Date(+start + length * 60000);
    $("#r_end_date").val(dayKey(end));
    $("#r_end_time").val(hm(end));
  });
  $("#r_save").on("click", function () {
    var data = $.extend(scheduleData("r"), { action: "reschedule", appointment_id: moving.appointment_id, asset_id: $("#r_asset").val() });
    callApi(SA_API, data, "POST").then(function (res) {
      $("#move_drawer").prop("hidden", true);
      showToast(res.message);
      refreshAll();
    }, function (res) { if (res) showErrors($("#move_drawer"), res.errors); });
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
    resources = res.rows.map(function (r) { return { id: +r.id, full_name: r.full_name, territories: r.territories || [], skills: r.skills || [], crews: r.crews || [], time_off: r.time_off || [] }; });
    return loadData();
  }).then(function () {
    drawList();
    drawMode();
    applyLive();
  });

});
