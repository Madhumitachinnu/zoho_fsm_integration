// Work Order Management > Estimates
// Everything on this page is plain jQuery. The markup lives in estimates.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window, dates)
//   3. Page frame (sidebar, top bar, panels)
//   4. Estimate list (views, filter, sort, paging, delete)
//   5. Create / edit estimate form (details, service and part lines, totals)
//   6. Lookups (contact, asset, address) and the calendar
//   7. Estimate detail page (preview, cards, status buttons, tabs)
//   8. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "estimates.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Setups/setups.html";
  var CONTACTS_PAGE = "../../customers/contacts/contacts.html";
  var ASSETS_PAGE = "../../customers/assets/assets.html";
  var REQUESTS_PAGE = "../requests/requests.html";
  var APPOINTMENTS_PAGE = "../service_appointments/service_appointments.html";
  // addresses are saved by the Contacts page, they belong to the contact
  var CONTACTS_API = "../../customers/contacts/contacts.php";
  var PRICE_BOOKS_PAGE = "../../Catalog and Pricing/Price Books/price_books.html";

  var UNITS = ["Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binders"];

  var user = null;
  var estimates = [];
  var openToast = null;

  var filters = {};
  var sortKey = "";
  var sortDir = 1;
  var pageNo = 1;
  var perPage = 10;
  var selected = {};
  var showTotal = false;
  var viewName = "All Estimates";

  var currentId = 0;
  var detail = null;

  var form = {};
  var lookup = {};
  var confirmAction = null;

  // the views of the "All Estimates" menu: the title and the status each one keeps
  var VIEWS = [
    ["Estimates Converted to Work Orders", "Converted to Work Order"],
    ["All Estimates", ""],
    ["Approved Estimates", "Approved"],
    ["Cancelled Estimates", "Cancelled"],
    ["Expired Estimates", "Expired"],
    ["New Estimates", "New"],
    ["Rejected Estimates", "Rejected"],
    ["Waiting For Approval Estimates", "Waiting For Approval"]
  ];


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  function callApi(action, data, method, files) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      $.each(files || [], function (i, f) { body.append("files[]", f); });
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
        if (!res.errors) showToast(res.message || "Something went wrong", true);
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
    if (!$(e.target).closest(".as_lk").length) $(".as_lk .ac_list").prop("hidden", true);
    if (!$(e.target).closest("#calendar, .as_date").length) $("#calendar").prop("hidden", true);
  });

  function askConfirm(title, text, okLabel, onOk) {
    $("#confirm_title").text(title);
    $("#confirm_text").text(text);
    $("#confirm_ok").text(okLabel).removeClass("red").addClass("green");
    confirmAction = onOk;
    $("#confirm_modal").prop("hidden", false);
  }
  $("#confirm_cancel").on("click", function () { $("#confirm_modal").prop("hidden", true); });
  $("#confirm_ok").on("click", function () {
    $("#confirm_modal").prop("hidden", true);
    if (confirmAction) confirmAction();
  });

  // ---- dates and numbers ----
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function two(n) { return ("0" + n).slice(-2); }
  function parseStamp(text) {
    var p = String(text).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0, p[5] || 0);
  }
  function formatDateTime(text) {
    if (!text) return "";
    var d = parseStamp(text);
    var h = d.getHours();
    return MONTHS[d.getMonth()] + " " + two(d.getDate()) + ", " + d.getFullYear() + " " + two(h % 12 || 12) + ":" + two(d.getMinutes()) + (h < 12 ? " AM" : " PM");
  }
  function formatDay(ymd) {
    if (!ymd) return "";
    var p = String(ymd).split("-");
    return MONTHS[p[1] - 1] + " " + p[2] + ", " + p[0];
  }
  function ymdOf(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }
  function dayLabel(text) {
    var d = parseStamp(text);
    return MONTHS[d.getMonth()] + " " + two(d.getDate()) + ", " + d.getFullYear();
  }
  function timeLabel(text) {
    var d = parseStamp(text);
    var h = d.getHours();
    return two(h % 12 || 12) + ":" + two(d.getMinutes()) + (h < 12 ? " AM" : " PM");
  }
  function ymdNow() { return ymdOf(new Date()); }
  function money(n) {
    return (parseFloat(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }

  function orDash(value) { return value ? value : "--"; }
  function companyText(row) { return row && row.company_id ? (row.company_name || "Company " + row.company_id) : ""; }
  function fileSize(bytes) {
    bytes = parseInt(bytes, 10) || 0;
    return bytes < 1024 ? bytes + " B" : bytes < 1048576 ? (bytes / 1024).toFixed(1) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
  }
  function addressLines(a) {
    var stateZip = [a.state, a.zip_code].filter(Boolean).join(" ");
    var cityLine = [a.city, stateZip].filter(Boolean).join(", ");
    return [a.street_1, a.street_2, cityLine, a.country].filter(Boolean);
  }
  function pickAddress(r, kind) {
    return {
      address_id: r[kind + "_address_id"], address_name: r[kind + "_name"], street_1: r[kind + "_street_1"], street_2: r[kind + "_street_2"],
      city: r[kind + "_city"], state: r[kind + "_state"], zip_code: r[kind + "_zip"], country: r[kind + "_country"]
    };
  }

  function statusColor(status) {
    if (status === "Waiting For Approval") return "green";
    if (status === "Approved") return "purple";
    if (status === "Converted to Work Order") return "blue";
    if (status === "Rejected") return "red";
    if (status === "Expired" || status === "Cancelled") return "grey";
    return "";
  }
  function statusPill(status) { return $("<span class='rq_st'></span>").addClass(statusColor(status)).text(status); }

  function showUserEverywhere() {
    if (!user) return;
    $(".owner_name").text(user.full_name);
    $(".owner_email").text(user.email);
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
  $("#quick_contact").on("click", function () { closePopups(); location.href = CONTACTS_PAGE; });
  $("#quick_asset").on("click", function () { closePopups(); location.href = ASSETS_PAGE + "#/new"; });
  $("#quick_request").on("click", function () { closePopups(); location.href = REQUESTS_PAGE + "#/new"; });
  $("#quick_estimate").on("click", function () { closePopups(); openForm(null); });
  $("#quick_appointment").on("click", function () { closePopups(); location.href = APPOINTMENTS_PAGE; });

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
  $(".help_link").on("click", function () { window.open("https://www.zoho.com/fsm/help/", "_blank", "noopener"); });

  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    if ($("#calendar:visible").length) { $("#calendar").prop("hidden", true); return; }
    if ($(".as_lk .ac_list:visible").length) { $(".as_lk .ac_list").prop("hidden", true); return; }
    if ($("#address_modal:visible").length) { $("#address_modal").prop("hidden", true); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#estimate_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. ESTIMATE LIST
     ========================================================== */

  function loadEstimates() {
    return callApi("list", {}, "GET").then(function (res) { estimates = res.rows; });
  }

  function columnValue(r, key) {
    if (key === "company") return companyText(r);
    return r[key] == null ? "" : String(r[key]);
  }

  function viewStatus() {
    var found = "";
    $.each(VIEWS, function (i, v) { if (v[0] === viewName.replace(/^My /, "")) found = v[1]; });
    return found;
  }

  function visibleEstimates() {
    var status = viewStatus();
    var rows = estimates.filter(function (r) {
      if (status && r.status !== status) return false;
      var ok = true;
      $.each(filters, function (key, wanted) {
        if (!wanted) return;
        if (key === "status") { if (r.status !== wanted) ok = false; return; }
        if (String(columnValue(r, key)).toLowerCase().indexOf(wanted.toLowerCase()) < 0) ok = false;
      });
      return ok;
    });
    if (sortKey) {
      rows.sort(function (a, b) {
        if (sortKey === "grand_total") return sortDir * (num(a.grand_total) - num(b.grand_total));
        return sortDir * String(columnValue(a, sortKey)).localeCompare(String(columnValue(b, sortKey)), undefined, { numeric: true, sensitivity: "base" });
      });
    }
    return rows;
  }

  function selectedIds() { return Object.keys(selected); }

  function drawList() {
    var rows = visibleEstimates();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);

    var $body = $("#estimate_rows").empty();
    $.each(pageRows, function (i, r) {
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      var values = [r.estimate_number, r.summary, null, r.contact_name, companyText(r), r.asset_name, "₹ " + money(r.grand_total), r.owner_name, formatDateTime(r.created_at)];
      $.each(values, function (j, text) {
        var $cell = $cells.eq(j + 1);
        if (j === 2) { $cell.addClass("st_pill_td").append(statusPill(r.status)); return; }
        $cell.text(text || "").attr("title", text || "");
      });
      $cells.eq(1).addClass("g_link");
      $tr.find(".row_chk").prop("checked", !!selected[r.estimate_id]);
      $tr.toggleClass("selected", !!selected[r.estimate_id]);
      $tr.data("id", r.estimate_id);
      $body.append($tr);
    });
    $("#no_rows").prop("hidden", pageRows.length > 0);

    $("#estimate_table th.sortable").each(function () {
      var key = $(this).data("sort");
      var icon = sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "";
      $(this).find(".sort_icon").attr("class", "sort_icon bi " + icon);
    });
    $("#chk_all").prop("checked", pageRows.length > 0 && pageRows.every(function (r) { return selected[r.estimate_id]; }));

    $("#total_count").text(showTotal ? rows.length : "###");
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#per_page").val(perPage);

    var count = selectedIds().length;
    $("#top_normal").prop("hidden", count > 0);
    $("#top_selected").prop("hidden", count === 0);
    $("#sel_count").text(count + " Records Selected");
    $("#view_label").text(viewName);
  }

  $("#filter").on("input change", "[data-filter]", function () {
    filters[$(this).data("filter")] = $.trim(this.value);
    pageNo = 1;
    selected = {};
    drawList();
  });
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  $("#estimate_table").on("click", "th.sortable", function () {
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });

  $("#estimate_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#chk_all").on("change", function () {
    var tick = this.checked;
    var rows = visibleEstimates().slice((pageNo - 1) * perPage, pageNo * perPage);
    $.each(rows, function (i, r) { if (tick) selected[r.estimate_id] = true; else delete selected[r.estimate_id]; });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });
  $("#estimate_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });

  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  function drawViewItems() {
    var term = $.trim($("#view_search").val()).toLowerCase();
    var $box = $("#view_items").empty();
    var names = $.map(VIEWS, function (v) { return v[0]; });
    var mine = ["My Estimates"].concat($.map(names, function (n) { return n === "All Estimates" ? null : "My " + n; }));
    var at = names.indexOf("New Estimates");
    $.each(names.slice(0, at).concat(mine, names.slice(at)), function (i, name) {
      if (term && name.toLowerCase().indexOf(term) < 0) return;
      $("<div class='pop_item'></div>").text(name).toggleClass("on", name === viewName).appendTo($box);
    });
  }
  $("#btn_view").on("click", function () { $("#view_search").val(""); drawViewItems(); openPopup($("#pop_view"), $(this), false); $("#view_search").trigger("focus"); });
  $("#view_search").on("input", drawViewItems);
  $("#view_items").on("click", ".pop_item", function () {
    viewName = $(this).text();
    pageNo = 1;
    selected = {};
    closePopups();
    drawList();
  });

  $("#btn_columns").on("click", function () { openPopup($("#pop_columns"), $(this), true); });
  $("#col_manage").on("click", function () { closePopups(); showToast("All columns are shown"); });
  $("#col_reset").on("click", function () {
    closePopups();
    $("#col_group col[data-w]").each(function () { $(this).css("width", $(this).data("w") + "px"); });
  });
  $("#col_wrap").on("click", function () {
    closePopups();
    var on = !$(".grid").hasClass("wrap");
    $(".grid").toggleClass("wrap", on);
    $(this).text(on ? "Clip Text" : "Wrap Text");
  });

  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function (res) {
        selected = {};
        showToast(res.message);
        return loadEstimates();
      }).then(showListPage);
    });
  });

  // Mass Update: one field, one value, for every ticked row
  $("#btn_mass").on("click", function () {
    $("#mass_field, #mass_text").val("");
    $("#mass_value_row, #e_mass").prop("hidden", true);
    $("#mass_modal").prop("hidden", false);
  });
  $("#mass_field").on("change", function () {
    $("#mass_text").val("");
    $("#e_mass").prop("hidden", true);
    $("#mass_value_row").prop("hidden", !this.value);
  });
  $("#mass_cancel").on("click", function () { $("#mass_modal").prop("hidden", true); });
  $("#mass_save").on("click", function () {
    var field = $("#mass_field").val();
    if (!field) { $("#e_mass").text("Field Name is mandatory").prop("hidden", false); return; }
    callApi("mass_update", { ids: selectedIds(), field: field, value: $.trim($("#mass_text").val()) }, "POST").then(function (res) {
      $("#mass_modal").prop("hidden", true);
      selected = {};
      showToast(res.message);
      loadEstimates().then(showListPage);
    }, function (res) {
      if (res && res.errors) $("#e_mass").text(res.errors[field] || res.message).prop("hidden", false);
    });
  });

  $(".create_estimate").on("click", function () { openForm(null); });


  /* ==========================================================
     5. CREATE / EDIT ESTIMATE FORM
     ========================================================== */

  var PICKS = {
    contact: { input: "#contact_id", idKey: "contact_id", label: function (r) { return r.full_name; } },
    asset: { input: "#asset_id", idKey: "asset_id", label: function (r) { return r.name; } },
    service: { input: "#service_address_id", idKey: "address_id", label: function (r) { return r.address_name; } },
    billing: { input: "#billing_address_id", idKey: "address_id", label: function (r) { return r.address_name; } }
  };

  // e = an estimate (with its lines) to edit or clone, null for a new one
  // opts: {clone: true, request: the request row the form starts from, afterSave: function}
  function openForm(e, opts) {
    opts = opts || {};
    var a = e ? e.estimate : (opts.request || {});
    var editing = !!e && !opts.clone;
    form = {
      editing: editing, estimate: a, lines: e ? e.lines : [], request: opts.request || null, afterSave: opts.afterSave, saving: false,
      contacts: [], assets: [], addresses: [], items: { Service: [], Part: [] }, files: [], notes: [],
      priceBookId: e ? (a.price_book_id || "") : "",
      priceBookName: e ? (a.price_book_name || "") : "",
      picked: {
        contact: a.contact_id ? { id: String(a.contact_id), label: a.contact_name || "", row: a } : null,
        asset: a.asset_id ? { id: String(a.asset_id), label: a.asset_name || "" } : null,
        service: a.service_address_id ? { id: String(a.service_address_id), label: a.service_name || "", row: e ? pickAddress(a, "service") : null } : null,
        billing: a.billing_address_id ? { id: String(a.billing_address_id), label: a.billing_name || "", row: e ? pickAddress(a, "billing") : null } : null
      }
    };
    $.when(callApi("contacts", {}, "GET"), callApi("assets", a.contact_id ? { contact_id: a.contact_id } : {}, "GET"),
      a.contact_id ? callApi("addresses", { contact_id: a.contact_id }, "GET") : null)
      .then(function (contacts, assets, addresses) {
        form.contacts = contacts.rows;
        form.assets = assets.rows;
        form.addresses = addresses ? addresses.rows : [];
        // a form that starts from a request: names and address rows come from the lists
        if (!e && a.contact_id) {
          var c = $.grep(form.contacts, function (x) { return String(x.contact_id) === String(a.contact_id); })[0];
          if (c) {
            form.picked.contact = { id: String(c.contact_id), label: c.full_name, row: c };
            form.priceBookId = c.price_book_id || "";
            form.priceBookName = c.price_book_name || "";
          }
          var asset = $.grep(form.assets, function (x) { return String(x.asset_id) === String(a.asset_id); })[0];
          form.picked.asset = asset ? { id: String(asset.asset_id), label: asset.name } : null;
          $.each(["service", "billing"], function (i, kind) {
            var row = $.grep(form.addresses, function (x) { return String(x.address_id) === String(a[kind + "_address_id"]); })[0];
            form.picked[kind] = row ? { id: String(row.address_id), label: row.address_name, row: row } : null;
          });
        }
        if (e && !form.picked.service.row) form.picked.service = null;
        return loadItems();
      }).then(function () {
        fillForm();
        $("#estimate_drawer").prop("hidden", false);
        // Zoho opens the form at the top and does not put the cursor in Summary
        $("#estimate_drawer .drawer_body").scrollTop(0);
      });
  }

  // the services and parts with the price they have in the contact's price book
  function loadItems() {
    var data = form.priceBookId ? { price_book_id: form.priceBookId } : {};
    return $.when(callApi("items", $.extend({ kind: "Service" }, data), "GET"), callApi("items", $.extend({ kind: "Part" }, data), "GET")).then(function (s, p) {
      form.items.Service = s.rows;
      form.items.Part = p.rows;
    });
  }

  function fillForm() {
    var a = form.estimate;
    $("#drawer_title").text(form.editing ? "Edit Estimate" : (form.request ? "Convert to Estimate" : "Create Estimate"));
    $("#summary").val(a.summary || "");
    $("#company").val(a.company_name || "");
    $.each(["email", "phone", "mobile", "terms"], function (i, f) { $("#" + f).val(a[f] || ""); });
    setDate("expiry_date", a.expiry_date || "");
    $("#discount").val(a.discount != null && a.discount !== "" ? num(a.discount) : 0);
    $("#discount_type").val(a.discount_type || "Percent");
    $("#adjustment").val(a.adjustment != null && a.adjustment !== "" ? num(a.adjustment) : 0);
    $("#retainer_invoice").prop("checked", String(a.retainer_invoice) === "1");
    $("#retainer_percentage").val(a.retainer_percentage != null && a.retainer_percentage !== "" ? num(a.retainer_percentage) : "");
    drawRetainerBox();
    $("#addbar").prop("hidden", form.editing);
    clearAllErrors();
    drawPicks();
    drawPending();
    drawPriceBook();
    // the lines: an edited or cloned estimate brings its own, a new one starts with one empty service line
    $("#rows_service, #rows_part, #opt_rows_service, #opt_rows_part").empty();
    $.each(form.lines, function (i, l) { addLine(l.kind, String(l.is_optional) === "1", l); });
    refreshOptionalTitles();
    recalc();
  }

  function drawPriceBook() {
    $("#pb_name").text(form.priceBookName || "Select Price Book");
  }

  // ticking "Create a retainer invoice" shows the "Percentage to be collected" box
  function drawRetainerBox() {
    var on = $("#retainer_invoice").prop("checked");
    $("#retainer_box").prop("hidden", !on);
    if (!on) clearError("retainer_percentage");
  }
  $("#retainer_invoice").on("change", drawRetainerBox);

  function pickedId(kind) { return form.picked[kind] ? form.picked[kind].id : ""; }

  function drawPicks() {
    $.each(PICKS, function (kind, p) {
      var picked = form.picked[kind];
      $(p.input).val(picked ? picked.label : "");
      $('.as_x[data-kind="' + kind + '"]').prop("hidden", !picked);
    });
    drawAddressCard("service");
    drawAddressCard("billing");
  }

  // the card in the form joins the lines with commas the way Zoho does: "14, Main Road, Velachery," / "Chennai, Tamil Nadu, 600042," / "India"
  function cardLines(a) {
    var lines = [
      [a.street_1, a.street_2].filter(Boolean).join(", "),
      [a.city, a.state, a.zip_code].filter(Boolean).join(", "),
      a.country
    ].filter(Boolean);
    return $.map(lines, function (t, i) { return i < lines.length - 1 ? t + "," : t; });
  }

  // an address that was picked shows as a card with change / edit / add buttons beside it
  function drawAddressCard(kind) {
    var picked = form.picked[kind];
    var other = kind === "service" ? "billing" : "service";
    var $card = $("#card_" + kind).empty();
    $("#box_" + kind).prop("hidden", !!picked);
    $card.prop("hidden", !picked);
    $("#linked_" + kind).remove();
    if (picked) {
      var $info = $("<div class='rq_card_info'></div>").appendTo($card);
      $("<b></b>").text(picked.row.address_name || "").appendTo($info);
      $.each(cardLines(picked.row), function (i, line) { $("<span></span>").text(line).appendTo($info); });
      $("<button type='button' class='rq_x' aria-label='Clear'><i class='bi bi-x-lg'></i></button>").data("kind", kind).appendTo($card);
      var $side = $("<div class='rq_card_side'></div>").appendTo($card);
      $.each([["rq_change", "bi-arrow-repeat", "Change address"], ["rq_edit", "bi-pencil", "Edit address"], ["rq_new", "bi-plus-lg", "New address"]], function (i, btn) {
        $("<button type='button'></button>").addClass(btn[0]).attr({ "aria-label": btn[2], title: btn[2] }).data("kind", kind).append($("<i class='bi'></i>").addClass(btn[1])).appendTo($side);
      });
    }
    // "Copy Billing Address" shows whenever the other one is picked
    $("#copy_" + kind).prop("hidden", !form.picked[other]);
    // Zoho shows this note only on an address that was copied from the other box
    if (picked && form.picked[other] && form.picked[other].id === picked.id) $("<div class='rq_linked'><i class='bi bi-info-circle'></i> Address linked to Contact</div>").attr("id", "linked_" + kind).insertAfter("#copy_" + kind);
  }
  $("#estimate_drawer").on("click", ".rq_x", function () {
    var kind = $(this).data("kind");
    form.picked[kind] = null;
    drawPicks();
  });
  $("#estimate_drawer").on("click", ".rq_change", function () { openLookup($(this).data("kind")); });
  $("#estimate_drawer").on("click", ".rq_new", function () { openAddressForm(null, $(this).data("kind")); });
  $("#estimate_drawer").on("click", ".rq_edit", function () {
    var kind = $(this).data("kind");
    var id = form.picked[kind].id;
    var row = form.addresses.filter(function (a) { return String(a.address_id) === id; })[0];
    openAddressForm(row || form.picked[kind].row, kind);
  });
  $("#copy_service, #copy_billing").on("click", function () {
    var kind = this.id === "copy_service" ? "service" : "billing";
    var other = kind === "service" ? "billing" : "service";
    var from = form.picked[other];
    if (!from) return;
    form.picked[kind] = { id: from.id, label: from.label, row: from.row };
    clearError(PICKS[kind].input.slice(1));
    drawPicks();
  });

  // ---- the service and part lines ----
  function addLine(kind, optional, data) {
    var l = data || {};
    var k = kind.toLowerCase();
    var $tr = $($.trim($("#line_template").html()));
    $tr.data("kind", kind).data("optional", optional ? 1 : 0).data("item_id", l.item_id || "");
    var $unit = $tr.find(".ln_unit");
    $("<option value=''>Select</option>").appendTo($unit);
    $.each(UNITS, function (i, u) { $("<option></option>").val(u).text(u).appendTo($unit); });
    $tr.find(".ln_name").attr("placeholder", "Search " + kind);
    $tr.find(".ln_name").val(l.item_name || "");
    $tr.find(".ln_desc").val(l.description || "");
    $tr.find(".ln_qty").val(l.quantity != null ? num(l.quantity) : 0);
    $tr.find(".ln_unit").val(l.unit || "");
    $tr.find(".ln_qtype").val(l.quantity_type || "Manual");
    $tr.find(".ln_price").val(l.list_price != null ? num(l.list_price) : 0);
    $tr.find(".ln_book").text(l.item_name && form.priceBookName ? form.priceBookName : "");
    $(optional ? "#opt_rows_" + k : "#rows_" + k).append($tr);
    refreshOptionalTitles();
    lineAmount($tr);
    return $tr;
  }
  function refreshOptionalTitles() {
    $.each(["service", "part"], function (i, k) {
      var has = $("#opt_rows_" + k).children().length > 0;
      $("#opt_title_" + k + ", #opt_grid_" + k).prop("hidden", !has);
      // like Zoho, the column header shows only once the first line is added
      var any = has || $("#rows_" + k).children().length > 0;
      $("#grid_" + k + " thead").prop("hidden", !any);
    });
  }
  function lineAmount($tr) {
    var amount = num($tr.find(".ln_qty").val()) * num($tr.find(".ln_price").val());
    $tr.find(".ln_amount").text(money(amount));
    return amount;
  }
  // sub total = every line that is not optional; the grand total follows the discount and adjustment
  function recalc() {
    var sub = 0;
    $("#rows_service tr, #rows_part tr").each(function () { sub += lineAmount($(this)); });
    $("#opt_rows_service tr, #opt_rows_part tr").each(function () { lineAmount($(this)); });
    var discount = num($("#discount").val());
    var off = $("#discount_type").val() === "Percent" ? sub * discount / 100 : discount;
    $("#sub_total").val(money(sub));
    $("#grand_total").val(money(sub - off + num($("#adjustment").val())));
  }
  $("#estimate_drawer").on("input change", ".ln_qty, .ln_price, #discount, #discount_type, #adjustment", recalc);
  $("#estimate_drawer").on("click", ".add_line", function () {
    var $tr = addLine($(this).data("kind"), String($(this).data("optional")) === "1");
    $tr.find(".ln_name").trigger("focus");
  });
  $("#estimate_drawer").on("click", ".ln_remove", function () {
    var $tr = $(this).closest("tr");
    $tr.remove();
    refreshOptionalTitles();
    recalc();
  });

  // typing in a line name shows the services (or parts) that match
  function showLineList($input) {
    var $tr = $input.closest("tr");
    var kind = $tr.data("kind");
    var term = $.trim($input.val()).toLowerCase();
    var $list = $input.siblings(".ln_list").empty();
    var found = 0;
    $.each(form.items[kind], function (i, it) {
      if (found >= 8 || (term && it.name.toLowerCase().indexOf(term) < 0)) return;
      found++;
      $("<div class='ac_item' role='option'></div>").text(it.name).data("item", it).appendTo($list);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
    $list.append("<div class='ac_create' role='button'><i class='bi bi-plus-lg'></i> Create New</div>");
    $list.prop("hidden", false);
  }
  $("#estimate_drawer").on("input focus", ".ln_name", function (ev) {
    if (ev.type === "input") $(this).closest("tr").data("item_id", "");
    showLineList($(this));
  });
  $("#estimate_drawer").on("mousedown", ".ln_list .ac_item", function (ev) {
    ev.preventDefault();
    var it = $(this).data("item");
    var $tr = $(this).closest("tr");
    $tr.data("item_id", it.item_id);
    $tr.find(".ln_name").val(it.name);
    if (!num($tr.find(".ln_qty").val())) $tr.find(".ln_qty").val(1);
    if (it.unit && UNITS.indexOf(it.unit) >= 0) $tr.find(".ln_unit").val(it.unit);
    $tr.find(".ln_price").val(num(it.list_price));
    $tr.find(".ln_book").text(form.priceBookName || "");
    $tr.find(".ln_desc").val(it.description || "");
    $(this).parent().prop("hidden", true);
    $tr.find(".ln_name").removeClass("bad");
    recalc();
  });
  $("#estimate_drawer").on("blur", ".ln_name", function () {
    var $list = $(this).siblings(".ln_list");
    setTimeout(function () { $list.prop("hidden", true); }, 150);
  });
  // the gear: add a description or remove the line
  var gearLine = null;
  $("#estimate_drawer").on("click", ".ln_gear", function () {
    gearLine = $(this).closest("tr");
    openPopup($("#pop_gear"), $(this), true);
  });
  $("#pop_gear").on("click", ".pop_item", function () {
    var act = $(this).data("act");
    closePopups();
    if (!gearLine) return;
    if (act === "desc") gearLine.find(".ln_desc").prop("hidden", false).trigger("focus");
    else gearLine.find(".ln_remove").trigger("click");
  });

  function readLines() {
    var lines = [];
    $("#rows_service tr, #opt_rows_service tr, #rows_part tr, #opt_rows_part tr").each(function () {
      var $tr = $(this);
      lines.push({
        kind: $tr.data("kind"), is_optional: $tr.data("optional"), item_id: $tr.data("item_id"),
        item_name: $.trim($tr.find(".ln_name").val()), description: $.trim($tr.find(".ln_desc").val()),
        quantity: $tr.find(".ln_qty").val(), unit: $tr.find(".ln_unit").val(), quantity_type: $tr.find(".ln_qtype").val(),
        list_price: $tr.find(".ln_price").val()
      });
    });
    return lines;
  }

  function readForm() {
    var v = { estimate_id: form.editing ? form.estimate.estimate_id : 0 };
    $.each(["summary", "email", "phone", "mobile", "terms", "discount_type", "discount", "adjustment"], function (i, f) { v[f] = $.trim($("#" + f).val()); });
    v.expiry_date = $("#expiry_date").data("value") || "";
    v.contact_id = pickedId("contact");
    v.asset_id = pickedId("asset");
    v.service_address_id = pickedId("service");
    v.billing_address_id = pickedId("billing");
    v.price_book_id = form.priceBookId || "";
    v.retainer_invoice = $("#retainer_invoice").prop("checked") ? 1 : 0;
    v.retainer_percentage = v.retainer_invoice ? $.trim($("#retainer_percentage").val()) : "";
    v.request_id = form.request ? form.request.request_id : (form.editing ? (form.estimate.request_id || "") : "");
    v.lines = readLines();
    return v;
  }

  function checkForm(v) {
    var errors = {};
    if (!v.summary) errors.summary = "Summary is mandatory";
    if (!v.contact_id) errors.contact_id = "Contact is mandatory";
    if (!v.email) errors.email = "Email is mandatory";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) errors.email = "Please enter a valid Email.";
    if (!v.service_address_id) errors.service_address_id = "Service Address is mandatory";
    var named = $.grep(v.lines, function (l) { return l.item_name && l.kind === "Service" && !l.is_optional; });
    if (!named.length && !form.editing) errors.lines_service = "Atleast one Service must be selected";
    $.each(["phone", "mobile"], function (i, f) { if (v[f].length > 30) errors[f] = "Maximum 30 are allowed"; });
    if (v.retainer_invoice) {
      var pct = parseFloat(v.retainer_percentage);
      if (isNaN(pct) || pct <= 0 || pct > 100) errors.retainer_percentage = "Percentage to be collected should be greater than 0 and not more than 100.";
    }
    return errors;
  }

  function clearAllErrors() {
    $("#estimate_drawer .err").prop("hidden", true).text("");
    $("#estimate_drawer .inp").removeClass("bad").removeAttr("aria-invalid");
  }
  function clearError(field) {
    $("#e_" + field).prop("hidden", true).text("");
    $("#" + field).removeClass("bad").removeAttr("aria-invalid");
  }
  function showFormErrors(errors) {
    clearAllErrors();
    var firstField = null;
    $.each(errors, function (field, message) {
      if (field === "lines") field = "lines_service";
      var $err = $("#e_" + field);
      if (!$err.length) { showToast(message, true); return; }
      $err.text(message).prop("hidden", false);
      var $input = $("#" + field).addClass("bad").attr("aria-invalid", "true");
      if (!firstField) firstField = $input.length ? $input : $err;
    });
    if (firstField) {
      var $body = $("#estimate_drawer .drawer_body");
      var $row = firstField.closest(".row, .es_lines, .es_totals");
      if ($row.length) $body.scrollTop($body.scrollTop() + $row.position().top - 16);
      if (firstField.is("input, textarea") && !firstField.prop("readonly")) firstField.trigger("focus");
    }
  }
  $("#estimate_drawer").on("input change", ".inp", function () { if (this.id) clearError(this.id); });

  // like Zoho the form closes at once, nothing is asked
  function closeDrawer() {
    $("#estimate_drawer").prop("hidden", true);
    $(".as_lk .ac_list, #calendar").prop("hidden", true);
    stopRecording();
  }
  function tryCloseDrawer() {
    if (!form.saving) closeDrawer();
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);

  // ---- Add Notes / Add Attachments links of the create form ----
  function fileChip(file, index) {
    return $("<span class='rq_chip'><i class='bi bi-file-earmark'></i></span>")
      .append($("<span></span>").text(file.name), $("<span></span>").text("(" + fileSize(file.size) + ")"),
        $("<button type='button' aria-label='Remove file'><i class='bi bi-x-lg'></i></button>").data("index", index));
  }
  // what was added so far shows at the bottom of the form
  function drawPending() {
    $("#form_notes_box").prop("hidden", !form.notes.length);
    var $notes = $("#form_notes").empty();
    $.each(form.notes, function (i, n) {
      $("<div class='rq_note_card'></div>").append($("<b></b>").text(n.title), $("<div></div>").text(n.body),
        $("<button type='button' aria-label='Remove note'><i class='bi bi-x-lg'></i></button>").data("index", i)).appendTo($notes);
    });
    $("#form_files_box").prop("hidden", !form.files.length);
    $("#form_files_count").text("Attachments (" + form.files.length + ")");
    var $files = $("#form_files").empty();
    $.each(form.files, function (i, f) { $files.append(fileChip(f, i)); });
  }
  $("#form_notes").on("click", "button", function () { form.notes.splice($(this).data("index"), 1); drawPending(); });
  $("#form_files").on("click", "button", function () { form.files.splice($(this).data("index"), 1); drawPending(); });
  $("#btn_form_note").on("click", function () { openNoteForm(null, true); });

  // the Add Attachments window keeps its own list until Save
  var attFiles = [];
  function drawAttFiles() {
    $("#att_count").text(attFiles.length ? "(" + attFiles.length + " Files)" : "");
    var $list = $("#att_list").empty();
    $.each(attFiles, function (i, f) { $list.append(fileChip(f, i)); });
  }
  function addAttFiles(files) {
    $.each(files, function (i, f) {
      if (f.size > 20 * 1024 * 1024) showToast("File size should not exceed 20 MB", true);
      else attFiles.push(f);
    });
    drawAttFiles();
  }
  $("#btn_form_file").on("click", function () { attFiles = []; drawAttFiles(); $("#att_modal").prop("hidden", false); });
  $("#att_browse").on("click", function () { $("#att_picker")[0].click(); });
  $("#att_picker").on("change", function () { addAttFiles($.makeArray(this.files)); this.value = ""; });
  $("#att_drop").on("dragover", function (e) { e.preventDefault(); })
    .on("drop", function (e) { e.preventDefault(); addAttFiles(e.originalEvent.dataTransfer.files); });
  $("#att_list").on("click", "button", function () { attFiles.splice($(this).data("index"), 1); drawAttFiles(); });
  $("#att_cancel").on("click", function () { stopRecording(); $("#att_modal").prop("hidden", true); });
  $("#att_save").on("click", function () {
    stopRecording();
    $.each(attFiles, function (i, f) { form.files.push(f); });
    drawPending();
    $("#att_modal").prop("hidden", true);
  });

  // ---- Record: a voice note that is attached as a file ----
  var recorder = null;
  function stopRecording() {
    if (recorder && recorder.state === "recording") recorder.stop();
  }
  function toggleRecording($button, done) {
    if (recorder && recorder.state === "recording") { recorder.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { showToast("Recording is not supported in this browser", true); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var parts = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = function (e) { parts.push(e.data); };
      recorder.onstop = function () {
        $.each(stream.getTracks(), function (i, t) { t.stop(); });
        $button.removeClass("recording").find("span").text("Record");
        done(new File(parts, "Recording " + ymdOf(new Date()) + " " + Date.now() + ".webm", { type: "audio/webm" }));
      };
      recorder.start();
      $button.addClass("recording").find("span").text("Stop recording");
    }, function () { showToast("Microphone access was not allowed", true); });
  }
  $("#att_record").on("click", function () { toggleRecording($(this), function (file) { addAttFiles([file]); }); });
  $("#note_record").on("click", function () {
    toggleRecording($(this), function (file) { noteFiles.push(file); drawNoteFiles(); });
  });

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
    if (!form.editing) v.notes = form.notes;
    setSaving(true);
    callApi("save", v, "POST", form.editing ? [] : form.files).then(function (res) {
      setSaving(false);
      closeDrawer();
      showToast(res.message);
      loadEstimates().then(function () {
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

  function rowsFor(kind) {
    if (kind === "contact") return form.contacts;
    if (kind === "asset") return form.assets;
    if (kind === "book") return form.books || [];
    return form.addresses;
  }

  var ADDRESS_COLUMNS = [["address_name", "Address Name"], ["street_1", "Street 1"], ["street_2", "Street 2"], ["city", "City"], ["state", "State"], ["country", "Country"], ["zip_code", "Zip Code"]];
  var LOOKUPS = {
    contact: { title: "Select Contact", columns: [["full_name", "Full Name"], ["company", "Company"], ["email", "Email"], ["mobile", "Mobile"], ["phone", "Phone"], ["owner", "Contact Owner"]] },
    asset: { title: "Select Asset", columns: [["name", "Asset Name"], ["asset_number", "Asset Number"], ["service_name", "Service And Part"], ["contact_name", "Contact"], ["company", "Company"], ["address_name", "Address"], ["owner", "Asset Owner"], ["created", "Created Time"]] },
    service: { title: "Select Service Address", search: "Search Service Address", columns: ADDRESS_COLUMNS },
    book: { title: "Select Price Book", search: "Search Price Book", columns: [["name", "Price Book Name"], ["type", "Price Book Type"]] },
    billing: { title: "Select Billing Address", search: "Search Billing Address", columns: ADDRESS_COLUMNS }
  };
  var LOOKUP_PER_PAGE = 10;

  function cellText(row, key) {
    if (key === "company") return companyText(row);
    // the account has one user, so that user owns every record
    if (key === "owner") return user ? user.full_name : "";
    if (key === "created") return formatDateTime(row.created_at);
    return row[key] == null ? "" : String(row[key]);
  }

  function openLookup(kind) {
    if ((kind === "service" || kind === "billing") && !form.picked.contact) {
      showFormErrors({ contact_id: "Contact is mandatory" });
      return;
    }
    var cfg = LOOKUPS[kind];
    lookup = { kind: kind, page: 1, term: "" };
    $("#lookup_title").text(cfg.title);
    $("#lookup_search").val("").attr("placeholder", cfg.search || "");
    $("#lookup_search").parent().prop("hidden", !cfg.search);
    var $head = $("#lookup_head").empty();
    $.each(cfg.columns, function (i, c) { $("<th></th>").text(c[1]).appendTo($head); });
    drawLookup();
    $("#lookup_modal").prop("hidden", false);
    $("#lookup_search").trigger("focus");
  }
  function lookupMatches() {
    var cfg = LOOKUPS[lookup.kind];
    var term = lookup.term.toLowerCase();
    return rowsFor(lookup.kind).filter(function (r) {
      if (!term) return true;
      return cfg.columns.some(function (c) { return cellText(r, c[0]).toLowerCase().indexOf(term) >= 0; });
    });
  }
  function drawLookup() {
    var cfg = LOOKUPS[lookup.kind];
    var rows = lookupMatches();
    var pages = Math.max(1, Math.ceil(rows.length / LOOKUP_PER_PAGE));
    if (lookup.page > pages) lookup.page = pages;
    var $body = $("#lookup_rows").empty();
    if (!rows.length) $body.append($('<tr class="none"><td>No Records Found</td></tr>').children().attr("colspan", cfg.columns.length).end());
    var idKey = lookup.kind === "book" ? "price_book_id" : PICKS[lookup.kind].idKey;
    var chosen = lookup.kind === "book" ? String(form.priceBookId) : pickedId(lookup.kind);
    $.each(rows.slice((lookup.page - 1) * LOOKUP_PER_PAGE, lookup.page * LOOKUP_PER_PAGE), function (i, r) {
      var $tr = $("<tr tabindex='0'></tr>").data("row", r).toggleClass("on", String(r[idKey]) === chosen);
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
  $("#lookup_prev").on("click", function () { lookup.page--; drawLookup(); });
  $("#lookup_next").on("click", function () { lookup.page++; drawLookup(); });
  $("#lookup_close").on("click", function () { $("#lookup_modal").prop("hidden", true); });
  $("#lookup_modal").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $("#lookup_rows").on("click keydown", "tr", function (e) {
    if (e.type === "keydown" && e.key !== "Enter") return;
    if ($(this).hasClass("none")) return;
    if (lookup.kind === "book") usePriceBook($(this).data("row"));
    else choose(lookup.kind, $(this).data("row"));
    $("#lookup_modal").prop("hidden", true);
  });

  // "Select Price Book": its rates replace the list prices
  function usePriceBook(book) {
    form.priceBookId = book.price_book_id;
    form.priceBookName = book.name;
    drawPriceBook();
    loadItems().then(repriceLines);
  }
  $("#pb_name").on("click", function () {
    callApi("price_books", {}, "GET").then(function (res) {
      form.books = res.rows;
      openLookup("book");
    });
  });
  // Create: an address is typed right here, anything else is made on its own page in a new tab
  $("#lookup_create").on("click", function () {
    var kind = lookup.kind;
    $("#lookup_modal").prop("hidden", true);
    if (kind === "service" || kind === "billing") openAddressForm(null, kind);
    else if (kind === "book") window.open(PRICE_BOOKS_PAGE, "_blank");
    else window.open((kind === "contact" ? CONTACTS_PAGE : ASSETS_PAGE) + "#/new", "_blank");
  });
  // coming back from that tab: read the lists again so the new record can be picked
  $(window).on("focus", function () {
    if ($("#estimate_drawer").prop("hidden")) return;
    var contactId = pickedId("contact");
    callApi("contacts", {}, "GET").then(function (res) { form.contacts = res.rows; });
    callApi("assets", contactId ? { contact_id: contactId } : {}, "GET").then(function (res) { form.assets = res.rows; });
  });

  function choose(kind, row) {
    var p = PICKS[kind];
    var before = pickedId(kind);
    form.picked[kind] = row ? { id: String(row[p.idKey]), label: p.label(row), row: row } : null;
    clearError(p.input.slice(1));
    if (kind === "contact" && pickedId("contact") !== before) {
      form.picked.service = null;
      form.picked.billing = null;
      form.picked.asset = null;
      form.addresses = [];
      form.assets = [];
      clearError("service_address_id");
      if (!row) $("#company").val("");
      if (row) {
        $("#company").val(row.company_name || "");
        $("#email").val(row.email || "");
        $("#phone").val(row.phone || "");
        $("#mobile").val(row.mobile || "");
        clearError("email");
        // the contact's price book decides the list prices of the services and parts
        form.priceBookId = row.price_book_id || "";
        form.priceBookName = row.price_book_name || "";
        drawPriceBook();
        loadItems().then(repriceLines);
        callApi("addresses", { contact_id: row.contact_id }, "GET").then(function (res) {
          if (pickedId("contact") === String(row.contact_id)) form.addresses = res.rows;
        });
        callApi("assets", { contact_id: row.contact_id }, "GET").then(function (res) {
          if (pickedId("contact") === String(row.contact_id)) form.assets = res.rows;
        });
      }
    }
    drawPicks();
  }
  // lines that already point at a service or part take the new price book's price
  function repriceLines() {
    $("#estimate_drawer .es_line").each(function () {
      var $tr = $(this);
      var id = String($tr.data("item_id") || "");
      if (!id) return;
      var it = $.grep(form.items[$tr.data("kind")], function (x) { return String(x.item_id) === id; })[0];
      if (it) { $tr.find(".ln_price").val(num(it.list_price)); $tr.find(".ln_book").text(form.priceBookName || ""); }
    });
    recalc();
  }

  $("#estimate_drawer").on("click", ".as_open", function () { openLookup($(this).data("kind")); });
  $("#estimate_drawer").on("click", ".as_x", function () { choose($(this).data("kind"), null); });
  // like Zoho, clicking the box lists the contact's addresses right under it; only the pin button opens the big window
  $("#service_address_id, #billing_address_id").on("click", function () {
    var kind = $(this).data("kind");
    if (!form.picked.contact) { showFormErrors({ contact_id: "Contact is mandatory" }); return; }
    var $list = $('.ac_list[data-kind="' + kind + '"]').empty();
    $list.append("<div class='ac_head'>Addresses linked to selected Contact</div>");
    $.each(form.addresses, function (i, a) {
      var $item = $("<div class='ac_item ac_card' role='option'></div>").data("row", a).toggleClass("on", String(a.address_id) === pickedId(kind));
      $("<b></b>").text(a.address_name).appendTo($item);
      $.each(addressLines(a), function (j, line) { $("<small></small>").text(line).appendTo($item); });
      $list.append($item);
    });
    $list.append("<div class='ac_create' role='button'><i class='bi bi-plus-lg'></i> Create New</div>");
    $list.prop("hidden", false);
  });
  // contacts and assets are created on their own pages, in a new tab
  $("#estimate_drawer").on("mousedown", ".ac_list:not(.ac_addr) .ac_create", function (e) {
    e.preventDefault();
    var kind = $(this).parent().data("kind");
    $(this).parent().prop("hidden", true);
    window.open((kind === "contact" ? CONTACTS_PAGE : ASSETS_PAGE) + "#/new", "_blank");
  });
  $("#estimate_drawer").on("mousedown", ".ac_addr .ac_create", function (e) {
    e.preventDefault();
    var kind = $(this).parent().data("kind");
    $(this).parent().prop("hidden", true);
    openAddressForm(null, kind);
  });

  function showTypeahead($input) {
    var kind = $input.data("kind");
    var term = $.trim($input.val()).toLowerCase();
    var $list = $('.ac_list[data-kind="' + kind + '"]').empty();
    var p = PICKS[kind];
    var found = 0;
    $.each(rowsFor(kind), function (i, r) {
      if (found >= 8 || (term && p.label(r).toLowerCase().indexOf(term) < 0)) return;
      found++;
      var sub = kind === "contact" ? r.email : kind === "asset" ? r.asset_number : "";
      var $item = $("<div class='ac_item' role='option'></div>").text(p.label(r)).data("row", r).toggleClass("on", String(r[p.idKey]) === pickedId(kind));
      if (sub) $("<small></small>").text(sub).appendTo($item);
      $list.append($item);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
    $list.append("<div class='ac_create' role='button'><i class='bi bi-plus-lg'></i> Create New</div>");
    $list.prop("hidden", false);
  }
  $("#estimate_drawer").on("input", ".as_pick:not([readonly])", function () {
    var kind = $(this).data("kind");
    if (form.picked[kind]) {
      var typed = this.value;
      form.picked[kind] = null;
      if (kind === "contact") { form.picked.service = null; form.picked.billing = null; form.addresses = []; }
      drawPicks();
      $(this).val(typed);
    }
    showTypeahead($(this));
  });
  $("#estimate_drawer").on("focus", ".as_pick:not([readonly])", function () { showTypeahead($(this)); });
  $("#estimate_drawer").on("blur", ".as_pick:not([readonly])", function () {
    var kind = $(this).data("kind");
    var $input = $(this);
    setTimeout(function () {
      $('.ac_list[data-kind="' + kind + '"]').prop("hidden", true);
      $input.val(form.picked[kind] ? form.picked[kind].label : "");
    }, 150);
  });
  $("#estimate_drawer").on("keydown", ".as_pick:not([readonly])", function (e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    var $first = $('.ac_list[data-kind="' + $(this).data("kind") + '"] .ac_item').first();
    if ($first.length) $first.trigger("mousedown");
  });
  $("#estimate_drawer").on("mousedown", ".ac_list[data-kind] .ac_item", function (e) {
    e.preventDefault();
    choose($(this).parent().data("kind"), $(this).data("row"));
    $(this).parent().prop("hidden", true);
  });

  // ---- Add / Edit Address ----
  var ADDRESS_FIELDS = ["address_name", "street_1", "street_2", "city", "state", "zip_code", "country", "territory", "latitude", "longitude"];
  var addrForm = {};

  function openAddressForm(address, kind) {
    var a = address || {};
    addrForm = { id: a.address_id || 0, saving: false, kind: kind };
    $("#address_title").text(a.address_id ? "Edit Address" : "Add Address");
    $.each(ADDRESS_FIELDS, function (i, f) {
      var v = a[f] === null || a[f] === undefined ? "" : a[f];
      if ((f === "latitude" || f === "longitude") && v !== "") v = String(parseFloat(v));
      $("#af_" + f).val(v).removeClass("bad");
    });
    $("#address_modal .err").prop("hidden", true).text("");
    $("#af_relation").text(form.picked.contact.label);
    $("#address_modal").prop("hidden", false);
    $("#af_address_name").trigger("focus");
    showMap();
  }
  $("#address_modal").on("input", ".inp", function () {
    $("#ae_" + this.id.replace("af_", "")).prop("hidden", true);
    $(this).removeClass("bad");
  });
  $("#address_cancel, #address_close").on("click", function () { $("#address_modal").prop("hidden", true); });
  function showAddressErrors(errors) {
    $.each(errors, function (f, m) { $("#af_" + f).addClass("bad"); $("#ae_" + f).text(m).prop("hidden", false); });
  }
  $("#address_save").on("click", function () {
    if (addrForm.saving) return;
    var contactId = pickedId("contact");
    var data = { id: addrForm.id, contact_id: contactId };
    $.each(ADDRESS_FIELDS, function (i, f) { data[f] = $.trim($("#af_" + f).val()); });
    var body = new FormData();
    body.append("data", JSON.stringify(data));
    addrForm.saving = true;
    $.ajax({ url: CONTACTS_API + "?action=address_save", method: "POST", data: body, processData: false, contentType: false, dataType: "json", headers: { "X-Requested-With": "XMLHttpRequest" } })
      .then(function (res) {
        if (!res.success) {
          addrForm.saving = false;
          if (res.errors) showAddressErrors(res.errors); else showToast(res.message, true);
          return;
        }
        callApi("addresses", { contact_id: contactId }, "GET").then(function (list) {
          addrForm.saving = false;
          form.addresses = list.rows;
          var row = list.rows.filter(function (a) { return String(a.address_id) === String(res.id); })[0];
          // the other box may show the same address: refresh it too
          $.each(["service", "billing"], function (i, kind) {
            var picked = form.picked[kind];
            if (kind === addrForm.kind || (picked && picked.id === String(res.id))) {
              form.picked[kind] = { id: String(row.address_id), label: row.address_name, row: row };
              clearError(kind + "_address_id");
            }
          });
          drawPicks();
          $("#address_modal").prop("hidden", true);
          showToast(addrForm.id ? "Address updated successfully." : "Address created successfully.");
        });
      }, function () {
        addrForm.saving = false;
        showToast("Could not reach the server, please try again", true);
      });
  });

  // ---- map in the address form: clicking it fills Latitude and Longitude ----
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

  // ---- calendar ----
  var cal = { field: "", year: 0, month: 0 };

  function setDate(field, ymd) {
    $("#" + field).data("value", ymd).val(formatDay(ymd));
    clearError(field);
  }
  // an Expiry Date cannot be in the past
  function tooEarly(field, ymd) { return field === "expiry_date" && ymd !== "" && ymd < ymdOf(new Date()); }
  // a date typed as "Jan 04, 2027"
  $("#estimate_drawer").on("change", ".as_date", function () {
    var m = /^([A-Za-z]{3}) (\d{1,2}),? (\d{4})$/.exec($.trim(this.value));
    var month = m ? $.map(MONTHS, function (name) { return name.toLowerCase(); }).indexOf(m[1].toLowerCase()) : -1;
    var ymd = "";
    if (month >= 0) {
      var d = new Date(m[3], month, m[2]);
      if (d.getMonth() === month) ymd = ymdOf(d);
    }
    setDate(this.id, tooEarly(this.id, ymd) ? "" : ymd);
    $("#calendar").prop("hidden", true);
  });
  function drawCalendar() {
    var first = new Date(cal.year, cal.month, 1);
    var start = new Date(cal.year, cal.month, 1 - first.getDay());
    var picked = $("#" + cal.field).data("value") || "";
    var today = ymdOf(new Date());
    $("#cal_title").text(MONTHS[cal.month] + " " + cal.year);
    var $grid = $("#cal_grid").empty();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var ymd = ymdOf(d);
      $("<button type='button'></button>").text(d.getDate()).data("ymd", ymd)
        .toggleClass("weekend", d.getDay() === 0 || d.getDay() === 6).prop("disabled", tooEarly(cal.field, ymd))
        .toggleClass("out", d.getMonth() !== cal.month).toggleClass("today", ymd === today).toggleClass("on", ymd === picked).appendTo($grid);
    }
  }
  $("#estimate_drawer").on("click", ".as_date", function () {
    cal.field = this.id;
    var value = $(this).data("value");
    var base = value ? new Date(value + "T00:00:00") : new Date();
    cal.year = base.getFullYear();
    cal.month = base.getMonth();
    drawCalendar();
    var box = this.getBoundingClientRect();
    var $cal = $("#calendar").prop("hidden", false);
    var top = box.bottom + 4;
    if (top + $cal.outerHeight() > window.innerHeight - 8) top = box.top - $cal.outerHeight() - 4;
    $cal.css({ left: Math.min(box.left, window.innerWidth - $cal.outerWidth() - 8), top: Math.max(8, top) });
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
  $("#estimate_drawer .drawer_body").on("scroll", function () { $("#calendar").prop("hidden", true); });


  /* ==========================================================
     7. ESTIMATE DETAIL PAGE
     ========================================================== */

  function loadDetail(id) {
    currentId = id;
    callApi("get", { id: id }, "GET").then(function (res) {
      if (currentId !== id) return;
      detail = res;
      drawDetail();
    }, function () { location.hash = "#/"; });
  }

  var LABEL_ICONS = { "Summary": "bi-card-text", "Parent Work Order": "bi-clipboard-check", "Request": "bi-chat-square-text", "Expiry Date": "bi-calendar-event",
    "Company": "bi-buildings", "Contact": "bi-person-circle", "Email": "bi-envelope", "Phone": "bi-telephone", "Mobile": "bi-phone", "Asset": "bi-grid",
    "Territory": "bi-diagram-3", "Service Address": "bi-geo-alt", "Billing Address": "bi-geo-alt", "Retainer Details": "bi-receipt",
    "Terms and Conditions": "bi-card-text" };
  // short values sit beside their label, long ones go under it
  var STACKED = ["Summary", "Territory", "Service Address", "Billing Address", "Retainer Details", "Terms and Conditions"];
  function card(title, rows) {
    var $card = $("<div class='dt_card'></div>");
    $("<button type='button' class='dt_card_h' aria-expanded='true'></button>").append($("<span></span>").text(title), "<i class='bi bi-chevron-up'></i>").appendTo($card);
    var $body = $("<div class='dt_card_b'></div>").appendTo($card);
    $.each(rows, function (i, r) {
      var $row = $("<div class='dt_blk'></div>").toggleClass("beside", STACKED.indexOf(r[0]) < 0);
      $("<div class='dt_lbl'></div>").append($("<i class='bi'></i>").addClass(LABEL_ICONS[r[0]]), document.createTextNode(r[0])).appendTo($row);
      var $val = $("<div class='dt_val'></div>").appendTo($row);
      if (r[1] && r[1].jquery) $val.append(r[1]); else $val.text(orDash(r[1]));
      $body.append($row);
    });
    return $card;
  }
  function addressBlock(a) {
    if (!a.address_name) return "--";
    var $b = $("<span></span>");
    $("<b class='blk'></b>").text(a.address_name).appendTo($b);
    $.each(addressLines(a), function (i, line) { $("<span class='blk'></span>").text(line).appendTo($b); });
    return $b;
  }

  // what the buttons of an estimate do at each status: [main button label, main action, menu items]
  function buttonsFor(status) {
    if (status === "New") return ["Send Estimate", "send", [["Cancel", "cancel"], ["Mark as Sent", "send"], ["Mark as Approved", "approve"], ["Download", "print"], ["Print", "print"]]];
    if (status === "Waiting For Approval") return ["Resend", "resend", [["Approve", "approve"], ["Reject", "reject"], ["Cancel", "cancel"], ["Mark as Expired", "expire"], ["Download", "print"], ["Print", "print"]]];
    if (status === "Approved") return ["Convert to Work Order", "convert", [["Download", "print"], ["Print", "print"]]];
    return ["Download", "print", [["Print", "print"]]];
  }

  function drawDetail() {
    var e = detail.estimate;

    $("#d_name").text(e.estimate_number);
    $("#d_summary").text(e.summary);
    $("#d_status").empty().append(statusPill(e.status));
    // the pill is the retainer invoice status; Zoho shows N/A until an invoice exists (the Billing module is not built here yet)
    $("#d_retainer").text("N/A");
    $("#d_due").prop("hidden", !e.expiry_date).empty()
      .append("<i class='bi bi-calendar-event'></i>", $("<span></span>").text(formatDay(e.expiry_date)));

    var b = buttonsFor(e.status);
    $("#dt_primary").text(b[0]).data("act", b[1]);
    var $menu = $("#pop_primary").empty();
    $.each(b[2], function (i, m) { $("<div class='pop_item'></div>").text(m[0]).data("act", m[1]).appendTo($menu); });
    $("#dt_edit").prop("disabled", e.status === "Converted to Work Order").css("opacity", e.status === "Converted to Work Order" ? .6 : 1);

    var $left = $("#dt_left").empty();
    if (e.status === "Approved" || e.status === "Converted to Work Order" || e.status === "Rejected") {
      var $st = $("<div class='dt_card es_status_card'></div>").append("<div class='dt_card_h'><span>Estimate Status</span></div>");
      var $body = $("<div class='dt_card_b'></div>").appendTo($st);
      $("<div class='dt_blk'></div>").append(statusPill(e.status), $("<small></small>").text("On " + formatDateTime(e.status_changed_at))).appendTo($body);
      $left.append($st);
    }
    var request = e.request_id ? $("<a class='g'></a>").attr("href", REQUESTS_PAGE + "#/view/" + e.request_id).text(e.request_number) : "--";
    $left.append(card("Estimate Details", [["Summary", e.summary], ["Parent Work Order", e.work_order_id ? $("<span></span>").text(e.work_order_number) : "--"], ["Request", request], ["Expiry Date", formatDay(e.expiry_date)]]));
    $left.append(card("Contact Details", [["Company", companyText(e)], ["Contact", $("<a class='g'></a>").attr("href", CONTACTS_PAGE).text(e.contact_name)], ["Email", e.email], ["Phone", e.phone], ["Mobile", e.mobile]]));
    $left.append(card("Asset Details", [["Asset", e.asset_name ? $("<a class='g'></a>").attr("href", ASSETS_PAGE + "#/view/" + e.asset_id).text(e.asset_name) : ""]]));
    $left.append(card("Address", [["Territory", e.territory], ["Service Address", addressBlock(pickAddress(e, "service"))], ["Billing Address", addressBlock(pickAddress(e, "billing"))]]));
    // Zoho shows the amount that will be collected and the percentage it is taken from, e.g. "₹ 897.50 (25%)"
    var retainerText = String(e.retainer_invoice) === "1" && e.retainer_percentage != null
      ? "₹ " + money(num(e.grand_total) * num(e.retainer_percentage) / 100) + " (" + num(e.retainer_percentage) + "%)" : "";
    $left.append(card("Retainer Details", [["Retainer Details", retainerText]]));
    $left.append(card("Terms and Conditions", [["Terms and Conditions", e.terms]]));
    var $own = $("<div class='dt_card'></div>").append("<div class='dt_card_b'>" +
      "<div class='dt_blk'><div class='dt_lbl'><i class='bi bi-award'></i>Owner</div><div class='dt_val owner_link owner_name'></div><div class='dt_val owner_email'></div></div>" +
      "<div class='dt_blk'><div class='dt_lbl'><i class='bi bi-file-earmark-plus'></i>Created By</div><div class='dt_val owner_link owner_name'></div><small>on " + formatDateTime(e.created_at) + "</small></div>" +
      "<div class='dt_blk'><div class='dt_lbl'><i class='bi bi-pencil-square'></i>Modified By</div><div class='dt_val owner_link owner_name'></div><small>on " + formatDateTime(e.modified_at) + "</small></div></div>");
    $left.append($own);
    showUserEverywhere();

    $("#retainer_text").text(String(e.retainer_invoice) === "1" ? "A retainer invoice will be created for this estimate once the Billing module is available." : "No retainer invoice is created for this estimate.");

    if (currentTabRecord !== e.estimate_id) { currentTabRecord = e.estimate_id; showTab("preview"); }
    drawPreview();
    drawLinesView();
    drawTimeline();
    drawNotes();
    drawFiles();
    drawRelated();
    showOnly("detail");
  }

  function lineTotals() {
    var sub = 0;
    $.each(detail.lines, function (i, l) { if (String(l.is_optional) !== "1") sub += num(l.amount); });
    return sub;
  }

  // the Standard template: business name, addresses, summary, the lines and the totals
  function drawPreview() {
    var e = detail.estimate;
    var $p = $("#es_paper").empty();
    var $top = $("<div class='es_p_top'></div>").appendTo($p);
    $("<h2></h2>").text(user ? (user.business_name || "My Business") : "").appendTo($top);
    $("<div class='es_p_title'></div>").html("Estimate<br><small style='font-size:13px;font-weight:400'></small>").appendTo($top).find("small").text(e.estimate_number);
    var $addr = $("<div class='es_p_addrs'></div>").appendTo($p);
    $.each([["Service Address", "service"], ["Billing Address", "billing"]], function (i, k) {
      var a = pickAddress(e, k[1]);
      if (!a.address_name) return;
      var $c = $("<div></div>").appendTo($addr);
      $("<b></b>").text(k[0]).appendTo($c);
      $("<div></div>").text(e.contact_name).appendTo($c);
      $.each(addressLines(a), function (j, line) { $("<div></div>").text(line).appendTo($c); });
    });
    $("<div style='margin-bottom:6px'></div>").append($("<b></b>").text("Summary: "), document.createTextNode(e.summary)).appendTo($p);
    var $t = $("<table></table>").appendTo($p);
    $t.append("<thead><tr><th>Service &amp; Part</th><th>Quantity</th><th>List Price</th><th>Line Item Amount</th></tr></thead>");
    var $tb = $("<tbody></tbody>").appendTo($t);
    $.each(detail.lines, function (i, l) {
      if (String(l.is_optional) === "1") return;
      var $tr = $("<tr></tr>").appendTo($tb);
      var $name = $("<td></td>").text(l.item_name).appendTo($tr);
      if (l.description) $("<span class='es_sub'></span>").text(l.description).appendTo($name);
      $("<td></td>").text(num(l.quantity) + " " + (l.unit || "")).appendTo($tr);
      $("<td></td>").text("₹ " + money(l.list_price)).appendTo($tr);
      $("<td></td>").text("₹ " + money(l.amount)).appendTo($tr);
    });
    var $sum = $("<div class='es_p_sum'></div>").appendTo($p);
    var discText = e.discount_type === "Percent" ? num(e.discount).toFixed(1) + " %" : "₹ " + money(e.discount);
    $.each([["Sub Total", "₹ " + money(lineTotals())], ["Discount", discText], ["Adjustment", "₹ " + money(e.adjustment)]], function (i, r) {
      $("<div></div>").append($("<span></span>").text(r[0]), $("<span></span>").text(r[1])).appendTo($sum);
    });
    $("<div class='es_p_grand'></div>").append($("<span></span>").text("Grand Total"), $("<span></span>").text("₹ " + money(e.grand_total))).appendTo($sum);
    if (e.terms) $("<div class='es_p_terms'></div>").append($("<b></b>").text("Terms and Conditions"), $("<div></div>").text(e.terms)).appendTo($p);
  }

  // the "Services and parts" tab
  function drawLinesView() {
    var $v = $("#lines_view").empty();
    var groups = [["Services", "Service", 0], ["Optional Line Items", "Service", 1], ["Parts", "Part", 0], ["Optional Part Line Items", "Part", 1]];
    $.each(groups, function (i, g) {
      $("<div class='es_lines_h'></div>").text(g[0]).appendTo($v);
      var rows = $.grep(detail.lines, function (l) { return l.kind === g[1] && parseInt(l.is_optional, 10) === g[2]; });
      if (!rows.length) { $("<div class='ct_addr_none'>No Records Found</div>").appendTo($v); return; }
      var $t = $("<table class='as_child'></table>").appendTo($v);
      $t.append("<thead><tr><th>" + (g[1] === "Service" ? "Service" : "Part") + " Line Item Name</th><th>" + g[1] + "</th><th>Quantity</th><th>List Price</th><th>Line Item Amount</th></tr></thead>");
      var $b = $("<tbody></tbody>").appendTo($t);
      $.each(rows, function (j, l) {
        var $tr = $("<tr></tr>").appendTo($b);
        var prefix = g[1] === "Service" ? "SVC-" : "PRT-";
        $("<td></td>").text(prefix + l.line_id).append($("<span class='es_sub'></span>").text(detail.estimate.status === "New" ? "New" : detail.estimate.status), $("<span class='es_sub'></span>").text("Not yet Invoiced")).appendTo($tr);
        $("<td></td>").append($("<a class='g'></a>").attr("href", "#").text(l.item_name).on("click", function (ev) { ev.preventDefault(); })).appendTo($tr);
        $("<td></td>").text(num(l.quantity) + " " + (l.unit || "") + " / " + l.quantity_type).appendTo($tr);
        $("<td></td>").text("₹ " + money(l.list_price) + (detail.estimate.price_book_name ? " / Price Book / " + detail.estimate.price_book_name : "")).appendTo($tr);
        $("<td></td>").text("₹ " + money(l.amount)).appendTo($tr);
      });
    });
  }
  $("#btn_add_option").on("click", function () { showToast("Options are not part of this module yet", true); });

  // ---- header buttons ----
  function doAction(act) {
    var e = detail.estimate;
    if (act === "print") { printEstimate(); return; }
    if (act === "convert") {
      askConfirm("Convert to Work Order", "A work order will be created from this estimate.", "Convert", function () {
        callApi("convert", { estimate_id: currentId }, "POST").then(function (res) {
          showToast(res.message);
          return loadEstimates();
        }).then(function () { loadDetail(currentId); });
      });
      return;
    }
    var words = { send: "Mark as Sent", resend: "Resend", approve: "Approve", reject: "Reject", cancel: "Cancel", expire: "Mark as Expired" };
    var go = function () {
      callApi("status", { estimate_id: currentId, do: act }, "POST").then(function (res) {
        showToast(res.message);
        return loadEstimates();
      }).then(function () { loadDetail(currentId); });
    };
    if (act === "reject" || act === "cancel") {
      askConfirm(words[act] + " Estimate", "Are you sure you want to " + words[act].toLowerCase() + " " + e.estimate_number + "?", words[act], go);
    } else go();
  }
  $("#dt_primary").on("click", function () { doAction($(this).data("act")); });
  $("#dt_more").on("click", function () { openPopup($("#pop_primary"), $(this), true); });
  $("#pop_primary").on("click", ".pop_item", function () { var act = $(this).data("act"); closePopups(); doAction(act); });
  $("#dt_edit").on("click", function () { openForm(detail, { afterSave: function () { loadDetail(currentId); } }); });
  $("#dt_menu").on("click", function () { openPopup($("#pop_edit"), $(this), true); });
  $("#more_clone").on("click", function () { closePopups(); openForm(detail, { clone: true }); });
  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("delete", { ids: [currentId] }, "POST").then(function (res) {
        showToast(res.message);
        return loadEstimates();
      }).then(function () { location.hash = "#/"; });
    });
  });
  $("#more_owner").on("click", function () {
    closePopups();
    $("#owner_select").empty().append($("<option></option>").val(user.id).text(user.full_name)).val(user.id);
    $("#owner_modal").prop("hidden", false);
  });
  $("#owner_cancel").on("click", function () { $("#owner_modal").prop("hidden", true); });
  $("#owner_save").on("click", function () {
    callApi("owner_change", { estimate_id: currentId, owner_id: $("#owner_select").val() }, "POST").then(function (res) {
      $("#owner_modal").prop("hidden", true);
      showToast(res.message);
      loadDetail(currentId);
    });
  });

  // Download and Print both open the browser's print window with the Preview page
  function printEstimate() {
    var w = window.open("", "_blank");
    if (!w) { showToast("Allow pop-ups to print", true); return; }
    w.document.write("<title>" + $("<i></i>").text(detail.estimate.estimate_number).html() + "</title><body style='font-family:sans-serif'>" + $("#es_paper").html() + "</body>");
    w.document.close();
    w.print();
  }
  $("#btn_tpl_menu").on("click", function () { printEstimate(); });

  $(".dt_left").on("click", ".dt_card_h", function () {
    var $card = $(this).closest(".dt_card").toggleClass("collapsed");
    $(this).attr("aria-expanded", !$card.hasClass("collapsed"));
  });


  /* ==========================================================
     DETAIL TABS: Preview, Timeline, Services and parts, Notes, Attachments, Emails, Retainer Invoice, Related list
     ========================================================== */

  var currentTabRecord = 0;
  var noteEdit = null;
  var noteInForm = false;
  var noteFiles = [];

  function showTab(name) {
    $(".dt_tabs [data-tab]").each(function () {
      var on = $(this).data("tab") === name;
      $(this).toggleClass("on", on).attr("aria-selected", on ? "true" : "false");
    });
    $("#tab_more").toggleClass("on", $.inArray(name, ["emails", "retainer", "related"]) >= 0);
    $(".dt_panel[data-panel]").each(function () { $(this).prop("hidden", $(this).data("panel") !== name); });
  }
  $(".dt_tabs").on("click", "[data-tab]", function () { showTab($(this).data("tab")); });
  $("#tab_more").on("click", function () { openPopup($("#pop_tabs"), $(this), true); });
  $("#pop_tabs").on("click", ".pop_item", function () { var go = $(this).data("go"); closePopups(); showTab(go); });

  function drawTimeline() {
    var events = detail.timeline;
    var days = { "Last 7 days": 7, "Last 30 days": 30, "Last 4 months": 122, "Last 12 months": 365 }[$("#tl_range").val()];
    var today = dayLabel(ymdNow() + " 00:00:00");
    var $list = $("#tl_list").empty();
    var lastDay = "";
    var shown = 0;
    $.each(events, function (i, e) {
      if (days && Date.now() - parseStamp(e.created_at).getTime() > days * 864e5) return;
      shown++;
      var day = dayLabel(e.created_at);
      if (day !== lastDay) {
        $("<div class='tl_day'></div>").text((day === today ? "Today - " : "") + day).appendTo($list);
        lastDay = day;
      }
      var $row = $($.trim($("#timeline_row_template").html()));
      var icon = /^Note/.test(e.title) ? "bi-journal-text" : /created|added/i.test(e.title) ? "bi-plus-lg" : /deleted|removed/i.test(e.title) ? "bi-trash" : "bi-pencil";
      $row.children("i").addClass(icon);
      $row.find(".m").text(e.title);
      $row.find(".w").text(timeLabel(e.created_at) + " . " + (e.by_name || (user ? user.full_name : "")));
      if (e.detail) $row.find(".tl_detail").text(e.detail).prop("hidden", false);
      $list.append($row);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
  }
  $("#tl_range, #tl_filter").on("change", function () { if (detail) drawTimeline(); });

  function drawNotes() {
    var notes = detail.notes;
    var has = notes.length > 0;
    $("#notes_blank").prop("hidden", has);
    $("#notes_box").prop("hidden", !has);
    var $list = $("#note_list").empty();
    if (!has) return;
    var term = $.trim($("#note_search").val()).toLowerCase();
    var days = { "Today": 1, "Last 7 days": 7, "Last 30 days": 30 }[$("#note_date").val()];
    var shown = 0;
    $.each(notes, function (i, n) {
      if (term && ((n.title || "") + " " + n.body).toLowerCase().indexOf(term) < 0) return;
      if (days === 1 && dayLabel(n.created_at) !== dayLabel(ymdNow() + " 00:00:00")) return;
      if (days > 1 && Date.now() - parseStamp(n.created_at).getTime() > days * 864e5) return;
      shown++;
      var $n = $($.trim($("#note_template").html()));
      $n.find(".t").text(n.title).prop("hidden", !n.title);
      $n.find(".b").text(n.body);
      $n.find(".n_date").text(dayLabel(n.created_at) + " " + timeLabel(n.created_at));
      $n.data("note", n);
      $list.append($n);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
    showUserEverywhere();
  }
  $("#note_search").on("input", function () { drawNotes(); });
  $("#note_date").on("change", function () { drawNotes(); });
  $("#btn_note_search").on("click", function () {
    var $s = $("#note_search");
    $s.prop("hidden", !$s.prop("hidden"));
    if (!$s.prop("hidden")) $s.trigger("focus"); else { $s.val(""); drawNotes(); }
  });

  function drawFiles() {
    var files = detail.files;
    $("#files_blank").prop("hidden", files.length > 0);
    $("#files_box").prop("hidden", !files.length);
    var term = $.trim($("#file_search").val()).toLowerCase();
    var $rows = $("#file_rows").empty();
    $.each(files, function (i, f) {
      if (term && f.file_name.toLowerCase().indexOf(term) < 0) return;
      var $card = $("<div class='file_card'></div>");
      var $top = $("<div class='file_top'><i class='bi bi-file-earmark-text'></i></div>").appendTo($card);
      $("<a></a>").attr({ href: API + "?action=download&id=" + f.attachment_id, title: f.file_name }).text(f.file_name).appendTo($top);
      $("<button type='button' class='file_del' aria-label='Delete file'><i class='bi bi-trash'></i></button>").data("id", f.attachment_id).appendTo($top);
      $("<div class='file_view'></div>").appendTo($card);
      $("<small></small>").text("Size: " + fileSize(f.size)).appendTo($card);
      $rows.append($card);
    });
    if (files.length && !$rows.children().length) $rows.append("<div class='none'>No Records Found</div>");
  }
  $("#file_search").on("input", drawFiles);
  $(".add_file").on("click", function () { $("#file_picker")[0].click(); });
  $("#file_picker").on("change", function () {
    var files = $.makeArray(this.files);
    this.value = "";
    if (!files.length) return;
    callApi("file_upload", { id: currentId }, "POST", files).then(function () {
      showToast("Saved Successfully");
      loadDetail(currentId);
    });
  });
  $("#file_rows").on("click", ".file_del", function () {
    var id = $(this).data("id");
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("file_delete", { attachment_id: id }, "POST").then(function () {
        showToast("Deleted Successfully");
        loadDetail(currentId);
      });
    });
  });

  function drawRelated() {
    var e = detail.estimate;
    var $r = $("#rel_requests tbody").empty();
    if (e.request_id) $("<tr tabindex='0'></tr>").data("id", e.request_id).append($("<td></td>").text(e.request_number), $("<td></td>").text("")).appendTo($r);
    $("#rel_requests").prop("hidden", !e.request_id);
    $("#rel_requests_none").prop("hidden", !!e.request_id);
    var $o = $("#rel_orders tbody").empty();
    if (e.work_order_id) $("<tr></tr>").append($("<td></td>").text(e.work_order_number), $("<td></td>").text(e.summary)).appendTo($o);
    $("#rel_orders").prop("hidden", !e.work_order_id);
    $("#rel_orders_none").prop("hidden", !!e.work_order_id);
  }
  $("#rel_requests tbody").on("click", "tr", function () { location.href = REQUESTS_PAGE + "#/view/" + $(this).data("id"); });

  // ---- note window (also used by the create form) ----
  function openNoteForm(note, fromForm) {
    noteEdit = note || null;
    noteInForm = !!fromForm;
    noteFiles = [];
    drawNoteFiles();
    $("#note_title_text").text(note ? "Edit Note" : "Add Note");
    $("#n_title").val(note ? note.title : "");
    showTitle(!!(note && note.title));
    $("#n_body").val(note ? note.body : "").removeClass("bad");
    $("#note_modal .err").prop("hidden", true).text("");
    $("#note_save").prop("disabled", false).text("Save");
    $("#note_modal").prop("hidden", false);
    $("#n_body").trigger("focus");
  }
  function drawNoteFiles() {
    $("#note_files").text($.map(noteFiles, function (f) { return f.name; }).join(", "));
  }
  $(".dt_right").on("click", ".add_note", function () { openNoteForm(null, false); });
  // "+ Add Title" turns into "x Remove Title"
  function showTitle(on) {
    $("#n_title").prop("hidden", !on);
    $("#btn_add_title").toggleClass("remove", on).html(on ? "<i class='bi bi-x-lg'></i> Remove Title" : "<i class='bi bi-plus-lg'></i> Add Title");
  }
  $("#btn_add_title").on("click", function () {
    var on = $("#n_title").prop("hidden");
    if (!on) $("#n_title").val("");
    showTitle(on);
    if (on) $("#n_title").trigger("focus");
  });
  $("#note_browse").on("click", function () { $("#note_picker")[0].click(); });
  $("#note_picker").on("change", function () {
    $.each(this.files, function (i, f) { noteFiles.push(f); });
    this.value = "";
    drawNoteFiles();
  });
  $("#note_drop").on("dragover", function (e) { e.preventDefault(); })
    .on("drop", function (e) {
      e.preventDefault();
      $.each(e.originalEvent.dataTransfer.files, function (i, f) { noteFiles.push(f); });
      drawNoteFiles();
    });
  $("#note_cancel").on("click", function () { stopRecording(); $("#note_modal").prop("hidden", true); });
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
    if (noteInForm) {
      if (body) form.notes.push({ title: title, body: body });
      $.each(noteFiles, function (i, f) { form.files.push(f); });
      drawPending();
      $("#note_modal").prop("hidden", true);
      return;
    }
    var $button = $(this).prop("disabled", true).text("Saving…");
    callApi("note_save", { id: currentId, title: title, body: body, note_id: noteEdit ? noteEdit.note_id : 0 }, "POST", noteFiles).then(function () {
      $("#note_modal").prop("hidden", true);
      showToast(noteEdit ? "Updated Successfully" : "Saved Successfully");
      loadDetail(currentId);
    }, function (res) {
      $button.prop("disabled", false).text("Save");
      if (res && res.errors) showNoteErrors(res.errors);
    });
  });
  $("#note_list").on("click", ".ed", function () { openNoteForm($(this).closest(".note").data("note"), false); });
  $("#note_list").on("click", ".rmv", function () {
    var note = $(this).closest(".note").data("note");
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("note_delete", { note_id: note.note_id }, "POST").then(function () {
        showToast("Deleted Successfully");
        loadDetail(currentId);
      });
    });
  });


  /* ==========================================================
     8. ROUTING AND START-UP
     ========================================================== */

  function showOnly(name) {
    $("#empty_page").prop("hidden", name !== "empty");
    $("#list_page").prop("hidden", name !== "list");
    $("#detail_page").prop("hidden", name !== "detail");
    var listCrumb = name === "empty" || name === "list";
    $("#crumb_list").prop("hidden", !listCrumb);
    $("#crumb_detail").prop("hidden", listCrumb);
  }

  function showListPage() {
    currentId = 0;
    if (!estimates.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // #/ is the list, #/view/5 is estimate 5, #/new opens the create form, #/new/request/3 is "Convert to Estimate" for request 3
  function route() {
    closePopups();
    $("#estimate_drawer, #address_modal, .modal_wrap, #calendar").prop("hidden", true);
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    var fromRequest = /^#\/new\/request\/(\d+)$/.exec(location.hash);
    if (!match) currentTabRecord = 0;
    if (match) loadDetail(parseInt(match[1], 10));
    else if (location.hash === "#/new") {
      history.replaceState(null, "", "#/");
      showListPage();
      openForm(null);
    } else if (fromRequest) {
      history.replaceState(null, "", "#/");
      showListPage();
      callApi("request", { id: fromRequest[1] }, "GET").then(function (res) { openForm(null, { request: res.request }); });
    } else showListPage();
  }
  $(window).on("hashchange", route);

  var loaderStart = Date.now();
  function hideLoader() {
    var wait = Math.max(0, 2400 - (Date.now() - loaderStart));
    setTimeout(function () {
      $("#loader").addClass("fsm_ld_out");
      setTimeout(function () { $("#loader").remove(); }, 200);
    }, wait);
  }

  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadEstimates();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
