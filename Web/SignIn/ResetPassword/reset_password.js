// Reset Password page: opened from the link in the email (the link carries a token after #).
// The markup lives in reset_password.html.
//
// Sections:
//   1. Settings and helpers
//   2. Which step to show
//   3. Saving the new password

$(function () {

  /* ==========================================================
     1. SETTINGS AND HELPERS
     ========================================================== */

  // a red message under the field
  function showError(id, message) {
    $("#" + id).closest(".field").addClass("has_error").find(".field_error").text(message);
  }

  // the message goes away when the person types again
  $(".textbox").on("input", function () {
    $(this).closest(".field").removeClass("has_error").find(".field_error").text("");
  });

  // show and hide the password when the eye is clicked
  $(".eye_icon").on("click", function () {
    var $box = $(this).siblings("input");
    var wasHidden = $box.attr("type") === "password";
    $box.attr("type", wasHidden ? "text" : "password");
    $(this).toggleClass("bi-eye", wasHidden).toggleClass("bi-eye-slash", !wasHidden);
  });


  /* ==========================================================
     2. WHICH STEP TO SHOW
     ========================================================== */

  // steps: "#reset_step" (the form), "#done_step", "#invalid_step"
  function showStep(step) {
    $("#reset_step, #done_step, #invalid_step").prop("hidden", true);
    $(step).prop("hidden", false);
  }

  // the address looks like reset_password.html#token=<64 letters and numbers>
  function getToken() {
    var match = /^#token=([a-f0-9]{64})$/.exec(location.hash);
    return match ? match[1] : "";
  }

  var token = getToken();
  if (!token) showStep("#invalid_step");
  $(window).on("hashchange", function () { location.reload(); });


  /* ==========================================================
     3. SAVING THE NEW PASSWORD
     ========================================================== */

  $("#reset_form").on("submit", function (e) {
    e.preventDefault();
    var password = $("#password").val();
    var confirmPassword = $("#confirm").val();
    var error = "";

    // same rules as sign up
    if (password === "") error = "Please enter a new password";
    else if (password.length < 8 || password.length > 20) error = "Password should be 8 to 20 characters";
    else if (!/[A-Z]/.test(password)) error = "Password needs at least one capital letter";
    else if (!/[0-9]/.test(password)) error = "Password needs at least one number";
    else if (!/[^A-Za-z0-9]/.test(password)) error = "Password needs at least one special character";

    if (error) { showError("password", error); return; }
    if (confirmPassword !== password) { showError("confirm", "Passwords do not match"); return; }

    var $button = $(this).find(".blue_btn").prop("disabled", true);
    $.ajax({ url: "reset_password.php", type: "POST", dataType: "json", data: { token: token, password: password } }).done(function (res) {
      if (res.success) showStep("#done_step");
      else if (res.invalid) showStep("#invalid_step");
      else showError("password", res.message);
    }).fail(function () {
      showError("password", "Server not reachable, please try again");
    }).always(function () {
      $button.prop("disabled", false);
    });
  });

});
