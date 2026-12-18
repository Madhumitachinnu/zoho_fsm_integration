// Sign Up page: checks the form, sends it to signup.php, then goes to the verification page.
// The markup lives in signup.html (the page uses its own signup.css, no Bootstrap).

// Sections:
//   1. Small field helpers (show password, digits only, errors)
//   2. Checking and sending the form
//   3. Google and LinkedIn sign up

$(function () {


  /* ==========================================================
     1. SMALL FIELD HELPERS (show password, digits only, errors)
     ========================================================== */

  // show and hide password when eye is clicked
  $(".eye_icon").click(function() {
    var box = $(this).siblings("input");

    if (box.attr("type") === "password") {
      box.attr("type", "text");
      $(this).removeClass("bi-eye-slash").addClass("bi-eye");
    } else {
      box.attr("type", "password");
      $(this).removeClass("bi-eye").addClass("bi-eye-slash");
    }
  });

  // phone number should take only digits
  $("#phone").on("input", function() {
    $(this).val($(this).val().replace(/[^0-9]/g, ""));
  });

  // helpers to show / clear error under a field
  function showError(id, message) {
    $("#" + id).closest(".field, .terms_row").addClass("has_error");
    $("#" + id + "_error").text(message);
  }

  function clearError(id) {
    $("#" + id).closest(".field, .terms_row").removeClass("has_error");
  }

  // remove error as soon as user changes the field
  $("#signup_form input").on("input change", function() {
    clearError($(this).attr("id"));
    $("#form_msg").hide();
  });

  /* ==========================================================
     2. CHECKING AND SENDING THE FORM
     ========================================================== */

  // check the form when get started is clicked
  $("#signup_form").submit(function(e) {
    e.preventDefault();

    var name = $.trim($("#name").val());
    var email = $.trim($("#email").val());
    var password = $("#password").val();
    var phone = $("#phone").val();
    var valid = true;

    var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // full name
    if (name === "") {
      showError("name", "Please enter your first name");
      valid = false;
    }

    // email
    if (email === "") {
      showError("email", "Please enter a valid email address");
      valid = false;
    } else if (email.indexOf("@") === -1) {
      showError("email", "Email address must contain @");
      valid = false;
    } else if (!emailPattern.test(email)) {
      showError("email", "Please enter a valid email address");
      valid = false;
    }

    // password, 8 to 20 characters with a capital letter, a number and a special character
    if (password === "") {
      showError("password", "Password cannot be less than 8 characters");
      valid = false;
    } else if (password.length < 8) {
      showError("password", "Password cannot be less than 8 characters");
      valid = false;
    } else if (password.length > 20) {
      showError("password", "Password cannot be more than 20 characters");
      valid = false;
    } else if (!/[A-Z]/.test(password)) {
      showError("password", "Password needs at least one capital letter");
      valid = false;
    } else if (!/[0-9]/.test(password)) {
      showError("password", "Password needs at least one number");
      valid = false;
    } else if (!/[^A-Za-z0-9]/.test(password)) {
      showError("password", "Password needs at least one special character");
      valid = false;
    }

    // phone
    if (phone === "") {
      showError("phone", "Please enter a valid mobile number");
      valid = false;
    } else if (phone.length !== 10) {
      showError("phone", "Phone number must be exactly 10 digits");
      valid = false;
    }

    // terms
    if (!$("#terms").is(":checked")) {
      showError("terms", "Please read and accept the Terms of Service and Privacy Policy");
      valid = false;
    }

    // like Zoho, the cursor goes to the first field with a problem
    if (!valid) {
      $("#signup_form .has_error").first().find("input").first().focus();
      return;
    }

    // send the values to php
    $(".submit_btn").prop("disabled", true);
    $.ajax({
      url: "signup.php",
      type: "POST",
      dataType: "json",
      data: { name: name, email: email, password: password, phone: phone, terms: 1 },
      success: function(res) {
        // a message under the field that has the problem
        if (res.field) {
          showError(res.field, res.message);
          $("#" + res.field).focus();
          return;
        }

        if (res.success) {
          // the verification page shows this email
          sessionStorage.setItem("signup_email", email);
          sessionStorage.setItem("otp_notice", res.otp_sent ? "" : res.message);
          window.location.href = "Verify/verify.html";
        } else {
          $("#form_msg").css("color", "#e42527").text(res.message).show();
        }
      },
      error: function() {
        $("#form_msg").css("color", "#e42527").text("Server not reachable, please try again").show();
      },
      complete: function() {
        $(".submit_btn").prop("disabled", false);
      }
    });
  });

  /* ==========================================================
     3. GOOGLE AND LINKEDIN SIGN UP
     ========================================================== */

  // sign up with google or linkedin
  $(".social_btn.google").click(function() {
    window.location.href = "../Authentication/oauth.php?provider=google&from=signup";
  });
  $(".social_btn.linkedin").click(function() {
    window.location.href = "../Authentication/oauth.php?provider=linkedin&from=signup";
  });

  // message from php when google or linkedin sign up did not work
  var socialMessages = {
    google_setup: "Google sign-up is not set up yet",
    linkedin_setup: "LinkedIn sign-up is not set up yet",
    cancelled: "Sign-up was cancelled",
    no_email: "That account did not share a verified email address",
    failed: "Could not sign you up, please try again"
  };
  var socialCode = new URLSearchParams(location.search).get("error");
  if (socialMessages.hasOwnProperty(socialCode)) {
    $("#form_msg").css("color", "#e42527").text(socialMessages[socialCode]).show();
    history.replaceState(null, "", location.pathname);
  }

});
