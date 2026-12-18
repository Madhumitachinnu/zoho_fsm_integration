// Customers > Contacts
// Everything on this page is plain jQuery. The markup lives in contacts.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-up menus, confirm window)
//   3. Page frame (sidebar, top bar, panels)
//   4. Contact list (filter, sort, paging, delete)
//   5. Create / edit contact form
//   6. Address windows (select an address, new address)
//   7. Contact detail page
//   8. Import page
//   9. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "contacts.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SETTINGS_PAGE = "../../../ERP/Setups/setups.html";

  var EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE_OK = /^[0-9 +\-()]+$/;

  var user = null;          // the signed-in person (from contacts.php?action=me)
  var contacts = [];        // every contact of this account (from action=list)
  var openToast = null;     // timer that hides the toast

  // list page state
  var filters = {};         // {name: "ra", email: "gmail"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
  var pageNo = 1;
  var perPage = 10;
  var selected = {};        // ids of the ticked rows
  var showTotal = false;    // the "###" turns into the real number when clicked

  // detail page state
  var currentId = 0;

  // form state (create / edit drawer)
  var form = {};
  // address windows state
  var lookup = {};
  var addrForm = {};
  var confirmAction = null;
  var imp = {};


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // ---- talking to contacts.php ----
  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false.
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

  // ---- text helpers ----
  function orDash(value) { return value ? value : "--"; }
  function companyText(c) { return c.company_id ? "Company " + c.company_id : ""; }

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
    if ($("#contact_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. CONTACT LIST
     ========================================================== */

  function loadContacts() {
    return callApi("list", { per: "all", sort: "created", dir: "desc" }, "GET").then(function (res) {
      contacts = res.rows;
    });
  }

  // the text shown in a column (also used for filtering and sorting)
  function columnValue(c, key) {
    if (key === "name") return c.full_name;
    if (key === "company") return companyText(c);
    if (key === "owner") return user ? user.full_name : "";
    if (key === "created_at") return c.created_at;
    return c[key] || "";                      // email, mobile, phone
  }

  // contacts that pass the filter panel, in the chosen order
  function visibleContacts() {
    var rows = contacts.filter(function (c) {
      var ok = true;
      $.each(filters, function (key, wanted) {
        var text = String(columnValue(c, key)).toLowerCase();
        if (wanted && text.indexOf(wanted.toLowerCase()) < 0) ok = false;
      });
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

  function drawList() {
    var rows = visibleContacts();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);

    // table body: one copy of the row template per contact
    var $body = $("#contact_rows").empty();
    $.each(pageRows, function (i, c) {
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(1).text(c.full_name).attr("title", c.full_name);
      $cells.eq(2).text(companyText(c));
      $cells.eq(3).text(c.email || "").attr("title", c.email || "");
      $cells.eq(4).text(c.mobile || "");
      $cells.eq(5).text(c.phone || "");
      $cells.eq(7).text(formatDate(c.created_at));
      $tr.find(".row_chk").prop("checked", !!selected[c.contact_id]);
      $tr.toggleClass("selected", !!selected[c.contact_id]);
      $tr.data("id", c.contact_id);
      $body.append($tr);
    });
    showUserEverywhere();
    $("#no_rows").prop("hidden", pageRows.length > 0);

    // sort arrows in the header
    $("#contact_table th.sortable").each(function () {
      var key = $(this).data("sort");
      var icon = sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "";
      $(this).find(".sort_icon").attr("class", "sort_icon bi " + icon);
    });

    // "select all" box is ticked when every row on this page is ticked
    var allTicked = pageRows.length > 0 && pageRows.every(function (c) { return selected[c.contact_id]; });
    $("#chk_all").prop("checked", allTicked);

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

  // ---- list events ----
  // typing in the filter panel
  $("#filter").on("input", "input[data-filter]", function () {
    filters[$(this).data("filter")] = this.value.trim();
    pageNo = 1;
    selected = {};
    drawList();
  });
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  // clicking a column title sorts it: first ascending, then descending
  $("#contact_table").on("click", "th.sortable", function () {
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });

  // ticking rows
  $("#contact_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#chk_all").on("change", function () {
    var tick = this.checked;
    var rows = visibleContacts().slice((pageNo - 1) * perPage, pageNo * perPage);
    $.each(rows, function (i, c) { if (tick) selected[c.contact_id] = true; else delete selected[c.contact_id]; });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });

  // clicking a row opens the contact
  $("#contact_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });

  // footer
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // the "All Contacts" view menu
  $("#btn_view").on("click", function () { openPopup($("#pop_view"), $(this), false); });
  $("#pop_view .pop_item").on("click", closePopups);

  // delete the ticked rows
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function () {
        selected = {};
        return loadContacts();
      }).then(function () {
        showToast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
        showListPage();
      });
    });
  });

  // create buttons (empty page and list page)
  $(".create_contact").on("click", function () { openForm(null); });
  $("#btn_list_more").on("click", function () { openPopup($("#pop_list_more"), $(this), true); });
  $("#btn_import, #more_import").on("click", function () { closePopups(); location.hash = "#/import"; });


  /* ==========================================================
     5. CREATE / EDIT CONTACT FORM
     ========================================================== */

  // contact = null for a new contact; addresses = the contact's addresses when editing;
  // afterSave(id) runs after a successful save (default: open the contact)
  function openForm(contact, addresses, afterSave) {
    var c = contact || {};
    form = {
      editing: !!contact,
      contact: c,
      afterSave: afterSave,
      saving: false,
      books: [],
      bookId: c.price_book_id ? String(c.price_book_id) : "",
      draftCount: 0,
      addresses: $.map(addresses || [], function (a) { return $.extend({ key: String(a.address_id) }, a); }),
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
    $("#salutation").val(c.salutation || "");
    $("#first_name").val(c.first_name || "");
    $("#last_name").val(c.last_name || "");
    $("#email").val(c.email || "");
    $("#phone").val(c.phone || "");
    $("#mobile").val(c.mobile || "");
    $("#price_book").val(bookName(form.bookId));
    clearAllErrors();
    drawPickedAddresses();
    form.snapshot = JSON.stringify(readForm());
  }

  // the values currently typed in the form
  function readForm() {
    return {
      id: form.contact.contact_id || 0,
      salutation: $("#salutation").val(),
      first_name: $.trim($("#first_name").val()),
      last_name: $.trim($("#last_name").val()),
      email: $.trim($("#email").val()),
      phone: $.trim($("#phone").val()),
      mobile: $.trim($("#mobile").val()),
      price_book_id: form.bookId,
      service: form.picked.service,
      billing: form.picked.billing
    };
  }

  // returns {field: message} for everything that is wrong
  function checkForm(v) {
    var errors = {};
    if (!v.last_name) errors.last_name = "Last Name is mandatory";
    else if (v.last_name.length > 80) errors.last_name = "Last Name can have at most 80 characters";

    if (v.first_name.length > 40) errors.first_name = "First Name can have at most 40 characters";

    if (!v.email) errors.email = "Email is mandatory";
    else if (!EMAIL_OK.test(v.email) || v.email.length > 150) errors.email = "Enter a valid email address";

    if (v.phone && !PHONE_OK.test(v.phone)) errors.phone = "Use only digits, spaces and + - ( )";
    if (v.mobile && !PHONE_OK.test(v.mobile)) errors.mobile = "Use only digits, spaces and + - ( )";
    return errors;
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
  // an error disappears as soon as the person starts fixing it
  $("#contact_drawer").on("input change", ".inp", function () {
    $("#e_" + this.id).prop("hidden", true).text("");
    $(this).removeClass("bad").removeAttr("aria-invalid");
  });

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
  $("#book_list").on("mousedown", ".ac_item", function (e) {
    e.preventDefault();
    form.bookId = String($(this).data("id"));
    $("#price_book").val($(this).text());
    $("#book_list").prop("hidden", true);
    $("#e_price_book_id").prop("hidden", true);
  });

  // ---- service / billing address boxes ----
  function findAddress(key) {
    var found = null;
    $.each(form.addresses, function (i, a) { if (a.key === key) found = a; });
    return found;
  }
  function drawPickedAddresses() {
    $.each(["service", "billing"], function (i, kind) {
      var a = form.picked[kind] ? findAddress(form.picked[kind]) : null;
      if (form.picked[kind] && !a) form.picked[kind] = "";      // the address no longer exists
      $("#pick_" + kind).val(a ? a.address_name : "");
      $("#txt_" + kind).text(a ? addressOneLine(a) : "");
      $('.ct_clear[data-kind="' + kind + '"]').prop("hidden", !a);
    });
  }
  $("#contact_drawer").on("click", ".lk_addr, .lk_btn_addr", function () {
    openLookup($(this).data("kind"));
  });
  $("#contact_drawer").on("click", ".ct_copy", function () {
    var kind = $(this).data("kind");
    var other = kind === "service" ? "billing" : "service";
    if (!form.picked[other]) { showToast("The " + other + " address is empty", true); return; }
    form.picked[kind] = form.picked[other];
    drawPickedAddresses();
  });
  $("#contact_drawer").on("click", ".ct_clear", function () {
    form.picked[$(this).data("kind")] = "";
    drawPickedAddresses();
  });

  // ---- closing the drawer ----
  function formIsDirty() { return JSON.stringify(readForm()) !== form.snapshot; }
  function closeDrawer() {
    $("#contact_drawer").prop("hidden", true);
    $("#book_list").prop("hidden", true);
  }
  function tryCloseDrawer() {
    if (form.saving) return;
    if (!formIsDirty()) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made to this contact have not been saved.", "Discard", closeDrawer);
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

    // addresses created inside this form (keys n1, n2 ...) are saved together with the contact
    var drafts = [];
    $.each(form.addresses, function (i, a) {
      var isDraft = /^n\d+$/.test(a.key);
      if (isDraft && (a.key === form.picked.service || a.key === form.picked.billing)) {
        drafts.push($.extend({ tmp: a.key }, a));
      }
    });

    setSaving(true);
    callApi("save", {
      id: v.id, salutation: v.salutation, first_name: v.first_name, last_name: v.last_name,
      email: v.email, phone: v.phone, mobile: v.mobile, price_book_id: v.price_book_id,
      service_address_id: v.service, billing_address_id: v.billing, new_addresses: drafts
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


  /* ==========================================================
     6. ADDRESS WINDOWS
     ========================================================== */

  // ---- "Select Service Address" window ----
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
  // "+ New Address" inside the lookup window
  $("#lookup_new").on("click", function () {
    var kind = lookup.kind;
    openAddressForm({
      contactId: form.editing ? form.contact.contact_id : 0,
      done: function (a) {
        if (!form.editing) {                      // new contact: keep the address as a draft
          form.draftCount++;
          a.key = "n" + form.draftCount;
        }
        form.addresses.push(a);
        form.picked[kind] = a.key;
        $("#lookup_modal").prop("hidden", true);
        drawPickedAddresses();
      }
    });
  });

  // ---- New / Edit address window ----
  var ADDRESS_FIELDS = [
    ["address_name", 100], ["street_1", 150], ["street_2", 150], ["city", 100],
    ["state", 100], ["zip_code", 20], ["country", 100]
  ];

  // options: {address, contactId, withUse, use: {service, billing}, done(address, use)}
  // without a contactId the address is only collected here and saved together with the new contact
  function openAddressForm(options) {
    addrForm = options;
    var a = options.address || {};
    $("#address_title").text(a.address_id || a.key ? "Edit Address" : "New Address");
    $.each(ADDRESS_FIELDS, function (i, f) { $("#af_" + f[0]).val(a[f[0]] || ""); });
    $("#af_service").prop("checked", !!(options.use && options.use.service));
    $("#af_billing").prop("checked", !!(options.use && options.use.billing));
    $("#af_uses").prop("hidden", !options.withUse);
    showAddressErrors({});
    $("#address_modal").prop("hidden", false);
    $("#af_address_name").trigger("focus");
  }
  function showAddressErrors(errors) {
    $("#address_modal .err").prop("hidden", true).text("");
    $("#address_modal .inp").removeClass("bad").removeAttr("aria-invalid");
    var firstField = null;
    $.each(errors, function (field, message) {
      $("#ae_" + field).text(message).prop("hidden", false);
      var $input = $("#af_" + field).addClass("bad").attr("aria-invalid", "true");
      if (!firstField) firstField = $input;
    });
    if (firstField) firstField.trigger("focus");
  }
  $("#address_modal").on("input", ".inp", function () {
    var field = this.id.slice(3);                // "af_city" -> "city"
    $("#ae_" + field).prop("hidden", true).text("");
    $(this).removeClass("bad").removeAttr("aria-invalid");
  });
  $("#address_cancel").on("click", function () { $("#address_modal").prop("hidden", true); });

  $("#address_save").on("click", function () {
    var a = addrForm.address || {};
    var values = {}, errors = {};
    $.each(ADDRESS_FIELDS, function (i, f) {
      values[f[0]] = $.trim($("#af_" + f[0]).val());
      if (values[f[0]].length > f[1]) errors[f[0]] = "Use at most " + f[1] + " characters";
    });
    if (!values.address_name) errors.address_name = "Address Name is mandatory";
    if (values.zip_code && !/^[A-Za-z0-9 \-]+$/.test(values.zip_code)) errors.zip_code = "Enter a valid zip code";
    if (!$.isEmptyObject(errors)) { showAddressErrors(errors); return; }

    var use = addrForm.withUse
      ? { service: $("#af_service").prop("checked"), billing: $("#af_billing").prop("checked") }
      : null;

    // new contact: nothing to save on the server yet
    if (!addrForm.contactId) {
      $("#address_modal").prop("hidden", true);
      addrForm.done($.extend({}, a, values), use);
      return;
    }

    // existing contact: save the address right away
    var $button = $(this).prop("disabled", true).text("Saving…");
    var payload = $.extend({ contact_id: addrForm.contactId, id: a.address_id || 0 }, values);
    if (use) payload.use_as = use;
    callApi("address_save", payload, "POST").then(function (res) {
      $button.prop("disabled", false).text("Save");
      $("#address_modal").prop("hidden", true);
      addrForm.done($.extend({}, a, values, { address_id: res.id, key: String(res.id) }), use);
    }, function (res) {
      $button.prop("disabled", false).text("Save");
      if (res && res.errors) showAddressErrors(res.errors);
    });
  });
  $("#address_modal").on("keydown", "input", function (e) {
    if (e.key === "Enter") { e.preventDefault(); $("#address_save").trigger("click"); }
  });


  /* ==========================================================
     7. CONTACT DETAIL PAGE
     ========================================================== */

  var detail = { contact: null, addresses: [] };

  function loadDetail(id) {
    currentId = id;
    callApi("get", { id: id }, "GET").then(function (res) {
      if (currentId !== id) return;              // the person already went somewhere else
      detail = res;
      drawDetail();
    }, function () {
      location.hash = "#/";                      // contact not found
    });
  }

  // one address block on the left ("Service Address" / "Billing Address")
  function drawAddressSummary(prefix, id) {
    var found = null;
    $.each(detail.addresses, function (i, a) { if (String(a.address_id) === String(id)) found = a; });
    $("#d_" + prefix + "_name").text(found ? found.address_name : "");
    $("#d_" + prefix + "_line").text(found ? (addressOneLine(found) || "--") : "--");
  }

  function drawDetail() {
    var c = detail.contact;

    // header
    $("#d_name").text(c.full_name);
    $("#d_meta_email").text(c.email).attr("href", "mailto:" + c.email);
    $("#d_meta_phone").text(c.phone || "");
    $("#d_meta_mobile").text(c.mobile || "");
    $("#d_meta_phone_box").prop("hidden", !c.phone);
    $("#d_meta_mobile_box").prop("hidden", !c.mobile);

    // previous / next arrows follow the order of the list
    var ids = $.map(contacts, function (r) { return r.contact_id; });
    var at = ids.indexOf(c.contact_id);
    $("#dt_prev").prop("disabled", at <= 0).data("go", ids[at - 1]);
    $("#dt_next").prop("disabled", at < 0 || at >= ids.length - 1).data("go", ids[at + 1]);

    // cards
    $("#d_email").text(c.email);
    $("#d_phone").text(orDash(c.phone));
    $("#d_mobile").text(orDash(c.mobile));
    $("#d_book").text(orDash(c.price_book_name));
    $("#d_company").text(c.company_id ? companyText(c) : "No Company Found");
    drawAddressSummary("service", c.service_address_id);
    drawAddressSummary("billing", c.billing_address_id);
    $("#d_created").text("on " + formatDate(c.created_at));
    $("#d_modified").text("on " + formatDate(c.modified_at));
    showUserEverywhere();

    drawAddressCards();
    showOnly("detail");
  }

  // the "Addresses" tab: one card per address
  function drawAddressCards() {
    var c = detail.contact;
    var $grid = $("#address_cards").empty();
    $("#d_address_count").text(detail.addresses.length);
    $("#no_addresses").prop("hidden", detail.addresses.length > 0);

    $.each(detail.addresses, function (i, a) {
      var isService = String(c.service_address_id) === String(a.address_id);
      var isBilling = String(c.billing_address_id) === String(a.address_id);
      var $card = $($.trim($("#address_template").html()));

      $card.find("h3").text(a.address_name);
      if (isService) $card.find(".tags").append('<span class="tag_pill">Service</span>');
      if (isBilling) $card.find(".tags").append('<span class="tag_pill alt">Billing</span>');

      var lines = addressLines(a);
      if (lines.length) $card.find("p").html($.map(lines, function (line) { return $("<div>").text(line).html(); }).join("<br>"));
      else $card.find("p").html('<span class="ct_none">No address lines</span>');

      $card.find(".a_service").text(isService ? "Remove as service" : "Use as service");
      $card.find(".a_billing").text(isBilling ? "Remove as billing" : "Use as billing");

      // each button remembers which address it belongs to
      $card.find("button").data("address", a).data("isService", isService).data("isBilling", isBilling);
      $grid.append($card);
    });
  }

  // buttons on the address cards
  $("#address_cards").on("click", ".a_service", function () {
    setAddressUse($(this).data("address"), "service", !$(this).data("isService"));
  });
  $("#address_cards").on("click", ".a_billing", function () {
    setAddressUse($(this).data("address"), "billing", !$(this).data("isBilling"));
  });
  $("#address_cards").on("click", ".a_edit", function () {
    openAddressForm({
      address: $(this).data("address"),
      contactId: detail.contact.contact_id,
      withUse: true,
      use: { service: $(this).data("isService"), billing: $(this).data("isBilling") },
      done: function () { showToast("Address saved successfully."); loadDetail(currentId); }
    });
  });
  $("#address_cards").on("click", ".a_delete", function () {
    var address = $(this).data("address");
    askConfirm("Confirm Delete", "Are you sure to delete this address?", "Delete", function () {
      callApi("address_delete", { id: address.address_id }, "POST").then(function () {
        showToast("Address deleted successfully.");
        loadDetail(currentId);
      });
    });
  });
  function setAddressUse(address, kind, on) {
    var use = {};
    use[kind] = on;
    var payload = $.extend({ contact_id: detail.contact.contact_id, id: address.address_id, use_as: use }, address);
    callApi("address_save", payload, "POST").then(function () { loadDetail(currentId); });
  }
  $("#dt_add_addr").on("click", function () {
    openAddressForm({
      contactId: detail.contact.contact_id,
      withUse: true,
      use: {},
      done: function () { showToast("Address added successfully."); loadDetail(currentId); }
    });
  });

  // header buttons
  $("#dt_edit").on("click", function () {
    openForm(detail.contact, detail.addresses, function () { loadDetail(currentId); });
  });
  $("#dt_more").on("click", function () { openPopup($("#pop_more"), $(this), true); });
  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("delete", { ids: [detail.contact.contact_id] }, "POST").then(function () {
        showToast("Record deleted successfully.");
        loadContacts().then(function () { location.hash = "#/"; });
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
    a.href = URL.createObjectURL(new Blob(["Salutation,First Name,Last Name,Email,Phone,Mobile,Price Book\n"], { type: "text/csv" }));
    a.download = "contacts_sample.csv";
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
      $.each(picked, function (field, header) {
        o[field] = header ? $.trim(r[headers.indexOf(header)] || "") : "";
      });
      rows.push(o);
    });
    callApi("import", { rows: rows }, "POST").then(function (res) {
      return loadContacts().then(function () {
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
    if (!contacts.length) { showOnly("empty"); return; }
    showOnly("list");
    drawList();
  }

  // the address bar decides the page: #/ is the list, #/view/5 is contact 5, #/import is import
  function route() {
    closePopups();
    $("#contact_drawer, .modal_wrap").prop("hidden", true);
    var match = /^#\/view\/(\d+)$/.exec(location.hash);
    if (match) loadDetail(parseInt(match[1], 10));
    else if (location.hash === "#/import") { currentId = 0; showOnly("import"); showImport(); }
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

  // start: who is signed in -> load the contacts -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadContacts();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
