// Work Order Management > Service Appointments
// Everything on this page is plain jQuery. The markup lives in service_appointments.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Appointment list (views, filter, sort, paging, delete)
//   5. Choose work order window (and the quick New Work Order form)
//   6. Create / edit appointment form
//   7. Appointment detail page (status buttons, timeline)
//   8. Routing and start-up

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
    { key: "number", label: "Appointment Number", width: 170 },
    { key: "work_order", label: "Work Order", width: 150 },
    { key: "contact", label: "Contact", width: 180 },
    { key: "status", label: "Status", width: 140 },
    { key: "start", label: "Scheduled Start Time", width: 190 },
    { key: "end", label: "Scheduled End Time", width: 190 },
    { key: "resource", label: "Assigned To", width: 170 },
    { key: "created", label: "Created Time", width: 190 }
  ];
  // the views in the dropdown: a view is just a status filter
  var VIEWS = [
    { id: "all", name: "All Service Appointments" },
    { id: "today", name: "Today's Appointments" },
    { id: "Scheduled", name: "Scheduled" },
    { id: "Dispatched", name: "Dispatched" },
    { id: "In Progress", name: "In Progress" },
    { id: "Completed", name: "Completed" },
    { id: "Cannot Complete", name: "Cannot Complete" },
    { id: "Cancelled", name: "Cancelled" }
  ];

  // list page state
  var view = VIEWS[0];
  var filters = {};         // {number: "SA-1", status: "Completed"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked

  // detail page state
  var currentId = 0;
  var d = null;             // the open appointment: {appointment, next, timeline}

  // form state
  var form = {};            // {id, workOrder}
  var woPick = null;        // the work order chosen in the Choose Work Order window


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to service_appointments.php ----
  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false.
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
  $("#quick_appointment").on("click", function () { closePopups(); startCreate(); });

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
    return callApi("list", {}, "GET").then(function (res) {
      appointments = res.rows;
    });
  }

  // the text of one cell (also used for sorting and filtering)
  function columnValue(a, key) {
    switch (key) {
      case "number": return a.appointment_number || "";
      case "work_order": return a.work_order_number || "";
      case "contact": return a.contact_name || "";
      case "status": return a.status;
      case "start": return a.scheduled_start || "";
      case "end": return a.scheduled_end || "";
      case "resource": return a.resource_name || "";
      case "created": return a.created_at || "";
    }
    return "";
  }

  function sameDay(text, date) {
    var x = toDate(text);
    return x.getFullYear() === date.getFullYear() && x.getMonth() === date.getMonth() && x.getDate() === date.getDate();
  }

  function visibleAppointments() {
    var rows = appointments.filter(function (a) {
      // the view
      if (view.id === "today" && !(a.scheduled_start && sameDay(a.scheduled_start, new Date()))) return false;
      if (view.id !== "all" && view.id !== "today" && a.status !== view.id) return false;
      // the filter panel
      var ok = true;
      $.each(filters, function (key, wanted) {
        if (!wanted || !ok) return;
        if (key === "status") { ok = a.status === wanted; return; }
        if (key === "from" || key === "to") {
          if (!a.scheduled_start) { ok = false; return; }
          var day = a.scheduled_start.slice(0, 10);
          ok = key === "from" ? day >= wanted : day <= wanted;
          return;
        }
        ok = columnValue(a, key).toLowerCase().indexOf(wanted.toLowerCase()) >= 0;
      });
      return ok;
    });
    if (sortKey) {
      rows.sort(function (x, y) {
        var p = columnValue(x, sortKey).toLowerCase(), q = columnValue(y, sortKey).toLowerCase();
        return p < q ? -sortDir : p > q ? sortDir : 0;
      });
    }
    return rows;
  }

  function selectedIds() { return Object.keys(selected); }

  function drawHead() {
    var $row = $("#head_row").empty();
    var $cols = $("#col_group").empty();
    $row.append("<th class='chk pinned' style='left:0'><input type='checkbox' id='chk_all' aria-label='Select all'></th>");
    $cols.append("<col style='width:31px'>");
    $.each(COLUMNS, function (i, col) {
      var $th = $("<th class='sortable'></th>").attr("data-key", col.key).text(col.label);
      if (i === 0) $th.addClass("pinned").css("left", "31px");
      if (sortKey === col.key) $th.append("<span class='sort_icon'>" + (sortDir === 1 ? "▲" : "▼") + "</span>");
      $row.append($th);
      $cols.append($("<col>").css("width", col.width + "px"));
    });
  }

  function cellFor(a, key) {
    var $td = $("<td></td>");
    if (key === "status") $td.append(badge(a.status));
    else if (key === "start" || key === "end" || key === "created") $td.text(formatDate(columnValue(a, key)));
    else if (key === "resource" && a.resource_name) {
      $td.append($("<span class='person'></span>").append($("<span class='avatar sm'></span>").text(a.resource_name.charAt(0).toUpperCase()), $("<span></span>").text(a.resource_name)));
    } else $td.text(columnValue(a, key));
    return $td;
  }

  function drawList() {
    drawHead();
    var rows = visibleAppointments();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var $body = $("#appointment_rows").empty();
    $("#no_rows").prop("hidden", rows.length > 0);

    $.each(rows.slice((pageNo - 1) * perPage, pageNo * perPage), function (i, a) {
      var id = a.appointment_id;
      var $tr = $("<tr></tr>").data("id", id).toggleClass("on", !!selected[id]);
      $tr.append($("<td class='chk pinned' style='left:0'></td>").append($("<input type='checkbox' class='row_chk' aria-label='Select row'>").prop("checked", !!selected[id])));
      $.each(COLUMNS, function (j, col) {
        var $td = cellFor(a, col.key);
        if (j === 0) $td.addClass("first pinned").css("left", "31px");
        $tr.append($td);
      });
      $body.append($tr);
    });

    $("#total_count").text(showTotal ? rows.length : "###");
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);

    var count = selectedIds().length;
    $("#top_normal").prop("hidden", count > 0);
    $("#top_selected").prop("hidden", count === 0);
    $("#sel_count").text(count + " Record" + (count === 1 ? "" : "s") + " Selected");
    var onPage = $("#appointment_rows .row_chk").length;
    $("#chk_all").prop("checked", onPage > 0 && $("#appointment_rows .row_chk:checked").length === onPage);
    $("#view_label").text(view.name);
  }

  // ---- filter panel ----
  $("#btn_filter_open").on("click", function () { $("#filter").toggleClass("closed"); });
  $("#btn_filter_toggle").on("click", function () { $("#filter").addClass("closed"); });
  $("#filter").on("input change", "[data-filter]", function () {
    filters[$(this).data("filter")] = $.trim($(this).val());
    pageNo = 1;
    drawList();
  });
  $("#btn_filter_clear").on("click", function () {
    filters = {};
    $("#filter [data-filter]").val("");
    drawList();
  });

  // ---- views ----
  function drawViewItems() {
    var search = $.trim($("#view_search").val()).toLowerCase();
    var $box = $("#view_items").empty();
    $.each(VIEWS, function (i, v) {
      if (search && v.name.toLowerCase().indexOf(search) < 0) return;
      $box.append($("<div class='pop_item view_item'></div>").toggleClass("on", v.id === view.id).data("id", v.id).text(v.name));
    });
  }
  $("#btn_view").on("click", function () {
    $("#view_search").val("");
    drawViewItems();
    openPopup($("#pop_view"), $(this), false);
  });
  $("#view_search").on("input", drawViewItems);
  $("#view_items").on("click", ".view_item", function () {
    var id = $(this).data("id");
    $.each(VIEWS, function (i, v) { if (v.id === id) view = v; });
    pageNo = 1;
    selected = {};
    closePopups();
    drawList();
  });
  $("#btn_view_refresh").on("click", function () { loadAppointments().then(drawList); });

  // ---- sort, select, page ----
  $("#appointment_table").on("click", "th.sortable", function () {
    var key = $(this).data("key");
    if (sortKey === key && sortDir === 1) sortDir = -1;
    else if (sortKey === key) sortKey = "";
    else { sortKey = key; sortDir = 1; }
    drawList();
  });
  $("#appointment_rows").on("click", ".row_chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (this.checked) selected[id] = true; else delete selected[id];
    drawList();
  });
  $("#appointment_table").on("change", "#chk_all", function () {
    var on = this.checked;
    $("#appointment_rows tr").each(function () {
      var id = $(this).data("id");
      if (on) selected[id] = true; else delete selected[id];
    });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });
  $("#appointment_rows").on("click", "tr", function (e) {
    if ($(e.target).closest(".chk").length) return;
    location.hash = "#/view/" + $(this).data("id");
  });
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // ---- delete the ticked rows ----
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    askConfirm("Confirm Delete", "Are you sure you want to delete the selected " + (ids.length === 1 ? "service appointment" : ids.length + " service appointments") + "?", "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function (res) {
        selected = {};
        showToast(res.message);
        return loadAppointments();
      }).then(showListPage);
    });
  });


  /* ==========================================================
     5. CHOOSE WORK ORDER (the first step of Create)
     ========================================================== */

  var searchTimer = null;

  function startCreate() {
    woPick = null;
    $("#wo_search").val("");
    $("#e_wo_pick").prop("hidden", true);
    showWoStep("pick");
    $("#wo_modal").prop("hidden", false);
    loadWorkOrders();
    $("#wo_search").trigger("focus");
  }
  $(".create_appointment").on("click", startCreate);

  function showWoStep(step) {
    $("#wo_pick").prop("hidden", step !== "pick");
    $("#wo_new").prop("hidden", step !== "new");
    $("#wo_next").prop("hidden", step !== "pick");
    $("#wo_back, #wo_save").prop("hidden", step !== "new");
  }

  function loadWorkOrders() {
    callApi("work_orders", { search: $.trim($("#wo_search").val()) }, "GET").then(function (res) {
      var $list = $("#wo_list").empty();
      if (!res.rows.length) { $list.append("<div class='ac_none'>No Results found</div>"); return; }
      $.each(res.rows, function (i, w) {
        var $item = $("<div class='wo_item'></div>").data("row", w).toggleClass("on", !!woPick && woPick.work_order_id === w.work_order_id);
        $item.append($("<b></b>").text(w.work_order_number), $("<span></span>").text(w.summary), $("<small></small>").text(w.contact_name));
        $list.append($item);
      });
    });
  }
  $("#wo_search").on("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadWorkOrders, 250);
  });
  $("#wo_list").on("click", ".wo_item", function () {
    woPick = $(this).data("row");
    $("#e_wo_pick").prop("hidden", true);
    $(".wo_item").removeClass("on");
    $(this).addClass("on");
  });

  $("#wo_close, #wo_cancel").on("click", function () { $("#wo_modal").prop("hidden", true); });
  $("#wo_next").on("click", function () {
    if (!woPick) { $("#e_wo_pick").text("Choose a work order").prop("hidden", false); return; }
    $("#wo_modal").prop("hidden", true);
    openForm({ work_order_id: woPick.work_order_id, work_order_number: woPick.work_order_number, work_order_summary: woPick.summary, contact_name: woPick.contact_name, contact_id: woPick.contact_id, service_address_id: woPick.service_address_id });
  });

  // ---- quick New Work Order ----
  $("#wo_new_link").on("click", function () {
    $("#wo_new .err").prop("hidden", true);
    $("#nw_summary").val("");
    $("#nw_priority").val("");
    $("#nw_address").html("<option value=''>Select</option>");
    callApi("contacts", {}, "GET").then(function (res) {
      var $c = $("#nw_contact").html("<option value=''>Select</option>");
      $.each(res.rows, function (i, c) { $("<option></option>").val(c.contact_id).text(c.full_name).appendTo($c); });
      showWoStep("new");
    });
  });
  $("#nw_contact").on("change", function () {
    var $a = $("#nw_address").html("<option value=''>Select</option>");
    if (!this.value) return;
    callApi("addresses", { contact_id: this.value }, "GET").then(function (res) {
      $.each(res.rows, function (i, a) { $("<option></option>").val(a.address_id).text((a.address_name || "Address") + " - " + addressLine(a)).appendTo($a); });
      if (res.service_address_id) $a.val(res.service_address_id);
    });
  });
  $("#wo_back").on("click", function () { showWoStep("pick"); });
  $("#wo_save").on("click", function () {
    $("#wo_new .err").prop("hidden", true);
    callApi("work_order_save", {
      summary: $("#nw_summary").val(), priority: $("#nw_priority").val(),
      contact_id: $("#nw_contact").val(), service_address_id: $("#nw_address").val()
    }, "POST").then(function (res) {
      showToast(res.message);
      showWoStep("pick");
      $("#wo_search").val("");
      loadWorkOrders();
    }, function (res) {
      if (res && res.errors) {
        var map = { summary: "nw_summary", contact_id: "nw_contact", service_address_id: "nw_address" };
        $.each(res.errors, function (field, msg) { $("#e_" + (map[field] || "nw_summary")).text(msg).prop("hidden", false); });
      }
    });
  });


  /* ==========================================================
     6. CREATE / EDIT APPOINTMENT FORM
     ========================================================== */

  var FORM_ERRORS = ["assigned_to", "scheduled_start", "scheduled_end", "earliest_start", "due_date", "service_address_id", "description"];

  // row: a work order (create) or a full appointment row (edit)
  function openForm(row) {
    var editing = !!row.appointment_id;
    form = { id: editing ? row.appointment_id : 0, workOrder: row.work_order_id };
    $("#drawer_title").text(editing ? "Edit Service Appointment" : "Create Service Appointment");
    $(".err", "#appointment_drawer").prop("hidden", true);
    $("#f_wo_text").val(row.work_order_number + " - " + row.work_order_summary);
    $("#f_wo_contact").text(row.contact_name || "");

    $("#a_start").val(forInput(row.scheduled_start));
    $("#a_end").val(forInput(row.scheduled_end));
    $("#a_earliest").val(forInput(row.earliest_start));
    $("#a_due").val(forInput(row.due_date));
    $("#a_description").val(row.description || "");

    var $r = $("#a_assigned").html("<option value=''>Select</option>");
    var $a = $("#a_address").html("<option value=''>Select</option>");
    $("#appointment_drawer").prop("hidden", false);
    callApi("resources", {}, "GET").then(function (res) {
      $.each(res.rows, function (i, r) { $("<option></option>").val(r.id).text(r.full_name).appendTo($r); });
      $r.val(row.assigned_to || "");
    });
    // the addresses of the work order's contact
    callApi("addresses", { contact_id: row.contact_id }, "GET").then(function (res) {
      $.each(res.rows, function (i, x) { $("<option></option>").val(x.address_id).text((x.address_name || "Address") + " - " + addressLine(x)).appendTo($a); });
      $a.val(row.service_address_id || res.service_address_id || "");
    });
  }

  $("#drawer_close, #drawer_cancel").on("click", function () { $("#appointment_drawer").prop("hidden", true); });

  $("#drawer_save").on("click", function () {
    $(".err", "#appointment_drawer").prop("hidden", true);
    var data = {
      appointment_id: form.id, work_order_id: form.workOrder,
      assigned_to: $("#a_assigned").val(), service_address_id: $("#a_address").val(),
      scheduled_start: $("#a_start").val(), scheduled_end: $("#a_end").val(),
      earliest_start: $("#a_earliest").val(), due_date: $("#a_due").val(), description: $("#a_description").val()
    };
    callApi("save", data, "POST").then(function (res) {
      $("#appointment_drawer").prop("hidden", true);
      showToast(res.message);
      var wasEditing = !!form.id;
      return loadAppointments().then(function () {
        if (wasEditing && currentId) loadDetail(currentId); else location.hash = "#/view/" + res.id;
        if (!wasEditing && location.hash === "#/view/" + res.id) route();
      });
    }, function (res) {
      if (res && res.errors) {
        $.each(res.errors, function (field, msg) { $("#e_" + field).text(msg).prop("hidden", false); });
        $("#appointment_drawer .err:visible").first().closest(".row").get(0).scrollIntoView({ block: "center" });
      }
    });
  });


  /* ==========================================================
     7. APPOINTMENT DETAIL PAGE
     ========================================================== */

  function loadDetail(id) {
    currentId = id;
    return callApi("get", { id: id }, "GET").then(function (res) {
      d = res;
      drawDetail();
      showOnly("detail");
    }, function () { location.hash = "#/"; });
  }

  function drawDetail() {
    var a = d.appointment;
    $("#d_number").text(a.appointment_number);
    $("#d_status").attr("class", "sa_badge st_" + a.status.replace(/\s/g, "_")).text(a.status);
    $("#d_meta_wo").text(a.work_order_number);
    $("#d_meta_contact").text(a.contact_name);
    $("#d_meta_time").text(formatDate(a.scheduled_start) + " - " + formatDate(a.scheduled_end));

    $("#d_wo_number").text(a.work_order_number);
    $("#d_wo_summary").text(a.work_order_summary);
    $("#d_status_text").empty().append(badge(a.status));
    $("#d_resource").text(orDash(a.resource_name));
    $("#d_start").text(orDash(formatDate(a.scheduled_start)));
    $("#d_end").text(orDash(formatDate(a.scheduled_end)));
    $("#d_duration").text(durationText(a.scheduled_start, a.scheduled_end));
    $("#d_earliest").text(orDash(formatDate(a.earliest_start)));
    $("#d_due").text(orDash(formatDate(a.due_date)));
    $("#d_actual_start").text(orDash(formatDate(a.actual_start)));
    $("#d_actual_end").text(orDash(formatDate(a.actual_end)));

    $("#d_contact").text(a.contact_name);
    $("#d_contact_email").text(a.contact_email || "");
    $("#d_contact_phone").text(orDash(a.contact_mobile || a.contact_phone));
    $("#d_addr_name").text(a.address_name || "");
    $("#d_addr_line").text(a.service_address_id ? addressLine(a) : "--");
    $("#d_created").text(formatDate(a.created_at));
    $("#d_modified").text(formatDate(a.modified_at));
    $("#d_description").text(a.description || "No description added");

    // status buttons: only the moves the server allows
    var $btns = $("#status_btns").empty();
    $.each(d.next, function (i, to) {
      var label = { "Dispatched": "Dispatch", "In Progress": "Start", "Completed": "Complete", "Cannot Complete": "Cannot Complete", "Cancelled": "Cancel", "Scheduled": "Reschedule" }[to];
      $("<button type='button' class='btn'></button>").attr("data-to", to).text(label).appendTo($btns);
    });

    // the timeline
    var $tl = $("#tl_list").empty();
    $.each(d.timeline, function (i, ev) {
      var $item = $("<div class='tl_item'></div>");
      $item.append($("<div class='tl_dot'></div>"), $("<div class='tl_text'></div>").append($("<b></b>").text(ev.title), ev.detail ? $("<span></span>").text(ev.detail) : "", $("<small></small>").text(formatDate(ev.created_at))));
      $tl.append($item);
    });

    // previous / next appointment in the list
    var ids = visibleAppointments().map(function (x) { return x.appointment_id; });
    var at = ids.indexOf(a.appointment_id);
    $("#dt_prev").prop("disabled", at <= 0);
    $("#dt_next").prop("disabled", at < 0 || at >= ids.length - 1);
  }

  $("#status_btns").on("click", "button", function () {
    var to = $(this).data("to");
    var go = function () {
      callApi("status", { appointment_id: currentId, status: to }, "POST").then(function (res) {
        showToast(res.message);
        return loadAppointments();
      }).then(function () { loadDetail(currentId); });
    };
    if (to === "Cancelled") askConfirm("Cancel Appointment", "Are you sure you want to cancel this service appointment?", "Cancel Appointment", go);
    else go();
  });

  $("#dt_edit").on("click", function () { openForm(d.appointment); });
  $("#dt_delete").on("click", function () {
    askConfirm("Confirm Delete", "Are you sure you want to delete this service appointment?", "Delete", function () {
      callApi("delete", { ids: [currentId] }, "POST").then(function (res) {
        showToast(res.message);
        return loadAppointments();
      }).then(function () { location.hash = "#/"; });
    });
  });
  function stepDetail(step) {
    var ids = visibleAppointments().map(function (x) { return x.appointment_id; });
    var next = ids[ids.indexOf(currentId) + step];
    if (next) location.hash = "#/view/" + next;
  }
  $("#dt_prev").on("click", function () { stepDetail(-1); });
  $("#dt_next").on("click", function () { stepDetail(1); });

  $("#detail_tabs").on("click", ".tab", function () {
    $(this).addClass("on").siblings().removeClass("on");
    $("#tab_timeline").prop("hidden", $(this).data("tab") !== "timeline");
    $("#tab_description").prop("hidden", $(this).data("tab") !== "description");
  });


  /* ==========================================================
     8. ROUTING AND START-UP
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
    $("#appointment_drawer, .modal_wrap").prop("hidden", true);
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
    return loadAppointments();
  }).then(function () {
    route();
  });

});
