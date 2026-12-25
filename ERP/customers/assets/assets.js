// Customers > Assets
// Everything on this page is plain jQuery. The markup lives in assets.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Asset list (filter, sort, paging, delete)
//   5. Create / edit asset form
//   6. Lookups (service and part, parent asset, contact, address) and the calendar
//   7. Asset detail page
//   8. Import page
//   9. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "assets.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Setups/setups.html";
  var CONTACTS_PAGE = "../contacts/contacts.html";

  var DATE_FIELDS = ["ordered_date", "installation_date", "purchased_date", "warranty_expiration"];
  var TEXT_LIMITS = { name: 120, asset_number: 255, giai: 255, description: 2000 };

  var user = null;          // the signed-in person (from assets.php?action=me)
  var assets = [];          // every asset of this account (from action=list)
  var openToast = null;     // timer that hides the toast

  // list page state
  var filters = {};         // {name: "ac", contact_name: "ravi"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var view = "all";         // list view: all, child, mine or primary
  var VIEW_NAMES = { all: "All Assets", child: "Child Assets", mine: "My Assets", primary: "Primary Assets" };
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked

  // detail page state
  var currentId = 0;
  var detail = null;
  var NOTE_OWNER_KEY = "asset_id";            // what note_save is told the note belongs to

  // form state (create / edit drawer), lookup window state, confirm window, import
  var form = {};
  var lookup = {};
  var confirmAction = null;
  var imp = {};


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to assets.php ----
  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false.
  function callApi(action, data, method, files) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      $.each(files || [], function (i, f) { body.append("files[]", f); });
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
  // a click anywhere else closes the pop-ups, the type-ahead lists and the calendar
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
    if (!$(e.target).closest(".as_lk").length) $(".as_lk .ac_list").prop("hidden", true);
    if (!$(e.target).closest("#calendar, .as_date").length) $("#calendar").prop("hidden", true);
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

  // ---- dates ----
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function two(n) { return ("0" + n).slice(-2); }
  // "2026-12-18 08:35:00" -> "Dec 18, 2026 08:35 AM"
  function formatDateTime(text) {
    var p = String(text).split(/[- :]/);
    var d = new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
    var hours = d.getHours();
    return MONTHS[d.getMonth()] + " " + two(d.getDate()) + ", " + d.getFullYear() + " " +
      two(hours % 12 || 12) + ":" + two(d.getMinutes()) + (hours < 12 ? " AM" : " PM");
  }
  // "2026-12-18" -> "Dec 18, 2026" ("" stays "")
  function formatDay(ymd) {
    if (!ymd) return "";
    var p = String(ymd).split("-");
    return MONTHS[p[1] - 1] + " " + p[2] + ", " + p[0];
  }
  function ymdOf(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }

  // ---- text helpers ----
  function orDash(value) { return value ? value : "--"; }
  function companyText(row) { return row && row.company_id ? (row.company_name || "Company " + row.company_id) : ""; }

  // "12 Anna Salai, Chennai, Tamil Nadu 600002, India"
  function addressLines(a) {
    var stateZip = [a.state, a.zip_code].filter(Boolean).join(" ");
    var cityLine = [a.city, stateZip].filter(Boolean).join(", ");
    return [a.street_1, a.street_2, cityLine, a.country].filter(Boolean);
  }
  function addressOneLine(a) { return addressLines(a).join(", "); }
  // the "Address" column of an asset row: name of the address and its lines
  function assetAddress(row) {
    if (!row.address_name) return "";
    var line = addressOneLine(row);
    return line ? row.address_name + " - " + line : row.address_name;
  }

  // every ".owner_name" / ".user_letter" on the page shows the signed-in person
  function showUserEverywhere() {
    if (!user) return;
    $(".owner_name").text(user.full_name);
    $(".owner_email").text(user.email);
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
  $("#quick_contact").on("click", function () { closePopups(); location.href = CONTACTS_PAGE; });
  $("#quick_asset").on("click", function () { closePopups(); openForm(null); });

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
    if ($("#calendar:visible").length) { $("#calendar").prop("hidden", true); return; }
    if ($(".as_lk .ac_list:visible").length) { $(".as_lk .ac_list").prop("hidden", true); return; }
    var $sub = $(".sub_drawer:visible");
    if ($sub.length) { $sub.prop("hidden", true); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#view_drawer:visible").length) { $("#view_drawer").prop("hidden", true); return; }
    if ($("#asset_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. ASSET LIST
     ========================================================== */

  function loadAssets() {
    return callApi("list", {}, "GET").then(function (res) { assets = res.rows; customViews = res.views || []; });
  }

  // every column the table can show: [key, title, width]
  var COLUMNS = [
    ["name", "Asset Name", 200], ["asset_number", "Asset Number", 150], ["parent_name", "Parent Asset", 180], ["item_name", "Service And Part", 180],
    ["contact_name", "Contact", 180], ["company", "Company", 150], ["address", "Address", 230], ["owner", "Asset Owner", 180], ["created_at", "Created Time", 190],
    ["description", "Description", 230], ["giai", "GIAI", 180], ["ordered_date", "Ordered Date", 140], ["installation_date", "Installation Date", 150],
    ["purchased_date", "Purchased Date", 150], ["warranty_expiration", "Warranty Expiration", 170], ["modified_at", "Modified Time", 190]
  ];
  var DEFAULT_COLUMNS = ["name", "asset_number", "item_name", "contact_name", "company", "address", "owner", "created_at"];
  var DATE_KEYS = DATE_FIELDS.concat(["created_at", "modified_at"]);
  var TEXT_OPS = ["contains", "doesn't contains", "is", "isn't", "starts with", "ends with", "is empty", "is not empty"];
  var DATE_OPS = ["in the last", "due in", "On", "before", "after", "between", "Today", "Yesterday", "This Week", "This Month",
    "Last Week", "Last Month", "This Year", "is empty", "is not empty"];
  var NO_VALUE_OPS = ["is empty", "is not empty", "Today", "Yesterday", "This Week", "This Month", "Last Week", "Last Month", "This Year"];

  var customViews = [];
  var columnKeys = DEFAULT_COLUMNS.slice();   // columns shown now, in order
  var widths = {};                            // dragged column widths
  var wrapText = false;
  var advanced = [];                          // advanced filter rows
  var advancedMode = false;

  function columnByKey(key) {
    var found = $.grep(COLUMNS, function (c) { return c[0] === key; })[0];
    return { key: found[0], label: found[1], width: found[2] };
  }

  // the raw value of a column (used for filtering and sorting)
  function columnValue(a, key) {
    if (key === "company") return companyText(a);
    if (key === "address") return assetAddress(a);
    if (key === "owner") return user ? user.full_name : "";
    if (key === "created_text") return formatDateTime(a.created_at);
    return a[key] || "";
  }
  // the text shown in a cell
  function columnText(a, key) {
    var value = columnValue(a, key);
    if (!value) return "";
    if (key === "created_at" || key === "modified_at") return formatDateTime(value);
    if (DATE_FIELDS.indexOf(key) >= 0) return formatDay(value);
    return String(value);
  }

  // ---- filtering ----
  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function rowMatches(a, r) {
    var raw = String(columnValue(a, r.field));
    var op = r.op;
    if (op === "is empty") return raw === "";
    if (op === "is not empty") return raw !== "";
    if (DATE_KEYS.indexOf(r.field) >= 0) {
      if (raw === "") return false;
      var day = startOfDay(parseStamp(raw));
      var today = startOfDay(new Date());
      var weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay());
      var days = Math.round((today - day) / 86400000);
      var n = parseInt(r.value, 10) || 0;
      if (op === "Today") return days === 0;
      if (op === "Yesterday") return days === 1;
      if (op === "This Week") return day >= weekStart && day <= today;
      if (op === "Last Week") { var ls = new Date(weekStart); ls.setDate(ls.getDate() - 7); return day >= ls && day < weekStart; }
      if (op === "This Month") return day.getMonth() === today.getMonth() && day.getFullYear() === today.getFullYear();
      if (op === "Last Month") { var lm = new Date(today.getFullYear(), today.getMonth() - 1, 1); return day.getMonth() === lm.getMonth() && day.getFullYear() === lm.getFullYear(); }
      if (op === "This Year") return day.getFullYear() === today.getFullYear();
      if (op === "in the last") return days >= 0 && days <= n;
      if (op === "due in") return days <= 0 && -days <= n;
      if (!r.value) return true;
      var v1 = startOfDay(parseStamp(r.value));
      if (op === "On") return +day === +v1;
      if (op === "before") return day < v1;
      if (op === "after") return day > v1;
      return r.value2 ? day >= v1 && day <= startOfDay(parseStamp(r.value2)) : day >= v1;
    }
    var text = raw.toLowerCase();
    var want = String(r.value || "").toLowerCase();
    if (op === "contains") return text.indexOf(want) >= 0;
    if (op === "doesn't contains") return text.indexOf(want) < 0;
    if (op === "is") return text === want;
    if (op === "isn't") return text !== want;
    if (op === "starts with") return text.indexOf(want) === 0;
    return want === "" || text.slice(-want.length) === want;
  }

  // assets that pass the view and the filter panel, in the chosen order
  function visibleAssets() {
    var rules = [];
    var custom = currentCustomView();
    if (custom) rules = rules.concat(JSON.parse(custom.criteria || "[]"));
    if (advancedMode) rules = rules.concat(advanced);
    else $.each(filters, function (key, wanted) { if (wanted) rules.push({ field: key, op: "contains", value: wanted }); });
    var rows = assets.filter(function (a) {
      // Child = has a parent, Primary = has no parent, My = owned by the signed-in person (every asset here is)
      if (view === "child" && !a.parent_asset_id) return false;
      if (view === "primary" && a.parent_asset_id) return false;
      return rules.every(function (r) { return rowMatches(a, r); });
    });
    if (sortKey) {
      rows.sort(function (a, b) {
        var x = String(columnValue(a, sortKey));
        var y = String(columnValue(b, sortKey));
        return sortDir * x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
      });
    }
    return rows;
  }

  function selectedIds() { return Object.keys(selected); }

  // ---- drawing the table ----
  function drawHead() {
    var $row = $("#head_row").empty();
    var $cols = $("#col_group").empty();
    $row.append("<th class='chk'><input type='checkbox' id='chk_all' aria-label='Select all'></th>");
    $cols.append("<col style='width:31px'>");
    $.each(columnKeys, function (i, key) {
      var col = columnByKey(key);
      var $th = $("<th class='sortable'></th>").attr("data-sort", key);
      var $in = $("<div class='th_in'></div>").append($("<span class='th_label'></span>").text(col.label));
      if (i === 0) { $th.addClass("pinned").css("left", "31px"); $in.append("<i class='bi bi-pin-angle'></i>"); }
      $in.append("<i class='sort_icon bi " + (sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "") + "'></i>");
      $th.append($in, "<span class='rz' data-key='" + key + "'></span>");
      $row.append($th);
      $cols.append($("<col>").css("width", (widths[key] || col.width) + "px"));
    });
    $row.append("<th class='cm'><button type='button' class='icon_btn sm' id='btn_col_menu' aria-label='Column options'><i class='bi bi-sliders2'></i></button></th>");
    $cols.append("<col style='width:40px'>");
    $("#asset_table").toggleClass("wrap", wrapText);
  }

  function drawList() {
    var rows = visibleAssets();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);
    drawHead();

    var $body = $("#asset_rows").empty();
    $.each(pageRows, function (i, a) {
      var $tr = $("<tr></tr>").data("id", a.asset_id).toggleClass("selected", !!selected[a.asset_id]);
      $tr.append($("<td class='chk'></td>").append($("<input type='checkbox' class='row_chk' aria-label='Select row'>").prop("checked", !!selected[a.asset_id])));
      $.each(columnKeys, function (j, key) {
        var text = columnText(a, key);
        var $td = $("<td></td>").text(text).attr("title", text);
        if (j === 0) $td.addClass("first pinned").css("left", "31px");
        $tr.append($td);
      });
      $tr.append("<td></td>");
      $body.append($tr);
    });
    $("#no_rows").prop("hidden", pageRows.length > 0);

    // "select all" box is ticked when every row on this page is ticked
    $("#chk_all").prop("checked", pageRows.length > 0 && pageRows.every(function (a) { return selected[a.asset_id]; }));

    // footer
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

  // ---- simple filter ----
  $("#filter").on("input", "input[data-filter]", function () {
    filters[$(this).data("filter")] = this.value.trim();
    pageNo = 1;
    selected = {};
    drawList();
  });
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  // ---- one filter row: operator + value (advanced filter and custom views) ----
  var FILTER_KEYS = ["name", "asset_number", "giai", "item_name", "contact_name", "company", "address", "created_at",
    "description", "installation_date", "modified_at", "ordered_date", "owner", "parent_name", "purchased_date", "warranty_expiration"];

  function fillOperator($op, key, current) {
    var ops = DATE_KEYS.indexOf(key) >= 0 ? DATE_OPS : TEXT_OPS;
    $op.empty();
    $.each(ops, function (i, o) { $("<option></option>").val(o).text(o).appendTo($op); });
    $op.val(ops.indexOf(current) >= 0 ? current : ops[0]);
  }
  function drawValueBox($box, key, op, value, value2) {
    $box.empty();
    if (NO_VALUE_OPS.indexOf(op) >= 0) return;
    var date = DATE_KEYS.indexOf(key) >= 0;
    if (date && (op === "in the last" || op === "due in")) {
      $box.append($("<input class='inp v1' type='number' min='0' placeholder='Days'>").val(value || ""));
    } else if (date) {
      $box.append($("<input class='inp v1' type='date'>").val(value || ""));
      if (op === "between") $box.append($("<input class='inp v2' type='date'>").val(value2 || ""));
    } else {
      $box.append($("<input class='inp v1' placeholder='Type here' autocomplete='off'>").val(value || ""));
    }
  }

  // ---- advanced filter ----
  function drawAdvFields() {
    var term = $.trim($("#adv_search").val()).toLowerCase();
    var $box = $("#adv_fields").empty();
    $.each(FILTER_KEYS, function (i, key) {
      var label = columnByKey(key).label;
      if (term && label.toLowerCase().indexOf(term) < 0) return;
      var row = $.grep(advanced, function (r) { return r.field === key; })[0];
      var $item = $("<div class='adv_item'></div>").attr("data-field", key);
      $item.append($("<label class='adv_check'></label>").append($("<input type='checkbox' class='adv_on'>").prop("checked", !!row), $("<span></span>").text(label)));
      if (row) {
        var $op = $("<select class='inp adv_op'></select>");
        fillOperator($op, key, row.op);
        $item.append($op, $("<div class='adv_val'></div>"));
        drawValueBox($item.find(".adv_val"), key, $op.val(), row.value, row.value2);
      }
      $box.append($item);
    });
  }
  // the ticked rows; rows hidden by the search keep their values
  function readAdvanced() {
    var keep = [];
    $("#adv_fields .adv_item").each(function () {
      var $it = $(this);
      if (!$it.find(".adv_on").prop("checked")) return;
      keep.push({ field: $it.data("field"), op: $it.find(".adv_op").val() || "contains", value: $it.find(".v1").val() || "", value2: $it.find(".v2").val() || "" });
    });
    return keep.concat(advanced.filter(function (r) { return !$("#adv_fields .adv_item[data-field='" + r.field + "']").length; }));
  }
  $("#btn_adv_on").on("click", function () {
    $("#filter_simple").prop("hidden", true);
    $("#filter_adv").prop("hidden", false);
    drawAdvFields();
  });
  $("#btn_adv_off").on("click", function () {
    $("#filter_adv").prop("hidden", true);
    $("#filter_simple").prop("hidden", false);
    advancedMode = false;
    pageNo = 1;
    drawList();
  });
  $("#adv_search").on("input", function () { advanced = readAdvanced(); drawAdvFields(); });
  $("#adv_fields").on("change", ".adv_on", function () { advanced = readAdvanced(); drawAdvFields(); });
  $("#adv_fields").on("change", ".adv_op", function () {
    var $it = $(this).closest(".adv_item");
    drawValueBox($it.find(".adv_val"), $it.data("field"), this.value, "", "");
  });
  $("#adv_clear").on("click", function () {
    advanced = [];
    advancedMode = false;
    $("#adv_search").val("");
    $("#adv_fields").empty();
    drawAdvFields();
    pageNo = 1;
    drawList();
  });
  $("#adv_apply").on("click", function () {
    advanced = readAdvanced();
    advancedMode = advanced.length > 0;
    pageNo = 1;
    selected = {};
    drawList();
  });

  // ---- sorting, ticking rows, paging ----
  $("#asset_table").on("click", "th.sortable", function (e) {
    if ($(e.target).hasClass("rz")) return;
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });
  $("#asset_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#asset_table").on("change", "#chk_all", function () {
    var tick = this.checked;
    $("#asset_rows tr").each(function () {
      var id = $(this).data("id");
      if (tick) selected[id] = true; else delete selected[id];
    });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });
  $("#asset_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // ---- column size (drag the right edge of a title) ----
  $("#asset_table").on("mousedown", ".rz", function (e) {
    e.preventDefault();
    e.stopPropagation();
    var key = $(this).data("key");
    var startX = e.pageX;
    var startW = widths[key] || columnByKey(key).width;
    $(document).on("mousemove.rz", function (ev) {
      widths[key] = Math.max(70, startW + ev.pageX - startX);
      $("#col_group col").eq(columnKeys.indexOf(key) + 1).css("width", widths[key] + "px");
    }).on("mouseup.rz", function () { $(document).off(".rz"); });
  });

  // ---- column menu: Manage Column, Reset Column Size, Wrap Text ----
  var colDraft = [];
  $("#asset_table").on("click", "#btn_col_menu", function () {
    $("#col_reset").toggleClass("off", $.isEmptyObject(widths));
    openPopup($("#pop_col_menu"), $(this), true);
  });
  $("#col_reset").on("click", function () { closePopups(); widths = {}; drawList(); });
  $("#col_wrap").on("click", function () { closePopups(); wrapText = !wrapText; drawList(); });
  $("#col_manage").on("click", function () {
    colDraft = columnKeys.slice();
    $("#cols_search").val("");
    drawColsList();
    openPopup($("#pop_cols"), $("#btn_col_menu"), true);
  });
  function drawColsList() {
    var term = $.trim($("#cols_search").val()).toLowerCase();
    var $list = $("#cols_list").empty();
    // the ticked columns first, in their order, then the rest
    var order = colDraft.concat($.map(COLUMNS, function (c) { return colDraft.indexOf(c[0]) < 0 ? c[0] : null; }));
    $.each(order, function (i, key) {
      var col = columnByKey(key);
      if (term && col.label.toLowerCase().indexOf(term) < 0) return;
      var $row = $("<div class='col_row' draggable='true'></div>").attr("data-key", key);
      $row.append("<i class='bi bi-grip-vertical grip'></i>");
      $row.append($("<label></label>").append($("<input type='checkbox'>").prop("checked", colDraft.indexOf(key) >= 0).prop("disabled", key === "name"), $("<span></span>").text(col.label)));
      $list.append($row);
    });
  }
  $("#cols_search").on("input", drawColsList);
  $("#cols_list").on("change", "input", function () {
    var key = $(this).closest(".col_row").data("key");
    if (this.checked) colDraft.push(key); else colDraft = colDraft.filter(function (k) { return k !== key; });
  });
  var dragKey = "";
  $("#cols_list").on("dragstart", ".col_row", function () { dragKey = $(this).data("key"); })
    .on("dragover", ".col_row", function (e) { e.preventDefault(); })
    .on("drop", ".col_row", function (e) {
      e.preventDefault();
      var to = $(this).data("key");
      if (!dragKey || dragKey === to || to === "name" || colDraft.indexOf(dragKey) < 0 || colDraft.indexOf(to) < 0) return;
      colDraft.splice(colDraft.indexOf(dragKey), 1);
      colDraft.splice(colDraft.indexOf(to), 0, dragKey);
      drawColsList();
    });
  $("#cols_cancel").on("click", closePopups);
  $("#cols_apply").on("click", function () { columnKeys = colDraft.slice(); closePopups(); drawList(); });

  // ---- views: the four default ones and the custom ones ----
  function currentCustomView() {
    return $.grep(customViews, function (v) { return "c" + v.view_id === view; })[0];
  }
  function drawViewItems() {
    var term = $.trim($("#view_search").val()).toLowerCase();
    var $box = $("#view_items").empty();
    function add(id, name, custom) {
      if (term && name.toLowerCase().indexOf(term) < 0) return;
      var $it = $("<div class='pop_item view_item'></div>").attr("data-view", id).toggleClass("on", view === id).append($("<span></span>").text(name));
      if (custom) $it.append("<i class='bi bi-trash view_del' title='Delete view'></i>");
      $box.append($it);
    }
    $box.append("<div class='pop_title'>DEFAULT VIEWS</div>");
    $.each(VIEW_NAMES, function (id, name) { add(id, name, false); });
    if (customViews.length) $box.append("<div class='pop_title'>CUSTOM VIEWS</div>");
    $.each(customViews, function (i, v) { add("c" + v.view_id, v.name, true); });
  }
  function applyView(id) {
    view = id;
    var custom = currentCustomView();
    if (!custom && !VIEW_NAMES[id]) view = "all";
    var cols = custom ? JSON.parse(custom.columns_json || "[]") : [];
    columnKeys = cols.length ? cols : DEFAULT_COLUMNS.slice();
    // Child Assets also shows the Parent Asset column, after Asset Number
    if (view === "child") columnKeys.splice(2, 0, "parent_name");
    $("#btn_view span").text(custom ? custom.name : VIEW_NAMES[view]);
    selected = {};
    pageNo = 1;
    drawList();
  }
  $("#btn_view").on("click", function () {
    $("#view_search").val("");
    drawViewItems();
    openPopup($("#pop_view"), $(this), false);
  });
  $("#view_search").on("input", drawViewItems);
  $("#view_items").on("click", ".view_item", function (e) {
    if ($(e.target).hasClass("view_del")) return;
    closePopups();
    applyView(String($(this).data("view")));
  });
  $("#view_items").on("click", ".view_del", function (e) {
    e.stopPropagation();
    var id = String($(this).closest(".view_item").data("view"));
    closePopups();
    askConfirm("Delete Custom View", "Are you sure you want to delete this custom view?", "Delete", function () {
      callApi("view_delete", { view_id: id.slice(1) }, "POST").then(function () {
        showToast("Custom view deleted successfully.");
        return loadAssets();
      }).then(function () { applyView(view === id ? "all" : view); });
    });
  });

  // ---- Create Custom View ----
  var vw = { criteria: [], columns: [] };
  $("#btn_new_view").on("click", function () {
    closePopups();
    var $source = $("#vt_source").empty().prop("hidden", true);
    $.each(VIEW_NAMES, function (id, name) { $("<option></option>").val(id).text(name).appendTo($source); });
    $.each(customViews, function (i, v) { $("<option></option>").val("c" + v.view_id).text(v.name).appendTo($source); });
    $("input[name='vt'][value='scratch']").prop("checked", true);
    $("#viewtype_modal").prop("hidden", false);
  });
  $("input[name='vt']").on("change", function () { $("#vt_source").prop("hidden", $("input[name='vt']:checked").val() !== "clone"); });
  $("#vt_cancel").on("click", function () { $("#viewtype_modal").prop("hidden", true); });
  $("#vt_create").on("click", function () {
    $("#viewtype_modal").prop("hidden", true);
    var criteria = [], cols = ["name"];
    if ($("input[name='vt']:checked").val() === "clone") {
      var id = $("#vt_source").val();
      var source = $.grep(customViews, function (v) { return "c" + v.view_id === id; })[0];
      criteria = source ? JSON.parse(source.criteria || "[]") : [];
      cols = source ? JSON.parse(source.columns_json || "[]") : DEFAULT_COLUMNS.slice();
    }
    vw = { criteria: criteria.length ? criteria : [{ field: "name", op: "contains", value: "", value2: "" }], columns: cols.length ? cols : ["name"] };
    $("#vw_name").val("").removeClass("bad");
    $("#e_vw_name").prop("hidden", true);
    $("#vw_col_search").val("");
    drawViewCriteria();
    drawViewColumns();
    $("#view_drawer").prop("hidden", false);
    $("#vw_name").trigger("focus");
  });
  function drawViewCriteria() {
    var $box = $("#vw_criteria").empty();
    $.each(vw.criteria, function (i, r) {
      var $row = $("<div class='vw_row'></div>").attr("data-i", i);
      var $field = $("<select class='inp vw_field'></select>");
      $.each(FILTER_KEYS, function (j, key) { $("<option></option>").val(key).text(columnByKey(key).label).appendTo($field); });
      $field.val(r.field);
      var $op = $("<select class='inp vw_op'></select>");
      fillOperator($op, r.field, r.op);
      var $val = $("<span class='vw_val'></span>");
      drawValueBox($val, r.field, $op.val(), r.value, r.value2);
      $row.append($field, $op, $val, $("<button type='button' class='icon_btn sm vw_rm' aria-label='Remove criteria'><i class='bi bi-x-lg'></i></button>"));
      $box.append($row);
    });
  }
  function readViewCriteria() {
    return $("#vw_criteria .vw_row").map(function () {
      var $r = $(this);
      return { field: $r.find(".vw_field").val(), op: $r.find(".vw_op").val(), value: $r.find(".v1").val() || "", value2: $r.find(".v2").val() || "" };
    }).get();
  }
  $("#vw_criteria").on("change", ".vw_field, .vw_op", function () { vw.criteria = readViewCriteria(); drawViewCriteria(); });
  $("#vw_criteria").on("click", ".vw_rm", function () {
    var i = $(this).closest(".vw_row").data("i");
    vw.criteria = readViewCriteria();
    vw.criteria.splice(i, 1);
    drawViewCriteria();
  });
  $("#vw_add_criteria").on("click", function () {
    vw.criteria = readViewCriteria();
    vw.criteria.push({ field: "name", op: "contains", value: "", value2: "" });
    drawViewCriteria();
  });
  function drawViewColumns() {
    var term = $.trim($("#vw_col_search").val()).toLowerCase();
    var $a = $("#vw_available").empty(), $s = $("#vw_selected").empty();
    $.each(COLUMNS, function (i, c) {
      if (vw.columns.indexOf(c[0]) >= 0 || (term && c[1].toLowerCase().indexOf(term) < 0)) return;
      $a.append($("<div class='vw_item' title='Click to select'></div>").attr("data-key", c[0]).text(c[1]));
    });
    $.each(vw.columns, function (i, key) {
      $s.append($("<div class='vw_item'></div>").attr("data-key", key).toggleClass("locked", key === "name").text(columnByKey(key).label));
    });
  }
  $("#vw_col_search").on("input", drawViewColumns);
  $("#vw_available").on("click", ".vw_item", function () { vw.columns.push($(this).data("key")); drawViewColumns(); });
  $("#vw_selected").on("click", ".vw_item", function () {
    var key = $(this).data("key");
    if (key === "name") return;                       // Asset Name is always selected
    vw.columns = vw.columns.filter(function (k) { return k !== key; });
    drawViewColumns();
  });
  $("#view_close, #view_cancel").on("click", function () { $("#view_drawer").prop("hidden", true); });
  $("#view_save").on("click", function () {
    var name = $.trim($("#vw_name").val());
    if (!name) { $("#vw_name").addClass("bad"); $("#e_vw_name").text("Name is mandatory").prop("hidden", false); return; }
    var criteria = readViewCriteria().filter(function (r) { return NO_VALUE_OPS.indexOf(r.op) >= 0 || r.value !== ""; });
    callApi("view_save", { name: name, criteria: criteria, columns: vw.columns }, "POST").then(function (res) {
      $("#view_drawer").prop("hidden", true);
      showToast("Custom view created successfully.");
      return loadAssets().then(function () { applyView("c" + res.view_id); });
    });
  });
  $("#vw_name").on("input", function () { $(this).removeClass("bad"); $("#e_vw_name").prop("hidden", true); });

  // ---- delete and mass update of ticked rows ----
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function () {
        selected = {};
        return loadAssets();
      }).then(function () {
        showToast(ids.length > 1 ? "Records Deleted Successfully" : "Record Deleted Successfully");
        showListPage();
      });
    });
  });
  $("#btn_mass_update").on("click", function () {
    $("#mu_field").val("");
    $("#mu_val_wrap").prop("hidden", true);
    $("#mass_update_modal").prop("hidden", false);
  });
  $("#mu_field").on("change", function () {
    $("#mu_val_wrap").prop("hidden", !this.value);
    $("#mu_val").attr("type", DATE_FIELDS.indexOf(this.value) >= 0 ? "date" : "text").val("").removeClass("bad");
    $("#mu_err").prop("hidden", true);
  });
  $("#mu_val").on("input", function () { $(this).removeClass("bad"); $("#mu_err").prop("hidden", true); });
  $("#mu_cancel").on("click", function () { $("#mass_update_modal").prop("hidden", true); });
  $("#mu_save").on("click", function () {
    var field = $("#mu_field").val();
    if (!field) return;
    function bad(message) { $("#mu_val").addClass("bad"); $("#mu_err").text(message).prop("hidden", false); }
    var value = $.trim($("#mu_val").val());
    if (!value) { bad("Please enter vaild value"); return; }
    callApi("mass_update", { ids: selectedIds(), field: field, value: value }, "POST").then(function () {
      $("#mass_update_modal").prop("hidden", true);
      showToast("Records updated successfully.");
      selected = {};
      return loadAssets().then(drawList);
    }, function (res) {
      if (res && res.errors && res.errors.value) bad(res.errors.value);
    });
  });

  // create buttons (empty page and list page), import
  $(".create_asset").on("click", function () { openForm(null); });
  $("#btn_list_more").on("click", function () { openPopup($("#pop_list_more"), $(this), true); });
  $("#btn_import, #more_import").on("click", function () { closePopups(); location.hash = "#/import"; });


  /* ==========================================================
     5. CREATE / EDIT ASSET FORM
     ========================================================== */

  // the four lookup boxes: which list they pick from and how a picked row is named
  var PICKS = {
    part: { input: "#item_id", idKey: "item_id", label: function (r) { return r.name; } },
    parent: { input: "#parent_asset_id", idKey: "asset_id", label: function (r) { return r.name; } },
    contact: { input: "#contact_id", idKey: "contact_id", label: function (r) { return r.short_name; } },
    address: { input: "#address_id", idKey: "address_id", label: function (r) { return r.address_name; } }
  };

  // asset = null for a new asset; preset = values for a new one (e.g. {parent: asset}); afterSave(id) runs after saving
  function openForm(asset, preset, afterSave, clone) {
    var a = asset || {};
    form = {
      editing: !!asset && !clone,
      clone: !!clone,
      asset: a,
      afterSave: afterSave,
      saving: false,
      parts: [], contacts: [], addresses: [],
      picked: {
        part: a.item_id && a.item_name ? { id: String(a.item_id), label: a.item_name } : null,
        parent: a.parent_asset_id && a.parent_name ? { id: String(a.parent_asset_id), label: a.parent_name } : null,
        contact: a.contact_id && a.contact_name ? { id: String(a.contact_id), label: a.contact_name } : null,
        address: a.address_id && a.address_name ? { id: String(a.address_id), label: a.address_name, row: a } : null
      }
    };
    if (preset && preset.parent) form.picked.parent = { id: String(preset.parent.asset_id), label: preset.parent.name };
    var presetContact = preset && preset.contactId ? String(preset.contactId) : "";

    // the lists behind the lookups; the asset list is the page's own list
    $.when(callApi("parts", {}, "GET"), callApi("contacts", {}, "GET"), form.picked.contact ? callApi("addresses", { contact_id: form.picked.contact.id }, "GET") : null)
      .then(function (parts, contacts, addresses) {
        form.parts = parts.rows;
        form.contacts = contacts.rows;
        form.addresses = addresses ? addresses.rows : [];
        // the asset's row has no territory / geo code: use the full address record,
        // otherwise "Edit Address" would save those fields as empty
        if (form.picked.address) {
          $.each(form.addresses, function (i, r) {
            if (String(r.address_id) === form.picked.address.id) form.picked.address.row = r;
          });
        }
        fillForm();
        // opened from a contact's Related list: that contact is filled in (not counted as a change)
        if (presetContact) {
          var person = $.grep(form.contacts, function (c) { return String(c.contact_id) === presetContact; })[0];
          if (person) {
            choose("contact", person);
            form.snapshot = JSON.stringify(readForm());
          }
        }
        $("#asset_drawer").prop("hidden", false);
        $("#name").trigger("focus");
      });
  }

  function fillForm() {
    var a = form.asset;
    $("#drawer_title").text(form.clone ? "Clone Asset" : form.editing ? "Edit Asset" : "Create Asset");
    $.each(["name", "description", "asset_number", "giai"], function (i, f) { $("#" + f).val(a[f] || ""); });
    if (form.clone) $("#asset_number").val("");
    $("#company").val(a.company_name || "");
    $.each(DATE_FIELDS, function (i, f) { setDate(f, a[f] || ""); });
    clearAllErrors();
    drawPicks();
    form.snapshot = JSON.stringify(readForm());
  }

  // shows what is picked in each lookup box
  function drawPicks() {
    $.each(PICKS, function (kind, p) {
      var picked = form.picked[kind];
      $(p.input).val(picked ? picked.label : "");
      $('.as_x[data-kind="' + kind + '"]').prop("hidden", !picked);
    });
    // a picked address is shown as a card, like Zoho's
    var row = form.picked.address && form.picked.address.row;
    $("#address_id").closest(".lk").prop("hidden", !!row);
    $("#addr_card").prop("hidden", !row);
    if (row) {
      $("#card_name").text(row.address_name || "");
      var stateZip = [row.city, row.state, row.zip_code].filter(Boolean).join(", ");
      var street = [row.street_1, row.street_2].filter(Boolean).join(", ");
      $("#card_lines").text([street, stateZip, row.country].filter(Boolean).join(",\n"));
    }
  }

  function pickedId(kind) { return form.picked[kind] ? form.picked[kind].id : ""; }

  // the values currently in the form
  function readForm() {
    var v = { id: form.editing ? form.asset.asset_id : 0 };
    $.each(["name", "description", "asset_number", "giai"], function (i, f) { v[f] = $.trim($("#" + f).val()); });
    $.each(DATE_FIELDS, function (i, f) { v[f] = $("#" + f).data("value") || ""; });
    v.item_id = pickedId("part");
    v.parent_asset_id = pickedId("parent");
    v.contact_id = pickedId("contact");
    v.address_id = pickedId("address");
    return v;
  }

  // returns {field: message} for everything that is wrong
  function checkForm(v) {
    var errors = {};
    if (!v.name) errors.name = "Asset Name is mandatory";
    $.each(TEXT_LIMITS, function (f, max) {
      if (!errors[f] && v[f].length > max) errors[f] = "Maximum " + max + " are allowed";
    });
    if (!v.item_id) errors.item_id = "Service And Part is mandatory";
    if (!v.contact_id) errors.contact_id = "Contact is mandatory";
    return errors;
  }

  function clearAllErrors() {
    $("#asset_drawer .err").prop("hidden", true).text("");
    $("#asset_drawer .inp").removeClass("bad").removeAttr("aria-invalid");
  }
  function clearError(field) {
    $("#e_" + field).prop("hidden", true).text("");
    $("#" + field).removeClass("bad").removeAttr("aria-invalid");
  }
  function showFormErrors(errors) {
    clearAllErrors();
    var firstField = null;
    $.each(errors, function (field, message) {
      var $err = $("#e_" + field);
      if (!$err.length) { showToast(message, true); return; }   // not a field on this form
      $err.text(message).prop("hidden", false);
      var $input = $("#" + field).addClass("bad").attr("aria-invalid", "true");
      if (!firstField && $input.length) firstField = $input;
    });
    // the drawer scrolls to the first wrong field
    if (firstField) {
      var $body = $("#asset_drawer .drawer_body");
      $body.scrollTop($body.scrollTop() + firstField.closest(".row").position().top - 16);
      if (!firstField.prop("readonly")) firstField.trigger("focus");
    }
  }
  // an error disappears as soon as the person starts fixing it
  $("#asset_drawer").on("input", ".inp", function () { clearError(this.id); });

  // ---- closing the drawer ----
  function closeDrawer() {
    $("#asset_drawer").prop("hidden", true);
    $(".as_lk .ac_list, #calendar").prop("hidden", true);
  }
  // Zoho closes the form at once, it never asks "Discard changes?"
  function tryCloseDrawer() {
    if (form.saving) return;
    closeDrawer();
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);

  // ---- saving ----
  function setSaving(on) {
    form.saving = on;
    $("#drawer_save").prop("disabled", on).text(on ? "Saving…" : "Save");
    $("#drawer_cancel").prop("disabled", on);
  }
  $("#drawer_save").on("click", function () {
    if (form.saving) return;
    var v = readForm();
    var errors = checkForm(v);
    if (!$.isEmptyObject(errors)) { showFormErrors(errors); return; }

    setSaving(true);
    callApi("save", v, "POST").then(function (res) {
      setSaving(false);
      closeDrawer();
      showToast(form.editing ? "Asset updated successfully." : "Asset created successfully.");
      loadAssets().then(function () {
        if (form.afterSave) form.afterSave(res.id); else location.hash = "#/view/" + res.id;
      });
    }, function (res) {
      setSaving(false);
      if (res && res.errors) showFormErrors(res.errors);
    });
  });


  /* ==========================================================
     6. LOOKUPS AND THE CALENDAR
     ========================================================== */

  // ids of an asset and of every asset below it (they cannot become its parent)
  function familyOf(id) {
    var out = {};
    if (!id) return out;
    var walk = [String(id)];
    while (walk.length) {
      var at = walk.pop();
      if (out[at]) continue;
      out[at] = true;
      $.each(assets, function (i, a) { if (String(a.parent_asset_id) === at) walk.push(String(a.asset_id)); });
    }
    return out;
  }

  // the rows each lookup offers
  function rowsFor(kind) {
    if (kind === "part") return form.parts;
    if (kind === "contact") return form.contacts;
    if (kind === "address") return form.addresses;
    var blocked = familyOf(form.editing ? form.asset.asset_id : 0);
    return assets.filter(function (a) { return !blocked[String(a.asset_id)]; });
  }

  // the "Select ..." windows, column by column like Zoho's
  var LOOKUPS = {
    part: {
      title: "Select Service And Part", search: "Search Service And Part",
      fields: [["name", "Name"], ["sku", "SKU"]],
      columns: [["name", "Name"], ["unit_price", "Unit Price"], ["unit", "Unit"], ["sku", "SKU"]]
    },
    parent: {
      title: "Select Parent Asset", search: "Search Parent Asset",
      columns: [["name", "Asset Name"], ["asset_number", "Asset Number"], ["item_name", "Service And Part"],
        ["contact_name", "Contact"], ["company", "Company"], ["address", "Address"]]
    },
    contact: {
      title: "Select Contact", search: "Search Contact",
      columns: [["full_name", "Full Name"], ["company", "Company"], ["email", "Email"], ["mobile", "Mobile"], ["phone", "Phone"], ["owner", "Contact Owner"]]
    },
    address: {
      title: "Select Address", search: "Search Address",
      columns: [["address_name", "Address Name"], ["street_1", "Street 1"], ["street_2", "Street 2"], ["city", "City"],
        ["state", "State"], ["zip_code", "Zip Code"], ["country", "Country"]]
    }
  };
  var LOOKUP_PER_PAGE = 10;

  function cellText(row, key) {
    if (key === "company") return companyText(row);
    if (key === "owner") return user ? user.full_name : "";
    if (key === "address") return assetAddress(row);
    if (key === "unit_price") return row.unit_price == null ? "" : String(parseFloat(row.unit_price));
    return row[key] == null ? "" : String(row[key]);
  }

  function openLookup(kind) {
    if (kind === "address" && !form.picked.contact) {
      showFormErrors({ address_id: "Select a contact first" });
      return;
    }
    var cfg = LOOKUPS[kind];
    $(".as_lk .ac_list").prop("hidden", true);
    $("#lookup_create").prop("hidden", kind === "parent");
    $("#lookup_filter").prop("hidden", kind === "contact");     // Zoho's contact window has no search box
    lookup = { kind: kind, page: 1, term: "", field: cfg.fields ? cfg.fields[0][0] : "" };
    $("#lookup_title").text(cfg.title);
    $("#lookup_search").val("").attr("placeholder", cfg.search);
    var $field = $("#lookup_field").empty();
    $.each(cfg.fields || [], function (i, f) { $("<option></option>").val(f[0]).text(f[1]).appendTo($field); });
    $("#lookup_field_box").prop("hidden", !cfg.fields);
    var $head = $("#lookup_head").empty();
    $.each(cfg.columns, function (i, c) { $("<th></th>").text(c[1]).appendTo($head); });
    drawLookup();
    $("#lookup_modal").prop("hidden", false);
    if (kind !== "contact") $("#lookup_search").trigger("focus");
  }
  function lookupMatches() {
    var cfg = LOOKUPS[lookup.kind];
    var term = lookup.term.toLowerCase();
    return rowsFor(lookup.kind).filter(function (r) {
      if (!term) return true;
      var keys = lookup.field ? [lookup.field] : $.map(cfg.columns, function (c) { return c[0]; });
      return keys.some(function (k) { return cellText(r, k).toLowerCase().indexOf(term) >= 0; });
    });
  }
  function drawLookup() {
    var cfg = LOOKUPS[lookup.kind];
    var rows = lookupMatches();
    var pages = Math.max(1, Math.ceil(rows.length / LOOKUP_PER_PAGE));
    if (lookup.page > pages) lookup.page = pages;
    var $body = $("#lookup_rows").empty();
    if (!rows.length) $body.append($('<tr class="none"><td>No Records Found</td></tr>').children().attr("colspan", cfg.columns.length).end());
    var idKey = PICKS[lookup.kind].idKey;
    $.each(rows.slice((lookup.page - 1) * LOOKUP_PER_PAGE, lookup.page * LOOKUP_PER_PAGE), function (i, r) {
      var $tr = $("<tr tabindex='0'></tr>").data("row", r).toggleClass("on", String(r[idKey]) === pickedId(lookup.kind));
      $.each(cfg.columns, function (j, c) {
        var text = cellText(r, c[0]);
        $("<td></td>").text(text).attr("title", text).appendTo($tr);
      });
      $body.append($tr);
    });
    $("#lookup_page").text(lookup.page);
    $("#lookup_prev").prop("disabled", lookup.page <= 1);
    $("#lookup_next").prop("disabled", lookup.page >= pages);
  }
  $("#lookup_search").on("input", function () { lookup.term = $.trim(this.value); lookup.page = 1; drawLookup(); });
  $("#lookup_field").on("change", function () { lookup.field = this.value; lookup.page = 1; drawLookup(); });
  $("#lookup_prev").on("click", function () { lookup.page--; drawLookup(); });
  $("#lookup_next").on("click", function () { lookup.page++; drawLookup(); });
  $("#lookup_close").on("click", function () { $("#lookup_modal").prop("hidden", true); });
  $("#lookup_modal").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $("#lookup_rows").on("click keydown", "tr", function (e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    if ($(this).hasClass("none")) return;
    choose(lookup.kind, $(this).data("row"));
    $("#lookup_modal").prop("hidden", true);
  });

  // a row was picked (from a window or the type-ahead list)
  function choose(kind, row) {
    var p = PICKS[kind];
    var before = pickedId(kind);
    form.picked[kind] = row ? { id: String(row[p.idKey]), label: p.label(row), row: row } : null;
    clearError(p.input.slice(1));
    if (kind === "contact") $("#company").val(row ? (row.company_name || "") : ""); // the company comes from the contact
    // a new contact means the old contact's address no longer fits
    if (kind === "contact" && pickedId("contact") !== before) {
      form.picked.address = null;
      form.addresses = [];
      clearError("address_id");
      if (row) {
        callApi("addresses", { contact_id: row.contact_id }, "GET").then(function (res) {
          if (pickedId("contact") === String(row.contact_id)) form.addresses = res.rows;
        });
      }
    }
    drawPicks();
  }

  // ---- the lookup boxes in the form ----
  $("#asset_drawer").on("click", ".as_open", function () { openLookup($(this).data("kind")); });
  $("#asset_drawer").on("click", ".as_x", function () { choose($(this).data("kind"), null); });
  // the address box opens its own short list: the contact's addresses and "Create New"
  $("#address_id").on("click", function () {
    if (!form.picked.contact) { showFormErrors({ address_id: "Select a contact first" }); return; }
    var $list = $('.ac_list[data-kind="address"]').empty();
    $.each(form.addresses, function (i, r) { $("<div class='ac_item' role='option'></div>").text(r.address_name || addressOneLine(r)).data("row", r).appendTo($list); });
    if (!form.addresses.length) $list.append("<div class='ac_none'>No Results found</div>");
    $list.append("<div class='ac_new'><i class='bi bi-plus-lg'></i> Create New</div>").prop("hidden", false);
  });

  // typing in a lookup box shows a short list of matches under it
  function showTypeahead($input) {
    var kind = $input.data("kind");
    var term = $.trim($input.val()).toLowerCase();
    var $list = $('.ac_list[data-kind="' + kind + '"]').empty();
    var p = PICKS[kind];
    var found = 0;
    $.each(rowsFor(kind), function (i, r) {
      if (found >= 8 || (term && p.label(r).toLowerCase().indexOf(term) < 0)) return;
      found++;
      var sub = kind === "contact" ? r.email : kind === "part" ? r.sku : "";   // second line: email or SKU
      var $item = $("<div class='ac_item' role='option'></div>").text(p.label(r)).data("row", r)
        .toggleClass("on", String(r[p.idKey]) === pickedId(kind));
      if (sub) $("<small></small>").text(sub).appendTo($item);
      $list.append($item);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
    if (kind !== "parent") $list.append("<div class='ac_new'><i class='bi bi-plus-lg'></i> Create New</div>");
    $list.prop("hidden", false);
  }
  $("#asset_drawer").on("input", ".as_pick:not([readonly])", function () {
    var kind = $(this).data("kind");
    if (form.picked[kind]) { form.picked[kind] = null; $('.as_x[data-kind="' + kind + '"]').prop("hidden", true); }
    if (kind === "contact" && form.picked.address) {
      var typed = this.value;                    // drawPicks() refills the boxes, keep what is being typed
      form.picked.address = null;
      form.addresses = [];
      drawPicks();
      $(this).val(typed);
    }
    showTypeahead($(this));
  });
  $("#asset_drawer").on("focus", ".as_pick:not([readonly])", function () { showTypeahead($(this)); });
  $("#asset_drawer").on("blur", ".as_pick:not([readonly])", function () {
    var kind = $(this).data("kind");
    var $input = $(this);
    // typed text that was not picked is dropped
    setTimeout(function () {
      $('.ac_list[data-kind="' + kind + '"]').prop("hidden", true);
      $input.val(form.picked[kind] ? form.picked[kind].label : "");
    }, 150);
  });
  $("#asset_drawer").on("keydown", ".as_pick:not([readonly])", function (e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    var $first = $('.ac_list[data-kind="' + $(this).data("kind") + '"] .ac_item').first();
    if ($first.length) $first.trigger("mousedown");
  });
  $("#asset_drawer").on("mousedown", ".ac_item", function (e) {
    e.preventDefault();
    var kind = $(this).parent().data("kind");
    choose(kind, $(this).data("row"));
    $(this).parent().prop("hidden", true);
  });

  // ---- calendar under the date boxes ----
  // The boxes can be typed in ("Dec 01, 2026") or filled from the calendar, like Zoho.
  // Text that is not a real date is left in the box, but nothing is saved for it.
  var cal = { field: "", year: 0, month: 0 };
  var MONTH_SHORT = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  function setDate(field, ymd) {
    $("#" + field).data("value", ymd).val(formatDay(ymd));
    clearError(field);
  }

  // "Dec 01, 2026" -> "2026-12-01", or "" when it is not a real date
  function parseTypedDate(text) {
    var m = /^\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\s*$/.exec(text);
    if (!m) return "";
    var month = MONTH_SHORT.indexOf(m[1].slice(0, 3).toLowerCase());
    var day = parseInt(m[2], 10);
    var year = parseInt(m[3], 10);
    if (month < 0) return "";
    var d = new Date(year, month, day);
    if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return "";
    return ymdOf(d);
  }

  function drawCalendar() {
    var first = new Date(cal.year, cal.month, 1);
    var start = new Date(cal.year, cal.month, 1 - first.getDay());
    var picked = $("#" + cal.field).data("value") || "";
    var today = ymdOf(new Date());
    $("#cal_month").text(MONTHS_LONG[cal.month]);
    $("#cal_year").text(cal.year);
    var $grid = $("#cal_grid").empty();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var ymd = ymdOf(d);
      $("<button type='button'></button>").text(d.getDate()).data("ymd", ymd)
        .toggleClass("out", d.getMonth() !== cal.month)
        .toggleClass("weekend", d.getDay() === 0 || d.getDay() === 6)
        .toggleClass("today", ymd === today)
        .toggleClass("on", ymd === picked)
        .appendTo($grid);
    }
  }

  // open the calendar under a box (below it, or above when there is no room)
  function openCalendar(box, field) {
    cal.field = field;
    var value = $("#" + field).data("value");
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
  $("#asset_drawer").on("click focus", ".as_date", function () { if ($("#calendar").prop("hidden") || cal.field !== this.id) openCalendar(this, this.id); });

  // typing: a real date is picked up at once and the calendar jumps to it
  $("#asset_drawer").on("input", ".as_date", function () {
    var ymd = parseTypedDate(this.value);
    $(this).data("value", ymd);
    if (ymd) {
      var d = new Date(ymd + "T00:00:00");
      cal.year = d.getFullYear();
      cal.month = d.getMonth();
    }
    cal.field = this.id;
    if ($("#calendar").prop("hidden")) openCalendar(this, this.id); else drawCalendar();
  });
  // leaving the box: a real date is shown as "Dec 01, 2026", other text stays as typed
  $("#asset_drawer").on("blur", ".as_date", function () {
    var ymd = $(this).data("value");
    if (ymd) $(this).val(formatDay(ymd));
  });
  // Tab moves on to the next box, so the calendar goes away
  $("#asset_drawer").on("keydown", ".as_date", function (e) {
    if (e.key === "Tab" || e.key === "Enter") $("#calendar").prop("hidden", true);
  });

  $("#cal_prev, #cal_next").on("click", function () {
    cal.month += this.id === "cal_next" ? 1 : -1;
    if (cal.month < 0) { cal.month = 11; cal.year--; }
    if (cal.month > 11) { cal.month = 0; cal.year++; }
    drawCalendar();
  });
  $("#cal_prev_year, #cal_next_year").on("click", function () {
    cal.year += this.id === "cal_next_year" ? 1 : -1;
    drawCalendar();
  });
  $("#cal_grid").on("click", "button", function () { setDate(cal.field, $(this).data("ymd")); $("#calendar").prop("hidden", true); });
  $("#cal_today").on("click", function () { setDate(cal.field, ymdOf(new Date())); $("#calendar").prop("hidden", true); });
  $("#cal_clear").on("click", function () { setDate(cal.field, ""); $("#calendar").prop("hidden", true); });
  // the drawer scrolling would leave the calendar floating somewhere else
  $("#asset_drawer .drawer_body").on("scroll", function () { $("#calendar").prop("hidden", true); });


  /* ==========================================================
     6B. "CREATE NEW" FORMS: contact, part, address
     ========================================================== */

  function subError($input, message) {
    $input.addClass("bad").closest(".field").find(".err").first().text(message).prop("hidden", false);
  }
  function clearSubErrors($drawer) {
    $drawer.find(".err").prop("hidden", true).text("");
    $drawer.find(".inp").removeClass("bad");
  }
  $(".sub_drawer").on("input change", ".inp", function () {
    // the latitude / longitude message is handled by checkGeo
    $(this).removeClass("bad").closest(".field").find(".err").not("#ae_geo").prop("hidden", true);
  });
  $(".sub_drawer").on("click", ".sub_close", function () { $(this).closest(".drawer_wrap").prop("hidden", true); });

  function openSubForm($drawer) {
    $(".as_lk .ac_list, #calendar").prop("hidden", true);
    clearSubErrors($drawer);
    $drawer.find("input.inp:not(:disabled)").val("");
    $drawer.prop("hidden", false);
  }

  // saves one of the three small forms; errors go under their boxes (prefix = id prefix of the boxes)
  function saveSubForm($button, action, data, prefix, done) {
    var $drawer = $button.closest(".drawer_wrap");
    clearSubErrors($drawer);
    $button.prop("disabled", true).text("Saving…");
    callApi(action, data, "POST").then(function (res) {
      $button.prop("disabled", false).text("Save");
      $drawer.prop("hidden", true);
      done(res.row);
    }, function (res) {
      $button.prop("disabled", false).text("Save");
      if (res && res.errors) $.each(res.errors, function (field, message) { subError($("#" + prefix + field), message); });
    });
  }

  // a new row was saved: add it to its list and pick it
  function takeNewRow(kind, row) {
    var list = kind === "contact" ? form.contacts : kind === "part" ? form.parts : form.addresses;
    var idKey = PICKS[kind].idKey;
    var at = -1;
    $.each(list, function (i, r) { if (String(r[idKey]) === String(row[idKey])) at = i; });
    if (at >= 0) list[at] = row; else list.push(row);
    choose(kind, row);
    $("#lookup_modal").prop("hidden", true);
  }

  // ---- contact ----
  function openContactForm() {
    openSubForm($("#contact_drawer"));
    $("#c_salutation").val("");
    $("#c_first_name").trigger("focus");
  }
  $("#contact_save").on("click", function () {
    var data = {};
    $.each(["salutation", "first_name", "last_name", "email", "phone", "mobile"], function (i, f) { data[f] = $.trim($("#c_" + f).val()); });
    saveSubForm($(this), "contact_save", data, "c_", function (row) {
      showToast("Record saved successfully");
      takeNewRow("contact", row);
    });
  });
  // a mobile number takes digits only, at most 10 (the same rule as the Contacts page)
  $("#c_mobile").on("input", function () { this.value = this.value.replace(/[^0-9]/g, "").slice(0, 10); });

  // ---- part ----
  function openPartForm() {
    openSubForm($("#part_drawer"));
    $("#p_unit").val("");
    $("#p_unit_price").val("0");
    $("#p_name").trigger("focus");
  }
  $("#part_save").on("click", function () {
    var data = {};
    $.each(["name", "unit", "unit_price", "sku"], function (i, f) { data[f] = $.trim($("#p_" + f).val()); });
    saveSubForm($(this), "part_save", data, "p_", function (row) {
      showToast("Record saved successfully");
      form.parts.push(row);
      // opened from the Select window: it stays open with the new row in it
      if ($("#lookup_modal").prop("hidden")) takeNewRow("part", row); else drawLookup();
    });
  });

  // ---- address ----
  var ADDRESS_FIELDS = ["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "territory", "latitude", "longitude"];
  var addressForm = { id: 0, contactId: "", done: null };
  var geoMap = null, geoMarker = null, geoLayers = {};

  // address = null to add one; done(row) runs after saving
  function openAddressForm(address, contactId, defaultName, done) {
    var a = address || {};
    addressForm = { id: a.address_id || 0, contactId: contactId, done: done };
    openSubForm($("#address_drawer"));
    $("#address_title").text(address ? "Edit Address" : "Add Address");
    $("#af_relation_row").prop("hidden", !address);
    $("#ae_geo").prop("hidden", true);
    $.each(ADDRESS_FIELDS, function (i, f) {
      var v = a[f] === null || a[f] === undefined ? "" : a[f];
      // latitude / longitude come from the database with trailing zeros (8.5082000)
      if ((f === "latitude" || f === "longitude") && v !== "") v = String(parseFloat(v));
      $("#af_" + f).val(v);
    });
    // a new address starts with the asset's name, like Zoho
    if (!address) $("#af_address_name").val(defaultName || "");
    $("#af_address_name").trigger("focus");
    showMap();
  }
  function showMap() {
    if (!window.L) { $(".geo_map").prop("hidden", true); return; }
    if (!geoMap) {
      geoMap = L.map("af_map", { zoomControl: false }).setView([22.9, 79], 4);
      L.control.zoom({ position: "bottomright" }).addTo(geoMap);
      geoLayers.map = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" });
      geoLayers.satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri" });
      geoLayers.map.addTo(geoMap);
      geoMap.on("click", function (e) {
        $("#af_latitude").val(e.latlng.lat.toFixed(6));
        $("#af_longitude").val(e.latlng.lng.toFixed(6));
        checkGeo();
        syncMarker(false);
      });
    }
    setTimeout(function () { geoMap.invalidateSize(); syncMarker(true); }, 60);
  }
  function syncMarker(move) {
    if (!geoMap) return;
    var lat = parseFloat($("#af_latitude").val()), lng = parseFloat($("#af_longitude").val());
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      if (geoMarker) { geoMap.removeLayer(geoMarker); geoMarker = null; }
      if (move) geoMap.setView([22.9, 79], 4);
      return;
    }
    if (!geoMarker) geoMarker = L.marker([lat, lng]).addTo(geoMap); else geoMarker.setLatLng([lat, lng]);
    if (move) geoMap.setView([lat, lng], 17);
  }
  // shown while only one of the two boxes is filled
  function checkGeo() {
    var one = ($.trim($("#af_latitude").val()) === "") !== ($.trim($("#af_longitude").val()) === "");
    $("#ae_geo").text("Please enter value for both latitude and longitude").prop("hidden", !one);
    return !one;
  }
  $("#af_latitude, #af_longitude").on("input", function () { checkGeo(); syncMarker(true); });
  $(".map_tabs").on("click", "button", function () {
    var layer = $(this).data("layer");
    $(".map_tabs button").removeClass("on");
    $(this).addClass("on");
    if (!geoMap) return;
    $.each(geoLayers, function (name, l) { geoMap.removeLayer(l); });
    geoLayers[layer].addTo(geoMap);
  });
  // looks the typed address up and puts the pin on it
  $("#af_locate").on("click", function () {
    var parts = $.map(["street_1", "street_2", "city", "state", "zip_code", "country"], function (f) { return $.trim($("#af_" + f).val()) || null; });
    if (!parts.length) { showToast("Unable to locate address", true); return; }
    // the full address first, then without the street lines
    function search(list) {
      $.getJSON("https://nominatim.openstreetmap.org/search", { format: "json", limit: 1, q: list.join(", ") }).then(function (found) {
        if (found.length) {
          $("#af_latitude").val(parseFloat(found[0].lat).toFixed(6));
          $("#af_longitude").val(parseFloat(found[0].lon).toFixed(6));
          checkGeo();
          syncMarker(true);
        } else if (list.length > 3) search(list.slice(1));
        else showToast("Unable to locate address", true);
      }, function () { showToast("Unable to locate address", true); });
    }
    search(parts);
  });
  $("#address_save").on("click", function () {
    if (!checkGeo()) return;
    var data = { address_id: addressForm.id, contact_id: addressForm.contactId };
    $.each(ADDRESS_FIELDS, function (i, f) { data[f] = $.trim($("#af_" + f).val()); });
    saveSubForm($(this), "address_save", data, "af_", function (row) {
      showToast(addressForm.id ? "Address updated successfully." : "Address created successfully.");
      addressForm.done(row);
    });
  });

  // ---- the buttons that open these forms ----
  function createFromLookup(kind) {
    if (kind === "contact") openContactForm();
    else if (kind === "part") openPartForm();
    else if (kind === "address") openAddressForm(null, pickedId("contact"), $.trim($("#name").val()), function (row) { takeNewRow("address", row); });
  }
  $("#lookup_create").on("click", function () {
    if (lookup.kind === "parent") { $("#lookup_modal").prop("hidden", true); return; }
    createFromLookup(lookup.kind);
  });
  $("#asset_drawer").on("mousedown", ".ac_new", function (e) {
    e.preventDefault();
    var kind = $(this).parent().data("kind");
    $(this).parent().prop("hidden", true);
    createFromLookup(kind);
  });

  // the address card in the asset form
  $("#card_clear").on("click", function () { choose("address", null); });
  $("#card_change").on("click", function () { openLookup("address"); });
  $("#card_add").on("click", function () { createFromLookup("address"); });
  $("#card_edit").on("click", function () {
    var picked = form.picked.address;
    if (!picked || !picked.row) return;
    openAddressForm(picked.row, pickedId("contact"), "", function (row) { takeNewRow("address", row); });
  });


  /* ==========================================================
     7. ASSET DETAIL PAGE
     ========================================================== */

  function loadDetail(id) {
    currentId = id;
    callApi("get", { id: id }, "GET").then(function (res) {
      if (currentId !== id) return;              // the person already went somewhere else
      detail = res;
      drawDetail();
    }, function () {
      location.hash = "#/";                      // asset not found
    });
  }

  function drawDetail() {
    var a = detail.asset;
    var c = detail.contact || {};

    // header
    $("#d_name").text(a.name);
    $("#d_head_desc").text(a.description || "").prop("hidden", !a.description);
    $("#d_meta_number").text(a.asset_number || "");
    $("#d_meta_number_box").prop("hidden", !a.asset_number);
    $("#d_meta_item").text(a.item_name || "");
    $("#d_meta_item_box").prop("hidden", !a.item_name);

    // previous / next arrows follow the order of the list
    var ids = $.map(assets, function (r) { return r.asset_id; });
    var at = ids.indexOf(a.asset_id);
    $("#dt_prev").prop("disabled", at <= 0).data("go", ids[at - 1]);
    $("#dt_next").prop("disabled", at < 0 || at >= ids.length - 1).data("go", ids[at + 1]);

    // cards
    $("#d_item").text(orDash(a.item_name));
    var $parent = $("#d_parent").empty();
    if (a.parent_name) $("<a class='link'></a>").attr("href", "#/view/" + a.parent_asset_id).text(a.parent_name).appendTo($parent);
    else $parent.text("--");
    $("#d_giai").text(orDash(a.giai));
    $.each(DATE_FIELDS, function (i, f) { $("#d_" + f).text(orDash(formatDay(a[f]))); });

    $("#d_company").text(companyText(a) || "No Company Found");
    $("#d_contact").text(c.full_name || orDash(a.contact_name)).attr("href", CONTACTS_PAGE + "#/view/" + a.contact_id);
    $("#d_contact_email").text(c.email || "");
    $("#d_email_row").prop("hidden", !c.email);
    $("#d_contact_phone").text(c.phone || c.mobile || "");
    $("#d_phone_row").prop("hidden", !(c.phone || c.mobile));

    $("#d_address_name").text(a.address_name || "");
    $("#d_address_line").text(a.address_name || a.address_id ? addressOneLine(a) : "--");
    $("#d_created").text("on " + formatDateTime(a.created_at));
    $("#d_modified").text("on " + formatDateTime(a.modified_at));
    showUserEverywhere();

    if (tabRecordId !== a.asset_id) { tabRecordId = a.asset_id; showTab("timeline"); }
    redrawActivity();
    drawRelated();
    showOnly("detail");
  }

  // Addresses, Attachments and Related list tabs
  function drawRelated() {
    var a = detail.asset;
    function addressRows($body, $none, rows) {
      $body.empty();
      $.each(rows, function (i, r) {
        var $tr = $("<tr tabindex='0' title='Edit address'></tr>").data("row", r);
        $.each(["address_name", "street_1", "street_2", "city", "state", "country", "zip_code"], function (j, f) { $("<td></td>").text(r[f] || "").appendTo($tr); });
        $body.append($tr);
      });
      $body.closest(".rel_scroll").prop("hidden", !rows.length);
      $none.prop("hidden", rows.length > 0);
    }
    var own = $.grep(detail.addresses, function (r) { return String(r.address_id) === String(a.address_id); });
    var others = $.grep(detail.addresses, function (r) { return String(r.address_id) !== String(a.address_id); });
    addressRows($("#own_addr_rows"), $("#no_own_addr"), own);
    addressRows($("#other_addr_rows"), $("#no_other_addr"), others);

    $("#files_blank").prop("hidden", detail.files.length > 0);
    $("#files_box").prop("hidden", !detail.files.length);
    var $files = $("#file_rows").empty();
    $.each(detail.files, function (i, f) {
      $files.append($("<tr></tr>").data("id", f.attachment_id).append(
        $("<td></td>").append($("<a class='link'></a>").attr("href", API + "?action=download&id=" + f.attachment_id).text(f.file_name)),
        $("<td></td>").text(formatSize(f.size)), $("<td></td>").text(formatDateTime(f.created_at)),
        $("<td></td>").append("<button type='button' class='link danger f_delete'>Delete</button>")));
    });

    var $rows = $("#child_rows").empty();
    $.each(detail.children, function (i, ch) {
      var $tr = $("<tr tabindex='0'></tr>").data("id", ch.asset_id);
      $.each(["name", "asset_number", "item_name", "contact_name", "company", "address", "owner", "created_at"], function (j, key) {
        var text = columnText(ch, key);
        $("<td></td>").text(text).attr("title", text).appendTo($tr);
      });
      $rows.append($tr);
    });
    $("#child_table").closest(".rel_scroll").prop("hidden", !detail.children.length);
    $("#no_children").prop("hidden", detail.children.length > 0);
  }
  function formatSize(n) { return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB"; }

  // the other related lists Zoho shows; their modules do not link to assets yet
  $.each(["Requests", "Estimates", "Work Orders", "Service Appointments", "Scheduled Maintenances", "Service Reports", "Tasks", "Reminders"], function (i, title) {
    $("#related_other").append($("<div class='dt_sec'></div>").append($("<h2></h2>").text(title)), "<div class='ct_addr_none'>No Records Found</div>");
  });

  // ---- Addresses tab ----
  $("#dt_add_addr").on("click", function () {
    openAddressForm(null, detail.asset.contact_id, detail.asset.name, function () { loadDetail(currentId); });
  });
  $("#own_addr_rows, #other_addr_rows").on("click keydown", "tr", function (e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    openAddressForm($(this).data("row"), detail.asset.contact_id, "", function () { loadAssets().then(function () { loadDetail(currentId); }); });
  });

  // ---- Attachments tab ----
  $(".add_file").on("click", function () { $("#file_picker")[0].click(); });
  $("#file_picker").on("change", function () {
    var files = $.makeArray(this.files);
    this.value = "";
    if (!files.length) return;
    callApi("file_upload", { asset_id: currentId }, "POST", files).then(function () {
      showToast("Attachment added successfully.");
      loadDetail(currentId);
    });
  });
  $("#file_rows").on("click", ".f_delete", function () {
    var id = $(this).closest("tr").data("id");
    askConfirm("Confirm Delete", "Are you sure to delete this attachment?", "Delete", function () {
      callApi("file_delete", { attachment_id: id }, "POST").then(function () {
        showToast("Attachment deleted successfully.");
        loadDetail(currentId);
      });
    });
  });

  // Timeline and Notes tabs of the open asset
  function redrawActivity() {
    if (!detail) return;
    drawTimeline(detail.timeline || [], "Asset created", detail.asset.created_at);
    drawNotes(detail.notes || []);
  }

  $("#child_rows").on("click keydown", "tr", function (e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    location.hash = "#/view/" + $(this).data("id");
  });
  $("#dt_add_child").on("click", function () {
    openForm(null, { parent: detail.asset }, function () { loadDetail(currentId); });
  });

  // header buttons
  $("#dt_edit").on("click", function () {
    openForm(detail.asset, null, function () { loadDetail(currentId); });
  });
  $("#dt_more").on("click", function () { openPopup($("#pop_more"), $(this), true); });
  $("#more_clone").on("click", function () {
    closePopups();
    openForm(detail.asset, null, null, true);
  });

  // Change Owner: the account has one user, so the list has that one name
  $("#more_owner").on("click", function () {
    closePopups();
    $("#owner_input").val(user.full_name);
    $("#owner_clear").prop("hidden", false);
    $("#owner_list").prop("hidden", true);
    $("#owner_modal").prop("hidden", false);
  });
  $("#owner_input").on("focus click input", function () {
    var term = $.trim(this.value).toLowerCase();
    var $list = $("#owner_list").empty();
    if (user.full_name.toLowerCase().indexOf(term) >= 0) $("<div class='ac_item'></div>").text(user.full_name).appendTo($list);
    else $list.append("<div class='ac_none'>No Results found</div>");
    $list.prop("hidden", false);
  });
  $("#owner_list").on("mousedown", ".ac_item", function (e) {
    e.preventDefault();
    $("#owner_input").val($(this).text()).trigger("blur");
    $("#owner_list").prop("hidden", true);
    $("#owner_clear").prop("hidden", false);
  });
  $("#owner_input").on("blur", function () { $("#owner_list").prop("hidden", true); });
  $("#owner_clear").on("click", function () {
    $(this).prop("hidden", true);
    $("#owner_input").val("").trigger("focus");
  });
  $("#owner_cancel, #owner_close").on("click", function () { $("#owner_modal").prop("hidden", true); });
  $("#owner_save").on("click", function () {
    if ($("#owner_input").val() !== user.full_name) return;          // nothing picked: Zoho does nothing
    callApi("owner_change", { id: currentId }, "POST").then(function () {
      $("#owner_modal").prop("hidden", true);
      showToast("Change Owner Successful");
    });
  });

  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("delete", { ids: [detail.asset.asset_id] }, "POST").then(function () {
        showToast("Record Deleted Successfully");
        loadAssets().then(function () { location.hash = "#/"; });
      });
    });
  });
  $("#dt_prev, #dt_next").on("click", function () { location.hash = "#/view/" + $(this).data("go"); });

  // the small cards fold up when their title is clicked
  $(".dt_left").on("click", ".dt_card_h", function () {
    var $card = $(this).closest(".dt_card").toggleClass("collapsed");
    $(this).attr("aria-expanded", !$card.hasClass("collapsed"));
  });


  /* ==========================================================
     DETAIL TABS: Timeline, Notes (and the module's own tabs)
     ========================================================== */

  var activeTab = "timeline";
  var tabRecordId = 0;          // the tab resets to Timeline when another record is opened
  var noteEdit = null;          // the note being edited in the note window (null = new note)
  var noteFiles = [];           // files waiting to be sent with the note

  function showTab(name) {
    activeTab = name;
    $(".dt_tabs [data-tab]").each(function () {
      var on = $(this).data("tab") === name;
      $(this).toggleClass("on", on).attr("aria-selected", on ? "true" : "false");
    });
    $(".dt_panel[data-panel]").each(function () { $(this).prop("hidden", $(this).data("panel") !== name); });
  }
  $(".dt_tabs").on("click", "[data-tab]", function () { showTab($(this).data("tab")); });

  // "2026-12-18 08:35:00" -> a Date
  function parseStamp(text) {
    var p = String(text).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0, p[5] || 0);
  }
  function dayLabel(text) {
    var d = parseStamp(text);
    return MONTHS[d.getMonth()] + " " + ("0" + d.getDate()).slice(-2) + ", " + d.getFullYear();
  }
  function timeLabel(text) {
    var d = parseStamp(text);
    var h = d.getHours();
    return ("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + (h < 12 ? " AM" : " PM");
  }

  // events: [{message, detail, created_at}] newest first; createdMessage/createdAt add the "... created" line at the end
  function drawTimeline(events, createdMessage, createdAt) {
    var all = events.concat([{ message: createdMessage, detail: null, created_at: createdAt }]);
    if ($("#tl_kind").val() === "related") all = [];          // nothing from other modules is linked to assets yet
    var days = { "Last 7 days": 7, "Last 30 days": 30, "Last 4 months": 122, "Last 12 months": 365 }[$("#tl_range").val()];
    var today = dayLabel(ymdNow() + " 00:00:00");
    var $list = $("#tl_list").empty();
    var lastDay = "";
    var shown = 0;
    $.each(all, function (i, e) {
      if (days && Date.now() - parseStamp(e.created_at).getTime() > days * 864e5) return;
      shown++;
      var day = dayLabel(e.created_at);
      if (day !== lastDay) {
        $("<div class='tl_day'></div>").text((day === today ? "Today - " : "") + day).appendTo($list);
        lastDay = day;
      }
      var $row = $($.trim($("#timeline_row_template").html()));
      var icon = /^Note/.test(e.message) ? "bi-journal-text" : /created|added/i.test(e.message) ? "bi-plus-lg" : /deleted|removed/i.test(e.message) ? "bi-trash" : "bi-pencil";
      $row.children("i").addClass(icon);
      $row.find(".m").text(e.message);
      $row.find(".w").text(timeLabel(e.created_at) + " . " + (user ? user.full_name : ""));
      if (e.detail) $row.find(".tl_detail").text(e.detail).prop("hidden", false);
      $list.append($row);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
  }
  function ymdNow() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function drawNotes(notes) {
    var has = notes.length > 0;
    $("#notes_blank").prop("hidden", has);
    $("#notes_box").prop("hidden", !has);
    var $list = $("#note_list").empty();
    if (!has) return;
    var term = $.trim($("#note_search").val()).toLowerCase();
    var days = { "Today": 1, "Last 7 days": 7, "Last 30 days": 30 }[$("#note_date").val()];
    var shown = 0;
    $.each(notes, function (i, n) {
      if (term && (n.title + " " + n.body).toLowerCase().indexOf(term) < 0) return;
      if (days === 1 && dayLabel(n.created_at) !== dayLabel(ymdNow() + " 00:00:00")) return;
      if (days > 1 && Date.now() - parseStamp(n.created_at).getTime() > days * 864e5) return;
      shown++;
      var $n = $($.trim($("#note_template").html()));
      $n.find(".t").text(n.title).prop("hidden", !n.title);
      $n.find(".b").text(n.body);
      $n.find(".n_date").text(dayLabel(n.created_at) + " " + timeLabel(n.created_at));
      $.each(detail.files, function (j, f) {
        if (String(f.note_id) !== String(n.note_id)) return;
        $("<a class='file_chip'></a>").attr("href", API + "?action=download&id=" + f.attachment_id).append("<i class='bi bi-paperclip'></i>", document.createTextNode(" " + f.file_name)).insertBefore($n.find(".meta"));
      });
      $n.data("note", n);
      $list.append($n);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
    showUserEverywhere();
  }

  // ---- note window ----
  function openNoteForm(note) {
    noteEdit = note || null;
    noteFiles = [];
    $("#n_pending").empty();
    $("#note_title_text").text(note ? "Edit Note" : "Add Note");
    $("#n_title").val(note ? note.title : "").prop("hidden", !(note && note.title));
    $("#btn_add_title").prop("hidden", !!(note && note.title));
    $("#n_body").val(note ? note.body : "").removeClass("bad");
    $("#note_modal .err").prop("hidden", true).text("");
    $("#note_save").prop("disabled", false).text("Save");
    $("#note_modal").prop("hidden", false);
    $("#n_body").trigger("focus");
  }
  $(".dt_right").on("click", ".add_note", function () { openNoteForm(null); });
  $("#btn_add_title").on("click", function () {
    $(this).prop("hidden", true);
    $("#n_title").prop("hidden", false).trigger("focus");
  });
  function takeNoteFiles(list) {
    $.each(list, function (i, f) { noteFiles.push(f); });
    var $p = $("#n_pending").empty();
    $.each(noteFiles, function (i, f) { $p.append($("<span class='file_chip'></span>").text(f.name)); });
    $("#e_n_body").prop("hidden", true);
    $("#n_body").removeClass("bad");
  }
  $("#btn_browse").on("click", function () { $("#n_files")[0].click(); });
  $("#n_files").on("change", function () { takeNoteFiles($.makeArray(this.files)); this.value = ""; });
  $("#n_drop").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
    .on("dragleave", function () { $(this).removeClass("over"); })
    .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); takeNoteFiles(e.originalEvent.dataTransfer.files); });
  $("#note_cancel").on("click", function () { $("#note_modal").prop("hidden", true); });
  $("#n_body, #n_title").on("input", function () {
    $("#e_" + this.id).prop("hidden", true).text("");
    $(this).removeClass("bad");
  });
  function showNoteErrors(errors) {
    $.each(errors, function (field, message) {
      $("#e_" + field).text(message).prop("hidden", false);
      $("#" + field).addClass("bad").trigger("focus");
    });
  }
  $("#note_save").on("click", function () {
    var title = $.trim($("#n_title").val());
    var body = $.trim($("#n_body").val());
    if (!body && !noteFiles.length) { showNoteErrors({ n_body: "Note cannot be empty" }); return; }
    if (title.length > 255) { showNoteErrors({ n_title: "Title can have at most 255 characters" }); return; }
    var $button = $(this).prop("disabled", true).text("Saving…");
    var payload = { title: title, body: body, note_id: noteEdit ? noteEdit.note_id : 0 };
    payload[NOTE_OWNER_KEY] = currentId;
    callApi("note_save", payload, "POST", noteFiles).then(function () {
      $("#note_modal").prop("hidden", true);
      showToast(noteEdit ? "Note updated successfully." : "Note added successfully.");
      loadDetail(currentId);
    }, function (res) {
      $button.prop("disabled", false).text("Save");
      if (res && res.errors) showNoteErrors(res.errors);
    });
  });
  $("#note_list").on("click", ".ed", function () { openNoteForm($(this).closest(".note").data("note")); });
  $("#note_list").on("click", ".rmv", function () {
    var note = $(this).closest(".note").data("note");
    askConfirm("Confirm Delete", "Are you sure to delete this note?", "Delete", function () {
      callApi("note_delete", { note_id: note.note_id }, "POST").then(function () {
        showToast("Note deleted successfully.");
        loadDetail(currentId);
      });
    });
  });
  $("#btn_note_search").on("click", function () {
    var $s = $("#note_search");
    $s.prop("hidden", !$s.prop("hidden"));
    if (!$s.prop("hidden")) $s.trigger("focus"); else { $s.val(""); redrawActivity(); }
  });
  $("#note_search").on("input", function () { redrawActivity(); });
  $("#note_date, #tl_range, #tl_kind").on("change", function () { redrawActivity(); });


  /* ==========================================================
     8. IMPORT PAGE
     ========================================================== */

  // splits the text of a .csv file into rows of cells (understands "quoted, cells")
  function parseCsv(text) {
    var rows = [], row = [], cell = "", inQuotes = false;
    text = text.replace(/^\uFEFF/, "");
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
    imp = { file: null, rows: null, step: 1 };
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
    a.href = URL.createObjectURL(new Blob(["Asset Name,Description,Asset Number,Service And Part,GIAI,Ordered Date,Installation Date,Purchased Date,Warranty Expiration,Contact Email\n"], { type: "text/csv" }));
    a.download = "assets_sample.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // step 2: one drop-down per field, pre-selected when a column has the same name
  function showMapStep() {
    var headers = $.map(imp.rows[0], function (h) { return $.trim(h); });
    $(".map_select").each(function () {
      var $select = $(this);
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
      $.each(picked, function (field, header) { o[field] = header ? $.trim(r[headers.indexOf(header)] || "") : ""; });
      rows.push(o);
    });
    $("#import_next").prop("disabled", true);
    callApi("import", { rows: rows }, "POST").then(function (res) {
      return loadAssets().then(function () {
        $("#import_result").text(res.added + " record(s) imported, " + res.skipped + " skipped.");
        showImportStep(3);
      });
    }).always(function () { $("#import_next").prop("disabled", false); });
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

  // shows one of the four page sections: "empty", "list", "detail" or "import"
  function showOnly(name) {
    $("#empty_page").prop("hidden", name !== "empty");
    $("#list_page").prop("hidden", name !== "list");
    $("#detail_page").prop("hidden", name !== "detail");
    $("#import_page").prop("hidden", name !== "import");
    var listCrumb = name === "empty" || name === "list";
    $("#crumb_list").prop("hidden", !listCrumb);
    $("#crumb_detail").prop("hidden", listCrumb);
  }

  function showListPage() {
    currentId = 0;
    if (!assets.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // the address bar decides the page: #/ is the list, #/view/5 is asset 5, #/import is import
  function route() {
    closePopups();
    $(".drawer_wrap, .modal_wrap, #calendar").prop("hidden", true);
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    var fromContact = /^#\/new(?:\/contact\/(\d+))?$/.exec(location.hash);
    if (!match) tabRecordId = 0;
    if (match) loadDetail(parseInt(match[1], 10));
    else if (location.hash === "#/import") { currentId = 0; showOnly("import"); showImport(); }
    else if (fromContact) {
      // #/new (quick create on another page) or #/new/contact/5 (a contact's Related list):
      // the list behind, the form on top, with that contact filled in
      history.replaceState(null, "", "#/");
      showListPage();
      openForm(null, fromContact[1] ? { contactId: fromContact[1] } : null);
    }
    else showListPage();
  }
  $(window).on("hashchange", route);

  // the loader stays at least 2.4 seconds so the van animation can finish
  var loaderStart = Date.now();
  function hideLoader() {
    var wait = Math.max(0, 2400 - (Date.now() - loaderStart));
    setTimeout(function () {
      $("#loader").addClass("fsm_ld_out");
      setTimeout(function () { $("#loader").remove(); }, 200);
    }, wait);
  }

  // start: who is signed in -> load the assets -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    // the territory box suggests the organization's territories (Workforce > Territories)
    callApi("territories", {}, "GET").then(function (t) {
      $("#af_territory_list").empty();
      $.each(t.rows || [], function (i, r) { $("#af_territory_list").append($("<option>").val(r.name)); });
    });
    return loadAssets();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
