$(document).ready(function() {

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

  // remove red border when user types again
  $(".textbox").on("input", function() {
    $(this).removeClass("error_box");
  });

  // next button and sign in button both submit the form
  $("#signin_form").submit(function(e) {
    e.preventDefault();

    // step 1, check the email or mobile number
    if ($("#step_two").is(":hidden")) {
      var loginId = $.trim($("#login_id").val());
      var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      var mobilePattern = /^[0-9]{10}$/;

      if (loginId === "") {
        $("#login_id").addClass("error_box");
        showMessage("Enter your email address or mobile number");
        return;
      }

      if (!emailPattern.test(loginId) && !mobilePattern.test(loginId)) {
        $("#login_id").addClass("error_box");
        showMessage("Enter a valid email address or mobile number");
        return;
      }

      // go to the password step
      $("#user_text").text(loginId);
      $("#step_one").hide();
      $("#step_two").show();
      $("#password").focus();
      return;
    }

    // step 2, check the password
    var password = $("#password").val();

    if (password === "") {
      $("#password").addClass("error_box");
      showMessage("Enter your password");
      return;
    }

    // check the email or mobile number and password in php
    $("#signin_btn").prop("disabled", true);
    $.ajax({
      url: "../authentication/signin.php",
      type: "POST",
      dataType: "json",
      data: { login_id: $.trim($("#login_id").val()), password: password },
      success: function(res) {
        if (res.success) {
          // signed in, go to the equipment page
          window.location.href = "../../ERP/Workforce/Equipment/equipment.html";
        } else {
          $("#password").addClass("error_box");
          showMessage(res.message);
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

  // change goes back to the first step
  $("#change_link").click(function(e) {
    e.preventDefault();
    $("#password").val("");
    $("#step_two").hide();
    $("#step_one").show();
    $("#login_id").focus();
  });

  // links, pages not made yet
  $(".forgot_link, .smart_btn, .fed_btn, .learn_btn, .footer_text a").click(function(e) {
    e.preventDefault();
  });

});
