// Work Order Management > Service Appointments
// Everything on this page is plain jQuery. The markup lives in service_appointments.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Appointment list (views, filter, sort, paging, columns, delete)
//   5. Form parts (date and time boxes, errors, service and resource pickers)
//   6. Create Service Appointment
//   7. Create Work Order
//   8. Appointment detail page (status buttons, tabs, edit, reschedule)
//   9. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "service_appointments.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Settings/Organization/organization.html";

  var user = null;          // the signed-in person (from service_appointments.php?action=me)
  var appointments = [];    // every appointment of this account (from action=list)
  var openToast = null;     // timer that hides the toast
  var confirmAction = null; // what the confirm window does when OK is pressed

  var COLUMNS = [
    { key: "number", label: "Service Appointment Name", width: 150 },
    { key: "summary", label: "Summary", width: 150 },
    { key: "status", label: "Status", width: 150 },
    { key: "billing", label: "Billing Status", width: 150 },
    { key: "actual_start", label: "Actual Start Date Time", width: 190 },
    { key: "actual_end", label: "Actual End Date Time", width: 190 },
    { key: "asset", label: "Asset", width: 150 },
    { key: "contact", label: "Contact", width: 170 },
    { key: "company", label: "Company", width: 150 },
    { key: "created", label: "Created Time", width: 190 }
  ];
  var VIEWS = [];           // filled in section 4

  // list page state
  var view = null;
  var filters = {};         // {number: "AP-1", status: "Completed"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked
  var hiddenColumns = [];   // Manage Column
  var wrapText = false;
  var rowId = 0;            // the row whose menu is open

  // detail page state
  var currentId = 0;
  var d = null;             // everything about the open appointment (action=get)
  var tab = "timeline";
  var editAfterLoad = false; // the pencil of a list row opens the edit form
  var resources = [];       // the service resources


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to service_appointments.php ----
  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false.
  function callApi(action, data, method, files) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      $.each(files || [], function (i, f) { body.append(f[0], f[1]); });
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json",
        headers: { "X-Requested-With": "XMLHttpRequest" }
      });
    } else {
      request = $.ajax({
        url: API, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false
      });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        // field errors are shown next to the fields, everything else as a toast
        if (!res.errors) showToast(res.message || "Something went wrong", true);
        return $.Deferred().reject(res);
      }
      return res;
    }, function () {
      showToast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  // ---- toast ----
  function showToast(message, isError) {
    $("#toast_text").text(message);
    $("#toast").toggleClass("error", !!isError).prop("hidden", false);
    $("#toast_icon").attr("class", "ok bi " + (isError ? "bi-exclamation-circle-fill" : "bi-check-circle-fill"));
    clearTimeout(openToast);
    openToast = setTimeout(function () { $("#toast").prop("hidden", true); }, 4000);
  }
  $("#toast_close").on("click", function () { $("#toast").prop("hidden", true); });

  // ---- pop-up menus ----
  function closePopups() {
    $(".pop").prop("hidden", true);
  }
  function openPopup($pop, $anchor, alignRight) {
    closePopups();
    $pop.prop("hidden", false);
    var box = $anchor[0].getBoundingClientRect();
    var left = alignRight ? box.right - $pop.outerWidth() : box.left;
    $pop.css({ left: Math.max(6, left), top: box.bottom + 4 });
  }
  // a click anywhere else closes the pop-ups
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
  });

  // ---- the confirm window ----
  function askConfirm(title, text, okLabel, onOk) {
    $("#confirm_title").text(title);
    $("#confirm_text").text(text);
    $("#confirm_ok").text(okLabel).attr("class", "btn " + (/Delete|Cancel/.test(okLabel) ? "red" : "green"));
    confirmAction = onOk;
    $("#confirm_modal").prop("hidden", false);
  }
  $("#confirm_cancel").on("click", function () { $("#confirm_modal").prop("hidden", true); });
  $("#confirm_ok").on("click", function () {
    $("#confirm_modal").prop("hidden", true);
    if (confirmAction) confirmAction();
  });

  // ---- dates: "2026-12-18 08:35:00" -> "Dec 18, 2026 08:35 AM" ----
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function toDate(text) {
    var p = String(text).split(/[- :T]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
  }
  function formatDate(text) {
    if (!text) return "";
    var d = toDate(text);
    var hours = d.getHours();
    var day = ("0" + d.getDate()).slice(-2);
    var hour12 = ("0" + (hours % 12 || 12)).slice(-2);
    var minutes = ("0" + d.getMinutes()).slice(-2);
    return MONTHS[d.getMonth()] + " " + day + ", " + d.getFullYear() + " " + hour12 + ":" + minutes + (hours < 12 ? " AM" : " PM");
  }
  // "2026-12-18 08:35:00" -> "2026-12-18T08:35" (the value of a datetime-local box)
  function forInput(text) { return text ? String(text).replace(" ", "T").slice(0, 16) : ""; }
  function orDash(value) { return value ? value : "--"; }
  function durationText(start, end) {
    if (!start || !end) return "--";
    var minutes = Math.round((toDate(end) - toDate(start)) / 60000);
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return (h ? h + " hr " : "") + (m ? m + " min" : (h ? "" : "0 min"));
  }
  function addressLine(a) {
    var stateZip = [a.state, a.zip_code].filter(Boolean).join(" ");
    return [a.street_1, a.street_2, a.city, stateZip, a.country].filter(Boolean).join(", ");
  }
  function badge(status) {
    return $("<span class='sa_badge'></span>").addClass("st_" + status.replace(/\s/g, "_")).text(status);
  }

  // every ".user_letter" on the page shows the signed-in person
  function showUserEverywhere() {
    if (!user) return;
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }


  /* ==========================================================
     3. PAGE FRAME: sidebar, top bar, panels
     ========================================================== */

  // ---- sidebar ----
  var narrowScreen = window.matchMedia("(max-width: 900px)");
  function applySidebarSize() {
    var small = narrowScreen.matches || localStorage.getItem("fsm_side_small") === "1";
    $("body").toggleClass("side_small", small);
  }
  applySidebarSize();
  narrowScreen.addEventListener("change", applySidebarSize);

  $("#side_toggle").on("click", function () {
    $("body").toggleClass("side_small");
    if (!narrowScreen.matches) {
      localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
    }
  });

  // clicking a module with sub items opens / closes its list
  $(".side_menu").on("click", ".side_group", function () {
    var $group = $(this);
    if (!$group.next(".side_sub").children().length) return;   // no sub items
    var wasOpen = $group.hasClass("open");
    $(".side_group").removeClass("open");
    $group.toggleClass("open", !wasOpen);
    if ($("body").hasClass("side_small")) {
      $("body").removeClass("side_small");
      $group.addClass("open");
    }
  });

  // ---- top bar buttons ----
  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });

  $("#btn_settings").on("click", function () {
    sessionStorage.setItem("fsm_setup_back", location.href);
    location.href = SETTINGS_PAGE;
  });
  $("#btn_bell").on("click", function () { $("#notify_panel").prop("hidden", false); });
  $("#btn_user").on("click", function () { $("#profile_panel").prop("hidden", false); });

  // panels close from their X or by clicking the dark area
  $(".panel_wrap").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $(".panel_wrap .x").on("click", function () { $(this).closest(".panel_wrap").prop("hidden", true); });
  $(".p_chips").on("click", "button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  $("#btn_signout").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });
  $(".help_link").on("click", function () { window.open("https://www.zoho.com/fsm/help/", "_blank", "noopener"); });

  // ---- Escape key: closes the top-most thing that is open ----
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#appointment_drawer:visible").length) { $("#appointment_drawer").prop("hidden", true); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. APPOINTMENT LIST
     ========================================================== */

  function loadAppointments() {
    return callApi("list", {}, "GET").then(function (res) { appointments = res.rows; });
  }

  function isMine(a) { return Number(a.assigned_to) === Number(user.id); }
  function isOpen(a) { return ["Scheduled", "Dispatched", "In Progress"].indexOf(a.status) > -1; }
  function byStatus(status) { return function (a) { return a.status === status; }; }
  function isOverdue(a) { return isOpen(a) && !!a.due_date && ymdOf(toDate(a.due_date)) < ymdOf(new Date()); }
  function isOverlapping(a) {
    return isOpen(a) && !!a.assigned_to && appointments.some(function (b) {
      return b !== a && isOpen(b) && b.assigned_to === a.assigned_to &&
        b.scheduled_start < a.scheduled_end && b.scheduled_end > a.scheduled_start;
    });
  }
  function never() { return false; }   // billing and recurring work do not exist yet

  // the views of the dropdown, in Zoho's order: [name, which appointments it shows]
  var KINDS = [
    ["All Day", function (a) { return a.schedule_type === "All Day"; }],
    ["Cancelled", byStatus("Cancelled")], ["Completed", byStatus("Completed")], ["Dispatched", byStatus("Dispatched")],
    ["In Progress", byStatus("In Progress")], ["Invoiced", never], ["New", byStatus("New")], ["Overdue", isOverdue],
    ["Overlapping", isOverlapping], ["Paid", never], ["Partially Invoiced", never], ["Partially Paid", never],
    ["Scheduled", byStatus("Scheduled")], ["System Generated", never], ["Terminated", byStatus("Terminated")],
    ["Time bound", function (a) { return a.schedule_type === "Time-bound"; }]
  ];
  VIEWS = [{ name: "All Service Appointments", test: function () { return true; } }];
  $.each(KINDS, function (i, k) {
    VIEWS.push({ name: k[0] + " Service Appointments", test: k[1] });
    if (k[0] !== "System Generated") {
      VIEWS.push({ name: "My " + k[0] + " Service Appointments", test: function (a) { return isMine(a) && k[1](a); } });
    }
  });
  VIEWS.push({ name: "My Service Appointments", test: isMine });
  VIEWS.sort(function (a, b) { return a.name === "All Service Appointments" ? -1 : b.name === "All Service Appointments" ? 1 : a.name.localeCompare(b.name); });
  view = VIEWS[0];

  // what one column shows for one appointment
  function cellText(a, key) {
    if (key === "number") return a.appointment_number;
    if (key === "summary") return a.summary;
    if (key === "status") return a.status;
    if (key === "billing") return "Not yet Invoiced";
    if (key === "actual_start") return formatDate(a.actual_start);
    if (key === "actual_end") return formatDate(a.actual_end);
    if (key === "asset") return a.asset_name || "";
    if (key === "contact") return a.contact_name;
    if (key === "company") return "";
    if (key === "created") return formatDate(a.created_at);
    return "";
  }

  function inTimeRange(a) {
    var range = $("#f_range").val();
    if (!range) return true;
    var day = a.scheduled_start ? ymdOf(toDate(a.scheduled_start)) : "";
    var from = $("#f_from").data("value") || "", to = $("#f_to").data("value") || "";
    var now = new Date();
    function shifted(n) { return ymdOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)); }
    if (range === "On") return !from || day === from;
    if (range === "between") return (!from || day >= from) && (!to || day <= to);
    if (range === "Today") return day === shifted(0);
    if (range === "Yesterday") return day === shifted(-1);
    if (range === "Tomorrow") return day === shifted(1);
    return day >= shifted(-now.getDay()) && day <= shifted(6 - now.getDay());   // This Week
  }

  // the appointments after the view, the filter boxes and the sorting
  function visibleRows() {
    var rows = appointments.filter(function (a) {
      if (!view.test(a) || !inTimeRange(a)) return false;
      var match = true;
      $.each(filters, function (key, value) {
        if (!value) return;
        if (key === "status" && a.status !== value) match = false;
        else if (key === "schedule" && a.schedule_type !== value) match = false;
        else if (key === "status" || key === "schedule") return;
        else {
          var text = key === "email" ? a.contact_email : cellText(a, key);
          if (String(text || "").toLowerCase().indexOf(value.toLowerCase()) < 0) match = false;
        }
      });
      return match;
    });
    if (sortKey) {
      var raw = { created: "created_at", actual_start: "actual_start", actual_end: "actual_end" }[sortKey];
      rows.sort(function (x, y) {
        var a = raw ? x[raw] || "" : cellText(x, sortKey), b = raw ? y[raw] || "" : cellText(y, sortKey);
        return String(a).localeCompare(String(b), undefined, { numeric: true }) * sortDir;
      });
    }
    return rows;
  }

  function shownColumns() {
    return COLUMNS.filter(function (c) { return hiddenColumns.indexOf(c.key) < 0; });
  }

  function drawList() {
    $("#view_label").text(view.name);
    var rows = visibleRows();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    pageNo = Math.min(pageNo, pages);
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);
    var columns = shownColumns();

    var width = 31 + 70;
    var $cols = $("#col_group").empty().append("<col style='width:31px'>");
    var $head = $("#head_row").empty();
    var allTicked = pageRows.length > 0 && pageRows.every(function (a) { return selected[a.appointment_id]; });
    $head.append($("<th class='chk'></th>").append($("<input type='checkbox' id='check_all' aria-label='Select all'>").prop("checked", allTicked)));
    $.each(columns, function (i, c) {
      width += c.width;
      $cols.append($("<col>").css("width", c.width));
      var $in = $("<span class='th_in'></span>").append($("<span class='th_label'></span>").text(c.label).attr("title", c.label));
      if (c.key === "number") $in.append("<i class='bi bi-pin-angle-fill sa_pin'></i>");
      if (sortKey === c.key) $in.append($("<i class='bi'></i>").addClass(sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down"));
      $head.append($("<th></th>").toggleClass("pinned first", c.key === "number").attr("data-key", c.key).append($in));
    });
    $cols.append("<col style='width:70px'>");
    $head.append("<th class='sa_tools'><button type='button' id='btn_cols' aria-label='Column options'><i class='bi bi-sliders'></i></button></th>");
    $("#appointment_table").css("width", width).toggleClass("wrap", wrapText);

    var $body = $("#appointment_rows").empty();
    $.each(pageRows, function (i, a) {
      var on = !!selected[a.appointment_id];
      var $tr = $("<tr></tr>").attr("data-id", a.appointment_id).toggleClass("selected", on);
      $tr.append($("<td class='chk'></td>").append($("<input type='checkbox' class='row_check'>").prop("checked", on)));
      $.each(columns, function (j, c) {
        var $td = $("<td></td>").toggleClass("pinned first", c.key === "number");
        if (c.key === "status") $td.append(badge(a.status));
        else if (c.key === "billing") $td.append("<span class='sa_badge billing'>Not yet Invoiced</span>");
        else $td.text(cellText(a, c.key)).attr("title", cellText(a, c.key));
        $tr.append($td);
      });
      $tr.append("<td class='sa_tools'><span><button type='button' class='row_edit' aria-label='Edit'><i class='bi bi-pencil'></i></button>" +
        "<button type='button' class='row_more' aria-label='More'><i class='bi bi-three-dots-vertical'></i></button></span></td>");
      $body.append($tr);
    });
    $("#appointment_table .pinned").css("left", 31);

    $("#no_rows").prop("hidden", rows.length > 0);
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#total_count").text(showTotal ? rows.length : "###");
    updateSelectionBar();
  }

  function selectedIds() { return Object.keys(selected).filter(function (id) { return selected[id]; }); }

  function updateSelectionBar() {
    var n = selectedIds().length;
    $("#top_selected").prop("hidden", n === 0);
    $("#top_normal").prop("hidden", n > 0);
    $("#sel_count").text(n + (n === 1 ? " Record Selected" : " Records Selected"));
  }

  $("#appointment_table").on("change", ".row_check", function () {
    selected[$(this).closest("tr").data("id")] = this.checked;
    drawList();
  });
  $("#appointment_table").on("change", "#check_all", function () {
    var on = this.checked;
    $("#appointment_rows tr").each(function () { selected[$(this).data("id")] = on; });
    drawList();
  });
  $("#appointment_table").on("click", "th[data-key]", function () {
    var key = $(this).data("key");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });
  $("#appointment_table").on("click", "tbody tr", function (e) {
    if ($(e.target).closest(".chk, .sa_tools").length) return;
    location.hash = "#/view/" + $(this).data("id");
  });
  $("#appointment_table").on("click", ".row_edit", function () {
    editAfterLoad = true;
    location.hash = "#/view/" + $(this).closest("tr").data("id");
  });
  $("#appointment_table").on("click", ".row_more", function () {
    rowId = $(this).closest("tr").data("id");
    openPopup($("#pop_row"), $(this), true);
  });
  $("#row_delete").on("click", function () { closePopups(); askDelete([rowId]); });
  $("#appointment_table").on("click", "#btn_cols", function () { columnMenu(); openPopup($("#pop_cols"), $(this), true); });

  // ---- Manage Column / Wrap Text ----
  function columnMenu() {
    $("#pop_cols").html("<div class='pop_item' id='col_manage'>Manage Column</div><div class='pop_item off'>Reset Column Size</div>" +
      "<div class='pop_item' id='col_wrap'>" + (wrapText ? "Clip Text" : "Wrap Text") + "</div>");
  }
  $("#pop_cols").on("click", "#col_wrap", function () { wrapText = !wrapText; closePopups(); drawList(); });
  $("#pop_cols").on("click", "#col_manage", function (e) {
    e.stopPropagation();
    var $pop = $("#pop_cols").empty();
    $.each(COLUMNS.slice(1), function (i, c) {
      $pop.append($("<label class='pop_item'></label>")
        .append($("<input type='checkbox'>").val(c.key).prop("checked", hiddenColumns.indexOf(c.key) < 0))
        .append($("<span></span>").text(c.label)));
    });
  });
  $("#pop_cols").on("change", "input", function () {
    var key = this.value;
    hiddenColumns = hiddenColumns.filter(function (k) { return k !== key; });
    if (!this.checked) hiddenColumns.push(key);
    drawList();
  });

  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = Number(this.value); pageNo = 1; drawList(); });
  $("#total_count").on("click", function () { showTotal = !showTotal; drawList(); });

  // ---- views ----
  function drawViews() {
    var search = $("#view_search").val().toLowerCase();
    var $items = $("#view_items").empty().append("<div class='pop_title'>DEFAULT VIEWS</div>");
    $.each(VIEWS, function (i, v) {
      if (v.name.toLowerCase().indexOf(search) < 0) return;
      $items.append($("<div class='pop_item'></div>").text(v.name).attr("data-index", i).toggleClass("on", v === view));
    });
  }
  $("#btn_view").on("click", function () {
    $("#view_search").val("");
    drawViews();
    openPopup($("#pop_view"), $(this));
    $("#view_search").trigger("focus");
  });
  $("#view_search").on("input", drawViews);
  $("#view_items").on("click", ".pop_item", function () {
    view = VIEWS[$(this).data("index")];
    pageNo = 1;
    selected = {};
    closePopups();
    drawList();
  });

  // ---- filter panel ----
  function toggleFilter() {
    $("#filter").toggleClass("closed");
    $("#btn_filter_toggle").attr("aria-label", $("#filter").hasClass("closed") ? "Open filter" : "Close filter");
  }
  $("#btn_filter_toggle").on("click", toggleFilter);
  if (narrowScreen.matches) toggleFilter();
  $("#filter").on("input change", "[data-filter]", function () {
    filters[$(this).data("filter")] = $(this).val().trim();
    pageNo = 1;
    drawList();
  });
  $("#f_range").on("change", function () {
    var range = this.value;
    $("#f_from").prop("hidden", range !== "On" && range !== "between");
    $("#f_to").prop("hidden", range !== "between");
    pageNo = 1;
    drawList();
  });
  $("#f_from, #f_to").on("sa:picked", function () { pageNo = 1; drawList(); });
  $("#btn_filter_clear").on("click", function () {
    filters = {};
    $("#filter .inp").val("").removeData("value");
    $("#f_from, #f_to").prop("hidden", true);
    drawList();
  });

  // ---- delete ----
  function askDelete(ids) {
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function (res) {
        selected = {};
        showToast(res.message);
        loadAppointments().then(function () {
          if (location.hash.indexOf("#/view/") === 0) location.hash = "#/";
          else showListPage();
        });
      });
    });
  }
  $("#btn_bulk_delete").on("click", function () { askDelete(selectedIds()); });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });


  /* ==========================================================
     5. FORM PARTS: date boxes, time boxes, field errors, service picker, resource picker, files
     ========================================================== */

  function pad(n) { return ("0" + n).slice(-2); }
  function ymdOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function formatDay(ymd) {
    if (!ymd) return "";
    var d = new Date(ymd + "T00:00:00");
    return MONTHS[d.getMonth()] + " " + pad(d.getDate()) + ", " + d.getFullYear();
  }
  // "10:00 AM" <-> "10:00"
  function parseTime(text) {
    var m = /^\s*(\d{1,2})[:.](\d{2})\s*([ap])\.?m?\.?\s*$/i.exec(text || "");
    if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] > 59) return "";
    return pad((+m[1] % 12) + (m[3].toLowerCase() === "p" ? 12 : 0)) + ":" + m[2];
  }
  function formatTime(hm) {
    var p = hm.split(":");
    return pad(p[0] % 12 || 12) + ":" + p[1] + (p[0] < 12 ? " AM" : " PM");
  }

  function setDate(box, ymd) {
    var $box = $("#" + box);
    $box.data("value", ymd).val(formatDay(ymd));
    $box.trigger("sa:picked");
  }

  // ---- calendar ----
  var cal = { field: "", year: 0, month: 0 };
  var MONTH_SHORT = MONTHS.map(function (m) { return m.toLowerCase(); });
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function parseTypedDate(text) {
    var m = /^\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\s*$/.exec(text);
    if (!m) return "";
    var month = MONTH_SHORT.indexOf(m[1].slice(0, 3).toLowerCase());
    var day = parseInt(m[2], 10), year = parseInt(m[3], 10);
    if (month < 0) return "";
    var d = new Date(year, month, day);
    if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return "";
    return ymdOf(d);
  }
  // an end date cannot be before its start date
  function earliestDay(field) {
    var m = /^(\w)_end_date$/.exec(field);
    return m ? $("#" + m[1] + "_start_date").data("value") || "" : "";
  }
  function drawCalendar() {
    var first = new Date(cal.year, cal.month, 1);
    var start = new Date(cal.year, cal.month, 1 - first.getDay());
    var picked = $("#" + cal.field).data("value") || "";
    var today = ymdOf(new Date()), min = earliestDay(cal.field);
    $("#cal_month").text(MONTHS_LONG[cal.month]);
    $("#cal_year").text(cal.year);
    var $grid = $("#cal_grid").empty();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var ymd = ymdOf(d);
      $("<button type='button'></button>").text(d.getDate()).data("ymd", ymd)
        .prop("disabled", !!min && ymd < min)
        .toggleClass("out", d.getMonth() !== cal.month)
        .toggleClass("weekend", d.getDay() === 0 || d.getDay() === 6)
        .toggleClass("today", ymd === today)
        .toggleClass("on", ymd === picked)
        .appendTo($grid);
    }
  }
  function openCalendar(box) {
    cal.field = box.id;
    var value = $(box).data("value");
    var base = value ? new Date(value + "T00:00:00") : new Date();
    cal.year = base.getFullYear();
    cal.month = base.getMonth();
    drawCalendar();
    var rect = box.getBoundingClientRect();
    var $cal = $("#calendar").prop("hidden", false);
    var top = rect.bottom + 4;
    if (top + $cal.outerHeight() > window.innerHeight - 8) top = rect.top - $cal.outerHeight() - 4;
    $cal.css({ left: Math.min(rect.left, window.innerWidth - $cal.outerWidth() - 8), top: Math.max(8, top) });
  }
  function closeCalendar() { $("#calendar").prop("hidden", true); }
  $(document).on("click focus", ".sa_date", function () { if ($("#calendar").prop("hidden") || cal.field !== this.id) openCalendar(this); });
  $(document).on("input", ".sa_date", function () {
    var ymd = parseTypedDate(this.value);
    $(this).data("value", ymd);
    cal.field = this.id;
    if (ymd) { cal.year = +ymd.slice(0, 4); cal.month = +ymd.slice(5, 7) - 1; }
    if ($("#calendar").prop("hidden")) openCalendar(this); else drawCalendar();
  });
  $(document).on("change", ".sa_date", function () {
    var ymd = $(this).data("value");
    if (ymd) $(this).val(formatDay(ymd));
    $(this).trigger("sa:picked");
  });
  $(document).on("keydown", ".sa_date", function (e) { if (e.key === "Tab" || e.key === "Enter") closeCalendar(); });
  $(document).on("mousedown", function (e) { if (!$(e.target).closest("#calendar, .sa_date").length) closeCalendar(); });
  $(".drawer_body").on("scroll", function () { closeCalendar(); closePopups(); });
  $("#cal_prev, #cal_next").on("click", function () {
    cal.month += this.id === "cal_next" ? 1 : -1;
    if (cal.month < 0) { cal.month = 11; cal.year--; }
    if (cal.month > 11) { cal.month = 0; cal.year++; }
    drawCalendar();
  });
  $("#cal_prev_year, #cal_next_year").on("click", function () { cal.year += this.id === "cal_next_year" ? 1 : -1; drawCalendar(); });
  $("#cal_grid").on("click", "button", function () { setDate(cal.field, $(this).data("ymd")); closeCalendar(); });
  $("#cal_today").on("click", function () { setDate(cal.field, ymdOf(new Date())); closeCalendar(); });
  $("#cal_clear").on("click", function () { setDate(cal.field, ""); closeCalendar(); });

  // ---- time boxes: a list of half hours, or type "10:15 AM" ----
  var timeBox = null;
  $(document).on("click focus", ".sa_time", function () {
    timeBox = this;
    var $pop = $("#pop_time").empty();
    for (var m = 0; m < 24 * 60; m += 30) $pop.append($("<div class='pop_item'></div>").text(formatTime(pad(Math.floor(m / 60)) + ":" + pad(m % 60))));
    openPopup($pop, $(this));
    $pop.css("width", $(this).outerWidth());
  });
  $("#pop_time").on("click", ".pop_item", function () {
    $(timeBox).val($(this).text()).trigger("change");
    closePopups();
  });
  $(document).on("input", ".sa_time", closePopups);
  $(document).on("keydown", ".sa_time", function (e) { if (e.key === "Tab" || e.key === "Enter") closePopups(); });
  $(document).on("change", ".sa_time", function () {
    var hm = parseTime(this.value);
    this.value = hm ? formatTime(hm) : "";
    $(this).trigger("sa:picked");
  });

  // ---- "2026-12-24 10:00" from a date box and a time box ----
  function readStamp(dateId, timeId) {
    var day = $("#" + dateId).data("value"), time = parseTime($("#" + timeId).val());
    return day && time ? day + " " + time : "";
  }
  function writeStamp(dateId, timeId, stamp) {
    var day = stamp ? String(stamp).slice(0, 10) : "";
    $("#" + dateId).data("value", day).val(formatDay(day));
    $("#" + timeId).val(stamp ? formatTime(String(stamp).slice(11, 16)) : "");
  }
  function stampOf(date) { return ymdOf(date) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes()); }

  // ---- errors under the fields ----
  function clearErrors($box) {
    $box.find(".err[data-err]").prop("hidden", true).text("");
    $box.find(".bad").removeClass("bad");
  }
  function showErrors($box, errors) {
    clearErrors($box);
    var first = null;
    $.each(errors || {}, function (key, message) {
      var $err = $box.find(".err[data-err='" + key + "']").filter(function () { return !$(this).closest("[class$='_timed'], [class$='_allday']").prop("hidden"); }).first();
      $err.text(message).prop("hidden", false);
      if (!first && $err.length) first = $err[0];
    });
    if (first) first.scrollIntoView({ block: "center" });
  }

  // the message under a field goes away as soon as the field is changed
  $(document).on("input change sa:picked", ".drawer_body .inp", function () {
    $(this).closest(".field").find(".err[data-err]").prop("hidden", true);
  });

  $(".modal_wrap").on("input", "input, textarea", function () {
    $(this).closest(".modal").find(".err[data-err]").prop("hidden", true);
  });

  // ---- Service: the lines of the work order, as removable cards ----
  var picked = { a: [], e: [] };      // chosen line ids of the create and edit forms
  var lineList = { a: [], e: [] };    // every line of the work order
  function drawServices(p) {
    var $box = $("#" + p + "_services").empty();
    $.each(lineList[p], function (i, l) {
      if (picked[p].indexOf(Number(l.line_id)) < 0) return;
      var $card = $("<div class='sa_svc'></div>");
      $card.append($("<b></b>").text(l.name + " (SVC-" + l.line_id + ")"));
      $card.append($("<button type='button' aria-label='Remove'>&times;</button>").attr("data-line", l.line_id));
      $card.append($("<small></small>").text("New, Quantity: " + Number(l.quantity)));
      $.each(l.tasks, function (j, t) { $card.append($("<span class='sa_task'></span>").text(t.name + " (STL-" + t.task_id + ")")); });
      $box.append($card);
    });
    var left = lineList[p].filter(function (l) { return picked[p].indexOf(Number(l.line_id)) < 0; });
    if (left.length) {
      var $add = $("<select class='sa_svc_add' aria-label='Add a service'><option value=''>Select Service</option></select>");
      $.each(left, function (i, l) { $add.append($("<option></option>").val(l.line_id).text(l.name + " (SVC-" + l.line_id + ")")); });
      $box.append($add);
    }
    if (!lineList[p].length) $box.append("<span class='sa_muted'>The work order has no services</span>");
  }
  $(".sa_services").on("click", ".sa_svc button", function () {
    var p = this.closest(".sa_services").id.charAt(0), id = Number($(this).data("line"));
    picked[p] = picked[p].filter(function (x) { return x !== id; });
    drawServices(p);
  });
  $(".sa_services").on("change", ".sa_svc_add", function () {
    var p = this.closest(".sa_services").id.charAt(0);
    picked[p].push(Number(this.value));
    drawServices(p);
  });
  function fillAssets($select, assets, value) {
    $select.empty().append("<option value=''>Select</option>");
    $.each(assets, function (i, a) { $select.append($("<option></option>").val(a.asset_id).text(a.name)); });
    $select.val(value || "");
  }

  // ---- schedule fields of the create ("a") and reschedule ("r") forms ----
  function scheduleKind(p) { return $("input[name='" + p + "_type']:checked").val(); }
  function showScheduleKind(p) {
    var allDay = scheduleKind(p) === "All Day";
    $("." + p + "_timed").prop("hidden", allDay);
    $("." + p + "_allday").prop("hidden", !allDay);
  }
  // the length the chosen services need, one hour when they say nothing
  function defaultMinutes(p) {
    var total = 0;
    if (p === "a") $.each(lineList.a, function (i, l) { if (picked.a.indexOf(Number(l.line_id)) > -1) total += Number(l.duration_min) * Number(l.quantity); });
    return total > 0 ? Math.round(total) : 60;
  }
  $.each(["a", "r"], function (i, p) {
    var length = 0;    // minutes between start and end, kept when the start moves
    $("input[name='" + p + "_type']").on("change", function () { showScheduleKind(p); closeResources(); });
    $("#" + p + "_start_date, #" + p + "_start_time").on("sa:picked", function () {
      var start = readStamp(p + "_start_date", p + "_start_time");
      if (!start) {
        // Zoho fills the end date as soon as the start date is chosen
        if (!$("#" + p + "_end_date").data("value")) setDate(p + "_end_date", $("#" + p + "_start_date").data("value") || "");
        return;
      }
      var end = new Date(toDate(start).getTime() + (length || defaultMinutes(p)) * 60000);
      writeStamp(p + "_end_date", p + "_end_time", stampOf(end));
    });
    $("#" + p + "_end_date, #" + p + "_end_time").on("sa:picked", function () {
      var start = readStamp(p + "_start_date", p + "_start_time"), end = readStamp(p + "_end_date", p + "_end_time");
      length = start && end && end > start ? (toDate(end) - toDate(start)) / 60000 : 0;
    });
    $("#" + p + "_day").closest(".drawer").on("sa:reset", function () { length = 0; });
  });
  function scheduleData(p) {
    return {
      schedule_type: scheduleKind(p),
      scheduled_start: readStamp(p + "_start_date", p + "_start_time"),
      scheduled_end: readStamp(p + "_end_date", p + "_end_time"),
      appointment_date: $("#" + p + "_day").data("value") || "",
      duration_hr: $("#" + p + "_hr").val(),
      duration_min: $("#" + p + "_min").val(),
      assigned_to: chosenResource[p] ? chosenResource[p].id : ""
    };
  }

  // ---- Service Resource picker ----
  var chosenResource = { a: null, r: null };
  function drawResource(p) {
    var $field = $(".sa_res[data-prefix='" + p + "']");
    $field.find(".sa_res_chip").prop("hidden", !chosenResource[p]).find("span").text(chosenResource[p] ? chosenResource[p].full_name : "");
  }
  function closeResources() { $(".sa_res_list").prop("hidden", true); }
  function drawResourceItems($field) {
    var p = $field.data("prefix"), search = $field.find(".sa_res_search").val().toLowerCase();
    var $items = $field.find(".sa_res_items").empty();
    var found = resources.filter(function (r) { return r.full_name.toLowerCase().indexOf(search) > -1; });
    $.each(found, function (i, r) {
      var on = !!chosenResource[p] && chosenResource[p].id === r.id;
      $items.append($("<label></label>").append($("<input type='radio'>").prop("checked", on).data("row", r)).append($("<span></span>").text(r.full_name)));
    });
    $items.append($("<div class='sa_res_count'></div>").text(found.length ? "Count : " + found.length : "No Matching Resources Available"));
  }
  $(".sa_res_box").on("click", function (e) {
    if ($(e.target).closest("button").length) return;
    var $field = $(this).closest(".sa_res"), p = $field.data("prefix"), $list = $field.find(".sa_res_list");
    if (!$list.prop("hidden")) { $list.prop("hidden", true); return; }
    var when;
    if (scheduleKind(p) === "All Day") {
      when = $("#" + p + "_day").data("value") ? formatDay($("#" + p + "_day").data("value")) + ", All Day" : "";
    } else {
      var start = readStamp(p + "_start_date", p + "_start_time"), end = readStamp(p + "_end_date", p + "_end_time");
      when = start && end && end > start ? formatDate(start) + " - " + formatDate(end) : "";
    }
    var $err = $field.find(".err");
    if (!when) { $err.text("Enter valid time duration").prop("hidden", false); return; }
    $err.prop("hidden", true);
    $field.find(".sa_res_when").text(when);
    $field.find(".sa_res_search").val("");
    drawResourceItems($field);
    $list.prop("hidden", false);
  });
  $(".sa_res_search").on("input", function () { drawResourceItems($(this).closest(".sa_res")); });
  $(".sa_res_items").on("change", "input", function () {
    var p = $(this).closest(".sa_res").data("prefix");
    chosenResource[p] = $(this).data("row");
    drawResource(p);
    closeResources();
  });
  $(".sa_res_chip button").on("click", function () {
    var p = $(this).closest(".sa_res").data("prefix");
    chosenResource[p] = null;
    drawResource(p);
    closeResources();
  });
  $(document).on("mousedown", function (e) { if (!$(e.target).closest(".sa_res").length) closeResources(); });

  // ---- drawers and windows ----
  function closeDrawer($wrap) { $wrap.prop("hidden", true); closeCalendar(); closePopups(); closeResources(); }
  $(".drawer_x").on("click", function () { closeDrawer($(this).closest(".drawer_wrap")); });


  /* ==========================================================
     6. CREATE SERVICE APPOINTMENT
     ========================================================== */

  var draft = { workOrder: null, notes: [], files: [] };
  var noteSave = null;       // what the Save button of the note window does
  var noteFiles = [];
  var fileTarget = null;     // what happens with files chosen in the hidden file box

  function openCreate() {
    closePopups();
    draft = { workOrder: null, notes: [], files: [] };
    var $drawer = $("#create_drawer");
    clearErrors($drawer);
    $drawer.find(".drawer").trigger("sa:reset");
    $("#wo_box").val("");
    $("#wo_drop, #create_form, #create_drawer .drawer_foot").prop("hidden", true);
    $drawer.find("#create_form .inp").filter("input, textarea, select").val("").removeData("value");
    $("#a_hr, #a_min").val(0);
    $("input[name='a_type'][value='Time-bound']").prop("checked", true);
    showScheduleKind("a");
    chosenResource.a = null;
    drawResource("a");
    drawDraftExtras();
    $drawer.prop("hidden", false);
  }
  $(".create_appointment, #quick_appointment").on("click", openCreate);

  // ---- Choose Work Order ----
  function loadWorkOrders() {
    callApi("work_orders", { search: $("#wo_search").val(), by: $("#wo_by").val() }, "GET").then(function (res) {
      var $list = $("#wo_list").empty();
      if (!res.rows.length) $list.append("<div class='ac_none'>No Results found</div>");
      $.each(res.rows, function (i, w) {
        var $item = $("<div class='sa_wo_item'></div>").attr("data-id", w.work_order_id);
        $item.append($("<div></div>").append($("<b></b>").text(w.work_order_number + "- ")).append(document.createTextNode(w.summary)));
        var $line = $("<div class='sa_wo_tags'></div>").append("<span><i class='sa_dot new'></i>New</span>");
        if (w.priority) $line.append($("<span></span>").text(w.priority));
        $line.append($("<span></span>").text(w.type)).append($("<span></span>").text(w.contact_name)).append("<span><i class='sa_dot billing'></i>Not yet Invoiced</span>");
        $list.append($item.append($line));
      });
    });
  }
  $("#wo_box, #wo_btn").on("click", function () {
    var $drop = $("#wo_drop");
    $drop.prop("hidden", !$drop.prop("hidden"));
    if (!$drop.prop("hidden")) { $("#wo_search").val(""); loadWorkOrders(); }
  });
  $("#wo_search").on("input", loadWorkOrders);
  $("#wo_by").on("change", loadWorkOrders);
  $(document).on("mousedown", function (e) { if (!$(e.target).closest(".sa_wo").length) $("#wo_drop").prop("hidden", true); });
  $("#wo_list").on("click", ".sa_wo_item", function () { $("#wo_drop").prop("hidden", true); pickWorkOrder($(this).data("id")); });

  function pickWorkOrder(id) {
    callApi("work_order", { id: id }, "GET").then(function (res) {
      var w = res.work_order;
      draft.workOrder = w;
      clearErrors($("#create_drawer"));
      $("#wo_box").val(w.work_order_number + "- " + w.summary);
      $("#wo_card").empty()
        .append($("<div></div>").append($("<b></b>").text(w.work_order_number + " ")).append(document.createTextNode(w.summary)))
        .append($("<div class='sa_wo_tags'></div>").append("<span><i class='sa_dot new'></i>New</span>").append($("<span></span>").text(w.type)).append($("<span></span>").text(user.full_name)));
      lineList.a = res.services;
      picked.a = res.services.map(function (l) { return Number(l.line_id); });
      drawServices("a");
      $("#a_summary").val(w.summary);
      $("#a_kind").val(w.type);
      fillAssets($("#a_asset"), res.assets, w.asset_id);
      setDate("a_due", w.due_date || "");
      $("#create_form, #create_drawer .drawer_foot").prop("hidden", false);
    });
  }

  // ---- notes and attachments waiting to be saved with the appointment ----
  function drawDraftExtras() {
    var $notes = $("#a_notes").empty(), $files = $("#a_files").empty();
    if (draft.notes.length) $notes.append("<div class='sec_title'>Notes</div>");
    $.each(draft.notes, function (i, n) {
      var $row = $("<div class='sa_extra'></div>").append($("<span></span>").text((n.title ? n.title + ": " : "") + n.body + (n.files.length ? " (" + n.files.length + " file)" : "")));
      $notes.append($row.append($("<button type='button' data-kind='notes' aria-label='Remove'>&times;</button>").attr("data-i", i)));
    });
    if (draft.files.length) $files.append("<div class='sec_title'>Attachments</div>");
    $.each(draft.files, function (i, f) {
      var $row = $("<div class='sa_extra'></div>").append($("<span></span>").text(f.name));
      $files.append($row.append($("<button type='button' data-kind='files' aria-label='Remove'>&times;</button>").attr("data-i", i)));
    });
  }
  $("#create_form").on("click", ".sa_extra button", function () {
    draft[$(this).data("kind")].splice($(this).data("i"), 1);
    drawDraftExtras();
  });
  $("#a_add_note").on("click", function () {
    openNote(function (title, body, files) {
      draft.notes.push({ title: title, body: body, files: files });
      $("#note_modal").prop("hidden", true);
      drawDraftExtras();
    });
  });
  $("#a_add_file").on("click", function () {
    pickFiles(function (files) { draft.files = draft.files.concat(files); drawDraftExtras(); });
  });

  function pickFiles(done) { fileTarget = done; $("#file_pick").val("").trigger("click"); }
  $("#file_pick").on("change", function () { if (this.files.length) fileTarget($.makeArray(this.files)); });

  // ---- the Add Note window ----
  function openNote(onSave) {
    noteSave = onSave;
    noteFiles = [];
    clearErrors($("#note_modal"));
    $("#n_title").val("").prop("hidden", true);
    $("#n_add_title").prop("hidden", false);
    $("#n_body").val("");
    $("#n_files").val("");
    $("#n_list").empty();
    $("#note_modal").prop("hidden", false);
    $("#n_body").trigger("focus");
  }
  function addNoteFiles(list) {
    noteFiles = noteFiles.concat($.makeArray(list));
    $("#n_list").empty();
    $.each(noteFiles, function (i, f) { $("#n_list").append($("<div class='sa_extra'></div>").append($("<span></span>").text(f.name))); });
  }
  $("#n_add_title").on("click", function () { $("#n_title").prop("hidden", false).trigger("focus"); $(this).prop("hidden", true); });
  $("#n_files").on("change", function () { addNoteFiles(this.files); this.value = ""; });
  $("#n_drop").on("dragover", function (e) { e.preventDefault(); })
    .on("drop", function (e) { e.preventDefault(); addNoteFiles(e.originalEvent.dataTransfer.files); });
  $("#n_cancel").on("click", function () { $("#note_modal").prop("hidden", true); });
  $("#n_save").on("click", function () {
    var title = $("#n_title").val().trim(), body = $("#n_body").val().trim();
    if (!title && !body && !noteFiles.length) { showErrors($("#note_modal"), { body: "Enter a note" }); return; }
    noteSave(title, body, noteFiles);
  });

  // ---- Schedule / Schedule And Dispatch ----
  function createData(dispatch) {
    return $.extend(scheduleData("a"), {
      work_order_id: draft.workOrder.work_order_id,
      line_ids: picked.a,
      summary: $("#a_summary").val(),
      type: $("#a_kind").val(),
      asset_id: $("#a_asset").val(),
      due_date: $("#a_due").data("value") || "",
      notes: draft.notes.map(function (n) { return { title: n.title, body: n.body }; }),
      dispatch: dispatch
    });
  }
  function createFiles() {
    var list = draft.files.map(function (f) { return ["files[]", f]; });
    $.each(draft.notes, function (i, n) { $.each(n.files, function (j, f) { list.push(["note_files_" + i + "[]", f]); }); });
    return list;
  }
  function scheduleSentence(data) {
    var when = data.schedule_type === "All Day"
      ? "on " + formatDay(data.appointment_date) + " (All Day)"
      : "from " + formatDate(data.scheduled_start) + " to " + formatDate(data.scheduled_end);
    return "The Service Appointment is scheduled " + when + "." +
      (chosenResource.a ? "\n\nIt is assigned to " + chosenResource.a.full_name : "");
  }
  function submitCreate(dispatch) {
    var data = createData(dispatch);
    var $drawer = $("#create_drawer");
    // first only check the fields, then ask to confirm, then save
    callApi("save", $.extend({ check: true }, data), "POST").then(function () {
      clearErrors($drawer);
      askConfirm("Confirmation", scheduleSentence(data), "Confirm", function () {
        callApi("save", data, "POST", createFiles()).then(function (res) {
          closeDrawer($drawer);
          showToast(res.message);
          loadAppointments().then(function () { location.hash = "#/view/" + res.id; });
        }, function (res) { if (res) showErrors($drawer, res.errors); });
      });
    }, function (res) { if (res) showErrors($drawer, res.errors); });
  }
  $("#a_schedule").on("click", function () { submitCreate(false); });
  $("#a_dispatch").on("click", function () { submitCreate(true); });


  /* ==========================================================
     7. CREATE WORK ORDER (its own module is not built yet, so it opens from the lookup)
     ========================================================== */

  var woData = { contacts: [], services: [] };

  $("#wo_new_link").on("click", function () {
    callApi("lookups", {}, "GET").then(function (res) {
      woData = res;
      var $drawer = $("#wo_drawer");
      clearErrors($drawer);
      $drawer.find(".inp").val("").removeData("value");
      $("#w_type").val("Service");
      var $c = $("#w_contact").empty().append("<option value=''>Select</option>");
      $.each(res.contacts, function (i, c) { $c.append($("<option></option>").val(c.contact_id).text(c.full_name + (c.email ? " - " + c.email : ""))); });
      fillContact();
      $("#w_lines").empty();
      addLine();
      $drawer.prop("hidden", false);
      $("#w_summary").trigger("focus");
    });
  });

  function fillContact() {
    var id = $("#w_contact").val();
    var c = woData.contacts.filter(function (x) { return String(x.contact_id) === id; })[0] || {};
    $("#w_email").val(c.email || "");
    $("#w_phone").val(c.phone || "");
    $("#w_mobile").val(c.mobile || "");
    $("#w_saddr, #w_baddr").empty().append("<option value=''>Select</option>");
    fillAssets($("#w_asset"), []);
    if (!id) return;
    callApi("contact_data", { contact_id: id }, "GET").then(function (res) {
      $.each(res.addresses, function (i, a) {
        $("#w_saddr, #w_baddr").append($("<option></option>").val(a.address_id).text(a.address_name + " - " + addressLine(a)));
      });
      $("#w_saddr").val(c.service_address_id || "");
      $("#w_baddr").val(c.billing_address_id || "");
      fillAssets($("#w_asset"), res.assets);
    });
  }
  $("#w_contact").on("change", fillContact);
  $("#w_copy").on("click", function () { $("#w_baddr").val($("#w_saddr").val()); });

  function addLine() {
    var $select = $("<select class='inp w_item' aria-label='Service'><option value=''>Select Service</option></select>");
    $.each(woData.services, function (i, s) { $select.append($("<option></option>").val(s.item_id).text(s.name)); });
    $("#w_lines").append($("<tr></tr>")
      .append($("<td></td>").append($select))
      .append("<td><input class='inp w_qty' type='number' min='1' step='1' value='1' aria-label='Quantity'></td>")
      .append("<td><button type='button' class='w_remove' aria-label='Remove line'><i class='bi bi-dash-circle'></i></button></td>"));
  }
  $("#w_add_line").on("click", addLine);
  $("#w_lines").on("click", ".w_remove", function () { $(this).closest("tr").remove(); });

  $("#w_save").on("click", function () {
    var data = {
      summary: $("#w_summary").val(), priority: $("#w_priority").val(), type: $("#w_type").val(),
      due_date: $("#w_due").data("value") || "", contact_id: $("#w_contact").val(), asset_id: $("#w_asset").val(),
      service_address_id: $("#w_saddr").val(), billing_address_id: $("#w_baddr").val(),
      preferred_date_1: $("#w_pref1").data("value") || "", preferred_date_2: $("#w_pref2").data("value") || "",
      preference_note: $("#w_note").val(),
      services: $("#w_lines tr").map(function () { return { item_id: $(this).find(".w_item").val(), quantity: $(this).find(".w_qty").val() }; }).get()
    };
    callApi("work_order_save", data, "POST").then(function (res) {
      closeDrawer($("#wo_drawer"));
      showToast(res.message);
      pickWorkOrder(res.id);
    }, function (res) { if (res) showErrors($("#wo_drawer"), res.errors); });
  });


  /* ==========================================================
     8. APPOINTMENT DETAIL PAGE
     ========================================================== */

  function loadDetail(id) {
    callApi("get", { id: id }, "GET").then(function (res) {
      if (currentId !== id) tab = "timeline";
      currentId = id;
      d = res;
      showOnly("detail");
      drawDetail();
      if (editAfterLoad) { editAfterLoad = false; openEdit(); }
    }, function () { location.hash = "#/"; });
  }
  function reload() {
    return loadAppointments().then(function () { loadDetail(currentId); });
  }

  function clockText(minutes) { return pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60) + ":00 (HH:mm:ss)"; }
  function spanText(a) {
    if (a.actual_start && a.actual_end) {
      var s = Math.max(0, Math.round((toDate(a.actual_end) - toDate(a.actual_start)) / 1000));
      if (s < 60) return "Less than 1 Min";
      return durationText(a.actual_start, a.actual_end);
    }
    var m = Number(a.duration_min);
    return (m >= 60 ? Math.floor(m / 60) + " Hr " : "") + (m % 60 ? (m % 60) + " Min" : "");
  }

  function infoRow(icon, label, lines) {
    var $row = $("<div class='sa_info_row'></div>").append($("<i class='bi'></i>").addClass(icon));
    var $text = $("<div></div>").append($("<span></span>").text(label));
    $.each([].concat(lines), function (i, v) { $text.append($("<b></b>").text(v || "--")); });
    return $row.append($text);
  }
  function infoCard(title, rows) {
    var $card = $("<section class='sa_card'></section>");
    $card.append($("<button type='button' class='sa_card_h'></button>").append($("<span></span>").text(title)).append("<i class='bi bi-caret-down-fill'></i>"));
    var $body = $("<div class='sa_card_b'></div>");
    $.each(rows, function (i, r) { $body.append(r); });
    return $card.append($body);
  }

  function drawDetail() {
    var a = d.appointment;
    $("#d_wo").text(a.work_order_number);
    $("#d_number").text(a.appointment_number);
    $("#d_summary").text(a.summary);
    $("#d_status").text(a.status);
    $("#d_dot").attr("class", "sa_dot st_" + a.status.replace(/\s/g, "_"));
    $("#d_type").text(a.type || "--");
    $("#d_owner").text(a.owner_name);
    $("#d_dur").text(spanText(a));

    var names = d.services.map(function (l) { return l.name + " (SVC-" + l.line_id + ")"; });
    var timed = a.schedule_type === "Time-bound";
    var when = timed ? [formatDate(a.scheduled_start), formatDate(a.scheduled_end)] : [formatDay(a.scheduled_start.slice(0, 10))];
    var actual = a.actual_start ? [formatDate(a.actual_start), a.actual_end ? formatDate(a.actual_end) : "In progress"] : ["Service Appointment not yet started"];
    var address = a.address_name ? [a.address_name, addressLine(a)] : ["--"];

    $("#d_left").empty()
      .append(infoCard("Service Appointment Information", [
        infoRow("bi-gear", "Service(s)", names.length ? names : ["--"]),
        infoRow("bi-card-list", "Schedule Type", a.schedule_type),
        infoRow("bi-calendar3", timed ? "Scheduled Time" : "Appointment Date", when),
        infoRow("bi-clock-history", "Scheduled Duration", clockText(Number(a.duration_min))),
        infoRow("bi-stopwatch", "Actual Time", actual),
        infoRow("bi-calendar-event", "Due Date", a.due_date ? formatDay(a.due_date.slice(0, 10)) : "--"),
        infoRow("bi-people", "Assigned Service Resources", a.resource_name ? [a.resource_name + " (Lead)"] : ["--"])
      ]))
      .append(infoCard("Contact Details", [
        infoRow("bi-file-text", "Summary", a.summary),
        infoRow("bi-person", "Contact", a.contact_name),
        infoRow("bi-building", "Company", "--"),
        infoRow("bi-envelope", "Email", a.contact_email),
        infoRow("bi-telephone", "Phone", a.contact_phone),
        infoRow("bi-phone", "Mobile", a.contact_mobile)
      ]))
      .append(infoCard("Address Details", [infoRow("bi-geo-alt", "Service Address", address)]))
      .append(infoCard("Asset Details", [infoRow("bi-pc-display-horizontal", "Asset", a.asset_name)]))
      .append(infoCard("Owner Details", [
        infoRow("bi-person-badge", "Owner", [a.owner_name, a.owner_email]),
        infoRow("bi-person-plus", "Created By", [a.owner_name, "on " + formatDate(a.created_at)]),
        infoRow("bi-person-gear", "Modified By", [a.owner_name, "on " + formatDate(a.modified_at)])
      ]));

    var main = { "Scheduled": "Dispatch", "Dispatched": "Start Work", "In Progress": "Complete Work" }[a.status];
    $("#dt_main_btn").text(main || "Download").toggleClass("green", !!main);
    $("#dt_more_btn").toggleClass("green", !!main);

    var index = appointments.map(function (x) { return Number(x.appointment_id); }).indexOf(currentId);
    $("#dt_prev").prop("disabled", index <= 0);
    $("#dt_next").prop("disabled", index < 0 || index >= appointments.length - 1);
    drawTab();
  }
  $("#d_left").on("click", ".sa_card_h", function () { $(this).parent().toggleClass("shut"); });

  // ---- status button and its menu ----
  function setStatus(status, extra) {
    return callApi("status", $.extend({ appointment_id: currentId, status: status }, extra || {}), "POST").then(function (res) {
      showToast(res.message);
      $("#reason_modal, #start_modal, #complete_modal").prop("hidden", true);
      reload();
    });
  }
  $("#dt_main_btn").on("click", function () {
    var a = d.appointment;
    if (a.status === "Scheduled") {
      if (!a.resource_name) { showToast("Assign a service resource before dispatching", true); return; }
      askConfirm("Confirm Dispatch", "About to dispatch the selected Service Appointment", "Dispatch", function () { setStatus("Dispatched"); });
    } else if (a.status === "Dispatched") {
      $("#start_number").text(a.appointment_number);
      $("#start_resource").text(a.resource_name);
      $("#start_time").text(formatDate(stampOf(new Date())));
      var $list = $("#start_services").empty();
      $.each(d.services, function (i, l) {
        $list.append($("<p></p>").text(l.name + " (SVC-" + l.line_id + ")"));
        $.each(l.tasks, function (j, t) { $list.append($("<span class='sa_task'></span>").text(t.name + " (STL-" + t.task_id + ")")); });
      });
      $("#start_modal").prop("hidden", false);
    } else if (a.status === "In Progress") {
      $("#complete_title").text("Complete Service Appointment " + a.appointment_number);
      $("#complete_wo_text").text("Complete associated Work Order " + a.work_order_number + " ?");
      $("#complete_wo").prop("checked", false);
      $("#complete_modal").prop("hidden", false);
    } else {
      window.print();
    }
  });
  $("#start_cancel").on("click", function () { $("#start_modal").prop("hidden", true); });
  $("#start_ok").on("click", function () { setStatus("In Progress"); });
  $("#complete_cancel").on("click", function () { $("#complete_modal").prop("hidden", true); });
  $("#complete_ok").on("click", function () { setStatus("Completed", { complete_work_order: $("#complete_wo").prop("checked") }); });

  $("#dt_more_btn").on("click", function () {
    var status = d.appointment.status;
    var items = d.next.indexOf("Cancelled") > -1 ? ["Cancel", "Terminate", "Download", "Print", "Reschedule"]
      : status === "Completed" ? ["Print"] : ["Print", "Reschedule"];
    var $pop = $("#pop_status").empty();
    $.each(items, function (i, name) { $pop.append($("<div class='pop_item'></div>").text(name)); });
    openPopup($pop, $(this), true);
  });
  var reasonStatus = "";
  $("#pop_status").on("click", ".pop_item", function () {
    var name = $(this).text();
    closePopups();
    if (name === "Cancel" || name === "Terminate") {
      reasonStatus = name === "Cancel" ? "Cancelled" : "Terminated";
      clearErrors($("#reason_modal"));
      $("#reason_title").text(name + " - " + d.appointment.appointment_number);
      $("#reason_number").text(d.appointment.appointment_number);
      $("#reason_text").val("").attr("placeholder", "Mention your reason to " + name);
      $("#reason_modal").prop("hidden", false);
      $("#reason_text").trigger("focus");
    } else if (name === "Reschedule") {
      openReschedule();
    } else {
      window.print();
    }
  });
  $("#reason_cancel").on("click", function () { $("#reason_modal").prop("hidden", true); });
  $("#reason_ok").on("click", function () {
    var reason = $("#reason_text").val().trim();
    if (!reason) { showErrors($("#reason_modal"), { reason: "Notes is mandatory" }); return; }
    setStatus(reasonStatus, { reason: reason });
  });

  // ---- Edit, Delete, previous / next ----
  function openEdit() {
    var a = d.appointment;
    clearErrors($("#edit_drawer"));
    lineList.e = d.all_services;
    picked.e = d.services.map(function (l) { return Number(l.line_id); });
    drawServices("e");
    $("#e_summary").val(a.summary);
    $("#e_kind").val(a.type || "");
    fillAssets($("#e_asset"), d.assets, a.asset_id);
    $("#edit_drawer").prop("hidden", false);
  }
  $("#dt_edit").on("click", openEdit);
  $("#e_save").on("click", function () {
    callApi("edit", { appointment_id: currentId, line_ids: picked.e, summary: $("#e_summary").val(), type: $("#e_kind").val(), asset_id: $("#e_asset").val() }, "POST").then(function (res) {
      closeDrawer($("#edit_drawer"));
      showToast(res.message);
      reload();
    }, function (res) { if (res) showErrors($("#edit_drawer"), res.errors); });
  });
  $("#dt_edit_more").on("click", function () { openPopup($("#pop_edit"), $(this), true); });
  $("#dt_delete").on("click", function () { closePopups(); askDelete([currentId]); });

  function openReschedule() {
    var a = d.appointment;
    clearErrors($("#reschedule_drawer"));
    $("#reschedule_drawer .drawer").trigger("sa:reset");
    $("input[name='r_type'][value='" + a.schedule_type + "']").prop("checked", true);
    showScheduleKind("r");
    writeStamp("r_start_date", "r_start_time", a.scheduled_start);
    writeStamp("r_end_date", "r_end_time", a.scheduled_end);
    $("#r_end_time").trigger("sa:picked");
    setDate("r_day", a.scheduled_start.slice(0, 10));
    $("#r_hr").val(Math.floor(a.duration_min / 60));
    $("#r_min").val(a.duration_min % 60);
    chosenResource.r = a.assigned_to ? { id: Number(a.assigned_to), full_name: a.resource_name } : null;
    drawResource("r");
    fillAssets($("#r_asset"), d.assets, a.asset_id);
    $("#reschedule_drawer").prop("hidden", false);
  }
  $("#r_save").on("click", function () {
    var data = $.extend(scheduleData("r"), { appointment_id: currentId, asset_id: $("#r_asset").val() });
    callApi("reschedule", data, "POST").then(function (res) {
      closeDrawer($("#reschedule_drawer"));
      showToast(res.message);
      reload();
    }, function (res) { if (res) showErrors($("#reschedule_drawer"), res.errors); });
  });

  function step(by) {
    var index = appointments.map(function (x) { return Number(x.appointment_id); }).indexOf(currentId);
    var next = appointments[index + by];
    if (next) location.hash = "#/view/" + next.appointment_id;
  }
  $("#dt_prev").on("click", function () { step(-1); });
  $("#dt_next").on("click", function () { step(1); });

  // ---- tabs ----
  function table(headings, rows) {
    var $table = $("<table class='sa_table'></table>");
    var $head = $("<tr></tr>");
    $.each(headings, function (i, h) { $head.append($("<th></th>").text(h)); });
    $table.append($("<thead></thead>").append($head));
    var $body = $("<tbody></tbody>");
    $.each(rows, function (i, cells) {
      var $tr = $("<tr></tr>");
      $.each(cells, function (j, lines) {
        var $td = $("<td></td>");
        $.each([].concat(lines), function (k, v) { $td.append($("<div></div>").text(v)); });
        $tr.append($td);
      });
      $body.append($tr);
    });
    $table.append($body);
    var $wrap = $("<div class='sa_table_wrap'></div>").append($table);
    if (!rows.length) $wrap.append("<div class='sa_none'>No Records Found</div>");
    return $wrap;
  }

  function dayTitle(ymd) {
    var now = new Date();
    var yesterday = ymdOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return (ymd === ymdOf(now) ? "Today - " : ymd === yesterday ? "Yesterday - " : "") + formatDay(ymd);
  }

  function drawTab() {
    var $head = $("#tab_head").empty(), $body = $("#tab_content").empty();
    $("#detail_tabs button").removeClass("on");
    $("#detail_tabs button[data-tab='" + tab + "']").addClass("on");
    if (!$("#detail_tabs button.on").length) $("#tab_more").addClass("on");

    if (tab === "timeline") {
      $head.append("<p class='sa_muted'>All the actions and events related to this Service Appointment are recorded in a chronological order.</p>");
      var lastDay = "";
      $.each(d.timeline, function (i, e) {
        var day = e.created_at.slice(0, 10);
        if (day !== lastDay) { $body.append($("<div class='sa_day'></div>").text(dayTitle(day))); lastDay = day; }
        var icon = /^Note/.test(e.title) ? "bi-journal-text" : /^Status/.test(e.title) ? "bi-arrow-repeat" : /Attachment/.test(e.title) ? "bi-paperclip" : /created/.test(e.title) ? "bi-calendar-check" : "bi-pencil";
        var $text = $("<div></div>").append($("<b></b>").text(e.title))
          .append($("<small></small>").text(formatDate(e.created_at).slice(-8) + " . " + d.appointment.owner_name));
        if (e.detail) $text.append($("<p></p>").text(e.detail));
        $body.append($("<div class='sa_event'></div>").append($("<i class='bi'></i>").addClass(icon)).append($text));
      });
    } else if (tab === "services") {
      $head.append("<h3>Services</h3>");
      $body.append(table(["Service Line Item Name", "Service", "Quantity", "List Price"], d.services.map(function (l) {
        return [["SVC-" + l.line_id, d.appointment.status], [l.name, l.description || ""], String(Number(l.quantity)), "₹ " + Number(l.unit_price).toFixed(2)];
      })));
      $body.append("<h3>Parts</h3>").append(table([], []));
    } else if (tab === "tasks") {
      $head.append("<h3>Service Tasks</h3>");
      var rows = [];
      $.each(d.services, function (i, l) {
        $.each(l.tasks, function (j, t) { rows.push([["SVC-" + l.line_id, l.name], "STL-" + t.task_id, t.name, t.duration_min + " min"]); });
      });
      $body.append(table(["Service Line Item", "Name", "Service Task Name", "Duration"], rows));
    } else if (tab === "notes") {
      $head.append("<h3>Notes</h3>").append("<button type='button' class='btn green' id='tab_add_note'>Add Note</button>");
      $.each(d.notes, function (i, n) {
        var files = d.files.filter(function (f) { return f.note_id === n.note_id; });
        var $note = $("<div class='sa_note'></div>");
        if (n.title) $note.append($("<b></b>").text(n.title));
        $note.append($("<p></p>").text(n.body)).append($("<small></small>").text(formatDate(n.created_at) + " . " + d.appointment.owner_name));
        $.each(files, function (j, f) { $note.append(fileLink(f)); });
        $body.append($note);
      });
      if (!d.notes.length) $body.append("<div class='sa_none'>No Records Found</div>");
    } else if (tab === "attachments") {
      $head.append("<h3>Attachments</h3>").append("<button type='button' class='btn green' id='tab_add_file'>Add Attachments</button>");
      $.each(d.files, function (i, f) {
        $body.append($("<div class='sa_extra'></div>").append(fileLink(f)).append($("<button type='button' class='file_delete' aria-label='Delete'><i class='bi bi-trash'></i></button>").attr("data-id", f.attachment_id)));
      });
      if (!d.files.length) $body.append("<div class='sa_none'>No Records Found</div>");
    } else {
      var titles = { jobsheets: "Job sheets", timesheets: "Time Sheets", reports: "Service Reports", trips: "Trips" };
      $head.append($("<h3></h3>").text(titles[tab]));
      $body.append("<div class='sa_none'>No Records Found</div>");
    }
  }
  function fileLink(f) {
    return $("<a class='sa_file'></a>").attr("href", API + "?action=download&id=" + f.attachment_id).text(f.file_name);
  }
  $("#detail_tabs").on("click", "button[data-tab]", function () { tab = $(this).data("tab"); drawTab(); });
  $("#tab_more").on("click", function () { openPopup($("#pop_tabs"), $(this), true); });
  $("#pop_tabs").on("click", ".pop_item", function () { tab = $(this).data("tab"); closePopups(); drawTab(); });
  $("#tab_head").on("click", "#tab_add_note", function () {
    openNote(function (title, body, files) {
      var list = files.map(function (f) { return ["files[]", f]; });
      callApi("note_save", { appointment_id: currentId, title: title, body: body }, "POST", list).then(function (res) {
        $("#note_modal").prop("hidden", true);
        showToast(res.message);
        reload();
      });
    });
  });
  $("#tab_head").on("click", "#tab_add_file", function () {
    pickFiles(function (files) {
      callApi("file_upload", { appointment_id: currentId }, "POST", files.map(function (f) { return ["files[]", f]; })).then(function (res) {
        showToast(res.message);
        reload();
      });
    });
  });
  $("#tab_content").on("click", ".file_delete", function () {
    var id = $(this).data("id");
    askConfirm("Confirm Delete", "Are you sure to delete this attachment?", "Delete", function () {
      callApi("file_delete", { appointment_id: currentId, attachment_id: id }, "POST").then(function (res) { showToast(res.message); reload(); });
    });
  });


  /* ==========================================================
     9. ROUTING AND START-UP
     ========================================================== */

  // shows one of the page sections
  function showOnly(name) {
    $.each(["empty", "list", "detail"], function (i, n) { $("#" + n + "_page").prop("hidden", name !== n); });
    var listCrumb = name === "empty" || name === "list";
    $("#crumb_list").prop("hidden", !listCrumb);
    $("#crumb_detail").prop("hidden", listCrumb);
  }

  function showListPage() {
    currentId = 0;
    if (!appointments.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // the address bar decides the page: #/ is the list, #/view/5 is appointment 5
  function route() {
    closePopups();
    closeCalendar();
    $(".drawer_wrap, .modal_wrap").prop("hidden", true);
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    if (match) loadDetail(parseInt(match[1], 10));
    else showListPage();
  }
  $(window).on("hashchange", route);

  // start: who is signed in -> load the appointments -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return callApi("resources", {}, "GET");
  }).then(function (res) {
    resources = res.rows.map(function (r) { return { id: Number(r.id), full_name: r.full_name }; });
    return loadAppointments();
  }).then(function () {
    route();
  });

});
