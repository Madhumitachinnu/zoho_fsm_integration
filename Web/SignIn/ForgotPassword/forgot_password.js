// Forgot Password page: ask for your email, the server mails a reset link.
// The markup lives in forgot_password.html.
//
// Sections:
//   1. Settings and helpers
//   2. Asking for the reset link

$(function () {

  /* ==========================================================
     1. SETTINGS AND HELPERS
     ========================================================== */

  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // a red message under the field
  function showError(id, message) {
    $("#" + id).closest(".field").addClass("has_error").find(".field_error").text(message);
  }

  // the message goes away when the person types again
  $(".textbox").on("input", function () {
    $(this).closest(".field").removeClass("has_error").find(".field_error").text("");
  });

  // if the Sign In page had an email typed, it is filled in here
  $("#email").val(sessionStorage.getItem("forgot_email") || "");
  sessionStorage.removeItem("forgot_email");


  /* ==========================================================
     2. ASKING FOR THE RESET LINK
     ========================================================== */

  $("#forgot_form").on("submit", function (e) {
    e.preventDefault();
    var email = $.trim($("#email").val());

    if (email === "") { showError("email", "Please enter your email address"); return; }
    if (!EMAIL_PATTERN.test(email)) { showError("email", "Please enter a valid email address"); return; }

    var $button = $(this).find(".blue_btn").prop("disabled", true);
    $.ajax({ url: "forgot_password.php", type: "POST", dataType: "json", data: { email: email } }).done(function (res) {
      if (res.success) {
        // show the "check your email" step
        $("#sent_email").text(email);
        $("#forgot_step").prop("hidden", true);
        $("#sent_step").prop("hidden", false);
      } else {
        showError("email", res.message);
      }
    }).fail(function () {
      showError("email", "Server not reachable, please try again");
    }).always(function () {
      $button.prop("disabled", false);
    });
  });

});
