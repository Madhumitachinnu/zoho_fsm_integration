// Setup > General > Service Locations
// Everything on this page is plain jQuery. The markup lives in service_locations.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-ups, confirm window)
//   3. Page frame (side menu, top bar, panels)
//   4. Service location list (search, delete)
//   5. Create / edit form (with the map)
//   6. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "../settings.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SERVICES_PAGE = "../../Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
  var DEFAULT_BACK = SERVICES_PAGE;

  var FIELDS = ["name", "street1", "street2", "city", "state", "zip", "country", "latitude", "longitude"];

  var user = null;          // the signed-in person
  var rows = [];            // the service locations of this account
  var editing = null;       // the location being edited (null when creating)
  var snapshot = "";        // form values when the drawer opened
  var saving = false;
  var openToast = null;
  var confirmAction = null;

  // map (Leaflet + OpenStreetMap) of the form
  var map = null;
  var marker = null;


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false,
  // except for field errors, which the form shows next to the field.
  function callApi(action, payload, method) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(payload || {}));
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json"
      });
    } else {
      request = $.ajax({ url: API, data: $.extend({ action: action }, payload || {}), dataType: "json", cache: false });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        if (!res.field) showToast(res.message || "Something went wrong", true);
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

  function showUserEverywhere() {
    if (!user) return;
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }

  // "No. 45, Anna Salai, Guindy, Chennai, Tamil Nadu 600032, India"
  function addressText(r) {
    return [r.street1, r.street2, r.city, [r.state, r.zip].filter(Boolean).join(" "), r.country].filter(Boolean).join(", ");
  }


  /* ==========================================================
     3. PAGE FRAME: side menu, top bar, panels
     ========================================================== */

  function backUrl() {
    var stored = sessionStorage.getItem("fsm_setup_back");
    if (!stored) return DEFAULT_BACK;
    try {
      var url = new URL(stored, location.href);
      if (url.origin === location.origin && url.pathname.indexOf("/ERP/") >= 0) return url.href;
    } catch (e) { /* nothing stored */ }
    return DEFAULT_BACK;
  }
  $("#set_back").attr("href", backUrl());

  $(".ss_nav").on("click", ".ss_group", function () { $(this).toggleClass("open"); });
  $("#menu_search").on("input", function () {
    var term = $.trim(this.value).toLowerCase();
    var any = false;
    $(".ss_group").each(function () {
      var $group = $(this);
      var hits = 0;
      $group.next(".ss_items").children().each(function () {
        var show = !term || $(this).text().toLowerCase().indexOf(term) >= 0 || $group.text().toLowerCase().indexOf(term) >= 0;
        $(this).toggle(show);
        if (show) hits++;
      });
      $group.toggle(hits > 0).toggleClass("open", hits > 0 || !term);
      if (hits) any = true;
    });
    $("#menu_none").prop("hidden", any);
  });

  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });
  $("#pop_quick .pop_item").on("click", function () {
    sessionStorage.setItem("fsm_create", $(this).data("create"));
    location.href = SERVICES_PAGE;
  });
  $("#btn_bell").on("click", function () { $("#notify_panel").prop("hidden", false); });
  $("#btn_user").on("click", function () { $("#profile_panel").prop("hidden", false); });
  $(".panel_wrap").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $(".panel_wrap .x").on("click", function () { $(this).closest(".panel_wrap").prop("hidden", true); });
  $(".p_chips").on("click", "button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  $("#btn_signout").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });

  // Escape closes the top-most thing that is open
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#loc_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. SERVICE LOCATION LIST
     ========================================================== */

  function loadRows() {
    return callApi("locations", {}, "GET").then(function (res) { rows = res.locations; });
  }

  function findRow(id) {
    var found = null;
    $.each(rows, function (i, r) { if (Number(r.location_id) === Number(id)) found = r; });
    return found;
  }

  // the empty page when there are no locations, otherwise the table
  function showPage() {
    $("#empty_view").prop("hidden", rows.length > 0);
    $("#list_view").prop("hidden", rows.length === 0);
    if (rows.length) drawRows();
  }

  function drawRows() {
    var term = $.trim($("#sl_search").val()).toLowerCase();
    var $body = $("#loc_rows").empty();
    var shown = 0;
    $.each(rows, function (i, r) {
      if (term && (r.name + " " + addressText(r)).toLowerCase().indexOf(term) < 0) return;
      shown++;
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      $cells.eq(0).text(r.name);
      $cells.eq(1).text(addressText(r) || "--");
      if (r.latitude !== null) {
        var lat = Number(r.latitude), lng = Number(r.longitude);
        $tr.find(".geo_text").remove();
        $tr.find(".map_link")
          .text(lat + ", " + lng)
          .attr("href", "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lng + "#map=15/" + lat + "/" + lng);
      } else {
        $tr.find(".map_link").remove();
        $tr.find(".geo_text").text("--");
      }
      $tr.data("id", r.location_id);
      $body.append($tr);
    });
    $("#no_rows").prop("hidden", shown > 0);
  }
  $("#sl_search").on("input", drawRows);

  $(".btn_create").on("click", function () { openForm(null); });
  $("#loc_rows").on("click", ".edit", function () { openForm(findRow($(this).closest("tr").data("id"))); });
  $("#loc_rows").on("click", ".del", function () {
    var r = findRow($(this).closest("tr").data("id"));
    askConfirm("Delete Service Location", "Are you sure you want to delete " + r.name + "?", "Delete", function () {
      callApi("location_delete", { id: r.location_id }, "POST").then(function () {
        showToast("Service Location deleted");
        return loadRows();
      }).then(showPage);
    });
  });


  /* ==========================================================
     5. CREATE / EDIT FORM
     ========================================================== */

  // r = the location to edit, or null to create a new one
  function openForm(r) {
    editing = r;
    $("#drawer_title").text(r ? "Edit Service Location" : "Create Service Location");
    clearErrors();
    $.each(FIELDS, function (i, key) {
      var value = r ? r[key] : "";
      if ((key === "latitude" || key === "longitude") && value !== "" && value !== null) value = Number(value);
      $("#f_" + key).val(value === null ? "" : value);
    });
    $("#loc_drawer").prop("hidden", false);
    $("#f_name").trigger("focus");
    startMap();
    snapshot = readForm();
  }

  function readForm() {
    var values = {};
    $.each(FIELDS, function (i, key) { values[key] = $.trim($("#f_" + key).val()); });
    return JSON.stringify(values);
  }

  // ---- the map: a click sets latitude and longitude ----
  function placeMarker(lat, lng, pan) {
    if (marker) marker.setLatLng([lat, lng]); else marker = L.marker([lat, lng]).addTo(map);
    if (pan) map.setView([lat, lng], Math.max(map.getZoom(), 12));
  }
  function startMap() {
    if (!window.L) { $("#geo_map, .geo_hint").hide(); return; }   // Leaflet could not load (offline)
    if (map) { map.remove(); map = null; marker = null; }
    var lat = parseFloat($("#f_latitude").val());
    var lng = parseFloat($("#f_longitude").val());
    var hasPoint = !isNaN(lat) && !isNaN(lng);
    map = L.map($("#geo_map")[0]).setView(hasPoint ? [lat, lng] : [22.5, 79], hasPoint ? 14 : 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(map);
    if (hasPoint) placeMarker(lat, lng, false);
    map.on("click", function (e) {
      placeMarker(e.latlng.lat, e.latlng.lng, false);
      $("#f_latitude").val(e.latlng.lat.toFixed(7));
      $("#f_longitude").val(e.latlng.lng.toFixed(7));
    });
    setTimeout(function () { map.invalidateSize(); }, 250);
  }
  // typing a latitude and longitude moves the marker
  $("#f_latitude, #f_longitude").on("change", function () {
    if (!map) return;
    var lat = parseFloat($("#f_latitude").val());
    var lng = parseFloat($("#f_longitude").val());
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) placeMarker(lat, lng, true);
  });

  // ---- errors ----
  function clearErrors() {
    $("#loc_drawer .err").prop("hidden", true).text("");
    $("#loc_drawer .inp").removeClass("bad");
  }
  function showError(field, message) {
    $("#e_" + field).text(message).prop("hidden", false);
    $("#f_" + field).addClass("bad");
  }
  $("#loc_drawer").on("input change", ".inp", function () {
    $(this).removeClass("bad").closest(".field").find(".err").prop("hidden", true);
  });

  // ---- closing ----
  function closeDrawer() { $("#loc_drawer").prop("hidden", true); }
  function tryCloseDrawer() {
    if (saving) return;
    if (readForm() === snapshot) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made have not been saved.", "Discard", closeDrawer);
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);
  $("#loc_drawer").on("mousedown", function (e) { if (e.target === this) tryCloseDrawer(); });

  // ---- saving ----
  $("#drawer_save").on("click", function () {
    clearErrors();
    var payload = $.extend({ id: editing ? editing.location_id : 0 }, JSON.parse(readForm()));
    if (!payload.name) { showError("name", "Address Name is mandatory"); $("#f_name").trigger("focus"); return; }
    saving = true;
    $("#drawer_save").prop("disabled", true);
    callApi("location_save", payload, "POST").then(function () {
      closeDrawer();
      showToast(editing ? "Service Location updated" : "Service Location created");
      return loadRows();
    }).then(showPage, function (res) {
      // the server names the field that is wrong
      if (res && res.field) {
        showError(res.field, res.message);
      }
    }).always(function () {
      saving = false;
      $("#drawer_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     6. START-UP
     ========================================================== */

  // the loader stays at least 2.4 seconds so the van animation can finish
  var loaderStart = Date.now();
  function hideLoader() {
    var wait = Math.max(0, 2400 - (Date.now() - loaderStart));
    setTimeout(function () {
      $("#loader").addClass("fsm_ld_out");
      setTimeout(function () { $("#loader").remove(); }, 200);
    }, wait);
  }

  // who is signed in -> load the locations -> show the right page
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadRows();
  }).then(function () {
    showPage();
    hideLoader();
  }, hideLoader);

});
