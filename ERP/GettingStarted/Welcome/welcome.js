// Welcome page: the first step of getting started.
// The markup lives in welcome.html, this file checks you are signed in and fills in your name.

$(function () {

  var SESSION_URL = "../../../Web/Session/session.php";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";

  // only a signed-in person can see this page
  $.getJSON(SESSION_URL).done(function (res) {
    if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }
    $("#user_name").text(res.name);
    $("#avatar").text(res.name.charAt(0).toUpperCase()).attr("title", res.name + " (click to sign out)");
    $("body").css("visibility", "visible");
  }).fail(function () { location.replace(SIGNIN_PAGE); });

  // the round button at the top right signs you out
  $("#avatar").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });

});
