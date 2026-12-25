// Timezone and Language page: the third step of getting started.
// The markup lives in timezone.html, this file fills the two lists and saves the answer.
//
// Sections:
//   1. Settings and variables
//   2. Signed-in check and sign out
//   3. Filling the lists
//   4. Saving

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var SESSION_URL = "../../../Web/Session/session.php";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var NEXT_PAGE = "../../Tax/tax.html";

  var LANGUAGES = ["العربية - المملكة العربية السعودية (Arabic - Saudi Arabia)", "български (Bulgarian)", "中文 - 中国 (Chinese - China)", "中文 - 台灣 (Chinese - Taiwan)", "hrvatski (Croatian)", "čeština - Česko (Czech - Czechia)", "dansk - Danmark (Danish - Denmark)", "Nederlands (Dutch)", "English - United Kingdom", "English - United States", "français (French)", "français - Canada (French - Canada)", "Deutsch (German)", "Ελληνικά - Ελλάδα (Greek - Greece)", "עברית (Hebrew)", "हिन्दी - भारत (Hindi - India)", "magyar (Hungarian)", "Indonesia - Indonesia (Indonesian - Indonesia)", "italiano (Italian)", "한국어 - 대한민국 (Korean - South Korea)", "polski (Polish)", "português (Portuguese)", "português - Brasil (Portuguese - Brazil)", "español (Spanish)", "svenska - Sverige (Swedish - Sweden)", "தமிழ் - இந்தியா (Tamil - India)", "ไทย (Thai)", "Türkçe (Turkish)", "Tiếng Việt - Việt Nam (Vietnamese - Vietnam)"];


  /* ==========================================================
     2. SIGNED-IN CHECK AND SIGN OUT
     ========================================================== */

  $.getJSON(SESSION_URL).done(function (res) {
    if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }
    $("#avatar").text(res.name.charAt(0).toUpperCase()).attr("title", res.name + " (click to sign out)");
    $("body").css("visibility", "visible");
  }).fail(function () { location.replace(SIGNIN_PAGE); });

  $("#avatar").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });


  /* ==========================================================
     3. FILLING THE LISTS
     ========================================================== */

  function addOption($select, value, text) {
    $select.append($("<option></option>").val(value).text(text));
  }

  // every time zone the browser knows (the list is locked to India for now, like Zoho)
  var zones = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : [];
  if (zones.indexOf("Asia/Kolkata") < 0) zones.unshift("Asia/Kolkata");
  $.each(zones, function (i, zone) {
    var name = zone === "Asia/Kolkata" ? "(+05:30) India Standard Time ( Asia/Kolkata )" : zone;
    addOption($("#timezone"), zone, name);
  });
  $("#timezone").val("Asia/Kolkata");

  $.each(LANGUAGES, function (i, language) { addOption($("#language"), language, language); });
  $("#language").val("English - United States");


  /* ==========================================================
     4. SAVING
     ========================================================== */

  $("#preferences_form").on("submit", function (e) {
    e.preventDefault();
    $(".error").text("");
    $(".green_btn").prop("disabled", true);
    $.ajax({
      url: "timezone.php", type: "POST", dataType: "json",
      data: { timezone: $("#timezone").val(), language: $("#language").val() }
    }).done(function (res) {
      if (res.success) location.href = NEXT_PAGE;
      else $("#form_error").text(res.message);
    }).fail(function () {
      $("#form_error").text("Server not reachable, please try again");
    }).always(function () {
      $(".green_btn").prop("disabled", false);
    });
  });

});
