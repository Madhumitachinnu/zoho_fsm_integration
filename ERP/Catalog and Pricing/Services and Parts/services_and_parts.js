// Catalog & Pricing > Services And Parts
// Everything on this page is plain jQuery. The markup lives in services_and_parts.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window)
//   3. Page frame (sidebar, top bar, panels)
//   4. Services and parts list (filter, views, sort, paging, delete)
//   5. Create / edit / clone form
//   6. Detail page and its tabs
//   7. Merge page
//   8. Import page
//   9. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "services_and_parts.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Settings/Organization/organization.html";

  var UNITS = ["Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"];

  var user = null;          // the signed-in person (from services_and_parts.php?action=me)
  var items = [];           // every service and part of this account
  var jobSheets = [];       // every job sheet of this account
  var openToast = null;     // timer that hides the toast
  var confirmAction = null;

  // list page state
  var viewName = "All Services And Parts";
  var filters = {};         // {name: "ac", type: "Goods", sku: "x"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked

  // detail page state
  var current = null;       // {item, tasks, jobSheets, notes, files, timeline}
  var currentTab = "timeline";

  // form state (create / edit / clone drawer)
  var form = {};

  // merge page state
  var merge = {};

  // import page state
  var imp = {};

  // note window state
  var noteState = {};


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to services_and_parts.php ----
  // method "GET" for reading, "POST" for every change. files = list of File objects to upload.
  // The promise fails (and a red toast is shown) when the server says success:false.
  function callApi(action, data, method, files) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      $.each(files || [], function (i, f) { body.append("files[]", f, f.name); });
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json"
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
        showToast(res.message || "Something went wrong", true);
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
    $("#confirm_ok").text(okLabel);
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
  function parseDate(text) {
    var p = String(text).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0, p[5] || 0);
  }
  function formatDay(text) {
    var d = parseDate(text);
    return MONTHS[d.getMonth()] + " " + ("0" + d.getDate()).slice(-2) + ", " + d.getFullYear();
  }
  function formatTime(text) {
    var d = parseDate(text);
    var hours = d.getHours();
    return ("0" + (hours % 12 || 12)).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + (hours < 12 ? " AM" : " PM");
  }
  function formatDate(text) { return formatDay(text) + " " + formatTime(text); }

  // ---- money: 1500 -> "₹ 1,500.00" (symbol comes from the business currency) ----
  function currencySymbol() {
    var currency = (user && user.currency) || "INR";
    if (/INR|Rupee|₹/i.test(currency)) return "₹";
    if (/USD|\$/i.test(currency)) return "$";
    if (/EUR|€/i.test(currency)) return "€";
    if (/GBP|£/i.test(currency)) return "£";
    return currency;
  }
  function money(n) {
    return currencySymbol() + " " + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // ---- duration: 90 -> "1 hr 30 mins" ----
  function durationText(min) {
    min = Number(min) || 0;
    if (!min) return "< 1 min";
    var h = Math.floor(min / 60), m = min % 60, out = [];
    if (h) out.push(h + (h > 1 ? " hrs" : " hr"));
    if (m) out.push(m + (m > 1 ? " mins" : " min"));
    return out.join(" ");
  }

  function typeWord(type) { return type === "Service" ? "Service" : "Part"; }

  // every ".owner_name" / ".user_letter" on the page shows the signed-in person
  function showUserEverywhere() {
    if (!user) return;
    $(".owner_name").text(user.full_name);
    $(".owner_email").text(user.email);
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }

  // fills a <select> with the options 0..count-1 (used for hours and minutes)
  function fillNumberSelect($select, count) {
    $select.empty().append("<option value=''></option>");
    for (var i = 0; i < count; i++) $select.append($("<option></option>").val(i).text(i));
  }
  // reads a pair of hour / minute selects as minutes
  function readMinutes($hours, $minutes) {
    return (parseInt($hours.val(), 10) || 0) * 60 + (parseInt($minutes.val(), 10) || 0);
  }
  function writeMinutes($hours, $minutes, total) {
    $hours.val(total ? Math.floor(total / 60) : "");
    $minutes.val(total ? total % 60 : "");
  }

  // loads items and job sheets from the server
  function loadItems() {
    return callApi("items", {}, "GET").then(function (res) {
      items = res.items;
      jobSheets = res.jobSheets;
    });
  }
  function loadItem(id) {
    return callApi("item", { id: id }, "GET").then(function (res) { current = res; return res; });
  }
  function findItem(id) {
    var found = null;
    $.each(items, function (i, it) { if (String(it.item_id) === String(id)) found = it; });
    return found;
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

  // the (?) buttons open Zoho FSM's own help site
  $(".help_link").on("click", function () { window.open("https://www.zoho.com/fsm/help/", "_blank", "noopener"); });

  // ---- Escape key: closes the top-most thing that is open ----
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#item_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. SERVICES AND PARTS LIST
     ========================================================== */

  // which rows each view shows
  var VIEWS = {
    "All Services And Parts": function () { return true; },
    "All Parts": function (r) { return r.type === "Goods"; },
    "All Services": function (r) { return r.type === "Service"; },
    "Inactive Services And Parts": function () { return false; },
    "My Services And Parts": function () { return true; },
    "My Parts": function (r) { return r.type === "Goods"; },
    "My Services": function (r) { return r.type === "Service"; }
  };

  // the text shown in a column (also used for sorting)
  function columnValue(r, key) {
    if (key === "owner") return user ? user.full_name : "";
    return r[key] || "";
  }

  // rows that pass the view and the filter panel, in the chosen order
  function visibleItems() {
    var rows = items.filter(function (r) {
      if (!VIEWS[viewName](r)) return false;
      var ok = true;
      $.each(filters, function (key, wanted) {
        if (!wanted) return;
        var text = String(columnValue(r, key)).toLowerCase();
        if (key === "type") { if (r.type !== wanted) ok = false; }
        else if (text.indexOf(wanted.toLowerCase()) < 0) ok = false;
      });
      return ok;
    });
    if (sortKey) {
      rows.sort(function (a, b) {
        if (sortKey === "unit_price") return sortDir * (Number(a.unit_price) - Number(b.unit_price));
        var x = String(columnValue(a, sortKey));
        var y = String(columnValue(b, sortKey));
        return sortDir * x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
      });
    }
    return rows;
  }

  function selectedIds() { return Object.keys(selected); }

  function drawList() {
    var rows = visibleItems();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);

    // table body: one copy of the row template per item
    var $body = $("#item_rows").empty();
    $.each(pageRows, function (i, r) {
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(1).text(r.name).attr("title", r.name);
      $cells.eq(2).text(r.type);
      $cells.eq(3).text(r.description || "").attr("title", r.description || "");
      $cells.eq(4).text(r.unit || "");
      $cells.eq(5).text(money(r.unit_price));
      $cells.eq(6).text(r.sku || "");
      $cells.eq(8).text(formatDate(r.created_at));
      $tr.find(".row_chk").prop("checked", !!selected[r.item_id]);
      $tr.toggleClass("selected", !!selected[r.item_id]);
      $tr.data("id", r.item_id);
      $body.append($tr);
    });
    showUserEverywhere();
    $("#no_rows").prop("hidden", pageRows.length > 0);

    // sort arrows in the header
    $("#item_table th.sortable").each(function () {
      var key = $(this).data("sort");
      var icon = sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "";
      $(this).find(".sort_icon").attr("class", "sort_icon bi " + icon);
    });

    // "select all" box is ticked when every row on this page is ticked
    var allTicked = pageRows.length > 0 && pageRows.every(function (r) { return selected[r.item_id]; });
    $("#chk_all").prop("checked", allTicked);

    // footer
    $("#view_label").text(viewName);
    $("#total_count").text(showTotal ? rows.length : "###");
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#per_page").val(perPage);

    // toolbar: normal one, or the "n Records Selected" one
    var count = selectedIds().length;
    $("#top_normal").prop("hidden", count > 0);
    $("#top_selected").prop("hidden", count === 0);
    $("#sel_count").text(count + " Records Selected");
  }

  // ---- list events ----
  $("#f_name").on("input", function () { filters.name = $.trim(this.value); afterFilter(); });
  $("#f_sku").on("input", function () { filters.sku = $.trim(this.value); afterFilter(); });
  $("#f_type").on("change", function () { filters.type = this.value; afterFilter(); });
  function afterFilter() {
    pageNo = 1;
    selected = {};
    drawList();
  }
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  // clicking a column title sorts it: first ascending, then descending
  $("#item_table").on("click", "th.sortable", function () {
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });

  // ticking rows
  $("#item_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#chk_all").on("change", function () {
    var tick = this.checked;
    var rows = visibleItems().slice((pageNo - 1) * perPage, pageNo * perPage);
    $.each(rows, function (i, r) { if (tick) selected[r.item_id] = true; else delete selected[r.item_id]; });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });

  // clicking a row opens the record
  $("#item_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });

  // footer
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // the view menu ("All Services And Parts" button)
  $("#btn_view").on("click", function () { openPopup($("#pop_view"), $(this), false); });
  $("#pop_view").on("click", ".pop_item", function () {
    viewName = $(this).data("view");
    pageNo = 1;
    selected = {};
    closePopups();
    drawList();
  });

  // mass update the ticked rows
  $("#btn_mass_update").on("click", function () {
    if (!selectedIds().length) return;
    $("#mu_field").val("");
    $("#mu_val_box").empty();
    $("#mu_val_wrap").prop("hidden", true);
    $("#mu_err").prop("hidden", true).text("");
    $("#mass_update_modal").prop("hidden", false);
  });

  $("#mu_field").on("change", function () {
    var field = this.value;
    var $box = $("#mu_val_box").empty();
    $("#mu_err").prop("hidden", true).text("");
    if (!field) { $("#mu_val_wrap").prop("hidden", true); return; }

    var $inp;
    if (field === "description") {
      $inp = $("<textarea class='inp' id='mu_val'></textarea>");
    } else if (field === "unit") {
      $inp = $("<select class='inp' id='mu_val'></select>").append($("<option></option>").val("").text("Select"));
      $.each(UNITS, function (i, u) { $inp.append($("<option></option>").val(u).text(u)); });
    } else if (field === "qty_mode") {
      $inp = $("<select class='inp' id='mu_val'></select>").append(
        $("<option></option>").val("").text("Select"),
        $("<option></option>").val("Manual").text("Manual"),
        $("<option></option>").val("Auto (Timesheet based)").text("Auto (Timesheet based)")
      );
    } else if (field === "unit_price") {
      $inp = $("<input type='text' class='inp' id='mu_val' inputmode='decimal'>");
    } else {
      $inp = $("<input type='text' class='inp' id='mu_val' maxlength='255'>");
    }
    $box.append($inp);
    $("#mu_val_wrap").prop("hidden", false);
    $inp.trigger("focus");
  });

  $("#mu_cancel").on("click", function () { $("#mass_update_modal").prop("hidden", true); });

  $("#mu_save").on("click", function () {
    var ids = selectedIds();
    var field = $("#mu_field").val();
    var val = $.trim($("#mu_val").val() || "");
    if (!field) { showToast("Please select a field"); return; }
    if (!val) {
      $("#mu_err").text("Please enter valid value").prop("hidden", false);
      $("#mu_val").trigger("focus");
      return;
    }
    if (field === "unit_price" && (isNaN(Number(val)) || Number(val) < 0)) {
      $("#mu_err").text("Please enter a valid amount").prop("hidden", false);
      $("#mu_val").trigger("focus");
      return;
    }
    $("#mu_err").prop("hidden", true).text("");
    callApi("item_mass_update", { ids: ids, field: field, value: val }, "POST").then(function () {
      $("#mass_update_modal").prop("hidden", true);
      selected = {};
      return loadItems();
    }).then(function () {
      showToast("Updated Successfully");
      showListPage();
    });
  });

  // delete the ticked rows
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("item_delete", { ids: ids }, "POST").then(function () {
        selected = {};
        return loadItems();
      }).then(function () {
        showToast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
        showListPage();
      });
    });
  });

  // create buttons (empty page and list page): the main part and the arrow both open the menu
  $(".create_main, .create_caret").on("click", function () { openPopup($("#pop_create"), $(this).closest(".split"), true); });
  $("#pop_create, #pop_quick").on("click", ".pop_item", function () {
    var type = $(this).data("create");
    closePopups();
    openForm("create", type);
  });

  // the three dots on the list, and the Import button on the empty page
  $("#btn_list_more").on("click", function () { openPopup($("#pop_list_more"), $(this), true); });
  $("#more_import, #btn_import_empty").on("click", function () { closePopups(); location.hash = "#/import"; });


  /* ==========================================================
     5. CREATE / EDIT / CLONE FORM
     ========================================================== */

  // fills the unit list, the hours and minutes once
  $("#f_unit").append("<option value=''>-None-</option>");
  $.each(UNITS, function (i, u) { $("#f_unit").append($("<option></option>").val(u).text(u)); });
  fillNumberSelect($("#f_hours, #t_hours"), 24);
  fillNumberSelect($("#f_minutes, #t_minutes"), 60);

  // mode: "create", "edit" or "clone"; src = the opened record (edit / clone)
  function openForm(mode, type, src) {
    var v = src ? src.item : {};
    if (src) type = v.type;
    form = {
      mode: mode,
      type: type,
      id: mode === "edit" ? v.item_id : 0,
      tasks: src ? $.map(src.tasks, function (t) { return { name: t.name, description: t.description || "", minutes: Number(t.duration_min) || 0 }; }) : [],
      sheets: src ? $.map(src.jobSheets, function (j) { return String(j.job_sheet_id); }) : [],
      saving: false
    };
    var titles = { create: "Create Service And Part", edit: "Edit Service And Part", clone: "Clone Service And Part" };
    $("#drawer_title").text(titles[mode]);
    $("#f_kind").val(type).prop("disabled", mode !== "create");
    $("#f_item_name").val(v.name || "");
    $("#f_item_desc").val(v.description || "");
    $("#f_unit").val(v.unit || "");
    $("#f_mode").val(src ? (v.qty_mode || "") : "Manual");
    $("#f_price").val(src ? Number(v.unit_price) : 0);
    $("#f_sku_input").val(v.sku || "");
    writeMinutes($("#f_hours"), $("#f_minutes"), Number(v.duration_min) || 0);
    clearFormErrors();
    showFormType();
    drawFormTasks();
    drawFormSheets();
    $("#item_drawer").prop("hidden", false);
    $("#f_item_name").trigger("focus");
    form.snapshot = JSON.stringify(readForm());
  }

  // services show extra rows (mode, duration, tasks, job sheets)
  function showFormType() {
    var service = form.type === "Service";
    $("#item_drawer .service_only").prop("hidden", !service);
    $("#details_title").text(service ? "Service" : "Part");
  }
  $("#f_kind").on("change", function () { form.type = this.value; showFormType(); });

  // the values currently typed in the form
  function readForm() {
    readFormTasks();
    return {
      type: form.type,
      name: $.trim($("#f_item_name").val()),
      description: $.trim($("#f_item_desc").val()),
      unit: $("#f_unit").val(),
      qty_mode: $("#f_mode").val(),
      unit_price: $.trim($("#f_price").val()),
      sku: $.trim($("#f_sku_input").val()),
      duration_min: readMinutes($("#f_hours"), $("#f_minutes")),
      tasks: form.tasks,
      sheets: form.sheets
    };
  }

  // ---- service task lines ----
  function drawFormTasks() {
    var $body = $("#form_tasks").empty();
    $.each(form.tasks, function (i, t) {
      var $tr = $($.trim($("#task_line_template").html()));
      fillNumberSelect($tr.find(".th_sel"), 24);
      fillNumberSelect($tr.find(".tm_sel"), 60);
      $tr.find(".tn").val(t.name);
      $tr.find(".td").val(t.description);
      writeMinutes($tr.find(".th_sel"), $tr.find(".tm_sel"), t.minutes);
      $body.append($tr);
    });
    $("#form_task_table").prop("hidden", form.tasks.length === 0);
  }
  // copies what is typed in the task lines back into form.tasks
  function readFormTasks() {
    $("#form_tasks tr").each(function (i) {
      var $tr = $(this);
      form.tasks[i].name = $tr.find(".tn").val();
      form.tasks[i].description = $tr.find(".td").val();
      form.tasks[i].minutes = readMinutes($tr.find(".th_sel"), $tr.find(".tm_sel"));
    });
  }
  $("#btn_new_task").on("click", function () {
    readFormTasks();
    form.tasks.push({ name: "", description: "", minutes: 0 });
    drawFormTasks();
    $("#form_tasks tr:last .tn").trigger("focus");
  });
  $("#form_tasks").on("click", ".rm", function () {
    readFormTasks();
    form.tasks.splice($(this).closest("tr").index(), 1);
    drawFormTasks();
  });
  $("#form_tasks").on("input", ".tn", function () { $(this).removeClass("bad"); });

  // ---- job sheet lines ----
  function drawFormSheets() {
    var $box = $("#form_sheets").empty();
    $.each(form.sheets, function (i, id) {
      var $line = $($.trim($("#sheet_line_template").html()));
      var $select = $line.find(".sheet_select");
      $select.append("<option value=''>Select Job Sheet</option>");
      $.each(jobSheets, function (k, j) { $select.append($("<option></option>").val(j.job_sheet_id).text(j.name)); });
      $select.val(id);
      $box.append($line);
    });
  }
  $("#form_sheets").on("change", ".sheet_select", function () {
    form.sheets[$(this).closest(".js_line").index()] = this.value;
  });
  $("#form_sheets").on("click", ".rm", function () {
    form.sheets.splice($(this).closest(".js_line").index(), 1);
    drawFormSheets();
  });
  $("#btn_new_sheet_line").on("click", function () { form.sheets.push(""); drawFormSheets(); });

  // ---- errors ----
  function clearFormErrors() {
    $("#item_drawer .err").prop("hidden", true).text("");
    $("#item_drawer .inp").removeClass("bad");
  }
  function showFieldError(errorId, inputId, message) {
    $("#" + errorId).text(message).prop("hidden", false);
    $("#" + inputId).addClass("bad");
  }
  $("#item_drawer").on("input change", ".inp", function () {
    $(this).removeClass("bad");
    $(this).closest(".field").find(".err").prop("hidden", true);
  });

  // returns true when everything is fine
  function checkForm(v) {
    clearFormErrors();
    var firstBad = "";
    function bad(errorId, inputId, message) {
      showFieldError(errorId, inputId, message);
      if (!firstBad) firstBad = inputId;
    }
    var service = v.type === "Service";
    if (!v.name) bad("e_name", "f_item_name", "Name is mandatory");
    if (service && !v.qty_mode) bad("e_mode", "f_mode", "Quantity Calculation Mode is mandatory");
    if (v.unit_price === "") bad("e_price", "f_price", "Unit Price is mandatory");
    else if (isNaN(v.unit_price) || Number(v.unit_price) < 0) bad("e_price", "f_price", "Please enter a valid amount");
    if (service) {
      $("#form_tasks tr").each(function (i) {
        if (!$.trim(v.tasks[i].name)) {
          $(this).find(".tn").addClass("bad");
          if (!firstBad) firstBad = "form_tasks";
        }
      });
    }
    if (firstBad === "form_tasks") $("#form_tasks .bad").first().trigger("focus");
    else if (firstBad) $("#" + firstBad).trigger("focus");
    return !firstBad;
  }

  // ---- closing the drawer ----
  function closeDrawer() { $("#item_drawer").prop("hidden", true); }
  function tryCloseDrawer() {
    if (form.saving) return;
    if (JSON.stringify(readForm()) === form.snapshot) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made to this record have not been saved.", "Discard", closeDrawer);
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);

  // ---- saving ----
  $("#drawer_save").on("click", function () {
    var v = readForm();
    if (!checkForm(v)) return;
    var service = v.type === "Service";
    var payload = {
      id: form.id, type: v.type, name: v.name, description: v.description, unit: v.unit,
      qty_mode: service ? v.qty_mode : "", unit_price: v.unit_price, sku: v.sku,
      duration_min: service ? v.duration_min : 0,
      tasks: service ? $.map(v.tasks, function (t) { return { name: t.name, description: t.description, duration_min: t.minutes }; }) : [],
      job_sheets: service ? $.grep(v.sheets, function (id) { return id; }) : []
    };
    form.saving = true;
    $("#drawer_save").prop("disabled", true).text("Saving…");
    callApi("item_save", payload, "POST").then(function (res) {
      closeDrawer();
      showToast(typeWord(v.type) + (form.mode === "edit" ? " updated successfully." : " created successfully."));
      return loadItems().then(function () {
        if (location.hash === "#/view/" + res.id) route();
        else { currentTab = "timeline"; location.hash = "#/view/" + res.id; }
      });
    }).always(function () {
      form.saving = false;
      $("#drawer_save").prop("disabled", false).text("Save");
    });
  });

  // ---- New Job Sheet window (used by the form and the Job Sheets tab) ----
  var afterSheetSaved = null;
  function openSheetModal(done) {
    afterSheetSaved = done;
    $("#sheet_name").val("").removeClass("bad");
    $("#sheet_modal").prop("hidden", false);
    $("#sheet_name").trigger("focus");
  }
  $("#sheet_cancel").on("click", function () { $("#sheet_modal").prop("hidden", true); });
  $("#sheet_name").on("input", function () { $(this).removeClass("bad"); });
  $("#sheet_save").on("click", function () {
    var name = $.trim($("#sheet_name").val());
    if (!name) { $("#sheet_name").addClass("bad"); return; }
    callApi("jobsheet_create", { name: name }, "POST").then(function (res) {
      jobSheets.push({ job_sheet_id: res.job_sheet_id, name: res.name });
      $("#sheet_modal").prop("hidden", true);
      if (afterSheetSaved) afterSheetSaved(res);
    });
  });
  $("#btn_new_sheet").on("click", function () {
    openSheetModal(function (sheet) {
      form.sheets.push(String(sheet.job_sheet_id));
      drawFormSheets();
    });
  });


  /* ==========================================================
     6. DETAIL PAGE AND ITS TABS
     ========================================================== */

  function showDetail() {
    var it = current.item;
    var service = it.type === "Service";
    document.title = it.name + " - Zoho FSM";

    // header
    $("#d_name").text(it.name);
    $("#d_type_icon").attr("class", "bi " + (service ? "bi-tools" : "bi-box-seam"));
    $("#d_type").text(it.type);
    $("#d_price").text(money(it.unit_price));
    $("#type_word").text(typeWord(it.type).toLowerCase());

    // cards on the left (rows that only make sense for a service or have no value are hidden)
    $("#detail_page .service_only").prop("hidden", !service);
    $("#detail_page .part_only").prop("hidden", service);
    $("#d_duration").text(durationText(it.duration_min));
    $("#d_desc_service").text(it.description || "");
    $("#d_desc_service_row").prop("hidden", !service || !it.description);
    $("#d_unit_price").text(money(it.unit_price));
    $("#d_mode").text(it.qty_mode || "");
    $("#d_unit").text(it.unit || "");
    $("#d_unit_row").prop("hidden", !it.unit);
    $("#d_sku").text(it.sku || "");
    $("#d_sku_row").prop("hidden", !it.sku);
    $("#d_desc_part").text(it.description || "");
    $("#d_desc_part_row").prop("hidden", service || !it.description);
    $("#d_created").text("on " + formatDate(it.created_at));
    $("#d_modified").text("on " + formatDate(it.modified_at));
    showUserEverywhere();

    // the tab that was open stays open when it still exists for this type
    if (!service && (currentTab === "tasks" || currentTab === "sheets")) currentTab = "timeline";
    layoutTabs();
    drawTab();
  }

  // A service has six tabs, which do not fit next to each other. Four are shown and the
  // others wait behind the "..." button. Choosing one moves it into the fourth place.
  var fourthTab = "tasks";
  function layoutTabs() {
    var service = current.item.type === "Service";
    var spare = ["tasks", "sheets", "related"];
    if (spare.indexOf(currentTab) >= 0) fourthTab = currentTab;
    $("#detail_tabs .tab").removeClass("tab_off");
    $("#btn_more_tabs").prop("hidden", !service);
    if (!service) return;
    $.each(spare, function (i, name) {
      if (name !== fourthTab) $("#detail_tabs .tab[data-tab='" + name + "']").addClass("tab_off");
    });
  }
  $("#btn_more_tabs").on("click", function () {
    var $pop = $("#pop_tabs").empty();
    $("#detail_tabs .tab_off").each(function () {
      $("<div class='pop_item'></div>").text($(this).text()).data("tab", $(this).data("tab")).appendTo($pop);
    });
    openPopup($pop, $(this), true);
  });
  $("#pop_tabs").on("click", ".pop_item", function () {
    currentTab = $(this).data("tab");
    closePopups();
    layoutTabs();
    drawTab();
  });

  // the small cards fold up when their title is clicked
  $(".det_left").on("click", ".card h4", function () { $(this).parent().toggleClass("shut"); });

  // header buttons
  $("#d_edit").on("click", function () { openForm("edit", current.item.type, current); });
  $("#d_more").on("click", function () { openPopup($("#pop_detail_more"), $(this).parent(), true); });
  $("#more_clone").on("click", function () { closePopups(); openForm("clone", current.item.type, current); });
  $("#more_merge").on("click", function () { closePopups(); location.hash = "#/merge/" + current.item.item_id; });
  $("#more_delete").on("click", function () {
    closePopups();
    var it = current.item;
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("item_delete", { ids: [it.item_id] }, "POST").then(loadItems).then(function () {
        showToast(typeWord(it.type) + " deleted successfully.");
        location.hash = "#/";
      });
    });
  });

  // ---- change owner (the account has only one user, so nothing really changes) ----
  $("#more_owner").on("click", function () {
    closePopups();
    $("#owner_select").empty().append($("<option></option>").val(user.full_name).text(user.full_name));
    $("#owner_modal").prop("hidden", false);
  });
  $("#owner_cancel").on("click", function () { $("#owner_modal").prop("hidden", true); });
  $("#owner_save").on("click", function () {
    $("#owner_modal").prop("hidden", true);
    showToast(user.full_name + " is already the owner of this record.");
  });

  // ---- tabs ----
  $("#detail_tabs").on("click", ".tab", function () {
    currentTab = $(this).data("tab");
    drawTab();
  });
  function drawTab() {
    $("#detail_tabs .tab").each(function () { $(this).toggleClass("on", $(this).data("tab") === currentTab); });
    $(".tab_body > div").prop("hidden", true);
    $("#tab_" + currentTab).prop("hidden", false);
    if (currentTab === "timeline") drawTimeline();
    if (currentTab === "notes") drawNotes();
    if (currentTab === "attachments") drawFiles();
    if (currentTab === "tasks") drawTasks();
    if (currentTab === "sheets") drawSheets();
    showUserEverywhere();
  }
  // reloads the record from the server and redraws the open tab
  function refreshDetail() {
    return loadItem(current.item.item_id).then(function () { drawTab(); });
  }

  // ---- timeline ----
  function drawTimeline() {
    var range = $("#tl_range").val();
    var days = { "Last 7 days": 7, "Last 30 days": 30, "Last 4 months": 122, "Last 12 months": 365 }[range];
    var $list = $("#tl_list").empty();
    var lastDay = "";
    var today = formatDay(new Date().getFullYear() + "-" + (new Date().getMonth() + 1) + "-" + new Date().getDate());
    var shown = 0;
    $.each(current.timeline, function (i, e) {
      if (days && Date.now() - parseDate(e.created_at) > days * 864e5) return;
      shown++;
      var day = formatDay(e.created_at);
      if (day !== lastDay) {
        $("<div class='tl_day'></div>").text((day === today ? "Today - " : "") + day).appendTo($list);
        lastDay = day;
      }
      var $row = $($.trim($("#timeline_row_template").html()));
      $row.find("i").addClass(/created/.test(e.message) ? "bi-plus-lg" : "bi-pencil");
      $row.find(".m").text(e.message);
      $row.find(".w").text(formatTime(e.created_at) + " . " + user.full_name);
      $list.append($row);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
  }
  $("#tl_range").on("change", drawTimeline);

  // ---- notes ----
  function drawNotes() {
    var has = current.notes.length > 0;
    $("#notes_blank").prop("hidden", has);
    $("#notes_box").prop("hidden", !has);
    if (!has) return;

    var term = $.trim($("#note_search").val()).toLowerCase();
    var range = $("#note_date").val();
    var days = { "Today": 1, "Last 7 days": 7, "Last 30 days": 30 }[range];
    var $list = $("#note_list").empty();
    var shown = 0;
    $.each(current.notes, function (i, n) {
      if (term && (n.title + " " + n.body).toLowerCase().indexOf(term) < 0) return;
      if (days && Date.now() - parseDate(n.created_at) > days * 864e5) return;
      shown++;
      var $n = $($.trim($("#note_template").html()));
      $n.toggleClass("pinned", n.pinned == 1);
      $n.find(".t").text(n.title).toggle(!!n.title);
      $n.find(".b").text(n.body);
      $n.find(".n_date").text(formatDate(n.created_at));
      $.each(current.files, function (k, f) {
        if (String(f.note_id) === String(n.note_id)) $n.find(".note_files").append(fileChip(f));
      });
      $n.data("note", n);
      $list.append($n);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
  }
  function fileChip(f) {
    var $a = $("<a class='file_chip'><i class='bi bi-paperclip'></i><span></span></a>");
    $a.attr("href", API + "?action=download&id=" + f.attachment_id);
    $a.find("span").text(f.file_name);
    return $a;
  }
  $("#btn_note_search").on("click", function () { $(this).hide(); $("#note_search").prop("hidden", false).trigger("focus"); });
  $("#note_search").on("input", drawNotes);
  $("#note_date").on("change", drawNotes);
  $("#note_list").on("click", ".ed", function () { openNoteModal($(this).closest(".note").data("note")); });
  $("#note_list").on("click", ".pin", function () {
    var n = $(this).closest(".note").data("note");
    callApi("note_pin", { note_id: n.note_id }, "POST").then(refreshDetail);
  });
  $("#note_list").on("click", ".rmv", function () {
    var n = $(this).closest(".note").data("note");
    askConfirm("Confirm Delete", "Are you sure to delete this note?", "Delete", function () {
      callApi("note_delete", { note_id: n.note_id }, "POST").then(function () {
        showToast("Note deleted successfully.");
        refreshDetail();
      });
    });
  });
  $(".add_note").on("click", function () { openNoteModal(null); });

  // ---- the note window (title, text, files, voice recording) ----
  function openNoteModal(note) {
    noteState = { note: note, files: [], recorder: null };
    $("#note_title_text").text(note ? "Edit Note" : "Add Note");
    $("#n_body").val(note ? note.body : "");
    $("#n_title").val(note ? note.title : "").prop("hidden", !(note && note.title));
    $("#btn_add_title").toggle(!(note && note.title));
    $("#btn_record").removeClass("on").find("span").text("Record");
    drawPendingFiles();
    $("#note_modal").prop("hidden", false);
    $("#n_body").trigger("focus");
  }
  function drawPendingFiles() {
    var $box = $("#n_pending").empty();
    $.each(noteState.files, function (i, f) {
      var $chip = $("<span class='file_chip'><i class='bi bi-paperclip'></i><span></span><button type='button' aria-label='Remove file'><i class='bi bi-x'></i></button></span>");
      $chip.find("span").text(f.name);
      $chip.find("button").data("index", i);
      $box.append($chip);
    });
  }
  function addNoteFiles(list) {
    noteState.files = noteState.files.concat(Array.prototype.slice.call(list));
    drawPendingFiles();
  }
  $("#n_pending").on("click", "button", function () {
    noteState.files.splice($(this).data("index"), 1);
    drawPendingFiles();
  });
  $("#btn_add_title").on("click", function () { $(this).hide(); $("#n_title").prop("hidden", false).trigger("focus"); });
  $("#btn_browse").on("click", function () { $("#n_files")[0].click(); });
  $("#n_files").on("change", function () { addNoteFiles(this.files); this.value = ""; });
  $("#n_drop").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
    .on("dragleave", function () { $(this).removeClass("over"); })
    .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); addNoteFiles(e.originalEvent.dataTransfer.files); });

  function stopRecording() {
    var r = noteState.recorder;
    if (r && r.state !== "inactive") r.stop();
  }
  $("#btn_record").on("click", function () {
    var $btn = $(this);
    var r = noteState.recorder;
    if (r && r.state === "recording") { stopRecording(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { showToast("Recording is not supported in this browser", true); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [];
      noteState.recorder = new MediaRecorder(stream);
      noteState.recorder.ondataavailable = function (e) { chunks.push(e.data); };
      noteState.recorder.onstop = function () {
        $.each(stream.getTracks(), function (i, t) { t.stop(); });
        noteState.files.push(new File(chunks, "Recording " + (noteState.files.length + 1) + ".webm", { type: "audio/webm" }));
        drawPendingFiles();
        $btn.removeClass("on").find("span").text("Record");
      };
      noteState.recorder.start();
      $btn.addClass("on").find("span").text("Stop recording");
    }, function () { showToast("Microphone access was not allowed", true); });
  });
  $("#note_cancel").on("click", function () { stopRecording(); $("#note_modal").prop("hidden", true); });
  $("#note_save").on("click", function () {
    var r = noteState.recorder;
    if (r && r.state === "recording") { showToast("Stop the recording before saving", true); return; }
    var body = $.trim($("#n_body").val());
    if (!body && !noteState.files.length) { showToast("Note cannot be empty", true); return; }
    var note = noteState.note;
    var data = { id: current.item.item_id, note_id: note ? note.note_id : 0, title: $("#n_title").val(), body: body };
    callApi("note_save", data, "POST", noteState.files).then(function () {
      $("#note_modal").prop("hidden", true);
      showToast(note ? "Note updated successfully." : "Note created successfully.");
      refreshDetail();
    });
  });

  // ---- attachments ----
  function drawFiles() {
    var has = current.files.length > 0;
    $("#files_blank").prop("hidden", has);
    $("#files_box").prop("hidden", !has);
    var $body = $("#file_rows").empty();
    $.each(current.files, function (i, f) {
      var $tr = $($.trim($("#file_row_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(0).find("a").attr("href", API + "?action=download&id=" + f.attachment_id).find("span").text(f.file_name);
      $cells.eq(1).text(f.size < 1024 ? f.size + " B" : f.size < 1048576 ? (f.size / 1024).toFixed(1) + " KB" : (f.size / 1048576).toFixed(1) + " MB");
      $cells.eq(2).text(formatDate(f.created_at));
      $tr.find(".acts button").data("id", f.attachment_id);
      $body.append($tr);
    });
  }
  $(".add_file").on("click", function () { $("#file_picker")[0].click(); });
  $("#file_picker").on("change", function () {
    var list = Array.prototype.slice.call(this.files);
    this.value = "";
    if (!list.length) return;
    callApi("file_upload", { id: current.item.item_id }, "POST", list).then(function () {
      showToast("Attachment added successfully.");
      refreshDetail();
    });
  });
  $("#file_rows").on("click", ".acts button", function () {
    var id = $(this).data("id");
    askConfirm("Confirm Delete", "Are you sure to delete this attachment?", "Delete", function () {
      callApi("file_delete", { attachment_id: id }, "POST").then(function () {
        showToast("Attachment deleted successfully.");
        refreshDetail();
      });
    });
  });

  // ---- service tasks tab ----
  function drawTasks() {
    var $body = $("#task_rows").empty();
    $.each(current.tasks, function (i, t) {
      var $tr = $("<tr><td></td><td></td><td></td></tr>");
      $tr.children().eq(0).text(t.name);
      $tr.children().eq(1).text(t.description || "");
      $tr.children().eq(2).text(durationText(t.duration_min));
      $body.append($tr);
    });
    $("#tasks_none").prop("hidden", current.tasks.length > 0);
    $("#tasks_table").prop("hidden", current.tasks.length === 0);
  }
  $("#btn_add_task").on("click", function () {
    $("#t_name").val("").removeClass("bad");
    $("#t_desc").val("");
    writeMinutes($("#t_hours"), $("#t_minutes"), 0);
    $("#task_modal").prop("hidden", false);
    $("#t_name").trigger("focus");
  });
  $("#t_name").on("input", function () { $(this).removeClass("bad"); });
  $("#task_cancel").on("click", function () { $("#task_modal").prop("hidden", true); });
  $("#task_save").on("click", function () {
    var name = $.trim($("#t_name").val());
    if (!name) { $("#t_name").addClass("bad"); return; }
    var data = { id: current.item.item_id, name: name, description: $("#t_desc").val(), duration_min: readMinutes($("#t_hours"), $("#t_minutes")) };
    callApi("task_add", data, "POST").then(function () {
      $("#task_modal").prop("hidden", true);
      showToast("Service Task added successfully.");
      refreshDetail();
    });
  });

  // ---- job sheets tab ----
  function drawSheets() {
    var $body = $("#sheet_rows").empty();
    $.each(current.jobSheets, function (i, j) {
      var $tr = $($.trim($("#sheet_row_template").html()));
      $tr.children().eq(0).text(j.name);
      $tr.find("button").data("id", j.job_sheet_id);
      $body.append($tr);
    });
    $("#sheets_none").prop("hidden", current.jobSheets.length > 0);
    $("#sheets_table").prop("hidden", current.jobSheets.length === 0);
  }
  $("#sheet_rows").on("click", "button", function () {
    var id = $(this).data("id");
    callApi("jobsheet_unlink", { id: current.item.item_id, job_sheet_id: id }, "POST").then(function () {
      showToast("Job sheet dissociated.");
      refreshDetail();
    });
  });
  function linkSheet(id) {
    callApi("jobsheet_link", { id: current.item.item_id, job_sheet_id: id }, "POST").then(function () {
      showToast("Job sheet associated successfully.");
      refreshDetail();
    });
  }
  $("#btn_assoc_sheet").on("click", function () {
    // the pop-up lists the job sheets that are not linked yet, and "+ New" at the end
    var linked = $.map(current.jobSheets, function (j) { return String(j.job_sheet_id); });
    var $pop = $("#pop_sheets").empty();
    $.each(jobSheets, function (i, j) {
      if (linked.indexOf(String(j.job_sheet_id)) >= 0) return;
      $("<div class='pop_item'></div>").text(j.name).data("id", j.job_sheet_id).appendTo($pop);
    });
    $pop.append("<div class='pop_item pop_new'>+ New</div>");
    openPopup($pop, $(this), true);
  });
  $("#pop_sheets").on("click", ".pop_item", function () {
    var $item = $(this);
    closePopups();
    if ($item.hasClass("pop_new")) openSheetModal(function (sheet) { linkSheet(sheet.job_sheet_id); });
    else linkSheet($item.data("id"));
  });


  /* ==========================================================
     7. MERGE PAGE
     ========================================================== */

  var MERGE_FIELDS = [["name", "Name"], ["type", "Type"], ["description", "Description"], ["unit", "Unit"], ["unit_price", "Unit Price"], ["sku", "SKU"], ["owner", "Product Owner"], ["created_at", "Created Time"]];
  var MERGE_PICK = ["name", "description", "unit", "unit_price", "sku"];

  function mergeCell(r, key) {
    if (key === "owner") return user.full_name;
    if (key === "unit_price") return money(r.unit_price);
    if (key === "created_at") return formatDate(r.created_at);
    return r[key] || "";
  }
  // one <tr> of the merge tables, with an optional first cell
  function mergeRowHtml(r, firstCell) {
    var $tr = $("<tr></tr>");
    if (firstCell) $tr.append(firstCell);
    $.each(MERGE_FIELDS, function (i, f) { $("<td></td>").text(mergeCell(r, f[0])).appendTo($tr); });
    return $tr;
  }

  function showMerge() {
    var master = current.item;
    merge = { master: master, chosen: [], checked: {}, step: 1, pick: {} };
    $("#merge_master").empty().append(mergeRowHtml(master));
    $("#merge_search").val("");
    $("#merge_step1").prop("hidden", false);
    $("#merge_step2").prop("hidden", true);
    $("#merge_next").text("Next");
    drawMergeRows();
  }
  function drawMergeRows() {
    var $body = $("#merge_rows").empty();
    if (!merge.chosen.length) {
      $body.append("<tr><td class='none' colspan='" + (MERGE_FIELDS.length + 1) + "'>No Records Found</td></tr>");
      return;
    }
    $.each(merge.chosen, function (i, r) {
      var $box = $("<td class='c'><input type='checkbox'></td>");
      $box.find("input").prop("checked", !!merge.checked[r.item_id]).data("id", r.item_id);
      $body.append(mergeRowHtml(r, $box));
    });
  }
  $("#merge_rows").on("change", "input", function () { merge.checked[$(this).data("id")] = this.checked; });

  // typing in "Search By Name" lists the records of the same type
  $("#merge_search").on("input", function () {
    var term = $.trim(this.value).toLowerCase();
    var $pop = $("#pop_merge_results").empty();
    if (!term) { closePopups(); return; }
    var ids = $.map(merge.chosen, function (c) { return c.item_id; });
    var found = 0;
    $.each(items, function (i, r) {
      if (r.type !== merge.master.type || r.item_id == merge.master.item_id) return;
      if (ids.indexOf(r.item_id) >= 0 || r.name.toLowerCase().indexOf(term) < 0) return;
      found++;
      $("<div class='pop_item'></div>").text(r.name).data("id", r.item_id).appendTo($pop);
    });
    if (!found) $pop.append($("<div class='pop_item'></div>").text('No results found for "' + $.trim(this.value) + '"'));
    openPopup($pop, $(this), false);
    $pop.css("min-width", $(this).outerWidth());
    $(this).trigger("focus");
  });
  $("#pop_merge_results").on("click", ".pop_item", function () {
    var id = $(this).data("id");
    if (!id) return;
    if (merge.chosen.length >= 5) { showToast("You can merge up to five records", true); return; }
    var r = findItem(id);
    merge.chosen.push(r);
    merge.checked[r.item_id] = true;
    $("#merge_search").val("");
    closePopups();
    drawMergeRows();
  });

  // step 2: pick the value to keep for each field
  function showMergeStep2(records) {
    merge.step = 2;
    merge.pick = {};
    var all = [merge.master].concat(records);
    var $head = $("#merge_pick_head").empty().append("<th>Field</th>");
    $.each(all, function (i) { $("<th></th>").text(i ? "Record " + i : "Master Record").appendTo($head); });
    var $body = $("#merge_pick_rows").empty();
    $.each(MERGE_FIELDS, function (i, f) {
      if (MERGE_PICK.indexOf(f[0]) < 0) return;
      merge.pick[f[0]] = merge.master.item_id;
      var $tr = $("<tr></tr>").append($("<td></td>").text(f[1]));
      $.each(all, function (k, r) {
        var $label = $("<label><input type='radio'> <span></span></label>");
        $label.find("input").attr("name", "pick_" + f[0]).val(r.item_id).prop("checked", k === 0);
        $label.find("span").text(mergeCell(r, f[0]) || "-");
        $("<td></td>").append($label).appendTo($tr);
      });
      $body.append($tr);
    });
    $("#merge_step1").prop("hidden", true);
    $("#merge_step2").prop("hidden", false);
    $("#merge_next").text("Merge");
  }
  $("#merge_pick_rows").on("change", "input", function () { merge.pick[this.name.replace("pick_", "")] = this.value; });

  $("#merge_cancel").on("click", function () {
    if (merge.step === 2) {
      $("#merge_step1").prop("hidden", false);
      $("#merge_step2").prop("hidden", true);
      $("#merge_next").text("Next");
      merge.step = 1;
      return;
    }
    location.hash = "#/view/" + merge.master.item_id;
  });
  $("#merge_next").on("click", function () {
    var records = $.grep(merge.chosen, function (r) { return merge.checked[r.item_id]; });
    if (!records.length) { showToast("Choose at least one record to merge", true); return; }
    if (merge.step === 1) { showMergeStep2(records); return; }
    var data = { master: merge.master.item_id, ids: $.map(records, function (r) { return r.item_id; }), values: merge.pick };
    callApi("item_merge", data, "POST").then(loadItems).then(function () {
      showToast("Records merged successfully.");
      location.hash = "#/view/" + merge.master.item_id;
    });
  });


  /* ==========================================================
     8. IMPORT PAGE
     ========================================================== */

  // splits the text of a .csv file into rows of cells (understands "quoted, cells")
  function parseCsv(text) {
    var rows = [], row = [], cell = "", inQuotes = false;
    text = text.replace(/^﻿/, "");
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') inQuotes = false;
        else cell += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.join("").trim() !== ""; });
  }

  function showImport() {
    imp = { file: null, rows: null, step: 1, map: {} };
    $("#csv_name").text("Drag and drop your file here");
    showImportStep(1);
  }
  function showImportStep(step) {
    imp.step = step;
    $("#import_step1").prop("hidden", step !== 1);
    $("#import_step2").prop("hidden", step !== 2);
    $("#import_step3").prop("hidden", step !== 3);
    $(".steps span").removeClass("on").filter("[data-step='" + step + "']").addClass("on");
    $("#import_next").text(step === 2 ? "Import" : "Next").toggle(step < 3).prop("disabled", step === 1 && !imp.rows);
    $("#import_cancel").toggle(step < 3);
  }

  // a file was chosen or dropped
  function takeCsv(file) {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { showToast("Only .csv files are supported", true); return; }
    if (file.size > 5 * 1024 * 1024) { showToast("File size should not exceed 5MB", true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var rows = parseCsv(String(reader.result));
      if (rows.length < 2) { showToast("The file has no records to import", true); return; }
      imp.file = file;
      imp.rows = rows;
      $("#csv_name").text(file.name + " (" + (rows.length - 1) + " records)");
      showImportStep(1);
    };
    reader.readAsText(file);
  }
  $("#btn_choose_csv").on("click", function () { $("#csv_picker")[0].click(); });
  $("#csv_picker").on("change", function () { takeCsv(this.files[0]); this.value = ""; });
  $("#import_drop").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
    .on("dragleave", function () { $(this).removeClass("over"); })
    .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); takeCsv(e.originalEvent.dataTransfer.files[0]); });
  $("#btn_sample").on("click", function () {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["Name,Type,Description,Unit,Unit Price,SKU\n"], { type: "text/csv" }));
    a.download = "services_and_parts_sample.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // step 2: one drop-down per field, pre-selected when a column has the same name
  function showMapStep() {
    var headers = $.map(imp.rows[0], function (h) { return $.trim(h); });
    $(".map_select").each(function () {
      var $select = $(this);
      var field = $select.data("field");
      var label = $select.closest("tr").children("td").first().text().replace("*", "").trim().toLowerCase();
      $select.empty().append("<option value=''>-None-</option>");
      $.each(headers, function (i, h) { if (h) $select.append($("<option></option>").val(h).text(h)); });
      var same = $.grep(headers, function (h) { return h.toLowerCase() === label; })[0];
      $select.val(same || "");
    });
    showImportStep(2);
  }
  function runImport() {
    var missing = $(".map_select[data-required='1']").filter(function () { return !this.value; }).first();
    if (missing.length) {
      showToast("Map the mandatory field: " + missing.closest("tr").children("td").first().text().replace("*", "").trim(), true);
      return;
    }
    var headers = $.map(imp.rows[0], function (h) { return $.trim(h); });
    var picked = {};
    $(".map_select").each(function () { picked[$(this).data("field")] = this.value; });
    var rows = [];
    $.each(imp.rows.slice(1), function (i, r) {
      var o = {};
      $.each(picked, function (field, header) {
        o[field] = header ? $.trim(r[headers.indexOf(header)] || "") : "";
      });
      rows.push(o);
    });
    callApi("item_import", { rows: rows }, "POST").then(function (res) {
      return loadItems().then(function () {
        $("#import_result").text(res.added + " record(s) imported, " + res.skipped + " skipped.");
        showImportStep(3);
      });
    });
  }
  $("#import_next").on("click", function () { if (imp.step === 1) showMapStep(); else runImport(); });
  $("#import_cancel").on("click", function () {
    askConfirm("Exit Data Import?", "Uploaded files will be permanently deleted and data import will be discarded. Do you want to exit?", "Yes, Exit", function () {
      location.hash = "#/";
    });
  });
  $("#import_done").on("click", function () { location.hash = "#/"; });


  /* ==========================================================
     9. ROUTING AND START-UP
     ========================================================== */

  // shows one of the page sections
  function showOnly(name) {
    $("#empty_page").prop("hidden", name !== "empty");
    $("#list_page").prop("hidden", name !== "list");
    $("#detail_page").prop("hidden", name !== "detail");
    $("#merge_page").prop("hidden", name !== "merge");
    $("#import_page").prop("hidden", name !== "import");
    var listCrumb = name === "empty" || name === "list";
    $("#crumb_list").prop("hidden", !listCrumb);
    $("#crumb_detail").prop("hidden", listCrumb);
  }

  function showListPage() {
    current = null;
    document.title = "Services And Parts - Zoho FSM";
    if (!items.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // the address bar decides the page: #/ list, #/view/5 record, #/merge/5, #/import
  function route() {
    closePopups();
    $("#item_drawer, .modal_wrap").prop("hidden", true);
    var match = /^#\/(view|merge)\/(\d+)$/.exec(location.hash);
    if (match) {
      loadItem(match[2]).then(function () {
        if (match[1] === "merge") { showOnly("merge"); showMerge(); }
        else { showOnly("detail"); showDetail(); }
      }, function () { location.hash = "#/"; });
    } else if (location.hash === "#/import") {
      current = null;
      showOnly("import");
      showImport();
    } else {
      showListPage();
    }
  }
  $(window).on("hashchange", route);

  // start: who is signed in -> load the records -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadItems();
  }).then(function () {
    route();
    // Price Books and Contacts send "Service" or "Goods" here to open the create form straight away
    var pending = sessionStorage.getItem("fsm_create");
    if (pending) {
      sessionStorage.removeItem("fsm_create");
      openForm("create", pending);
    }
  });

});
