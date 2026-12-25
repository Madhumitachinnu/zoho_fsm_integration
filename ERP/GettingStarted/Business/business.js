// Business page: the second step of getting started.
// The markup lives in business.html, this file fills the lists and saves the answer.
//
// Sections:
//   1. Settings and variables (industry, country and state lists)
//   2. Signed-in check and sign out
//   3. Industry, country and state lists
//   4. Saving

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var SESSION_URL = "../../../Web/Session/session.php";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var NEXT_PAGE = "../Timezone/timezone.html";

  var INDUSTRIES = {
    "Residential": ["Roofing", "Garage Door", "Chimney Sweep", "General Contracting", "Swimming pool", "Pest control", "Escalator and Lift", "Garbage and waste collection", "Solar installation and maintenance", "Home services", "Landscaping and Lawn", "Handyman", "Window cleaning", "Pressure washing", "Carpet cleaning", "Plumbing", "HVAC", "Electrical Contracting", "Handyman Services", "Mechanical Contracting", "Security System Installation", "Asset Maintenance", "Painting", "Property Rental"],
    "Commercial": ["HVAC and Refrigeration", "Commercial cleaning & janitorial", "Facility Maintenance", "Commercial Electrical Works", "Plumbing & Piping Services", "Elevator and Escalator", "Fire Protection and Sprinkler", "Security and CCTV", "Pest Management", "Grounds & Landscaping", "Roofing & Waterproofing", "IT & Network Infrastructure", "Mechanical Contracting", "Building Automation & Control", "Solar Installation & Maintenance", "Commercial Glass & Door Services", "Signage Installation & Maintenance", "Parking Lot and Pavement Maintenance", "Lighting Installation & Maintenance", "Commercial Painting Services", "Asset & Equipment Maintenance", "Water Treatment Services", "Waste Management & Disposal"]
  };

  // every country has its own currency and list of states
  var COUNTRIES = {
    "India": { currency: "INR - Indian Rupee", states: ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] },
    "United States": { currency: "USD - US Dollar", states: ["California", "Florida", "Illinois", "New York", "Texas", "Washington", "Other"] },
    "United Kingdom": { currency: "GBP - Pound Sterling", states: ["England", "Northern Ireland", "Scotland", "Wales"] },
    "United Arab Emirates": { currency: "AED - UAE Dirham", states: ["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"] },
    "Australia": { currency: "AUD - Australian Dollar", states: ["New South Wales", "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia", "Other"] },
    "Canada": { currency: "CAD - Canadian Dollar", states: ["Alberta", "British Columbia", "Ontario", "Quebec", "Other"] }
  };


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
     3. INDUSTRY, COUNTRY AND STATE LISTS
     ========================================================== */

  function addOption($select, value, text) {
    $select.append($("<option></option>").val(value).text(text));
  }

  // the state list and the currency depend on the chosen country
  function fillCountry() {
    var info = COUNTRIES[$("#country").val()];
    $("#state").empty();
    addOption($("#state"), "", "Select a State");
    $.each(info.states, function (i, state) { addOption($("#state"), state, state); });
    $("#currency").empty();
    addOption($("#currency"), info.currency, info.currency);
  }

  $.each(COUNTRIES, function (name) { addOption($("#country"), name, name); });
  fillCountry();
  $("#country").on("change", fillCountry);

  // the industry type list shows after Residential or Commercial is chosen
  $("input[name=industry]").on("change", function () {
    $("#industry_type").empty();
    addOption($("#industry_type"), "", "Select");
    $.each(INDUSTRIES[this.value], function (i, type) { addOption($("#industry_type"), type, type); });
    $("#industry_type").prop("hidden", false);
    $("#industry_error").text("");
  });

  // an error goes away once its field is filled in
  $("#business_name").on("input", function () { if ($.trim(this.value)) $("#business_name_error").text(""); });
  $("#industry_type").on("change", function () { if (this.value) $("#industry_type_error").text(""); });
  $("#state").on("change", function () { if (this.value) $("#state_error").text(""); });


  /* ==========================================================
     4. SAVING
     ========================================================== */

  $("#business_form").on("submit", function (e) {
    e.preventDefault();
    $(".error").text("");

    var data = {
      business_name: $.trim($("#business_name").val()),
      industry: $("input[name=industry]:checked").val() || "",
      industry_type: $("#industry_type").val() || "",
      country: $("#country").val(),
      state: $("#state").val(),
      currency: $("#currency").val()
    };

    // check every field, then show all the errors together
    var valid = true;
    if (data.business_name === "") { $("#business_name_error").text("Enter the name of your Business"); valid = false; }
    if (data.industry === "") { $("#industry_error").text("Please choose an industry"); valid = false; }
    else if (data.industry_type === "") { $("#industry_type_error").text("Please select your industry type"); valid = false; }
    if (data.state === "") { $("#state_error").text("Please select a state"); valid = false; }
    if (!valid) return;

    $(".green_btn").prop("disabled", true);
    $.ajax({ url: "business.php", type: "POST", dataType: "json", data: data }).done(function (res) {
      if (res.success) location.href = NEXT_PAGE;
      else $("#form_error").text(res.message);
    }).fail(function () {
      $("#form_error").text("Server not reachable, please try again");
    }).always(function () {
      $(".green_btn").prop("disabled", false);
    });
  });

});
