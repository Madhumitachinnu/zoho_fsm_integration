// Catalog & Pricing > Price Books
// Everything on this page is plain jQuery. The markup lives in price_books.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window)
//   3. Page frame (sidebar, top bar, panels)
//   4. Price book list (views, filter, sort, paging, delete)
//   5. Create / edit price book form
//   6. Price book detail drawer
//   7. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "price_books.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Setups/setups.html";
  var SERVICES_PAGE = "../Services%20and%20Parts/services_and_parts.html";

  var PER_PAGE = 100;       // product groups per page in the form, rows per page in the detail tab
  var MAX_RANGES = 50;      // quantity ranges allowed for one product

  var user = null;          // the signed-in person
  var books = [];           // every price book of this account
  var items = [];           // every service / part (for the Individual Items type)
  var toastTimer = null;

  // list page state
  var viewName = "All Price Books";
  var sortKey = "";
  var sortDir = 1;
  var pageNo = 1;
  var perPage = 10;
  var selected = {};
  var showTotal = false;

  // detail drawer state
  var detail = null;        // {book, rows} from the server
  var detailPage = 1;

  // form state
  var form = {};
  var confirmAction = null;


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change.
  function callApi(action, data, method) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json"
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
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $("#toast").prop("hidden", true); }, 4000);
  }
  $("#toast_close").on("click", function () { $("#toast").prop("hidden", true); });

  // ---- pop-up menus ----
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
  function formatDate(text) {
    var p = String(text).split(/[- :]/);
    var d = new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
    var hours = d.getHours();
    var day = ("0" + d.getDate()).slice(-2);
    var hour12 = ("0" + (hours % 12 || 12)).slice(-2);
    var minutes = ("0" + d.getMinutes()).slice(-2);
    return MONTHS[d.getMonth()] + " " + day + ", " + d.getFullYear() + " " + hour12 + ":" + minutes + (hours < 12 ? " AM" : " PM");
  }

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
    if (!narrowScreen.matches) {
      localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
    }
  });

  // clicking a module with sub items opens / closes its list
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

  // the "+" button creates a service or a part, which live on the Services And Parts page
  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });
  function goCreate(type) {
    sessionStorage.setItem("fsm_create", type);
    location.href = SERVICES_PAGE;
  }
  $("#quick_service").on("click", function () { goCreate("Service"); });
  $("#quick_part").on("click", function () { goCreate("Goods"); });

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

  // ---- Escape key: closes the top-most thing that is open ----
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#book_drawer:visible").length) { $("#book_drawer").prop("hidden", true); return; }
    if ($("#view_drawer:visible").length) { location.hash = "#/"; return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. PRICE BOOK LIST
     ========================================================== */

  function loadBooks() {
    return callApi("books", {}, "GET").then(function (res) {
      books = res.books;
      items = res.items;
    });
  }

  // the text shown in a column (also used for sorting)
  function columnValue(b, key) {
    if (key === "is_active") return b.is_active == 1 ? "Selected" : "Not Selected";
    if (key === "created_by") return user ? user.full_name : "";
    return b[key] || "";                       // name, type, created_at
  }

  // does this book belong to the chosen view?
  function inView(b) {
    if (viewName === "Active Price Books") return b.is_active == 1;
    if (viewName === "Inactive Price Books") return b.is_active != 1;
    return true;                               // All Price Books
  }

  function visibleBooks() {
    var nameFilter = $.trim($("#f_name").val()).toLowerCase();
    var activeFilter = $("#f_active").val();
    var rows = books.filter(function (b) {
      if (!inView(b)) return false;
      if (nameFilter && b.name.toLowerCase().indexOf(nameFilter) < 0) return false;
      if (activeFilter && columnValue(b, "is_active") !== activeFilter) return false;
      return true;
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

  function drawList() {
    var rows = visibleBooks();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);

    var $body = $("#book_rows").empty();
    $.each(pageRows, function (i, b) {
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(1).text(b.name).attr("title", b.name);
      $cells.eq(2).find(".pill_active").prop("hidden", b.is_active != 1);
      $cells.eq(2).find(".pill_inactive").prop("hidden", b.is_active == 1);
      $cells.eq(3).text(b.type);
      $cells.eq(5).text(formatDate(b.created_at));
      $tr.find(".row_chk").prop("checked", !!selected[b.price_book_id]);
      $tr.toggleClass("selected", !!selected[b.price_book_id]);
      $tr.data("id", b.price_book_id);
      $body.append($tr);
    });
    showUserEverywhere();
    $("#no_rows").prop("hidden", pageRows.length > 0);
    $("#view_label").text(viewName);

    $("#book_table th.sortable").each(function () {
      var key = $(this).data("sort");
      var icon = sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "";
      $(this).find(".sort_icon").attr("class", "sort_icon bi " + icon);
    });

    var allTicked = pageRows.length > 0 && pageRows.every(function (b) { return selected[b.price_book_id]; });
    $("#chk_all").prop("checked", allTicked);

    $("#total_count").text(showTotal ? rows.length : "###");
    $("#page_number").text(pageNo);
    $("#btn_prev").prop("disabled", pageNo <= 1);
    $("#btn_next").prop("disabled", pageNo >= pages);
    $("#per_page").val(perPage);

    var count = selectedIds().length;
    $("#top_normal").prop("hidden", count > 0);
    $("#top_selected").prop("hidden", count === 0);
    $("#sel_count").text(count + " Records Selected");
  }

  // ---- list events ----
  $("#f_name").on("input", function () { pageNo = 1; selected = {}; drawList(); });
  $("#f_active").on("change", function () { pageNo = 1; selected = {}; drawList(); });
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  $("#book_table").on("click", "th.sortable", function () {
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });

  $("#book_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#chk_all").on("change", function () {
    var tick = this.checked;
    var rows = visibleBooks().slice((pageNo - 1) * perPage, pageNo * perPage);
    $.each(rows, function (i, b) { if (tick) selected[b.price_book_id] = true; else delete selected[b.price_book_id]; });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });
  $("#book_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });

  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // the view menu: Active / All / Inactive
  $("#btn_view").on("click", function () {
    openPopup($("#pop_view"), $(this), false);
    $("#pop_view .pop_item").each(function () { $(this).toggleClass("on", $(this).data("view") === viewName); });
  });
  $("#pop_view .pop_item").on("click", function () {
    viewName = $(this).data("view");
    pageNo = 1;
    selected = {};
    closePopups();
    drawList();
  });

  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("book_delete", { ids: ids }, "POST").then(function () {
        selected = {};
        return loadBooks();
      }).then(function () {
        showToast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
        showListPage();
      });
    });
  });

  $(".create_book").on("click", function () { openForm(null); });


  /* ==========================================================
     5. CREATE / EDIT PRICE BOOK FORM
     ========================================================== */

  // a quantity range as it is typed in the form: all values are text
  function newRange(r) {
    return {
      start: r && r.start_qty != null ? String(Number(r.start_qty)) : "",
      end: r && r.end_qty != null ? String(Number(r.end_qty)) : "",
      rate: r ? String(Number(r.custom_rate)) : "",
      discount: r ? String(Number(r.discount)) : ""
    };
  }
  function newGroup() { return { id: null, ranges: [newRange()] }; }

  // src = {book, rows} when editing, null when creating
  function openForm(src) {
    var b = src ? src.book : {};
    form = {
      src: src,
      book: b,
      type: b.type || "All Items",
      scheme: b.pricing_scheme || "Unit Pricing",
      discount: b.include_discount == 1,
      groups: [],
      page: 1,
      saving: false
    };

    // one group per product (unit pricing uses its first range only)
    if (src) {
      $.each(src.rows, function (i, r) {
        var group = null;
        $.each(form.groups, function (j, g) { if (g.id == r.item_id) group = g; });
        if (!group) { group = { id: r.item_id, ranges: [] }; form.groups.push(group); }
        group.ranges.push(newRange(r));
      });
    }

    $("#drawer_title").text(src ? "Edit Price Book" : "Create Price Book");
    $("#f_book_name").val(b.name || "");
    $("#f_desc").val(b.description || "");
    $("#f_dir").val(b.percent_type || "Markup");
    $("#f_pct").val(src && b.type === "All Items" ? String(Number(b.percentage)) : "");
    $("#f_round").val((src && b.type === "All Items" && b.round_off) || "No Rounding");
    $("#f_places").val(String(b.decimal_places || 1));
    $("#f_disc").prop("checked", form.discount);
    clearFormErrors();

    // like Zoho, the type and the pricing scheme cannot change once the price book exists
    $(".type_card, .pill").toggleClass("locked", !!src);

    drawFormType();
    $("#book_drawer").prop("hidden", false);
    $("#f_book_name").trigger("focus");
  }

  function clearFormErrors() {
    $("#book_drawer .err").prop("hidden", true).text("");
  }
  function showFormError(id, message) {
    var $err = $(id).text(message).prop("hidden", false);
    $err[0].scrollIntoView({ block: "nearest" });
  }

  // shows the "All Items" or the "Individual Items" part of the form
  function drawFormType() {
    $(".type_card").each(function () { $(this).toggleClass("on", $(this).data("type") === form.type); });
    $("#variant_all").prop("hidden", form.type !== "All Items");
    $("#variant_individual").prop("hidden", form.type !== "Individual Items");
    $("#row_places").prop("hidden", $("#f_round").val() !== "Decimal Places");
    if (form.type === "Individual Items") drawFormRows();
  }
  $(".type_card").on("click", function () {
    if (form.src) return;
    form.type = $(this).data("type");
    drawFormType();
  });
  $("#f_round").on("change", function () { $("#row_places").prop("hidden", this.value !== "Decimal Places"); });
  $("#btn_examples").on("click", function () { openPopup($("#pop_examples"), $(this), false); });
  $("#book_drawer").on("input change", ".inp, #f_pct", function () {
    $(this).closest(".field").find(".err").prop("hidden", true);
  });

  // ---- the product table of the "Individual Items" type ----
  // product names are not unique, so repeated names get a number: "Filter (2)"
  function itemLabels() {
    var seen = {}, labels = {};
    $.each(items, function (i, it) {
      seen[it.name] = (seen[it.name] || 0) + 1;
      labels[it.item_id] = seen[it.name] > 1 ? it.name + " (" + seen[it.name] + ")" : it.name;
    });
    return labels;
  }
  function itemById(id) {
    var found = null;
    $.each(items, function (i, it) { if (it.item_id == id) found = it; });
    return found;
  }

  function drawFormRows() {
    var volume = form.scheme === "Volume Pricing";
    var pages = Math.max(1, Math.ceil(form.groups.length / PER_PAGE));
    if (form.page > pages) form.page = pages;

    // pricing scheme pills, discount box, which columns are visible
    $(".pill").each(function () { $(this).toggleClass("on", $(this).data("scheme") === form.scheme); });
    $("#disc_note").prop("hidden", !form.discount);
    $("#form_table").toggleClass("is_vol", volume).toggleClass("is_disc", form.discount);

    // page buttons
    $("#form_pager").prop("hidden", !(pages > 1 || form.src));
    $("#form_page").text(form.page);
    $("#form_prev").prop("disabled", form.page <= 1);
    $("#form_next").prop("disabled", form.page >= pages);
    $("#btn_add_page").prop("disabled", form.groups.length < pages * PER_PAGE);

    var $body = $("#form_rows").empty();
    var columns = 4 + (volume ? 2 : 0) + (form.discount ? 1 : 0);
    if (!form.groups.length) {
      $body.append('<tr class="empty_row"><td colspan="' + columns + '">No services or parts added yet!</td></tr>');
    }

    var labels = itemLabels();
    var pageGroups = form.groups.slice((form.page - 1) * PER_PAGE, form.page * PER_PAGE);
    $.each(pageGroups, function (gi, group) {
      var ranges = volume ? group.ranges : group.ranges.slice(0, 1);
      $.each(ranges, function (ri, range) {
        $body.append(buildLine(group, range, ri, volume, labels));
      });
      if (volume) {
        var $add = $($.trim($("#range_add_template").html()));
        $add.find("button").prop("disabled", group.ranges.length >= MAX_RANGES).on("click", function () {
          // the next range starts right after the previous one ends
          var next = newRange();
          var lastEnd = $.trim(group.ranges[group.ranges.length - 1].end);
          if (lastEnd !== "" && !isNaN(lastEnd)) next.start = String(Number(lastEnd) + 1);
          group.ranges.push(next);
          drawFormRows();
        });
        $body.append($add);
      }
    });
  }

  // one <tr> of the product table
  function buildLine(group, range, rangeIndex, volume, labels) {
    var $tr = $($.trim($("#line_template").html()));
    var firstRange = rangeIndex === 0;

    if (firstRange) {
      if (group.id) {
        // product already chosen: a chip with an x
        var item = itemById(group.id);
        $tr.find(".prod_select").hide();
        $tr.find(".prod_chip").prop("hidden", false).find("span").text(item ? item.name : "");
        $tr.find(".prod_chip i").on("click", function () { group.id = null; drawFormRows(); });
        $tr.find(".prod").css("padding-top", 11);
        $tr.find(".rate").text(item ? money(item.unit_price) : "");
      } else {
        // not chosen yet: a drop-down of the products that are still free
        var taken = [];
        $.each(form.groups, function (i, g) { if (g !== group && g.id) taken.push(String(g.id)); });
        var $select = $tr.find(".prod_select").append('<option value="">Search Service / Parts</option>');
        $.each(items, function (i, it) {
          if (taken.indexOf(String(it.item_id)) >= 0) return;
          $("<option></option>").val(it.item_id).text(labels[it.item_id]).appendTo($select);
        });
        $select.on("change", function () { group.id = this.value || null; drawFormRows(); });
      }
    } else {
      // later ranges of the same product have no product cell
      $tr.find(".prod").empty();
    }

    $tr.find(".money em").text(currencySymbol());
    $tr.find(".q_rate").val(range.rate).on("input", function () { range.rate = this.value; });
    $tr.find(".q_start").val(range.start).on("input", function () { range.start = this.value; });
    $tr.find(".q_end").val(range.end).on("input", function () { range.end = this.value; });
    $tr.find(".q_disc").val(range.discount).on("input", function () { range.discount = this.value; });
    $tr.find(".rm").on("click", function () {
      if (volume && group.ranges.length > 1) group.ranges.splice(rangeIndex, 1);
      else form.groups.splice(form.groups.indexOf(group), 1);
      drawFormRows();
    });
    return $tr;
  }

  $(".pill").on("click", function () {
    if (form.src) return;
    form.scheme = $(this).data("scheme");
    drawFormRows();
  });
  $("#f_disc").on("change", function () { form.discount = this.checked; drawFormRows(); });
  $("#form_prev").on("click", function () { form.page--; drawFormRows(); });
  $("#form_next").on("click", function () { form.page++; drawFormRows(); });
  function addGroup() {
    form.groups.push(newGroup());
    form.page = Math.ceil(form.groups.length / PER_PAGE);
    drawFormRows();
  }
  $("#btn_add_page, #btn_add_product").on("click", addGroup);

  // ---- saving ----
  $("#drawer_close, #drawer_cancel").on("click", function () { $("#book_drawer").prop("hidden", true); });

  // returns an error text for the Individual Items rows, or "" when they are fine
  function checkRows(volume) {
    var message = "";
    if (!form.groups.length) message = "Add at least one service or part";
    $.each(form.groups, function (gi, g) {
      if (!g.id) { message = message || "Select a service or part in every line"; return; }
      var name = itemById(g.id).name;
      var list = volume ? g.ranges : g.ranges.slice(0, 1);
      var previousEnd = null;
      if (list.length > MAX_RANGES) message = message || "A service or part can have up to " + MAX_RANGES + " quantity ranges";
      $.each(list, function (ri, r) {
        if ($.trim(r.rate) === "" || isNaN(r.rate) || Number(r.rate) < 0) message = message || "Enter a valid custom rate for " + name;
        if (form.discount && $.trim(r.discount) !== "" && (isNaN(r.discount) || r.discount < 0 || r.discount > 100)) {
          message = message || "Discount should be between 0 and 100";
        }
        if (volume) {
          // only the last range may have an empty end, which means "and above"
          var start = Number(r.start);
          var open = $.trim(r.end) === "";
          var end = open ? Infinity : Number(r.end);
          if ($.trim(r.start) === "" || isNaN(start) || isNaN(end) || start < 0) message = message || "Enter the start and end quantity for " + name;
          else if (open && ri < list.length - 1) message = message || "Only the last quantity range can have an empty End Quantity";
          else if (end < start) message = message || "End Quantity should be greater than Start Quantity";
          else if (previousEnd !== null && start <= previousEnd) message = message || "Quantity ranges of an item cannot overlap";
          else if (previousEnd !== null && start > previousEnd + 1) message = message || "Quantity ranges of an item must be continuous";
          previousEnd = end;
        }
      });
    });
    return message;
  }

  $("#drawer_save").on("click", function () {
    if (form.saving) return;
    clearFormErrors();
    var ok = true;
    var name = $.trim($("#f_book_name").val());
    if (!name) { showFormError("#e_name", "Price Book Name is mandatory"); ok = false; }

    var payload = {
      id: form.src ? form.book.price_book_id : 0,
      name: name,
      description: $("#f_desc").val(),
      type: form.type
    };

    if (form.type === "All Items") {
      var dir = $("#f_dir").val();
      var pct = $.trim($("#f_pct").val());
      if (pct === "") { showFormError("#e_pct", "Percentage is mandatory"); ok = false; }
      else if (isNaN(pct) || Number(pct) < 0 || (dir === "Markdown" && Number(pct) > 100)) { showFormError("#e_pct", "Please enter a valid percentage"); ok = false; }
      $.extend(payload, { percent_type: dir, percentage: pct, round_off: $("#f_round").val(), decimal_places: $("#f_places").val() });
    } else {
      var volume = form.scheme === "Volume Pricing";
      var message = checkRows(volume);
      if (message) { showFormError("#e_rows", message); ok = false; }
      var rows = [];
      $.each(form.groups, function (gi, g) {
        var list = volume ? g.ranges : g.ranges.slice(0, 1);
        $.each(list, function (ri, r) {
          rows.push({ item_id: g.id, start_qty: r.start, end_qty: r.end, custom_rate: r.rate, discount: r.discount });
        });
      });
      $.extend(payload, { pricing_scheme: form.scheme, include_discount: form.discount ? 1 : 0, rows: rows });
    }
    if (!ok) return;

    form.saving = true;
    $("#drawer_save").prop("disabled", true);
    callApi("book_save", payload, "POST").then(function (res) {
      form.saving = false;
      $("#drawer_save").prop("disabled", false);
      $("#book_drawer").prop("hidden", true);
      showToast("Price Book " + (form.src ? "updated" : "created") + " successfully.");
      loadBooks().then(function () {
        var target = "#/view/" + res.id;
        if (location.hash === target) route(); else location.hash = target;
      });
    }, function () {
      form.saving = false;
      $("#drawer_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     6. PRICE BOOK DETAIL DRAWER
     ========================================================== */

  function loadDetail(id) {
    callApi("book", { id: id }, "GET").then(function (res) {
      detail = res;
      detailPage = 1;
      drawDetail("overview");
      $("#view_drawer").prop("hidden", false);
    }, function () {
      location.hash = "#/";                    // price book not found
    });
  }

  function drawDetail(tab) {
    var b = detail.book;
    var individual = b.type === "Individual Items";

    $("#v_name").text(b.name);
    $("#more_active").text(b.is_active == 1 ? "Mark as Inactive" : "Mark as Active");
    $("#tab_rows").prop("hidden", !individual);

    // overview tab
    $("#v_active").text(b.is_active == 1 ? "true" : "false");
    $("#v_type").text(b.type);
    $("#v_scheme_row").prop("hidden", !individual);
    $("#v_percent_row, #v_round_row").prop("hidden", individual);
    $("#v_scheme").text(b.pricing_scheme);
    $("#v_percent").text(b.percent_type + " " + Number(b.percentage) + " %");
    $("#v_round").text(b.round_off + (b.round_off === "Decimal Places" ? " (" + b.decimal_places + ")" : ""));
    $("#v_desc_row").prop("hidden", !b.description);
    $("#v_desc").text(b.description || "");
    $("#v_created").text("on " + formatDate(b.created_at));
    $("#v_modified").text("on " + formatDate(b.modified_at));
    showUserEverywhere();

    showTab(individual ? tab : "overview");
  }

  function showTab(tab) {
    $(".pv_tab").each(function () { $(this).toggleClass("on", $(this).data("tab") === tab); });
    $("#tab_overview").prop("hidden", tab !== "overview");
    $("#tab_rows_panel").prop("hidden", tab !== "rows");
    if (tab === "rows") drawDetailRows();
  }
  $(".pv_tab").on("click", function () { showTab($(this).data("tab")); });

  // "Services and parts" tab
  function drawDetailRows() {
    var b = detail.book;
    var volume = b.pricing_scheme === "Volume Pricing";
    var discount = b.include_discount == 1;
    var pages = Math.max(1, Math.ceil(detail.rows.length / PER_PAGE));
    $("#v_table").toggleClass("is_vol", volume).toggleClass("is_disc", discount);

    var $body = $("#v_rows").empty();
    if (!detail.rows.length) $body.append('<tr class="empty_row"><td colspan="6">No services or parts added yet!</td></tr>');
    var pageRows = detail.rows.slice((detailPage - 1) * PER_PAGE, detailPage * PER_PAGE);
    $.each(pageRows, function (i, r) {
      var $tr = $($.trim($("#view_line_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(0).text(r.name);
      $cells.eq(1).text(money(r.unit_price));
      $cells.eq(2).text(Number(r.start_qty));
      $cells.eq(3).text(r.end_qty === null ? "" : Number(r.end_qty));
      $cells.eq(4).text(money(r.custom_rate));
      $cells.eq(5).text(Number(r.discount));
      $body.append($tr);
    });
    $("#v_total").text(detail.rows.length);
    $("#v_page").text(detailPage);
    $("#v_prev").prop("disabled", detailPage <= 1);
    $("#v_next").prop("disabled", detailPage >= pages);
  }
  $("#v_prev").on("click", function () { detailPage--; drawDetailRows(); });
  $("#v_next").on("click", function () { detailPage++; drawDetailRows(); });
  $("#v_add_page, #v_edit_rows, #v_edit").on("click", function () { openForm(detail); });

  $("#view_close").on("click", function () { location.hash = "#/"; });
  $("#view_drawer").on("mousedown", function (e) { if (e.target === this) location.hash = "#/"; });

  $("#v_more").on("click", function () { openPopup($("#pop_more"), $(this).parent(), true); });
  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("book_delete", { ids: [detail.book.price_book_id] }, "POST").then(loadBooks).then(function () {
        showToast("Price Book deleted successfully.");
        location.hash = "#/";
      });
    });
  });
  $("#more_active").on("click", function () {
    closePopups();
    var wasActive = detail.book.is_active == 1;
    callApi("book_active", { id: detail.book.price_book_id }, "POST").then(loadBooks).then(function () {
      showToast("Price Book marked as " + (wasActive ? "inactive." : "active."));
      route();
    });
  });


  /* ==========================================================
     7. ROUTING AND START-UP
     ========================================================== */

  function showListPage() {
    var hasBooks = books.length > 0;
    $("#empty_page").prop("hidden", hasBooks);
    $("#list_page").prop("hidden", !hasBooks);
    if (hasBooks) drawList();
  }

  // the address bar decides what is open: #/ is the list, #/view/5 opens price book 5 on top of it
  function route() {
    closePopups();
    $("#book_drawer, #view_drawer, .modal_wrap").prop("hidden", true);
    showListPage();
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    if (match) loadDetail(parseInt(match[1], 10));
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

  // start: who is signed in -> load the price books -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadBooks();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
