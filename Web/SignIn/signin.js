// Sign In page: step 1 asks for the email or mobile number, step 2 asks for the password.
// The markup lives in signin.html (the page uses its own signin.css, no Bootstrap).

// Sections:
//   1. Settings and messages
//   2. Small field helpers
//   3. The two steps (email or mobile, then password)
//   4. Links (change, forgot password, Google, LinkedIn)

$(function () {


  /* ==========================================================
     1. SETTINGS AND MESSAGES
     ========================================================== */

  var timer = null;

  // show a message on top for a few seconds
  function showMessage(text) {
    $("#top_msg_text").text(text);
    $("#top_msg").css("display", "flex");
    clearTimeout(timer);
    timer = setTimeout(function() {
      $("#top_msg").hide();
    }, 3000);
  }

  /* ==========================================================
     2. SMALL FIELD HELPERS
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

  // a red message under the field, like Zoho Accounts
  function fieldError($box, text) {
    $box.addClass("error_box").focus();
    $box.closest("#step_one, #step_two").find(".field_error").text(text).addClass("show");
  }

  // remove the error when user types again
  $(".textbox").on("input", function() {
    $(this).removeClass("error_box");
    $(this).closest("#step_one, #step_two").find(".field_error").removeClass("show").text("");
  });

  /* ==========================================================
     3. THE TWO STEPS (email or mobile, then password)
     ========================================================== */

  // next button and sign in button both submit the form
  $("#signin_form").submit(function(e) {
    e.preventDefault();

    // step 1, check the email or mobile number
    if ($("#step_two").is(":hidden")) {
      var loginId = $.trim($("#login_id").val());
      var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      var mobilePattern = /^[0-9]{10}$/;

      if (loginId === "") {
        fieldError($("#login_id"), "Please enter your email address or mobile number");
        return;
      }

      // only digits means a phone number, anything else should be an email
      if (/^[0-9]+$/.test(loginId) && !mobilePattern.test(loginId)) {
        fieldError($("#login_id"), "Phone number must be exactly 10 digits");
        return;
      }

      if (!/^[0-9]+$/.test(loginId) && loginId.indexOf("@") === -1) {
        fieldError($("#login_id"), "Email address must contain @");
        return;
      }

      if (!emailPattern.test(loginId) && !mobilePattern.test(loginId)) {
        fieldError($("#login_id"), "Please enter a valid email address or mobile number");
        return;
      }

      // check that the account exists, then go to the password step
      $("#next_btn").prop("disabled", true);
      $.ajax({
        url: "signin.php",
        type: "POST",
        dataType: "json",
        data: { action: "lookup", login_id: loginId },
        success: function(res) {
          if (!res.success) { fieldError($("#login_id"), res.message); return; }
          $("#user_text").text(loginId);
          $("#step_one").hide();
          $("#step_two").show();
          $("#password").focus();
        },
        error: function() { showMessage("Server not reachable, please try again"); },
        complete: function() { $("#next_btn").prop("disabled", false); }
      });
      return;
    }

    // step 2, check the password
    var password = $("#password").val();

    if (password === "") {
      fieldError($("#password"), "Please enter your password");
      return;
    }

    // same rules as sign up
    var passwordError = "";
    if (password.length < 8) passwordError = "Password cannot be less than 8 characters";
    else if (password.length > 20) passwordError = "Password cannot be more than 20 characters";
    else if (!/[A-Z]/.test(password)) passwordError = "Password needs at least one capital letter";
    else if (!/[0-9]/.test(password)) passwordError = "Password needs at least one number";
    else if (!/[^A-Za-z0-9]/.test(password)) passwordError = "Password needs at least one special character";

    if (passwordError) {
      fieldError($("#password"), passwordError);
      return;
    }

    // check the email or mobile number and password in php
    $("#signin_btn").prop("disabled", true);
    $.ajax({
      url: "signin.php",
      type: "POST",
      dataType: "json",
      data: { login_id: $.trim($("#login_id").val()), password: password },
      success: function(res) {
        if (res.success) {
          // signed in, new users fill in their business details first
          window.location.href = res.setup_done ? "../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html" : "../../ERP/GettingStarted/Welcome/welcome.html";
        } else if (res.verify) {
          // the password is right but the email is not verified yet
          sessionStorage.setItem("signup_email", res.email);
          sessionStorage.setItem("otp_notice", "Please verify your email. Click Resend OTP to get a new code");
          window.location.href = "../SignUp/Verify/verify.html";
        } else {
          fieldError($("#password"), res.message);
        }
      },
      error: function() {
        showMessage("Server not reachable, please try again");
      },
      complete: function() {
        $("#signin_btn").prop("disabled", false);
      }
    });
  });

  /* ==========================================================
     4. LINKS (change, forgot password, Google, LinkedIn)
     ========================================================== */

  // change goes back to the first step
  $("#change_link").click(function(e) {
    e.preventDefault();
    $("#password").val("").removeClass("error_box");
    $(".field_error").removeClass("show").text("");
    $("#step_two").hide();
    $("#step_one").show();
    $("#login_id").focus();
  });

  // forgot password, carry the email over if one was typed
  $(".forgot_link").click(function(e) {
    e.preventDefault();
    var loginId = $.trim($("#login_id").val());
    if (loginId.indexOf("@") > -1) sessionStorage.setItem("forgot_email", loginId);
    window.location.href = "ForgotPassword/forgot_password.html";
  });

  // sign in with google or linkedin
  $(".f_google").click(function() {
    window.location.href = "../Authentication/oauth.php?provider=google&from=signin";
  });
  $(".f_linkedin").click(function() {
    window.location.href = "../Authentication/oauth.php?provider=linkedin&from=signin";
  });

  // message from php when google or linkedin sign in did not work
  var socialMessage = socialError(new URLSearchParams(location.search).get("error"));
  if (socialMessage) {
    showMessage(socialMessage);
    history.replaceState(null, "", location.pathname);
  }

  function socialError(code) {
    var messages = {
      google_setup: "Google sign-in is not set up yet",
      linkedin_setup: "LinkedIn sign-in is not set up yet",
      cancelled: "Sign-in was cancelled",
      no_email: "That account did not share a verified email address",
      failed: "Could not sign you in, please try again"
    };
    return messages.hasOwnProperty(code) ? messages[code] : "";
  }

});
