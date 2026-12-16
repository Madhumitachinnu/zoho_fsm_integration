$(document).ready(function() {

  var API = "../../authentication/";

  function showError(id, message) {
    $("#" + id).closest(".field").addClass("has_error").find(".field_error").text(message);
  }

  $(".textbox").on("input", function() {
    $(this).closest(".field").removeClass("has_error").find(".field_error").text("");
  });

  $(".eye_icon").click(function() {
    var box = $(this).siblings("input");
    var hidden = box.attr("type") === "password";
    box.attr("type", hidden ? "text" : "password");
    $(this).toggleClass("bi-eye", hidden).toggleClass("bi-eye-slash", !hidden);
  });

  $(".footer_text a").click(function(e) {
    e.preventDefault();
  });

  // page 1, ask for the reset link
  if ($("#forgot_form").length) {
    $("#email").val(sessionStorage.getItem("forgot_email") || "");
    sessionStorage.removeItem("forgot_email");

    $("#forgot_form").submit(function(e) {
      e.preventDefault();
      var email = $.trim($("#email").val());

      if (email === "") { showError("email", "Please enter your email address"); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError("email", "Please enter a valid email address"); return; }

      var btn = $(this).find(".blue_btn").prop("disabled", true);
      $.ajax({ url: API + "forgot_password.php", type: "POST", dataType: "json", data: { email: email } })
        .done(function(res) {
          if (res.success) {
            $("#sent_email").text(email);
            $("#forgot_step").prop("hidden", true);
            $("#sent_step").prop("hidden", false);
          } else {
            showError("email", res.message);
          }
        })
        .fail(function() { showError("email", "Server not reachable, please try again"); })
        .always(function() { btn.prop("disabled", false); });
    });
  }

  // page 2, the link from the email opens this
  if ($("#reset_form").length) {
    function show(step) {
      $("#reset_step, #done_step, #invalid_step").prop("hidden", true);
      $(step).prop("hidden", false);
    }

    function getToken() {
      var match = /^#token=([a-f0-9]{64})$/.exec(location.hash);
      return match ? match[1] : "";
    }

    var token = getToken();
    if (!token) show("#invalid_step");

    $(window).on("hashchange", function() { location.reload(); });

    $("#reset_form").submit(function(e) {
      e.preventDefault();
      var password = $("#password").val();
      var confirm = $("#confirm").val();
      var error = "";

      if (password === "") error = "Please enter a new password";
      else if (password.length < 8 || password.length > 20) error = "Password should be 8 to 20 characters";
      else if (!/[A-Z]/.test(password)) error = "Password needs at least one capital letter";
      else if (!/[0-9]/.test(password)) error = "Password needs at least one number";
      else if (!/[^A-Za-z0-9]/.test(password)) error = "Password needs at least one special character";

      if (error) { showError("password", error); return; }
      if (confirm !== password) { showError("confirm", "Passwords do not match"); return; }

      var btn = $(this).find(".blue_btn").prop("disabled", true);
      $.ajax({ url: API + "reset_password.php", type: "POST", dataType: "json", data: { token: token, password: password } })
        .done(function(res) {
          if (res.success) show("#done_step");
          else if (res.invalid) show("#invalid_step");
          else showError("password", res.message);
        })
        .fail(function() { showError("password", "Server not reachable, please try again"); })
        .always(function() { btn.prop("disabled", false); });
    });
  }

});
