$(document).ready(function() {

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
      showError("name", "Please enter your full name");
      valid = false;
    }

    // email
    if (email === "") {
      showError("email", "Please enter your email");
      valid = false;
    } else if (!emailPattern.test(email)) {
      showError("email", "Please enter a valid email");
      valid = false;
    }

    // password, 8 to 20 characters with a capital letter, a number and a special character
    if (password === "") {
      showError("password", "Please create a password");
      valid = false;
    } else if (password.length < 8 || password.length > 20) {
      showError("password", "Password should be 8 to 20 characters");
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
      showError("phone", "Please enter your phone number");
      valid = false;
    } else if (phone.length !== 10) {
      showError("phone", "Phone number should be 10 digits");
      valid = false;
    }

    // terms
    if (!$("#terms").is(":checked")) {
      showError("terms", "Please accept the terms to continue");
      valid = false;
    }

    if (!valid) return;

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
          return;
        }

        if (res.success) {
          // the verification page shows this email
          sessionStorage.setItem("signup_email", email);
          sessionStorage.setItem("otp_notice", res.otp_sent ? "" : res.message);
          window.location.href = "verify/verify.html";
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

  // google and linkedin buttons show only when their keys are set up
  $.getJSON("../../DB/authentication/oauth.php", { status: 1 }).done(function(ready) {
    $(".social_btn.google").toggle(!!ready.google);
    $(".social_btn.linkedin").toggle(!!ready.linkedin);
    $(".social_row").prop("hidden", !(ready.google || ready.linkedin));
  });

  // sign up with google or linkedin
  $(".social_btn.google").click(function() {
    window.location.href = "../../DB/authentication/oauth.php?provider=google&from=signup";
  });
  $(".social_btn.linkedin").click(function() {
    window.location.href = "../../DB/authentication/oauth.php?provider=linkedin&from=signup";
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
