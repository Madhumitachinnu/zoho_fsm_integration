// Customers > Contacts
// Everything on this page is plain jQuery. The markup lives in contacts.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window)
//   3. Page frame (sidebar, top bar, panels)
//   4. Contact list (views, filters, columns, sort, paging, mass update, delete)
//   5. Create / edit contact form
//   6. Address windows (select an address, add / edit an address)
//   7. Contact detail page (timeline, notes, attachments, owner)
//   8. Merge contacts
//   9. Import data and import history
//  10. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "contacts.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Settings/Organization/organization.html";

  var user = null;          // the signed-in person (from contacts.php?action=me)
  var contacts = [];        // every contact of this account (from action=list)
  var customViews = [];     // custom views saved by this account
  var openToast = null;     // timer that hides the toast

  // every column the list can show; "get" gives the text of a cell
  var COLUMNS = [
    { key: "name", label: "Full Name", width: 200 },
    { key: "company", label: "Company", width: 150 },
    { key: "email", label: "Email", width: 220 },
    { key: "mobile", label: "Mobile", width: 140 },
    { key: "phone", label: "Phone", width: 140 },
    { key: "owner", label: "Contact Owner", width: 170 },
    { key: "created", label: "Created Time", width: 180 },
    { key: "billing_address", label: "Billing Address", width: 170 },
    { key: "contact_person", label: "Contact Person", width: 150 },
    { key: "created_by", label: "Created By", width: 160 },
    { key: "currency", label: "Currency", width: 110 },
    { key: "exchange_rate", label: "Exchange Rate", width: 130 },
    { key: "first_name", label: "First Name", width: 150 },
    { key: "last_name", label: "Last Name", width: 150 },
    { key: "modified_by", label: "Modified By", width: 160 },
    { key: "modified", label: "Modified Time", width: 180 },
    { key: "price_book", label: "Price Book", width: 160 },
    { key: "salutation", label: "Salutation", width: 110 },
    { key: "service_address", label: "Service Address", width: 170 },
    { key: "zbilling_id", label: "ZBilling Id", width: 130 }
  ];
  var DEFAULT_COLUMNS = ["name", "company", "email", "mobile", "phone", "owner", "created"];
  // fields the advanced filter and custom views can use (date fields have type "date")
  var FILTER_FIELDS = [
    ["name", "Full Name"], ["email", "Email"], ["phone", "Phone"], ["mobile", "Mobile"], ["company", "Company"],
    ["owner", "Contact Owner"], ["contact_person", "Contact Person"], ["created_by", "Created By"], ["created", "Created Time", "date"],
    ["currency", "Currency"], ["first_name", "First Name"], ["last_name", "Last Name"], ["modified_by", "Modified By"],
    ["modified", "Modified Time", "date"], ["price_book", "Price Book"], ["salutation", "Salutation"], ["zbilling_id", "ZBilling Id"]
  ];
  var TEXT_OPS = ["contains", "doesn't contains", "is", "isn't", "starts with", "ends with", "is empty", "is not empty"];
  var DATE_OPS = ["in the last", "due in", "On", "before", "after", "between", "Today", "Yesterday", "This Week", "This Month",
    "Last Week", "Last Month", "This Year", "is empty", "is not empty"];
  var NO_VALUE_OPS = ["is empty", "is not empty", "Today", "Yesterday", "This Week", "This Month", "Last Week", "Last Month", "This Year"];
  var SALUTATIONS = ["-None-", "Mr.", "Mrs.", "Ms.", "Dr.", "Prof."];

  // list page state
  var view = { id: "all", name: "All Contacts", criteria: [], columns: null };
  var columnKeys = DEFAULT_COLUMNS.slice();   // columns shown now, in order
  var widths = {};                            // dragged column widths
  var wrapText = false;
  var filters = {};         // simple filter: {name: "ra", email: "gmail"}
  var advanced = [];        // advanced filter rows: [{field, op, value, value2}]
  var advancedMode = false;
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked

  // detail page state
  var currentId = 0;
  var d = null;             // the open contact: {contact, addresses, notes, files, timeline}
  var detailTab = "timeline";

  // form state (create / edit drawer)
  var form = {};
  // address windows state
  var lookup = {};
  var addrForm = {};
  var confirmAction = null;
  var mg = {};              // merge state
  var imp = {};             // import state
  var history = [];         // import history rows
  var noteState = {};       // add / edit note window


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to contacts.php ----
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
    var top = box.bottom + 4;
    $pop.css({ left: Math.max(6, left), top: top });
  }
  // a click anywhere else closes the pop-ups
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
  });

  // ---- the confirm window ----
  function askConfirm(title, text, okLabel, onOk) {
    $("#confirm_title").text(title);
    $("#confirm_text").text(text);
    $("#confirm_ok").text(okLabel).attr("class", "btn " + (/Delete|Discard|Exit/.test(okLabel) ? "red" : "green"));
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
  function formatDate(text) {
    var p = String(text).split(/[- :]/);
    var d = new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
    var hours = d.getHours();
    var day = ("0" + d.getDate()).slice(-2);
    var hour12 = ("0" + (hours % 12 || 12)).slice(-2);
    var minutes = ("0" + d.getMinutes()).slice(-2);
    return MONTHS[d.getMonth()] + " " + day + ", " + d.getFullYear() + " " + hour12 + ":" + minutes + (hours < 12 ? " AM" : " PM");
  }

  // ---- text helpers ----
  function orDash(value) { return value ? value : "--"; }
  function companyText(c) { return c && c.company_id ? (c.company_name || "Company " + c.company_id) : ""; }

  // "12 Anna Salai, Chennai, Tamil Nadu 600002, India"
  function addressLines(a) {
    var stateZip = [a.state, a.zip_code].filter(Boolean).join(" ");
    var cityLine = [a.city, stateZip].filter(Boolean).join(", ");
    return [a.street_1, a.street_2, cityLine, a.country].filter(Boolean);
  }
  function addressOneLine(a) { return addressLines(a).join(", "); }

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
  $("#quick_contact").on("click", function () { closePopups(); openForm(null); });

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
    if ($("#book_list:visible").length) { $("#book_list").prop("hidden", true); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#view_drawer:visible").length) { $("#view_drawer").prop("hidden", true); return; }
    if ($("#contact_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });



  /* ==========================================================
     4. CONTACT LIST
     ========================================================== */

  function loadContacts() {
    return callApi("list", {}, "GET").then(function (res) {
      contacts = res.rows;
      customViews = res.views;
    });
  }

  function columnByKey(key) {
    var found = null;
    $.each(COLUMNS, function (i, c) { if (c.key === key) found = c; });
    return found;
  }

  // the text shown in a column (also used for filtering and sorting)
  function columnValue(c, key) {
    var you = user ? user.full_name : "";
    switch (key) {
      case "name": return c.full_name || "";
      case "company": return companyText(c);
      case "email": return c.email || "";
      case "mobile": return c.mobile || "";
      case "phone": return c.phone || "";
      case "owner": case "created_by": case "modified_by": return you;
      case "created": return c.created_at || "";
      case "modified": return c.modified_at || "";
      case "first_name": return c.first_name || "";
      case "last_name": return c.last_name || "";
      case "salutation": return c.salutation || "";
      case "price_book": return c.price_book_name || "";
      case "service_address": return c.service_address || "";
      case "billing_address": return c.billing_address || "";
      default: return "";                     // contact person, currency, exchange rate, ZBilling Id
    }
  }

  // ---- filtering ----
  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function toDate(text) {
    var p = String(text).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
  }
  // does one filter row match this contact?
  function rowMatches(c, r) {
    var raw = String(columnValue(c, r.field));
    var op = r.op;
    if (op === "is empty") return raw === "";
    if (op === "is not empty") return raw !== "";
    var isDate = r.field === "created" || r.field === "modified";
    if (isDate) {
      if (raw === "") return false;
      var day = startOfDay(toDate(raw));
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
      var v1 = r.value ? startOfDay(new Date(r.value)) : null;
      var v2 = r.value2 ? startOfDay(new Date(r.value2)) : null;
      if (!v1) return true;
      if (op === "On") return +day === +v1;
      if (op === "before") return day < v1;
      if (op === "after") return day > v1;
      if (op === "between") return v2 ? day >= v1 && day <= v2 : day >= v1;
      return true;
    }
    var text = raw.toLowerCase();
    var want = String(r.value || "").toLowerCase();
    if (op === "contains") return text.indexOf(want) >= 0;
    if (op === "doesn't contains") return text.indexOf(want) < 0;
    if (op === "is") return text === want;
    if (op === "isn't") return text !== want;
    if (op === "starts with") return text.indexOf(want) === 0;
    if (op === "ends with") return want === "" || text.slice(-want.length) === want;
    return true;
  }
  // the filter rows that apply now: the view, plus the simple or the advanced filter
  function activeRows() {
    var rows = view.criteria.slice();
    if (advancedMode) rows = rows.concat(advanced);
    else $.each(filters, function (key, wanted) { if (wanted) rows.push({ field: key, op: "contains", value: wanted }); });
    return rows;
  }

  function visibleContacts() {
    var rules = activeRows();
    var rows = contacts.filter(function (c) {
      var ok = true;
      $.each(rules, function (i, r) { if (ok && !rowMatches(c, r)) ok = false; });
      return ok;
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
    $row.append("<th class='chk pinned' style='left:0'><input type='checkbox' id='chk_all' aria-label='Select all'></th>");
    $cols.append("<col style='width:31px'>");
    $.each(columnKeys, function (i, key) {
      var col = columnByKey(key);
      var w = widths[key] || col.width;
      var $th = $("<th class='sortable'></th>").attr("data-key", key).text(col.label);
      if (i === 0) $th.addClass("pinned").css("left", "31px");
      if (sortKey === key) $th.append("<span class='sort_icon'>" + (sortDir === 1 ? "▲" : "▼") + "</span>");
      $th.append("<span class='rz' data-key='" + key + "'></span>");
      $row.append($th);
      $cols.append($("<col>").css("width", w + "px"));
    });
    $row.append("<th class='cm'><button type='button' class='icon_btn sm' id='btn_col_menu' aria-label='Column options'><i class='bi bi-layout-three-columns'></i></button></th>");
    $cols.append("<col style='width:40px'>");
    $("#contact_table").toggleClass("wrap", wrapText);
  }

  function cellHtml(c, key) {
    var $td = $("<td></td>");
    if (key === "owner" || key === "created_by" || key === "modified_by") {
      var name = columnValue(c, key);
      $td.append($("<span class='person'></span>").append($("<span class='avatar sm'></span>").text(name.charAt(0).toUpperCase()), $("<span></span>").text(name)));
    } else if (key === "created" || key === "modified") {
      $td.text(columnValue(c, key) ? formatDate(columnValue(c, key)) : "");
    } else {
      $td.text(columnValue(c, key));
    }
    return $td;
  }

  function drawList() {
    drawHead();
    var rows = visibleContacts();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var $body = $("#contact_rows").empty();
    $("#no_rows").prop("hidden", rows.length > 0);

    $.each(rows.slice((pageNo - 1) * perPage, pageNo * perPage), function (i, c) {
      var $tr = $("<tr></tr>").data("id", c.contact_id).toggleClass("on", !!selected[c.contact_id]);
      $tr.append($("<td class='chk pinned' style='left:0'></td>").append($("<input type='checkbox' class='row_chk' aria-label='Select row'>").prop("checked", !!selected[c.contact_id])));
      $.each(columnKeys, function (j, key) {
        var $td = cellHtml(c, key);
        if (j === 0) $td.addClass("first pinned").css("left", "31px");
        $tr.append($td);
      });
      $tr.append("<td></td>");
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
    var onPage = $("#contact_rows .row_chk").length;
    $("#chk_all").prop("checked", onPage > 0 && $("#contact_rows .row_chk:checked").length === onPage);
    $("#view_label").text(view.name);
    $("#btn_view_edit, #btn_view_refresh").prop("hidden", $("#filter").hasClass("closed"));
  }

  // ---- simple filter ----
  $("#filter").on("input", "input[data-filter]", function () {
    filters[$(this).data("filter")] = $.trim(this.value);
    pageNo = 1;
    drawList();
  });
  $("#btn_filter_toggle").on("click", function () { $("#filter").addClass("closed"); drawList(); });
  $("#btn_filter_open").on("click", function () { $("#filter").toggleClass("closed"); drawList(); });

  // ---- one filter row: operator + value (used by the advanced filter and by custom views) ----
  function fieldType(key) {
    var t = "text";
    $.each(FILTER_FIELDS, function (i, f) { if (f[0] === key) t = f[2] || "text"; });
    return t;
  }
  function fillOperator($op, key, current) {
    var ops = fieldType(key) === "date" ? DATE_OPS : TEXT_OPS;
    $op.empty();
    $.each(ops, function (i, o) { $("<option></option>").val(o).text(o).appendTo($op); });
    $op.val(current && ops.indexOf(current) >= 0 ? current : ops[0]);
  }
  function drawValueBox($box, key, op, value, value2) {
    $box.empty();
    if (NO_VALUE_OPS.indexOf(op) >= 0) return;
    var date = fieldType(key) === "date";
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
    $.each(FILTER_FIELDS, function (i, f) {
      if (term && f[1].toLowerCase().indexOf(term) < 0) return;
      var row = null;
      $.each(advanced, function (j, r) { if (r.field === f[0]) row = r; });
      var $item = $("<div class='adv_item'></div>").attr("data-field", f[0]);
      var $label = $("<label class='adv_check'></label>").append($("<input type='checkbox' class='adv_on'>").prop("checked", !!row), $("<span></span>").text(f[1]));
      $item.append($label);
      if (row) {
        var $op = $("<select class='inp adv_op'></select>");
        fillOperator($op, f[0], row.op);
        $item.append($op, $("<div class='adv_val'></div>"));
        drawValueBox($item.find(".adv_val"), f[0], $op.val(), row.value, row.value2);
      }
      $box.append($item);
    });
  }
  // keep what was typed in advanced rows before the list is redrawn
  function readAdvanced() {
    var keep = [];
    $("#adv_fields .adv_item").each(function () {
      var $it = $(this);
      if (!$it.find(".adv_on").prop("checked")) return;
      keep.push({ field: $it.data("field"), op: $it.find(".adv_op").val() || "contains", value: $it.find(".v1").val() || "", value2: $it.find(".v2").val() || "" });
    });
    return keep;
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
  $("#adv_search").on("input", function () { advanced = readAdvancedSafe(); drawAdvFields(); });
  function readAdvancedSafe() {
    // rows hidden by the search keep their values
    var shown = readAdvanced();
    var hiddenOnes = advanced.filter(function (r) { return !$("#adv_fields .adv_item[data-field='" + r.field + "']").length; });
    return shown.concat(hiddenOnes);
  }
  $("#adv_fields").on("change", ".adv_on", function () {
    advanced = readAdvancedSafe();
    drawAdvFields();
  });
  $("#adv_fields").on("change", ".adv_op", function () {
    var $it = $(this).closest(".adv_item");
    drawValueBox($it.find(".adv_val"), $it.data("field"), this.value, "", "");
  });
  $("#adv_clear").on("click", function () {
    advanced = [];
    advancedMode = false;
    $("#adv_search").val("");
    drawAdvFields();
    pageNo = 1;
    drawList();
  });
  $("#adv_apply").on("click", function () {
    advanced = readAdvancedSafe();
    advancedMode = advanced.length > 0;
    pageNo = 1;
    drawList();
  });

  // ---- sorting, ticking rows, paging ----
  $("#contact_table").on("click", "th.sortable", function (e) {
    if ($(e.target).hasClass("rz")) return;
    var key = $(this).data("key");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });
  $("#contact_rows").on("click", ".row_chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (this.checked) selected[id] = true; else delete selected[id];
    drawList();
  });
  $("#contact_table").on("change", "#chk_all", function () {
    var on = this.checked;
    $("#contact_rows tr").each(function () {
      var id = $(this).data("id");
      if (on) selected[id] = true; else delete selected[id];
    });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });
  $("#contact_rows").on("click", "tr", function (e) {
    if ($(e.target).closest(".chk").length) return;
    location.hash = "#/view/" + $(this).data("id");
  });
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });
  $("#btn_view_refresh").on("click", function () { loadContacts().then(drawList); });
  $("#btn_list_more").on("click", function () { openPopup($("#pop_list_more"), $(this), true); });
  $("#more_import, #btn_import").on("click", function () { closePopups(); location.hash = "#/import"; });

  // ---- column size (drag the right edge of a title) ----
  $("#contact_table").on("mousedown", ".rz", function (e) {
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
  $("#contact_table").on("click", "#btn_col_menu", function () { openPopup($("#pop_col_menu"), $(this), true); });
  $("#col_reset").on("click", function () { closePopups(); widths = {}; drawList(); });
  $("#col_wrap").on("click", function () { closePopups(); wrapText = !wrapText; drawList(); });
  $("#col_manage").on("click", function () {
    closePopups();
    colDraft = columnKeys.slice();
    $("#cols_search").val("");
    drawColsList();
    var box = $("#btn_col_menu")[0].getBoundingClientRect();
    $("#pop_cols").prop("hidden", false).css({ left: Math.max(6, box.right - $("#pop_cols").outerWidth()), top: box.bottom + 4 });
  });
  var colDraft = [];
  function drawColsList() {
    var term = $.trim($("#cols_search").val()).toLowerCase();
    var $list = $("#cols_list").empty();
    // the ticked columns first, in their order, then the rest
    var order = colDraft.concat(COLUMNS.map(function (c) { return c.key; }).filter(function (k) { return colDraft.indexOf(k) < 0; }));
    $.each(order, function (i, key) {
      var col = columnByKey(key);
      if (term && col.label.toLowerCase().indexOf(term) < 0) return;
      var on = colDraft.indexOf(key) >= 0;
      var $row = $("<div class='col_row' draggable='true'></div>").attr("data-key", key);
      $row.append("<i class='bi bi-grip-vertical grip'></i>");
      $row.append($("<label></label>").append($("<input type='checkbox'>").prop("checked", on).prop("disabled", key === "name"), $("<span></span>").text(col.label)));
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
      if (!dragKey || dragKey === to || colDraft.indexOf(dragKey) < 0 || colDraft.indexOf(to) < 0 || to === "name") return;
      colDraft.splice(colDraft.indexOf(dragKey), 1);
      colDraft.splice(colDraft.indexOf(to), 0, dragKey);
      drawColsList();
    });
  $("#cols_cancel").on("click", function () { $("#pop_cols").prop("hidden", true); });
  $("#cols_apply").on("click", function () {
    columnKeys = colDraft.slice();
    $("#pop_cols").prop("hidden", true);
    drawList();
  });
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest("#pop_cols, #col_manage").length) $("#pop_cols").prop("hidden", true);
  });

  // ---- views: All Contacts, Inactive Contacts, My Contacts, custom views ----
  var DEFAULT_VIEWS = [
    { id: "all", name: "All Contacts", criteria: [] },
    { id: "inactive", name: "Inactive Contacts", criteria: [] },
    { id: "mine", name: "My Contacts", criteria: [] }
  ];
  function drawViewItems() {
    var term = $.trim($("#view_search").val()).toLowerCase();
    var $box = $("#view_items").empty();
    function add(v, custom) {
      if (term && v.name.toLowerCase().indexOf(term) < 0) return;
      var $it = $("<div class='pop_item view_item'></div>").attr("data-id", v.id).toggleClass("on", String(view.id) === String(v.id));
      $it.append($("<span></span>").text(v.name));
      if (custom) $it.append("<i class='bi bi-trash view_del' title='Delete view'></i>");
      $box.append($it);
    }
    $box.append("<div class='pop_title'>DEFAULT VIEWS</div>");
    $.each(DEFAULT_VIEWS, function (i, v) { add(v, false); });
    if (customViews.length) $box.append("<div class='pop_title'>CUSTOM VIEWS</div>");
    $.each(customViews, function (i, v) { add({ id: "c" + v.view_id, name: v.name }, true); });
  }
  $("#btn_view").on("click", function () {
    $("#view_search").val("");
    drawViewItems();
    openPopup($("#pop_view"), $(this), false);
    $("#view_search").trigger("focus");
  });
  $("#view_search").on("input", drawViewItems);
  function applyView(id) {
    var v = null;
    $.each(DEFAULT_VIEWS, function (i, x) { if (x.id === id) v = { id: x.id, name: x.name, criteria: [], columns: null }; });
    $.each(customViews, function (i, x) {
      if ("c" + x.view_id === id) v = { id: id, name: x.name, criteria: JSON.parse(x.criteria || "[]"), columns: JSON.parse(x.columns_json || "[]") };
    });
    if (!v) v = { id: "all", name: "All Contacts", criteria: [], columns: null };
    view = v;
    columnKeys = v.columns && v.columns.length ? v.columns.slice() : DEFAULT_COLUMNS.slice();
    selected = {};
    pageNo = 1;
    drawList();
  }
  $("#view_items").on("click", ".view_item", function (e) {
    if ($(e.target).hasClass("view_del")) return;
    closePopups();
    applyView(String($(this).data("id")));
  });
  $("#view_items").on("click", ".view_del", function (e) {
    e.stopPropagation();
    var id = String($(this).closest(".view_item").data("id")).slice(1);
    closePopups();
    askConfirm("Delete Custom View", "Are you sure you want to delete this custom view?", "Delete", function () {
      callApi("view_delete", { view_id: id }, "POST").then(function () {
        showToast("Custom view deleted successfully.");
        if (view.id === "c" + id) view = { id: "all", name: "All Contacts", criteria: [], columns: null };
        return loadContacts();
      }).then(function () { applyView(view.id); });
    });
  });

  // ---- Create Custom View ----
  var vw = { criteria: [], columns: [] };
  $("#btn_new_view").on("click", function () {
    closePopups();
    $("#vt_source").empty();
    $.each(DEFAULT_VIEWS.concat($.map(customViews, function (v) { return { id: "c" + v.view_id, name: v.name }; })), function (i, v) {
      $("<option></option>").val(v.id).text(v.name).appendTo("#vt_source");
    });
    $("#vt_source").prop("hidden", true);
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
      $.each(customViews, function (i, x) {
        if ("c" + x.view_id === id) { criteria = JSON.parse(x.criteria || "[]"); cols = JSON.parse(x.columns_json || "[]"); }
      });
      if (id.charAt(0) !== "c") cols = DEFAULT_COLUMNS.slice();
    }
    openViewDrawer("", criteria, cols);
  });
  $("#btn_view_edit").on("click", function () { openViewDrawer("", view.criteria.concat(activeRowsOnlyFilters()), columnKeys.slice()); });
  function activeRowsOnlyFilters() { return activeRows().slice(view.criteria.length); }

  function openViewDrawer(name, criteria, cols) {
    vw = { criteria: $.extend(true, [], criteria), columns: cols.length ? cols.slice() : ["name"] };
    if (!vw.criteria.length) vw.criteria.push({ field: "name", op: "contains", value: "", value2: "" });
    $("#vw_name").val(name).removeClass("bad");
    $("#e_vw_name").prop("hidden", true);
    $("#vw_col_search").val("");
    drawViewCriteria();
    drawViewColumns();
    $("#view_drawer").prop("hidden", false);
    $("#vw_name").trigger("focus");
  }
  function drawViewCriteria() {
    var $box = $("#vw_criteria").empty();
    $.each(vw.criteria, function (i, r) {
      var $row = $("<div class='vw_row'></div>").attr("data-i", i);
      var $field = $("<select class='inp vw_field'></select>");
      $.each(FILTER_FIELDS, function (j, f) { $("<option></option>").val(f[0]).text(f[1]).appendTo($field); });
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
    var out = [];
    $("#vw_criteria .vw_row").each(function () {
      var $r = $(this);
      out.push({ field: $r.find(".vw_field").val(), op: $r.find(".vw_op").val(), value: $r.find(".v1").val() || "", value2: $r.find(".v2").val() || "" });
    });
    return out;
  }
  $("#vw_criteria").on("change", ".vw_field", function () {
    vw.criteria = readViewCriteria();
    var i = $(this).closest(".vw_row").data("i");
    vw.criteria[i].op = "";
    drawViewCriteria();
  });
  $("#vw_criteria").on("change", ".vw_op", function () { vw.criteria = readViewCriteria(); drawViewCriteria(); });
  $("#vw_criteria").on("click", ".vw_rm", function () {
    vw.criteria = readViewCriteria();
    vw.criteria.splice($(this).closest(".vw_row").data("i"), 1);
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
      if (vw.columns.indexOf(c.key) >= 0) return;
      if (term && c.label.toLowerCase().indexOf(term) < 0) return;
      $a.append($("<div class='vw_item' title='Click to select'></div>").attr("data-key", c.key).text(c.label));
    });
    $.each(vw.columns, function (i, key) {
      $s.append($("<div class='vw_item' draggable='true'></div>").attr("data-key", key).toggleClass("locked", key === "name").text(columnByKey(key).label));
    });
  }
  $("#vw_col_search").on("input", drawViewColumns);
  $("#vw_available").on("click", ".vw_item", function () { vw.columns.push($(this).data("key")); drawViewColumns(); });
  $("#vw_selected").on("click", ".vw_item", function () {
    var key = $(this).data("key");
    if (key === "name") return;                       // Full Name is always selected
    vw.columns = vw.columns.filter(function (k) { return k !== key; });
    drawViewColumns();
  });
  var vwDrag = "";
  $("#vw_selected").on("dragstart", ".vw_item", function () { vwDrag = $(this).data("key"); })
    .on("dragover", ".vw_item", function (e) { e.preventDefault(); })
    .on("drop", ".vw_item", function (e) {
      e.preventDefault();
      var to = $(this).data("key");
      if (!vwDrag || vwDrag === to || to === "name" || vwDrag === "name") return;
      vw.columns.splice(vw.columns.indexOf(vwDrag), 1);
      vw.columns.splice(vw.columns.indexOf(to), 0, vwDrag);
      drawViewColumns();
    });
  $("#view_close, #view_cancel").on("click", function () { $("#view_drawer").prop("hidden", true); });
  $("#view_save").on("click", function () {
    var name = $.trim($("#vw_name").val());
    if (!name) { $("#vw_name").addClass("bad"); $("#e_vw_name").text("Name is mandatory").prop("hidden", false); return; }
    var criteria = readViewCriteria().filter(function (r) {
      return NO_VALUE_OPS.indexOf(r.op) >= 0 || r.value !== "";
    });
    callApi("view_save", { name: name, criteria: criteria, columns: vw.columns }, "POST").then(function (res) {
      $("#view_drawer").prop("hidden", true);
      showToast("Custom view created successfully.");
      return loadContacts().then(function () { applyView("c" + res.view_id); });
    });
  });
  $("#vw_name").on("input", function () { $(this).removeClass("bad"); $("#e_vw_name").prop("hidden", true); });

  // ---- delete and mass update of ticked rows ----
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    askConfirm("Confirm Delete", "Are you sure you want to delete the " + ids.length + " selected contact(s)? This cannot be undone.", "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function () {
        selected = {};
        showToast(ids.length + " contact(s) deleted successfully.");
        return loadContacts();
      }).then(showListPage);
    });
  });
  $("#btn_mass_update").on("click", function () {
    $("#mu_field").val("");
    $("#mu_val_wrap").prop("hidden", true);
    $("#mu_err").prop("hidden", true);
    $("#mass_update_modal").prop("hidden", false);
  });
  $("#mu_field").on("change", function () {
    var f = this.value;
    $("#mu_val_wrap").prop("hidden", !f);
    $("#mu_val").prop("hidden", f === "salutation").val("");
    $("#mu_sal").prop("hidden", f !== "salutation").val("");
    $("#mu_err").prop("hidden", true);
  });
  $("#mu_cancel").on("click", function () { $("#mass_update_modal").prop("hidden", true); });
  $("#mu_save").on("click", function () {
    var f = $("#mu_field").val();
    if (!f) { showToast("Select a field to update", true); return; }
    var value = f === "salutation" ? $("#mu_sal").val() : $.trim($("#mu_val").val());
    if (f === "last_name" && !value) { $("#mu_err").text("Last Name is mandatory").prop("hidden", false); return; }
    callApi("mass_update", { ids: selectedIds(), field: f, value: value }, "POST").then(function (res) {
      $("#mass_update_modal").prop("hidden", true);
      showToast(res.count + " contact(s) updated successfully.");
      selected = {};
      return loadContacts();
    }, function (res) {
      if (res && res.errors && res.errors.value) $("#mu_err").text(res.errors.value).prop("hidden", false);
    }).then(drawList);
  });


  /* ==========================================================
     5. CREATE / EDIT CONTACT FORM
     ========================================================== */

  // contact = null for a new contact; addresses = the contact's addresses when editing
  function openForm(contact, addresses, afterSave) {
    var c = contact || {};
    form = {
      editing: !!contact,
      contact: c,
      afterSave: afterSave,
      saving: false,
      books: [],
      bookId: c.price_book_id ? String(c.price_book_id) : "",
      sal: c.salutation || "",
      addresses: $.map(addresses || [], function (a) { return $.extend({ key: String(a.address_id) }, a); }),
      drafts: 0,          // how many addresses were typed inside this form (they are saved together with the contact)
      picked: {
        service: c.service_address_id ? String(c.service_address_id) : "",
        billing: c.billing_address_id ? String(c.billing_address_id) : ""
      }
    };

    // the price books are needed for the "Price Book" box
    callApi("price_books", { include: c.price_book_id || 0 }, "GET").then(function (res) {
      form.books = res.books;
      fillForm();
      $("#contact_drawer").prop("hidden", false);
      $("#first_name").trigger("focus");
    });
  }

  function fillForm() {
    var c = form.contact;
    $("#drawer_title").text(form.editing ? "Edit Contact" : "Create Contact");
    $("#invoice_banner").prop("hidden", form.editing);
    $("#salutation").val(form.sal);
    $("#first_name").val(c.first_name || "");
    $("#last_name").val(c.last_name || "");
    $("#email").val(c.email || "");
    $("#phone").val(c.phone || "");
    $("#mobile").val(c.mobile || "");
    $("#company").val(c.company_name || "");
    $("#price_book").val(bookName(form.bookId));
    $("#price_book_x").prop("hidden", !form.bookId);
    clearAllErrors();
    drawPickedAddresses();
    form.snapshot = JSON.stringify(readForm());
  }

  // the values currently typed in the form
  function readForm() {
    return {
      id: form.contact.contact_id || 0,
      salutation: form.sal,
      first_name: $.trim($("#first_name").val()),
      last_name: $.trim($("#last_name").val()),
      email: $.trim($("#email").val()),
      phone: $.trim($("#phone").val()),
      mobile: $.trim($("#mobile").val()),
      price_book_id: form.bookId,
      company_name: $.trim($("#company").val()),
      service: form.picked.service,
      billing: form.picked.billing
    };
  }

  function clearAllErrors() {
    $("#contact_drawer .err").prop("hidden", true).text("");
    $("#contact_drawer .inp").removeClass("bad").removeAttr("aria-invalid");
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
    if (firstField) firstField.trigger("focus");
  }
  // mobile takes digits only, at most 10
  $("#mobile").on("input", function () {
    var digits = this.value.replace(/[^0-9]/g, "").slice(0, 10);
    if (digits !== this.value) this.value = digits;
  });
  // an error disappears as soon as the person starts fixing it
  $("#contact_drawer").on("input change", ".inp", function () {
    $("#e_" + this.id).prop("hidden", true).text("");
    $(this).removeClass("bad").removeAttr("aria-invalid");
  });

  // ---- salutation box (a drop-down you can type in to search) ----
  function showSalList() {
    var term = $.trim($("#salutation").val()).toLowerCase();
    var $list = $("#sal_list").empty();
    $.each(SALUTATIONS, function (i, s) {
      if (term && s !== "-None-" && s.toLowerCase().indexOf(term) < 0) return;
      $("<div class='ac_item' role='option'></div>").text(s).toggleClass("on", (s === "-None-" ? "" : s) === form.sal).appendTo($list);
    });
    $list.prop("hidden", false);
  }
  $("#salutation").prop("readonly", false);
  $("#salutation").on("focus click", function () { $(this).select(); showSalList(); });
  $("#salutation").on("input", showSalList);
  $("#salutation").on("blur", function () { $("#sal_list").prop("hidden", true); $(this).val(form.sal); });
  $(".dd_caret").on("mousedown", function (e) { e.preventDefault(); $("#salutation").trigger("focus"); showSalList(); });
  $("#sal_list").on("mousedown", ".ac_item", function (e) {
    e.preventDefault();
    var text = $(this).text();
    form.sal = text === "-None-" ? "" : text;
    $("#salutation").val(form.sal);
    $("#sal_list").prop("hidden", true);
  });
  $("#btn_invoice_import").on("click", function () { showToast("Zoho Invoice is not connected to this account.", true); });

  // ---- price book box (type to search) ----
  function bookName(id) {
    var name = "";
    $.each(form.books, function (i, b) { if (String(b.price_book_id) === String(id)) name = b.name; });
    return name;
  }
  function showBookList() {
    var term = $.trim($("#price_book").val()).toLowerCase();
    var $list = $("#book_list").empty();
    var found = 0;
    $.each(form.books, function (i, b) {
      if (term && b.name.toLowerCase().indexOf(term) < 0) return;
      found++;
      $("<div class='ac_item' role='option'></div>")
        .text(b.name)
        .toggleClass("on", String(b.price_book_id) === form.bookId)
        .data("id", b.price_book_id)
        .appendTo($list);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
    $list.prop("hidden", false);
  }
  $("#price_book").on("focus click", showBookList);
  $("#price_book").on("input", function () { form.bookId = ""; showBookList(); });
  $("#price_book").on("blur", function () {
    $("#book_list").prop("hidden", true);
    $(this).val(bookName(form.bookId));            // typed text that was not picked is dropped
  });
  $("#price_book").on("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      $("#book_list .ac_item").first().trigger("mousedown");
    }
  });
  $("#price_book_x").on("mousedown click", function (e) {
    e.preventDefault();
    form.bookId = "";
    $("#price_book").val("");
    $(this).prop("hidden", true);
  });
  $("#book_list").on("mousedown", ".ac_item", function (e) {
    e.preventDefault();
    form.bookId = String($(this).data("id"));
    $("#price_book").val($(this).text());
    $("#price_book_x").prop("hidden", false);
    $("#book_list").prop("hidden", true);
    $("#e_price_book_id").prop("hidden", true);
  });

  // ---- service / billing address boxes ----
  function findAddress(key) {
    var found = null;
    $.each(form.addresses, function (i, a) { if (a.key === key) found = a; });
    return found;
  }
  // formatted like Zoho: street lines, then "city, state, zip", then country
  function addressCardHtml(a) {
    var lines = [];
    var streets = $.grep([a.street_1, a.street_2], function (x) { return x; }).join(", ");
    if (streets) lines.push(streets + ",");
    var place = $.grep([a.city, a.state, a.zip_code], function (x) { return x; }).join(", ");
    if (place) lines.push(place + ",");
    if (a.country) lines.push(a.country);
    var html = "";
    if (a.address_name) html += "<b>" + $("<i></i>").text(a.address_name).html() + "</b>";
    $.each(lines, function (i, l) { html += $("<i></i>").text(l).html() + "<br>"; });
    return html;
  }
  function drawPickedAddresses() {
    $.each(["service", "billing"], function (i, kind) {
      var other = kind === "service" ? "billing" : "service";
      var a = form.picked[kind] ? findAddress(form.picked[kind]) : null;
      if (form.picked[kind] && !a) form.picked[kind] = "";      // the address no longer exists
      $("#pick_" + kind).val("");
      $("#box_" + kind).prop("hidden", !!a);
      $("#card_" + kind).prop("hidden", !a);
      $("#card_" + kind + "_text").html(a ? addressCardHtml(a) : "");
      $("#links_" + kind).prop("hidden", !form.picked[other]);
    });
  }

  // clicking the box opens a list of this contact's addresses with "+ Create New" at the bottom
  function showAddrList(kind) {
    var term = $.trim($("#pick_" + kind).val()).toLowerCase();
    var $list = $("#addr_list_" + kind).empty();
    var found = 0;
    $.each(form.addresses, function (i, a) {
      var text = (a.address_name || addressOneLine(a) || "");
      if (term && text.toLowerCase().indexOf(term) < 0 && addressOneLine(a).toLowerCase().indexOf(term) < 0) return;
      found++;
      $("<div class='ac_item' role='option'></div>").text(text).data("key", a.key).appendTo($list);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
    $list.append("<div class='ac_new' data-kind='" + kind + "'><i class='bi bi-plus-lg'></i>Create New</div>");
    $list.prop("hidden", false);
  }
  $("#contact_drawer").on("focus click input", ".lk_addr", function () { showAddrList($(this).data("kind")); });
  $("#contact_drawer").on("blur", ".lk_addr", function () {
    var kind = $(this).data("kind");
    $("#addr_list_" + kind).prop("hidden", true);
    $(this).val("");
  });
  $("#contact_drawer").on("mousedown", ".ac_list .ac_item[role=option]", function (e) {
    var $list = $(this).closest(".ac_list");
    if ($list.attr("id").indexOf("addr_list_") !== 0) return;
    e.preventDefault();
    var kind = $list.attr("id").replace("addr_list_", "");
    form.picked[kind] = String($(this).data("key"));
    $list.prop("hidden", true);
    drawPickedAddresses();
    $("#e_" + kind + "_address_id").prop("hidden", true).text("");
  });
  $("#contact_drawer").on("mousedown", ".ac_new", function (e) {
    e.preventDefault();
    var kind = $(this).data("kind");
    $("#addr_list_" + kind).prop("hidden", true);
    openAddressForm(null, kind);
  });
  // the pin button opens the "Select Address" window
  $("#contact_drawer").on("click", ".lk_btn_addr", function () {
    openLookup($(this).data("kind"));
  });
  // the card's icons: change, edit, create new, clear
  $("#contact_drawer").on("click", ".addr_card button", function () {
    var kind = $(this).data("kind");
    var act = $(this).data("act");
    if (act === "change") openLookup(kind);
    else if (act === "new") openAddressForm(null, kind);
    else if (act === "clear") { form.picked[kind] = ""; drawPickedAddresses(); }
    else if (act === "edit") {
      var a = findAddress(form.picked[kind]);
      if (a) openAddressForm(a, kind, a.key);
    }
  });
  // "Copy Billing Address" / "Copy Service Address" uses the other box's address for this box
  $("#contact_drawer").on("click", ".addr_links .link", function () {
    var kind = $(this).data("kind");
    var other = kind === "service" ? "billing" : "service";
    if (!form.picked[other]) return;
    form.picked[kind] = form.picked[other];
    drawPickedAddresses();
    $("#e_" + kind + "_address_id").prop("hidden", true).text("");
  });

  // ---- closing the drawer ----
  function formIsDirty() { return JSON.stringify(readForm()) !== form.snapshot; }
  function closeDrawer() {
    $("#contact_drawer").prop("hidden", true);
    $("#book_list, #sal_list").prop("hidden", true);
  }
  function tryCloseDrawer() {
    if (form.saving) return;
    if (!formIsDirty()) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made to this contact have not been saved.", "Discard", closeDrawer);
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);

  // ---- saving: the page only checks nothing, the server says what is wrong ----
  function setSaving(on) {
    form.saving = on;
    $("#drawer_save").prop("disabled", on).text(on ? "Saving…" : "Save");
    $("#drawer_cancel").prop("disabled", on);
  }
  $("#drawer_save").on("click", function () {
    if (form.saving) return;
    var v = readForm();
    setSaving(true);
    // addresses typed in this form that are still in use (the server creates them with the contact)
    var newAddresses = {};
    $.each(form.addresses, function (i, a) {
      if (a.draft && (a.key === v.service || a.key === v.billing)) newAddresses[a.key] = a;
    });
    callApi("save", {
      id: v.id, salutation: v.salutation, first_name: v.first_name, last_name: v.last_name,
      email: v.email, phone: v.phone, mobile: v.mobile, price_book_id: v.price_book_id, company_name: v.company_name,
      service_address_id: v.service, billing_address_id: v.billing, new_addresses: JSON.stringify(newAddresses)
    }, "POST").then(function (res) {
      setSaving(false);
      closeDrawer();
      showToast(form.editing ? "Contact updated successfully." : "Contact created successfully.");
      loadContacts().then(function () {
        if (form.afterSave) form.afterSave(res.id); else location.hash = "#/view/" + res.id;
      });
    }, function (res) {
      setSaving(false);
      if (res && res.errors) showFormErrors(res.errors);
    });
  });
  $(".create_contact").on("click", function () { openForm(null); });


  /* ==========================================================
     6. ADDRESS WINDOWS
     ========================================================== */

  // ---- "Select Service Address" window (lists the addresses of the contact) ----
  var LOOKUP_PER_PAGE = 10;

  function openLookup(kind) {
    lookup = { kind: kind, page: 1, field: "address_name", term: "" };
    $("#lookup_title").text("Select " + (kind === "service" ? "Service" : "Billing") + " Address");
    $("#lookup_search").val("").attr("placeholder", "Search " + (kind === "service" ? "Service" : "Billing") + " Address");
    $("#lookup_field").val("address_name");
    drawLookup();
    $("#lookup_modal").prop("hidden", false);
    $("#lookup_search").trigger("focus");
  }
  function lookupMatches() {
    var term = lookup.term.toLowerCase();
    return form.addresses.filter(function (a) {
      return !term || String(a[lookup.field] || "").toLowerCase().indexOf(term) >= 0;
    });
  }
  function drawLookup() {
    var rows = lookupMatches();
    var pages = Math.max(1, Math.ceil(rows.length / LOOKUP_PER_PAGE));
    if (lookup.page > pages) lookup.page = pages;
    var $body = $("#lookup_rows").empty();
    if (!rows.length) $body.append('<tr class="none"><td colspan="7">No Records Found</td></tr>');

    var columns = ["address_name", "street_1", "street_2", "city", "state", "country", "zip_code"];
    var pageRows = rows.slice((lookup.page - 1) * LOOKUP_PER_PAGE, lookup.page * LOOKUP_PER_PAGE);
    $.each(pageRows, function (i, a) {
      var $tr = $("<tr tabindex='0'></tr>").data("key", a.key).toggleClass("on", a.key === form.picked[lookup.kind]);
      $.each(columns, function (j, name) {
        $("<td></td>").text(a[name] || "").attr("title", a[name] || "").appendTo($tr);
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
    form.picked[lookup.kind] = String($(this).data("key"));
    drawPickedAddresses();
    $("#lookup_modal").prop("hidden", true);
  });

  // ---- Add / Edit address window (on the Addresses tab) ----
  var ADDRESS_FIELDS = ["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "territory", "latitude", "longitude"];

  // draftKind ("service" / "billing") is only given when the window is opened from the contact form
  // editKey is given when an address already in the contact form is edited
  function openAddressForm(address, draftKind, editKey) {
    var a = address || {};
    addrForm = { id: a.address_id || 0, saving: false, draftKind: draftKind || "", editKey: editKey || "" };
    $("#address_title").text(a.address_id || editKey ? "Edit Address" : "Add Address");
    $.each(ADDRESS_FIELDS, function (i, f) {
      var v = a[f] === null || a[f] === undefined ? "" : a[f];
      // latitude / longitude come from the database with trailing zeros (8.5082000)
      if ((f === "latitude" || f === "longitude") && v !== "") v = String(parseFloat(v));
      $("#af_" + f).val(v).removeClass("bad");
    });
    $("#address_modal .err").prop("hidden", true).text("");
    $("#address_modal").prop("hidden", false);
    $("#af_address_name").trigger("focus");
    showMap();
  }
  $("#address_modal").on("input", ".inp", function () {
    $("#ae_" + this.id.replace("af_", "")).prop("hidden", true);
    $(this).removeClass("bad");
  });
  $("#address_cancel, #address_close").on("click", function () { $("#address_modal").prop("hidden", true); });

  // ---- map in the address window: clicking it fills Latitude and Longitude ----
  var geoMap = null, geoMarker = null, geoLayers = {};
  function showMap() {
    if (!window.L) { $(".geo_map").prop("hidden", true); return; }
    if (!geoMap) {
      geoMap = L.map("af_map", { zoomControl: false }).setView([22.9, 79], 4);
      L.control.zoom({ position: "bottomright" }).addTo(geoMap);
      geoLayers.map = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" });
      geoLayers.satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Esri" });
      geoLayers.map.addTo(geoMap);
      geoMap.on("click", function (e) {
        $("#af_latitude").val(e.latlng.lat.toFixed(6)).trigger("input");
        $("#af_longitude").val(e.latlng.lng.toFixed(6)).trigger("input");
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
    if (move) geoMap.setView([lat, lng], Math.max(geoMap.getZoom(), 12));
  }
  $("#af_latitude, #af_longitude").on("input", function () { syncMarker(false); });
  $(".map_tabs").on("click", "button", function () {
    var layer = $(this).data("layer");
    $(".map_tabs button").removeClass("on");
    $(this).addClass("on");
    $.each(geoLayers, function (name, l) { if (geoMap) geoMap.removeLayer(l); });
    if (geoMap) geoLayers[layer].addTo(geoMap);
  });

  // the same checks the server makes, so the window can show them next to the field
  function checkAddressData(data) {
    var errors = {};
    $.each({ address_name: 100, street_1: 150, street_2: 150, city: 100, state: 100, zip_code: 20, country: 100, territory: 100 }, function (f, max) {
      if (data[f].length > max) errors[f] = "Use at most " + max + " characters";
    });
    $.each({ latitude: 90, longitude: 180 }, function (f, max) {
      var raw = data[f];
      if (raw !== "" && (isNaN(Number(raw)) || Math.abs(Number(raw)) > max)) errors[f] = "Enter a valid " + f;
    });
    return errors;
  }
  function showAddressErrors(errors) {
    $.each(errors, function (f, m) { $("#af_" + f).addClass("bad"); $("#ae_" + f).text(m).prop("hidden", false); });
  }

  $("#address_save").on("click", function () {
    if (addrForm.saving) return;
    var data = { id: addrForm.id, contact_id: currentId };
    $.each(ADDRESS_FIELDS, function (i, f) { data[f] = $.trim($("#af_" + f).val()); });
    var errors = checkAddressData(data);
    if (!$.isEmptyObject(errors)) { showAddressErrors(errors); return; }

    // from the contact form: keep the address in the form, it is saved together with the contact
    if (addrForm.draftKind) {
      var typed = false;
      $.each(["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "latitude"], function (i, f) { if (data[f]) typed = true; });
      if (!typed) { showToast("Unable to locate address", true); return; }
      var existing = addrForm.editKey ? findAddress(addrForm.editKey) : null;
      if (existing && !existing.draft) {
        // an address that is already saved: update it now, the contact form keeps using it
        addrForm.saving = true;
        callApi("address_save", data, "POST").then(function () {
          addrForm.saving = false;
          $.extend(existing, data);
          drawPickedAddresses();
          $("#address_modal").prop("hidden", true);
          showToast("Address updated successfully.");
        }, function (res) {
          addrForm.saving = false;
          if (res && res.errors) showAddressErrors(res.errors);
        });
        return;
      }
      if (existing) {
        $.extend(existing, data);                       // an address typed in this form earlier
        form.picked[addrForm.draftKind] = existing.key;
      } else {
        form.drafts++;
        var draft = $.extend({ key: "n" + form.drafts, draft: true }, data);
        form.addresses.push(draft);
        form.picked[addrForm.draftKind] = draft.key;
      }
      drawPickedAddresses();
      $("#e_" + addrForm.draftKind + "_address_id").prop("hidden", true).text("");
      $("#address_modal").prop("hidden", true);
      return;
    }
    addrForm.saving = true;
    callApi("address_save", data, "POST").then(function () {
      addrForm.saving = false;
      $("#address_modal").prop("hidden", true);
      showToast(addrForm.id ? "Address updated successfully." : "Address created successfully.");
      return reloadDetail();
    }, function (res) {
      addrForm.saving = false;
      if (res && res.errors) showAddressErrors(res.errors);
    });
  });
  $("#address_modal").on("keydown", "input", function (e) { if (e.key === "Enter") $("#address_save").trigger("click"); });


  /* ==========================================================
     7. CONTACT DETAIL PAGE
     ========================================================== */

  function loadDetail(id) {
    currentId = id;
    return callApi("get", { id: id }, "GET").then(function (res) {
      d = res;
      showOnly("detail");
      drawDetail();
    }, function () { location.hash = "#/"; });
  }
  function reloadDetail() { return loadContacts().then(function () { return loadDetail(currentId); }); }

  function drawAddressSummary(prefix, id) {
    var a = null;
    $.each(d.addresses, function (i, x) { if (String(x.address_id) === String(id)) a = x; });
    $("#d_" + prefix + "_name").text(a ? (a.address_name || "") : "");
    $("#d_" + prefix + "_line").text(a ? addressOneLine(a) : "--");
  }

  function drawDetail() {
    var c = d.contact;
    $("#d_name").text(c.full_name);
    $("#d_meta_email_box").prop("hidden", !c.email);
    $("#d_meta_email").text(c.email || "");
    $("#d_meta_phone_box").prop("hidden", !c.phone);
    $("#d_meta_phone").text(c.phone || "");
    $("#d_email").text(orDash(c.email));
    $("#d_phone").text(orDash(c.phone));
    $("#d_mobile").text(orDash(c.mobile));
    drawAddressSummary("service", c.service_address_id);
    drawAddressSummary("billing", c.billing_address_id);
    if (c.company_id && c.company_name) {
      $("#d_company").removeClass("dt_unlinked").empty().append($("<a>").attr("href", "../companies/companies_view.php?id=" + c.company_id).text(c.company_name));
    } else {
      $("#d_company").addClass("dt_unlinked").text("No Company Found");
    }
    $("#d_created").text("on " + formatDate(c.created_at));
    $("#d_modified").text("on " + formatDate(c.modified_at));
    showUserEverywhere();

    var pos = -1;
    $.each(contacts, function (i, x) { if (x.contact_id === c.contact_id) pos = i; });
    $("#dt_prev").prop("disabled", pos <= 0);
    $("#dt_next").prop("disabled", pos < 0 || pos >= contacts.length - 1);
    // the list is newest first, so "previous" is the one above it in the list
    $("#dt_prev").data("id", pos > 0 ? contacts[pos - 1].contact_id : 0);
    $("#dt_next").data("id", pos >= 0 && pos < contacts.length - 1 ? contacts[pos + 1].contact_id : 0);

    drawTimeline();
    drawAddressRows();
    drawNotes();
    drawFiles();
    showTab(detailTab);
  }
  $("#dt_prev, #dt_next").on("click", function () { var id = $(this).data("id"); if (id) location.hash = "#/view/" + id; });
  $("#dt_edit").on("click", function () { openForm(d.contact, d.addresses, function () { reloadDetail(); }); });
  $("#dt_more").on("click", function () { openPopup($("#pop_more"), $(this), true); });
  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure you want to delete this contact? This cannot be undone.", "Delete", function () {
      callApi("delete", { id: currentId }, "POST").then(function () {
        showToast("Contact deleted successfully.");
        return loadContacts();
      }).then(function () { location.hash = "#/"; });
    });
  });
  $("#more_owner").on("click", function () {
    closePopups();
    $("#owner_select").empty().append($("<option></option>").text(user.full_name));
    $("#owner_modal").prop("hidden", false);
  });
  $("#owner_cancel").on("click", function () { $("#owner_modal").prop("hidden", true); });
  $("#owner_save").on("click", function () {
    callApi("owner_change", { id: currentId }, "POST").then(function () {
      $("#owner_modal").prop("hidden", true);
      showToast("Owner changed successfully.");
      return reloadDetail();
    });
  });
  $("#more_merge").on("click", function () { closePopups(); location.hash = "#/merge/" + currentId; });

  // ---- tabs ----
  function showTab(name) {
    detailTab = name;
    $("#detail_tabs .tab").removeClass("on").filter("[data-tab='" + name + "']").addClass("on");
    $.each(["timeline", "insights", "addresses", "notes", "attachments", "related", "billing"], function (i, t) {
      $("#tab_" + t).prop("hidden", t !== name);
    });
  }
  $("#detail_tabs").on("click", ".tab[data-tab]", function () { showTab($(this).data("tab")); });
  $("#btn_more_tabs").on("click", function () { openPopup($("#pop_tabs"), $(this), true); });
  $("#pop_tabs").on("click", ".pop_item", function () {
    var t = $(this).data("tab");
    closePopups();
    $("#tab_btn_" + t).prop("hidden", false);
    showTab(t);
  });
  $(".tab_body").on("click", ".rel_create", function () { showToast("This module is not available yet.", true); });
  $("#ins_refresh, #ins_range").on("click change", function () { /* the figures are all 0 until the other modules exist */ });

  // ---- timeline ----
  function dayLabel(text) {
    var date = toDate(text);
    var label = MONTHS[date.getMonth()] + " " + ("0" + date.getDate()).slice(-2) + ", " + date.getFullYear();
    var days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
    return days === 0 ? "Today - " + label : days === 1 ? "Yesterday - " + label : label;
  }
  function drawTimeline() {
    var type = $("#tl_type").val();
    var range = $("#tl_range").val();
    var limit = range === "Last 7 days" ? 7 : range === "Last 30 days" ? 30 : range === "Last 12 months" ? 365 : 0;
    var $box = $("#tl_list").empty();
    var lastDay = "";
    var count = 0;
    $.each(d.timeline, function (i, ev) {
      if (type !== "Show all updates" && ev.title.toLowerCase().indexOf(type.toLowerCase()) < 0) return;
      if (limit && Math.round((startOfDay(new Date()) - startOfDay(toDate(ev.created_at))) / 86400000) > limit) return;
      var day = dayLabel(ev.created_at);
      if (day !== lastDay) { $box.append($("<div class='tl_day'></div>").text(day)); lastDay = day; }
      var $row = $("<div class='tl_row'></div>");
      var time = formatDate(ev.created_at).slice(13);
      $row.append($("<div class='tl_dot'></div>"),
        $("<div class='tl_txt'></div>").append($("<b></b>").text(ev.title), $("<small></small>").text(time + " . " + (user ? user.full_name : "")), $("<p></p>").text(ev.detail || "")));
      $box.append($row);
      count++;
    });
    if (!count) $box.append("<div class='none'>No Records Found</div>");
  }
  $("#tl_type, #tl_range").on("change", drawTimeline);

  // ---- addresses ----
  function drawAddressRows() {
    var $body = $("#address_rows").empty();
    $("#no_addresses").prop("hidden", d.addresses.length > 0);
    $("#address_table").prop("hidden", !d.addresses.length);
    $.each(d.addresses, function (i, a) {
      var $tr = $("<tr></tr>").attr("data-id", a.address_id);
      $.each(["address_name", "street_1", "street_2", "city", "state", "country", "zip_code"], function (j, f) { $("<td></td>").text(a[f] || "").appendTo($tr); });
      $tr.append("<td></td>");
      $tr.append($("<td class='acts'></td>").append(
        $("<button type='button' class='link a_edit'>Edit</button>"), " ", $("<button type='button' class='link danger a_delete'>Delete</button>")));
      $body.append($tr);
    });
  }
  $("#dt_add_addr").on("click", function () { openAddressForm(null); });
  $("#address_rows").on("click", ".a_edit", function () {
    var id = $(this).closest("tr").data("id");
    $.each(d.addresses, function (i, a) { if (a.address_id === id) openAddressForm(a); });
  });
  $("#address_rows").on("click", ".a_delete", function () {
    var id = $(this).closest("tr").data("id");
    askConfirm("Confirm Delete", "Are you sure you want to delete this address?", "Delete", function () {
      callApi("address_delete", { id: id }, "POST").then(function () { showToast("Address deleted successfully."); return reloadDetail(); });
    });
  });

  // ---- notes ----
  function filesOfNote(id) { return d.files.filter(function (f) { return String(f.note_id) === String(id); }); }
  function drawNotes() {
    $("#notes_blank").prop("hidden", d.notes.length > 0);
    $("#notes_box").prop("hidden", d.notes.length === 0);
    var term = $.trim($("#note_search").val()).toLowerCase();
    var date = $("#note_date").val();
    var days = date === "Today" ? 0 : date === "Last 7 days" ? 7 : date === "Last 30 days" ? 30 : -1;
    var mine = $("#note_users").val() === "Me";
    var $box = $("#note_list").empty();
    var shown = 0;
    $.each(d.notes, function (i, n) {
      if (term && (n.body + " " + (n.title || "")).toLowerCase().indexOf(term) < 0) return;
      if (days >= 0 && Math.round((startOfDay(new Date()) - startOfDay(toDate(n.created_at))) / 86400000) > days) return;
      shown++;
      var $n = $("<div class='note'></div>").attr("data-id", n.note_id);
      var $txt = $("<div class='note_txt'></div>");
      if (n.title) $txt.append($("<b></b>").text(n.title));
      $txt.append($("<p></p>").text(n.body));
      $.each(filesOfNote(n.note_id), function (j, f) {
        $txt.append($("<a class='file_chip'></a>").attr("href", API + "?action=download&id=" + f.attachment_id).append("<i class='bi bi-paperclip'></i>", document.createTextNode(" " + f.file_name)));
      });
      $txt.append($("<small></small>").text((user ? user.full_name : "") + " . " + formatDate(n.created_at) + " . Contacts"));
      $n.append($("<span class='avatar'></span>").text((user ? user.full_name : "?").charAt(0).toUpperCase()), $txt,
        $("<div class='note_acts'></div>").append($("<button type='button' class='link n_edit'>Edit</button>"), " ", $("<button type='button' class='link danger n_delete'>Delete</button>")));
      $box.append($n);
    });
    if (!shown && d.notes.length) $box.append("<div class='none'>No Records Found</div>");
  }
  $("#btn_note_search").on("click", function () { $("#note_search").prop("hidden", false).trigger("focus"); });
  $("#note_search").on("input", drawNotes);
  $("#note_date, #note_users").on("change", drawNotes);

  function openNoteWindow(note) {
    noteState = { id: note ? note.note_id : 0, files: [], saving: false };
    $("#note_title_text").text(note ? "Edit Note" : "Add Note");
    $("#n_body").val(note ? note.body : "");
    $("#n_title").val(note ? note.title || "" : "").prop("hidden", !(note && note.title));
    $("#btn_add_title").prop("hidden", !!(note && note.title));
    $("#n_pending").empty();
    $("#note_modal").prop("hidden", false);
    $("#n_body").trigger("focus");
  }
  $(".add_note").on("click", function () { openNoteWindow(null); });
  $("#notes_box, #note_list").on("click", ".n_edit", function () {
    var id = $(this).closest(".note").data("id");
    $.each(d.notes, function (i, n) { if (n.note_id === id) openNoteWindow(n); });
  });
  $("#note_list").on("click", ".n_delete", function () {
    var id = $(this).closest(".note").data("id");
    askConfirm("Confirm Delete", "Are you sure you want to delete this note?", "Delete", function () {
      callApi("note_delete", { note_id: id }, "POST").then(function () { showToast("Note deleted successfully."); return reloadDetail(); });
    });
  });
  $("#btn_add_title").on("click", function () { $(this).prop("hidden", true); $("#n_title").prop("hidden", false).trigger("focus"); });
  $("#btn_browse").on("click", function () { $("#n_files")[0].click(); });
  function takeNoteFiles(list) {
    $.each(list, function (i, f) { noteState.files.push(f); });
    var $p = $("#n_pending").empty();
    $.each(noteState.files, function (i, f) { $p.append($("<span class='file_chip'></span>").text(f.name)); });
  }
  $("#n_files").on("change", function () { takeNoteFiles(this.files); this.value = ""; });
  $("#n_drop").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
    .on("dragleave", function () { $(this).removeClass("over"); })
    .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); takeNoteFiles(e.originalEvent.dataTransfer.files); });
  $("#note_cancel").on("click", function () { $("#note_modal").prop("hidden", true); });
  $("#note_save").on("click", function () {
    if (noteState.saving) return;
    noteState.saving = true;
    callApi("note_save", { id: currentId, note_id: noteState.id, title: $.trim($("#n_title").val()), body: $.trim($("#n_body").val()) }, "POST", noteState.files).then(function () {
      noteState.saving = false;
      $("#note_modal").prop("hidden", true);
      showToast(noteState.id ? "Note updated successfully." : "Note created successfully.");
      return reloadDetail();
    }, function () { noteState.saving = false; });
  });

  // ---- attachments ----
  function formatSize(n) { return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB"; }
  function drawFiles() {
    var own = d.files.filter(function (f) { return !f.note_id; });
    var all = d.files;
    $("#files_blank").prop("hidden", all.length > 0);
    $("#files_box").prop("hidden", all.length === 0);
    var $body = $("#file_rows").empty();
    $.each(all, function (i, f) {
      $body.append($("<tr></tr>").attr("data-id", f.attachment_id).append(
        $("<td></td>").append($("<a class='link'></a>").attr("href", API + "?action=download&id=" + f.attachment_id).text(f.file_name)),
        $("<td></td>").text(formatSize(f.size)), $("<td></td>").text(formatDate(f.created_at)),
        $("<td class='acts'></td>").append($("<button type='button' class='link danger f_delete'>Delete</button>"))));
    });
  }
  $(".add_file").on("click", function () { $("#file_picker")[0].click(); });
  $("#file_picker").on("change", function () {
    var files = $.makeArray(this.files);
    this.value = "";
    if (!files.length) return;
    callApi("file_upload", { id: currentId }, "POST", files).then(function () {
      showToast("Attachment added successfully.");
      return reloadDetail();
    });
  });
  $("#file_rows").on("click", ".f_delete", function () {
    var id = $(this).closest("tr").data("id");
    askConfirm("Confirm Delete", "Are you sure you want to delete this attachment?", "Delete", function () {
      callApi("file_delete", { attachment_id: id }, "POST").then(function () { showToast("Attachment deleted successfully."); return reloadDetail(); });
    });
  });


  /* ==========================================================
     8. MERGE CONTACTS
     ========================================================== */

  var MERGE_FIELDS = [
    ["salutation", "Salutation"], ["first_name", "First Name"], ["last_name", "Last Name"], ["email", "Email"], ["phone", "Phone"],
    ["mobile", "Mobile"], ["company", "Company"], ["price_book_id", "Price Book"], ["service_address_id", "Service Address"],
    ["billing_address_id", "Billing Address"], ["invoice", "Invoice Id"]
  ];

  function recordCells(c) {
    var you = user ? user.full_name : "";
    return [c.full_name, companyText(c) || "--", c.email || "--", c.mobile || "--", c.phone || "--", you, c.created_at ? formatDate(c.created_at) : "--"];
  }
  function showMerge(id) {
    var master = null;
    $.each(contacts, function (i, c) { if (c.contact_id === id) master = c; });
    if (!master) { location.hash = "#/"; return; }
    mg = { master: master, picked: [], step: 1 };
    $("#merge_title").text("Merge Contact");
    $("#merge_search").val("");
    $("#merge_results").prop("hidden", true);
    var $tr = $("<tr></tr>");
    $.each(recordCells(master), function (i, t) { $("<td></td>").text(t).appendTo($tr); });
    $("#merge_master").empty().append($tr);
    drawMergeRows();
    setMergeStep(1);
  }
  function setMergeStep(step) {
    mg.step = step;
    $("#merge_step1").prop("hidden", step !== 1);
    $("#merge_step2").prop("hidden", step !== 2);
    $("#merge_back").prop("hidden", step !== 2);
    $("#merge_next").text(step === 1 ? "Next" : "Merge").prop("disabled", step === 1 && !mg.picked.length);
  }
  function drawMergeRows() {
    var $body = $("#merge_rows").empty();
    $.each(mg.picked, function (i, c) {
      var $tr = $("<tr></tr>").attr("data-id", c.contact_id);
      $tr.append($("<td class='c'></td>").append($("<input type='checkbox' class='mg_chk' checked aria-label='Selected'>")));
      $.each(recordCells(c), function (j, t) { $("<td></td>").text(t).appendTo($tr); });
      $body.append($tr);
    });
    $("#merge_all").prop("checked", mg.picked.length > 0);
    $("#merge_next").prop("disabled", mg.step === 1 && !mg.picked.length);
  }
  $("#merge_rows").on("change", ".mg_chk", function () {
    if (this.checked) return;
    var id = $(this).closest("tr").data("id");
    mg.picked = mg.picked.filter(function (c) { return c.contact_id !== id; });
    drawMergeRows();
  });
  $("#merge_all").on("change", function () { if (!this.checked) { mg.picked = []; drawMergeRows(); } });
  var mergeTimer = null;
  function searchMerge() {
    var term = $.trim($("#merge_search").val());
    callApi("merge_search", { q: term, id: mg.master.contact_id }, "GET").then(function (res) {
      var $box = $("#merge_results").empty();
      if (!res.rows.length) $box.append("<div class='ac_none'>No Results found</div>");
      $.each(res.rows, function (i, c) {
        var on = mg.picked.some(function (p) { return p.contact_id === c.contact_id; });
        $box.append($("<label class='ac_item mg_res'></label>").data("c", c).append($("<input type='checkbox'>").prop("checked", on), $("<span></span>").text(c.full_name + (c.email ? " (" + c.email + ")" : ""))));
      });
      $box.prop("hidden", false);
    });
  }
  $("#merge_search").on("focus input", function () { clearTimeout(mergeTimer); mergeTimer = setTimeout(searchMerge, 200); });
  $("#merge_results").on("change", ".mg_res input", function () {
    var c = $(this).closest(".mg_res").data("c");
    mg.picked = mg.picked.filter(function (p) { return p.contact_id !== c.contact_id; });
    if (this.checked) {
      if (mg.picked.length >= 5) { this.checked = false; showToast("You can merge up to five records at a time.", true); return; }
      mg.picked.push(c);
    }
    drawMergeRows();
  });
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".add_rec").length) $("#merge_results").prop("hidden", true);
  });
  $("#merge_cancel").on("click", function () { location.hash = "#/view/" + mg.master.contact_id; });
  $("#merge_back").on("click", function () { setMergeStep(1); });

  // step 2: every field has one radio per record
  function pickText(c, f, addresses) {
    if (f === "price_book_id") return c.price_book_name || "--";
    if (f === "service_address_id" || f === "billing_address_id") {
      var name = "--";
      $.each(addresses, function (i, a) { if (a.address_id === c[f]) name = a.address_name || addressOneLine(a); });
      return name;
    }
    if (f === "company" || f === "invoice") return "--";
    return c[f] || "--";
  }
  function buildMergePick(records) {
    mg.records = records;                       // [{contact, addresses}] master first
    var $t = $("#merge_pick").empty();
    var $head = $("<tr><th>Fields</th></tr>");
    $.each(records, function (i, r) {
      var $th = $("<th></th>").append($("<span></span>").text(i === 0 ? "Master Record" : "Record " + i), " ",
        $("<button type='button' class='link mg_all'>Select All</button>").data("col", i));
      $head.append($th);
    });
    $t.append($("<thead></thead>").append($head));
    var $body = $("<tbody></tbody>");
    $.each(MERGE_FIELDS, function (i, f) {
      var $tr = $("<tr></tr>").append($("<td></td>").text(f[1]));
      $.each(records, function (j, r) {
        var text = pickText(r.contact, f[0], r.addresses);
        $("<td></td>").append($("<label class='rd'></label>").append(
          $("<input type='radio'>").attr({ name: "mg_" + f[0], value: j }).prop("checked", j === 0).prop("disabled", f[0] === "company" || f[0] === "invoice"),
          document.createTextNode(" " + text))).appendTo($tr);
      });
      $body.append($tr);
    });
    $t.append($body);
  }
  $("#merge_pick").on("click", ".mg_all", function () {
    var col = $(this).data("col");
    $.each(MERGE_FIELDS, function (i, f) { $("#merge_pick input[name='mg_" + f[0] + "'][value='" + col + "']:not(:disabled)").prop("checked", true); });
  });
  $("#merge_next").on("click", function () {
    if (mg.step === 1) {
      var ids = [mg.master.contact_id].concat(mg.picked.map(function (c) { return c.contact_id; }));
      $.when.apply($, ids.map(function (id) { return callApi("get", { id: id }, "GET"); })).then(function () {
        var results = $.makeArray(arguments);
        buildMergePick($.map(results, function (r) { return { contact: r.contact, addresses: r.addresses }; }));
        $("#merge_title").text("Merge Contacts");
        $("#mg_master_name").text(mg.master.full_name);
        setMergeStep(2);
      });
      return;
    }
    var picks = {};
    $.each(MERGE_FIELDS, function (i, f) {
      var j = parseInt($("#merge_pick input[name='mg_" + f[0] + "']:checked").val(), 10) || 0;
      picks[f[0]] = mg.records[j].contact.contact_id;
    });
    var others = mg.picked.map(function (c) { return c.contact_id; });
    askConfirm("Merge Contacts", "The chosen records will be merged into the master record and then deleted. Do you want to continue?", "Merge", function () {
      callApi("merge", { master_id: mg.master.contact_id, ids: others, picks: picks }, "POST").then(function (res) {
        showToast("Contacts merged successfully.");
        return loadContacts().then(function () { location.hash = "#/view/" + res.id; });
      });
    });
  });


  /* ==========================================================
     9. IMPORT DATA AND IMPORT HISTORY
     ========================================================== */

  // the fields of every module that can be mapped; "section" groups the address fields
  var ADDRESS_MAP = [["currency", "Currency"], ["street_1", "Street 1"], ["city", "City"], ["state", "State"], ["country", "Country"],
    ["zip_code", "Zip Code"], ["latitude", "Latitude"], ["longitude", "Longitude"], ["address_name", "Address Name"], ["street_2", "Street 2"],
    ["territory", "Territory"], ["address_type", "Address Type"]];
  function importFields(module) {
    var out = [];
    if (module === "Contacts") {
      var mode = $("input[name='imp_mode']:checked").val();
      var needId = mode !== "add" && $("#imp_find_by").val() === "contact_id" || mode === "add" && $("#imp_skip_by").val() === "contact_id";
      if (needId) out.push({ key: "contact_id", label: "Contact Id" });
      out.push({ key: "owner", label: "Contact Owner" }, { key: "salutation", label: "Salutation" }, { key: "first_name", label: "First Name" },
        { key: "last_name", label: "Last Name", required: true }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
        { key: "mobile", label: "Mobile" }, { key: "company", label: "Company (Company Name)" }, { key: "price_book", label: "Price Book" },
        { key: "contact_currency", label: "Currency" });
      $.each(["service", "billing"], function (i, kind) {
        out.push({ section: (kind === "service" ? "Service" : "Billing") + " Address" });
        $.each(ADDRESS_MAP, function (j, f) { out.push({ key: kind + "_" + f[0], label: f[1] }); });
      });
    } else if (module === "Addresses") {
      out.push({ key: "contact_id", label: "Contact Id", required: true });
      $.each(ADDRESS_MAP, function (j, f) { if (f[0] !== "currency" && f[0] !== "address_type") out.push({ key: f[0], label: f[1] }); });
    } else {
      out.push({ key: "parent_id", label: "Parent Id", required: true }, { key: "note_title", label: "Note Title" },
        { key: "note_content", label: "Note Content", required: true });
    }
    return out;
  }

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

  var MODULE_OF = { contacts: "Contacts", addresses: "Addresses", notes: "Notes" };

  function showImport() {
    imp = { files: {}, step: 1, map: {}, repl: {}, module: "" };
    $(".imp_card").each(function () {
      $(this).find(".imp_pick").prop("hidden", false);
      $(this).find(".imp_file").prop("hidden", true);
    });
    $("input[name='imp_mode'][value='add']").prop("checked", true);
    $("#imp_skip_by").val("");
    $("#mode_add_sub").prop("hidden", false);
    $("#mode_find_sub").prop("hidden", true);
    showImportStep(1);
  }
  function showImportStep(step) {
    imp.step = step;
    $("#import_step1").prop("hidden", step !== 1);
    $("#import_step2").prop("hidden", step !== 2);
    $("#import_step3").prop("hidden", step !== 3);
    $(".steps span").removeClass("on").filter("[data-step='" + step + "']").addClass("on");
    $("#import_next").text(step === 2 ? "Import" : "Next").toggle(step < 3).prop("disabled", step === 1 && $.isEmptyObject(imp.files));
    $("#import_prev").prop("hidden", step !== 2);
    $("#import_cancel").toggle(step < 3);
  }

  // a file was chosen or dropped on one of the three cards
  function takeCsv($card, file) {
    if (!file) return;
    var kind = $card.data("kind");
    if (!/\.csv$/i.test(file.name)) { showToast("Only .csv files are supported", true); return; }
    if (file.size > 5 * 1024 * 1024) { showToast("File size should not exceed 5MB", true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var rows = parseCsv(String(reader.result));
      if (rows.length < 2) { showToast("The file has no records to import", true); return; }
      if (rows.length - 1 > 50000) { showToast("You can import up to 50000 records in a single import", true); return; }
      imp.files[kind] = { name: file.name, size: file.size, rows: rows };
      $card.find(".imp_pick").prop("hidden", true);
      $card.find(".imp_file").prop("hidden", false);
      $card.find(".fn").text(file.name);
      $card.find(".fs").text(formatSize(file.size) + " · " + (rows.length - 1) + " records");
      showImportStep(1);
    };
    reader.readAsText(file, "ISO-8859-1");
  }
  $(".imp_card").on("click", ".btn_choose", function () { $(this).closest(".imp_card").find(".csv_input")[0].click(); });
  $(".imp_card").on("change", ".csv_input", function () { takeCsv($(this).closest(".imp_card"), this.files[0]); this.value = ""; });
  $(".imp_card").on("dragover", function (e) { e.preventDefault(); $(this).addClass("over"); })
    .on("dragleave", function () { $(this).removeClass("over"); })
    .on("drop", function (e) { e.preventDefault(); $(this).removeClass("over"); takeCsv($(this), e.originalEvent.dataTransfer.files[0]); });
  $(".imp_card").on("click", ".rm_file", function () {
    var $card = $(this).closest(".imp_card");
    delete imp.files[$card.data("kind")];
    $card.find(".imp_pick").prop("hidden", false);
    $card.find(".imp_file").prop("hidden", true);
    showImportStep(1);
  });
  $("input[name='imp_mode']").on("change", function () {
    var m = $("input[name='imp_mode']:checked").val();
    $("#mode_add_sub").prop("hidden", m !== "add");
    $("#mode_find_sub").prop("hidden", m === "add");
  });
  $("#btn_sample").on("click", function () {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["Contact Id,Salutation,First Name,Last Name,Email,Phone,Mobile,Price Book,Service Street 1,Service City,Service State,Service Country,Service Zip Code\n"], { type: "text/csv" }));
    a.download = "Sample_file.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ---- step 2: map the columns of the file to the fields ----
  function normalize(t) { return String(t).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function autoMap(module) {
    var headers = imp.files[module.toLowerCase()].rows[0];
    var map = {};
    $.each(importFields(module), function (i, f) {
      if (!f.key) return;
      var label = normalize(f.label.replace(/\(.*\)/, ""));
      var prefix = f.key.indexOf("service_") === 0 ? "service" : f.key.indexOf("billing_") === 0 ? "billing" : "";
      $.each(headers, function (j, h) {
        var n = normalize(h);
        if (map[f.key] !== undefined) return;
        if (prefix ? (n === prefix + label || n === label + prefix || n === normalize(prefix + " address " + f.label)) : (n === label || n === normalize(f.key))) map[f.key] = String(j);
      });
    });
    return map;
  }
  function showMapStep() {
    var $mod = $("#map_module").empty();
    var modules = [];
    $.each(imp.files, function (kind) { modules.push(MODULE_OF[kind]); });
    $.each(modules, function (i, m) { $("<option></option>").val(m).text(m).appendTo($mod); });
    $.each(modules, function (i, m) {
      imp.map[m] = autoMap(m);
      imp.repl[m] = {};
    });
    imp.module = modules[0];
    $mod.val(imp.module);
    drawMapRows();
    showImportStep(2);
  }
  function drawMapRows() {
    var m = imp.module;
    var rows = imp.files[m.toLowerCase()].rows;
    var headers = rows[0];
    var $body = $("#map_rows").empty();
    var total = 0, mapped = 0;
    $.each(importFields(m), function (i, f) {
      if (f.section) { $body.append($("<tr class='sec'></tr>").append($("<td colspan='4'></td>").text(f.section))); return; }
      total++;
      var $sel = $("<select class='inp map_select'></select>").attr("data-key", f.key);
      $sel.append("<option value=''>Select Column</option>");
      $.each(headers, function (j, h) { $("<option></option>").val(j).text($.trim(h) || "Column " + (j + 1)).appendTo($sel); });
      var cur = imp.map[m][f.key];
      $sel.val(cur === undefined ? "" : cur);
      if (cur !== undefined && cur !== "") mapped++;
      var sample = "";
      if (cur !== undefined && cur !== "") sample = [rows[1], rows[2]].filter(Boolean).map(function (r) { return r[cur] || ""; }).join("\n");
      var $label = $("<td></td>").text(f.label);
      if (f.required) $label.append("<span class='star'> *</span>");
      $body.append($("<tr></tr>").append($label, $("<td></td>").append($sel),
        $("<td></td>").append($("<input class='inp map_repl' placeholder='Value'>").attr("data-key", f.key).val(imp.repl[m][f.key] || "")),
        $("<td class='sample'></td>").text(sample)));
    });
    $("#map_total").text(total);
    $("#map_mapped").text(mapped);
    $("#map_unmapped").text(total - mapped);
  }
  $("#map_module").on("change", function () { imp.module = this.value; drawMapRows(); });
  $("#map_rows").on("change", ".map_select", function () {
    var key = $(this).data("key");
    imp.map[imp.module][key] = this.value;
    drawMapRows();
  });
  $("#map_rows").on("input", ".map_repl", function () { imp.repl[imp.module][$(this).data("key")] = this.value; });
  $("#map_reset").on("click", function () { imp.map[imp.module] = {}; drawMapRows(); });
  $("#map_auto").on("click", function () { imp.map[imp.module] = autoMap(imp.module); drawMapRows(); });

  // ---- running the import (one request per uploaded file) ----
  function missingRequired() {
    var missing = "";
    $.each(imp.files, function (kind) {
      var m = MODULE_OF[kind];
      $.each(importFields(m), function (i, f) {
        if (f.required && !missing && (imp.map[m][f.key] === undefined || imp.map[m][f.key] === "")) missing = m + ": " + f.label;
      });
    });
    return missing;
  }
  function hasUnmapped() {
    var any = false;
    $.each(imp.files, function (kind) {
      var m = MODULE_OF[kind];
      $.each(importFields(m), function (i, f) { if (f.key && (imp.map[m][f.key] === undefined || imp.map[m][f.key] === "")) any = true; });
    });
    return any;
  }
  function rowsFor(m) {
    var file = imp.files[m.toLowerCase()];
    var out = [];
    $.each(file.rows.slice(1), function (i, r) {
      var o = {};
      $.each(imp.map[m], function (key, col) {
        if (col === "" || col === undefined) return;
        var v = $.trim(r[col] || "");
        if (v === "" && imp.repl[m][key]) v = imp.repl[m][key];
        o[key] = v;
      });
      out.push(o);
    });
    return out;
  }
  function runImport() {
    var mode = $("input[name='imp_mode']:checked").val();
    var by = mode === "add" ? $("#imp_skip_by").val() : $("#imp_find_by").val();
    var keep = $("#imp_keep_empty").prop("checked");
    var kinds = ["contacts", "addresses", "notes"].filter(function (k) { return imp.files[k]; });
    var summary = [];
    $("#import_next").prop("disabled", true);
    function next(i) {
      if (i >= kinds.length) {
        return loadContacts().then(function () {
          $("#import_result").text(summary.join("  "));
          showImportStep(3);
        });
      }
      var m = MODULE_OF[kinds[i]];
      return callApi("import_run", {
        module: m, file_name: imp.files[kinds[i]].name, rows: rowsFor(m),
        mode: m === "Contacts" ? mode : "add", by: m === "Contacts" ? by : "", keep_empty: keep
      }, "POST").then(function (res) {
        summary.push(m + ": " + res.added + " added, " + res.updated + " updated, " + res.skipped + " skipped.");
        return next(i + 1);
      }, function () { $("#import_next").prop("disabled", false); });
    }
    next(0);
  }
  $("#import_next").on("click", function () {
    if (imp.step === 1) { showMapStep(); return; }
    var miss = missingRequired();
    if (miss) { showToast("Map the mandatory field: " + miss, true); return; }
    if (hasUnmapped()) {
      askConfirm("Proceed with unmapped fields?", "Some of the fields are not mapped. The data of the unmapped fields will not be imported.", "Yes, Initiate Import", runImport);
      return;
    }
    runImport();
  });
  $("#import_prev").on("click", function () { showImportStep(1); });
  $("#import_cancel").on("click", function () {
    askConfirm("Exit Data Import?", "Uploaded files will be permanently deleted and data import will be discarded. Do you want to exit?", "Yes, Exit", function () {
      location.hash = "#/";
    });
  });
  $("#import_done").on("click", function () { location.hash = "#/"; });
  $("#import_history, #btn_history_link").on("click", function () { location.hash = "#/import-history"; });

  // ---- import history ----
  function loadHistory() {
    return callApi("import_history", {}, "GET").then(function (res) { history = res.rows; drawHistory(); });
  }
  function drawHistory() {
    var term = $.trim($("#hist_search").val()).toLowerCase();
    var $body = $("#hist_rows").empty();
    var shown = 0;
    $.each(history, function (i, h) {
      if (term && (h.file_name + " " + h.module).toLowerCase().indexOf(term) < 0) return;
      shown++;
      $body.append($("<tr></tr>").append($("<td></td>").text(h.file_name), $("<td></td>").text(h.module), $("<td></td>").text(formatDate(h.created_at)),
        $("<td></td>").text(h.imported_by), $("<td></td>").append($("<span class='st'></span>").addClass(h.status.toLowerCase()).text(h.status)), $("<td></td>").text(h.total)));
    });
    $("#hist_none").prop("hidden", shown > 0);
  }
  $("#hist_search").on("input", drawHistory);
  $("#hist_refresh").on("click", loadHistory);
  $("#history_import").on("click", function () { location.hash = "#/import"; });


  /* ==========================================================
     10. ROUTING AND START-UP
     ========================================================== */

  // shows one of the page sections
  function showOnly(name) {
    $.each(["empty", "list", "detail", "merge", "import", "history"], function (i, n) { $("#" + n + "_page").prop("hidden", name !== n); });
    var listCrumb = name === "empty" || name === "list";
    $("#crumb_list").prop("hidden", !listCrumb);
    $("#crumb_detail").prop("hidden", listCrumb);
  }

  function showListPage() {
    currentId = 0;
    if (!contacts.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // the address bar decides the page: #/ list, #/view/5 contact 5, #/merge/5, #/import, #/import-history
  function route() {
    closePopups();
    $("#contact_drawer, #view_drawer, .modal_wrap").prop("hidden", true);
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    var merge = /^#\/merge\/(\d+)$/.exec(location.hash);
    if (match) {
      if (parseInt(match[1], 10) !== currentId) detailTab = "timeline";
      loadDetail(parseInt(match[1], 10));
    }
    else if (merge) { currentId = parseInt(merge[1], 10); showOnly("merge"); showMerge(currentId); }
    // #/new: Create was pressed in another module's contact lookup
    else if (location.hash === "#/new") { history.replaceState(null, "", "#/"); showListPage(); openForm(null); }
    else if (location.hash === "#/import") { currentId = 0; showOnly("import"); showImport(); }
    else if (location.hash === "#/import-history") { currentId = 0; showOnly("history"); loadHistory(); }
    else showListPage();
  }
  $(window).on("hashchange", route);

  // start: who is signed in -> load the contacts -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    // the territory box suggests the organization's territories (Workforce > Territories)
    callApi("companies", {}, "GET").then(function (t) {
      $("#company_list").empty();
      $.each(t.rows || [], function (i, r) { $("#company_list").append($("<option>").val(r.name)); });
    });
    callApi("territories", {}, "GET").then(function (t) {
      $("#af_territory_list").empty();
      $.each(t.rows || [], function (i, r) { $("#af_territory_list").append($("<option>").val(r.name)); });
    });
    return loadContacts();
  }).then(function () {
    route();
  });

});
