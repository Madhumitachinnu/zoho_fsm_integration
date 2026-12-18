// Setup Home: the page that lists every Setup page.
// The markup (including every link) lives in setups.html,
// this file only runs the page frame (side menu, top bar, panels) and the search box.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers
//   3. Page frame (side menu, top bar, panels)
//   4. Searching the pages
//   5. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "../Settings/settings.php";
  var SIGNIN_PAGE = "../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../Web/SignOut/signout.php";
  var SERVICES_PAGE = "../Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
  var DEFAULT_BACK = SERVICES_PAGE;

  var user = null;          // the signed-in person
  var openToast = null;


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  function showToast(message) {
    $("#toast_text").text(message);
    $("#toast").prop("hidden", false);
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


  /* ==========================================================
     3. PAGE FRAME: side menu, top bar, panels
     ========================================================== */

  // the back arrow returns to the page you came from (set by the page that opened Setup)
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

  // Escape closes whatever is open
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. SEARCHING THE PAGES
     ========================================================== */

  // hides the tiles (and the groups with no tile left) that do not match
  $("#home_search").on("input", function () {
    var term = $.trim(this.value).toLowerCase();
    var shown = 0;
    $(".home_group").each(function () {
      var hits = 0;
      $(this).find(".tile").each(function () {
        var match = !term || $(this).text().toLowerCase().indexOf(term) >= 0;
        $(this).toggle(match);
        if (match) hits++;
      });
      $(this).toggle(hits > 0);
      shown += hits;
    });
    $("#home_none").prop("hidden", shown > 0);
  });


  /* ==========================================================
     5. START-UP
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

  // who is signed in -> fill the profile panel -> show the page
  $.ajax({ url: API, data: { action: "me" }, dataType: "json", cache: false }).done(function (res) {
    if (res.signed_in === false) { location.replace(SIGNIN_PAGE); return; }
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
    hideLoader();
  }).fail(function () {
    showToast("Could not reach the server, please try again");
    hideLoader();
  });

});
