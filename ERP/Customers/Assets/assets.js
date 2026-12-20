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
  var CONTACTS_PAGE = "../Contacts/contacts.html";

  var DATE_FIELDS = ["ordered_date", "installation_date", "purchased_date", "warranty_expiration"];
  var TEXT_LIMITS = { name: 255, asset_number: 100, giai: 100, description: 2000 };

  var user = null;          // the signed-in person (from assets.php?action=me)
  var assets = [];          // every asset of this account (from action=list)
  var openToast = null;     // timer that hides the toast

  // list page state
  var filters = {};         // {name: "ac", contact_name: "ravi"}
  var sortKey = "";         // column being sorted ("" = newest first)
  var sortDir = 1;          // 1 = ascending, -1 = descending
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
  function companyText(row) { return row && row.company_id ? "Company " + row.company_id : ""; }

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
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#asset_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. ASSET LIST
     ========================================================== */

  function loadAssets() {
    return callApi("list", {}, "GET").then(function (res) { assets = res.rows; });
  }

  // the text shown in a column (also used for filtering and sorting)
  function columnValue(a, key) {
    if (key === "company") return companyText(a);
    if (key === "address") return assetAddress(a);
    return a[key] || "";              // name, asset_number, item_name, contact_name, created_at
  }

  // assets that pass the filter panel, in the chosen order
  function visibleAssets() {
    var rows = assets.filter(function (a) {
      var ok = true;
      $.each(filters, function (key, wanted) {
        if (wanted && String(columnValue(a, key)).toLowerCase().indexOf(wanted.toLowerCase()) < 0) ok = false;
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
    var rows = visibleAssets();
    var pages = Math.max(1, Math.ceil(rows.length / perPage));
    if (pageNo > pages) pageNo = pages;
    var pageRows = rows.slice((pageNo - 1) * perPage, pageNo * perPage);

    // table body: one copy of the row template per asset
    var $body = $("#asset_rows").empty();
    $.each(pageRows, function (i, a) {
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      var values = [a.name, a.asset_number, a.item_name, a.contact_name, companyText(a), assetAddress(a), formatDateTime(a.created_at)];
      $.each(values, function (j, text) { $cells.eq(j + 1).text(text || "").attr("title", text || ""); });
      $tr.find(".row_chk").prop("checked", !!selected[a.asset_id]);
      $tr.toggleClass("selected", !!selected[a.asset_id]);
      $tr.data("id", a.asset_id);
      $body.append($tr);
    });
    $("#no_rows").prop("hidden", pageRows.length > 0);

    // sort arrows in the header
    $("#asset_table th.sortable").each(function () {
      var key = $(this).data("sort");
      var icon = sortKey === key ? (sortDir > 0 ? "bi-arrow-up" : "bi-arrow-down") : "";
      $(this).find(".sort_icon").attr("class", "sort_icon bi " + icon);
    });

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

  // ---- list events ----
  $("#filter").on("input", "input[data-filter]", function () {
    filters[$(this).data("filter")] = this.value.trim();
    pageNo = 1;
    selected = {};
    drawList();
  });
  $("#btn_filter_toggle").on("click", function () { $("#filter").toggleClass("closed"); });

  // clicking a column title sorts it: first ascending, then descending
  $("#asset_table").on("click", "th.sortable", function () {
    var key = $(this).data("sort");
    if (sortKey === key) sortDir = -sortDir; else { sortKey = key; sortDir = 1; }
    drawList();
  });

  // ticking rows
  $("#asset_rows").on("click", ".chk", function (e) {
    e.stopPropagation();
    var id = $(this).closest("tr").data("id");
    if (selected[id]) delete selected[id]; else selected[id] = true;
    drawList();
  });
  $("#chk_all").on("change", function () {
    var tick = this.checked;
    var rows = visibleAssets().slice((pageNo - 1) * perPage, pageNo * perPage);
    $.each(rows, function (i, a) { if (tick) selected[a.asset_id] = true; else delete selected[a.asset_id]; });
    drawList();
  });
  $("#btn_clear_selection").on("click", function () { selected = {}; drawList(); });

  // clicking a row opens the asset
  $("#asset_rows").on("click", "tr", function () { location.hash = "#/view/" + $(this).data("id"); });

  // footer
  $("#total_count").on("click", function () { showTotal = true; drawList(); });
  $("#btn_prev").on("click", function () { pageNo--; drawList(); });
  $("#btn_next").on("click", function () { pageNo++; drawList(); });
  $("#per_page").on("change", function () { perPage = parseInt(this.value, 10); pageNo = 1; drawList(); });

  // the "All Assets" view menu
  $("#btn_view").on("click", function () { openPopup($("#pop_view"), $(this), false); });
  $("#pop_view .pop_item").on("click", closePopups);

  // delete the ticked rows
  $("#btn_bulk_delete").on("click", function () {
    var ids = selectedIds();
    var text = ids.length > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?";
    askConfirm("Confirm Delete", text, "Delete", function () {
      callApi("delete", { ids: ids }, "POST").then(function () {
        selected = {};
        return loadAssets();
      }).then(function () {
        showToast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
        showListPage();
      });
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
    contact: { input: "#contact_id", idKey: "contact_id", label: function (r) { return r.full_name; } },
    address: { input: "#address_id", idKey: "address_id", label: function (r) { return r.address_name; } }
  };

  // asset = null for a new asset; preset = values for a new one (e.g. {parent: asset}); afterSave(id) runs after saving
  function openForm(asset, preset, afterSave) {
    var a = asset || {};
    form = {
      editing: !!asset,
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
    $("#drawer_title").text(form.editing ? "Edit Asset" : "Create Asset");
    $.each(["name", "description", "asset_number", "giai"], function (i, f) { $("#" + f).val(a[f] || ""); });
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
    var addr = form.picked.address;
    $("#txt_address").text(addr && addr.row ? addressOneLine(addr.row) : "");
    $("#address_id").attr("placeholder", form.picked.contact ? "Select Address" : "");
  }

  function pickedId(kind) { return form.picked[kind] ? form.picked[kind].id : ""; }

  // the values currently in the form
  function readForm() {
    var v = { id: form.asset.asset_id || 0 };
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
      if (!errors[f] && v[f].length > max) errors[f] = "Use at most " + max + " characters";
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
  function formIsDirty() { return JSON.stringify(readForm()) !== form.snapshot; }
  function closeDrawer() {
    $("#asset_drawer").prop("hidden", true);
    $(".as_lk .ac_list, #calendar").prop("hidden", true);
  }
  function tryCloseDrawer() {
    if (form.saving) return;
    if (!formIsDirty()) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made to this asset have not been saved.", "Discard", closeDrawer);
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
    var blocked = familyOf(form.asset.asset_id);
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
      columns: [["full_name", "Full Name"], ["company", "Company"], ["email", "Email"], ["mobile", "Mobile"]]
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
    $("#lookup_search").trigger("focus");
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
  $("#address_id").on("click", function () { openLookup("address"); });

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
      var sub = kind === "contact" ? r.email : kind === "parent" ? r.asset_number : kind === "part" ? r.sku : "";
      var $item = $("<div class='ac_item' role='option'></div>").text(p.label(r)).data("row", r)
        .toggleClass("on", String(r[p.idKey]) === pickedId(kind));
      if (sub) $("<small></small>").text(sub).appendTo($item);
      $list.append($item);
    });
    if (!found) $list.append("<div class='ac_none'>No Results found</div>");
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
  var cal = { field: "", year: 0, month: 0 };

  function setDate(field, ymd) {
    $("#" + field).data("value", ymd).val(formatDay(ymd));
    clearError(field);
  }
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
        .toggleClass("out", d.getMonth() !== cal.month)
        .toggleClass("today", ymd === today)
        .toggleClass("on", ymd === picked)
        .appendTo($grid);
    }
  }
  $("#asset_drawer").on("click", ".as_date", function () {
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
  $("#cal_grid").on("click", "button", function () { setDate(cal.field, $(this).data("ymd")); $("#calendar").prop("hidden", true); });
  $("#cal_today").on("click", function () { setDate(cal.field, ymdOf(new Date())); $("#calendar").prop("hidden", true); });
  $("#cal_clear").on("click", function () { setDate(cal.field, ""); $("#calendar").prop("hidden", true); });
  // the drawer scrolling would leave the calendar floating somewhere else
  $("#asset_drawer .drawer_body").on("scroll", function () { $("#calendar").prop("hidden", true); });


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
    $("#d_meta_number").text(a.asset_number || "");
    $("#d_meta_number_box").prop("hidden", !a.asset_number);
    $("#d_meta_contact").text(a.contact_name || "");
    $("#d_meta_contact_box").prop("hidden", !a.contact_name);

    // previous / next arrows follow the order of the list
    var ids = $.map(assets, function (r) { return r.asset_id; });
    var at = ids.indexOf(a.asset_id);
    $("#dt_prev").prop("disabled", at <= 0).data("go", ids[at - 1]);
    $("#dt_next").prop("disabled", at < 0 || at >= ids.length - 1).data("go", ids[at + 1]);

    // cards
    $("#d_number").text(orDash(a.asset_number));
    $("#d_item").text(orDash(a.item_name));
    var $parent = $("#d_parent").empty();
    if (a.parent_name) $("<a></a>").attr("href", "#/view/" + a.parent_asset_id).text(a.parent_name).appendTo($parent);
    else $parent.text("--");
    $("#d_giai").text(orDash(a.giai));
    $("#d_description").text(orDash(a.description));
    $.each(DATE_FIELDS, function (i, f) { $("#d_" + f).text(orDash(formatDay(a[f]))); });
    $("#d_contact").text(orDash(a.contact_name));
    $("#d_contact_email").text(orDash(c.email));
    $("#d_contact_mobile").text(orDash(c.mobile));
    $("#d_company").text(orDash(companyText(a)));
    $("#d_address_name").text(a.address_name || "");
    $("#d_address_line").text(a.address_name ? (addressOneLine(a) || "--") : "--");
    $("#d_created").text("on " + formatDateTime(a.created_at));
    $("#d_modified").text("on " + formatDateTime(a.modified_at));
    showUserEverywhere();

    if (tabRecordId !== a.asset_id) { tabRecordId = a.asset_id; showTab("timeline"); }
    redrawActivity();

    // child assets
    var $rows = $("#child_rows").empty();
    $.each(detail.children, function (i, ch) {
      var $tr = $("<tr tabindex='0'></tr>").data("id", ch.asset_id);
      $.each([ch.name, ch.asset_number, ch.item_name, ch.contact_name], function (j, text) {
        $("<td></td>").text(text || "").attr("title", text || "").appendTo($tr);
      });
      $rows.append($tr);
    });
    $("#d_child_count").text(detail.children.length);
    $("#no_children").prop("hidden", detail.children.length > 0);

    showOnly("detail");
  }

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
  $("#more_delete").on("click", function () {
    closePopups();
    askConfirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
      callApi("delete", { ids: [detail.asset.asset_id] }, "POST").then(function () {
        showToast("Record deleted successfully.");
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
      $n.data("note", n);
      $list.append($n);
    });
    if (!shown) $list.append("<div class='none'>No Records Found</div>");
    showUserEverywhere();
  }

  // ---- note window ----
  function openNoteForm(note) {
    noteEdit = note || null;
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
    if (!body) { showNoteErrors({ n_body: "Note cannot be empty" }); return; }
    if (title.length > 255) { showNoteErrors({ n_title: "Title can have at most 255 characters" }); return; }
    var $button = $(this).prop("disabled", true).text("Saving…");
    var payload = { title: title, body: body, note_id: noteEdit ? noteEdit.note_id : 0 };
    payload[NOTE_OWNER_KEY] = currentId;
    callApi("note_save", payload, "POST").then(function () {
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
  $("#note_date, #tl_range").on("change", function () { redrawActivity(); });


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
    $("#asset_drawer, .modal_wrap, #calendar").prop("hidden", true);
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
    return loadAssets();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
