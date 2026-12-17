$(document).ready(function() {

  var AUTH = "../authentication/";
  var SIGNIN_PAGE = "../SignIn/signin.html";
  // the page that opens after everything is filled in
  var APP_PAGE = "../../ERP/Catalogue%20%26%20Pricing/Services%20%26%20Parts/services_parts.html";

  var industries = {
    "Residential": ["Roofing", "Garage Door", "Chimney Sweep", "General Contracting", "Swimming pool", "Pest control", "Escalator and Lift", "Garbage and waste collection", "Solar installation and maintenance", "Home services", "Landscaping and Lawn", "Handyman", "Window cleaning", "Pressure washing", "Carpet cleaning", "Plumbing", "HVAC", "Electrical Contracting", "Handyman Services", "Mechanical Contracting", "Security System Installation", "Asset Maintenance", "Painting", "Property Rental"],
    "Commercial": ["HVAC and Refrigeration", "Commercial cleaning & janitorial", "Facility Maintenance", "Commercial Electrical Works", "Plumbing & Piping Services", "Elevator and Escalator", "Fire Protection and Sprinkler", "Security and CCTV", "Pest Management", "Grounds & Landscaping", "Roofing & Waterproofing", "IT & Network Infrastructure", "Mechanical Contracting", "Building Automation & Control", "Solar Installation & Maintenance", "Commercial Glass & Door Services", "Signage Installation & Maintenance", "Parking Lot and Pavement Maintenance", "Lighting Installation & Maintenance", "Commercial Painting Services", "Asset & Equipment Maintenance", "Water Treatment Services", "Waste Management & Disposal"]
  };

  var languages = ["العربية - المملكة العربية السعودية (Arabic - Saudi Arabia)", "български (Bulgarian)", "中文 - 中国 (Chinese - China)", "中文 - 台灣 (Chinese - Taiwan)", "hrvatski (Croatian)", "čeština - Česko (Czech - Czechia)", "dansk - Danmark (Danish - Denmark)", "Nederlands (Dutch)", "English - United Kingdom", "English - United States", "français (French)", "français - Canada (French - Canada)", "Deutsch (German)", "Ελληνικά - Ελλάδα (Greek - Greece)", "עברית (Hebrew)", "हिन्दी - भारत (Hindi - India)", "magyar (Hungarian)", "Indonesia - Indonesia (Indonesian - Indonesia)", "italiano (Italian)", "한국어 - 대한민국 (Korean - South Korea)", "polski (Polish)", "português (Portuguese)", "português - Brasil (Portuguese - Brazil)", "español (Spanish)", "svenska - Sverige (Swedish - Sweden)", "தமிழ் - இந்தியா (Tamil - India)", "ไทย (Thai)", "Türkçe (Turkish)", "Tiếng Việt - Việt Nam (Vietnamese - Vietnam)"];

  var countries = {
    "India": { currency: "INR - Indian Rupee", states: ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] },
    "United States": { currency: "USD - US Dollar", states: ["California", "Florida", "Illinois", "New York", "Texas", "Washington", "Other"] },
    "United Kingdom": { currency: "GBP - Pound Sterling", states: ["England", "Northern Ireland", "Scotland", "Wales"] },
    "United Arab Emirates": { currency: "AED - UAE Dirham", states: ["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"] },
    "Australia": { currency: "AUD - Australian Dollar", states: ["New South Wales", "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia", "Other"] },
    "Canada": { currency: "CAD - Canadian Dollar", states: ["Alberta", "British Columbia", "Ontario", "Quebec", "Other"] }
  };

  // turns a <select> into a dropdown with a search box, like the one in zoho
  function makeDropdown(select) {
    var $select = $(select);
    var $dd = $('<div class="dd">');
    var $btn = $('<button type="button" class="input dd_btn" aria-haspopup="listbox">');
    var $box = $('<div class="dd_box"><input type="text" class="dd_search" aria-label="Search"><div class="dd_list" role="listbox"></div></div>');
    var $search = $box.find(".dd_search");
    var $list = $box.find(".dd_list");

    $select.before($dd);
    $dd.append($select, $btn, $box);
    $btn.attr("aria-label", $('label[for="' + select.id + '"]').text() || $select.attr("aria-label"));

    function refresh() {
      $btn.text($select.find("option:selected").text()).prop("disabled", select.disabled);
      $dd.prop("hidden", select.hidden);
    }

    function close() { $box.removeClass("open"); }

    function draw() {
      var term = $.trim($search.val()).toLowerCase();
      $list.empty();
      $select.find("option").each(function() {
        if (this.value === "" || $(this).text().toLowerCase().indexOf(term) < 0) return;
        $('<div class="dd_item" role="option">').text($(this).text()).attr("data-value", this.value)
          .toggleClass("selected", this.value === $select.val()).appendTo($list);
      });
      if (!$list.children().length) $list.append('<div class="dd_empty">No Results found</div>');
    }

    function choose(value) {
      $select.val(value).trigger("change");
      close();
      $btn.focus();
    }

    $btn.click(function() {
      if ($box.hasClass("open")) { close(); return; }
      $(".dd_box").removeClass("open");
      var r = this.getBoundingClientRect();
      $search.val("");
      draw();
      // keep the list inside the window on narrow screens
      var width = Math.min(Math.max(r.width, 353), window.innerWidth - 16);
      $box.addClass("open").css({ width: width, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
      var h = $box.outerHeight();
      var below = r.bottom + 6;
      $box.css("top", below + h > window.innerHeight && r.top - h - 6 > 0 ? r.top - h - 6 : below);
      $search.focus();
    });

    $search.on("input", draw).on("keydown", function(e) {
      var $items = $list.children(".dd_item");
      var i = $items.index($items.filter(".active"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        i = Math.max(0, Math.min($items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
        var item = $items.removeClass("active").eq(i).addClass("active")[0];
        if (item) item.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        var $pick = i >= 0 ? $items.eq(i) : $items.first();
        if ($pick.length) choose($pick.attr("data-value"));
      } else if (e.key === "Escape" || e.key === "Tab") {
        close();
      }
    });

    $list.on("click", ".dd_item", function() { choose($(this).attr("data-value")); });
    $(document).on("mousedown", function(e) { if (!$dd[0].contains(e.target)) close(); });
    $(window).on("resize", close);

    $select.on("change refresh", refresh);
    refresh();
  }

  function option(value, text) {
    return $("<option>").val(value).text(text);
  }

  function fillCountry() {
    var info = countries[$("#country").val()];
    $("#state").empty().append(option("", "Select a State"));
    $.each(info.states, function(i, s) { $("#state").append(option(s, s)); });
    $("#currency").empty().append(option(info.currency, info.currency));
    $("#state, #currency").trigger("refresh");
  }

  if ($("#business_form").length) {
    $.each(countries, function(name) { $("#country").append(option(name, name)); });
    fillCountry();
    $("#country").change(fillCountry);

    // the second dropdown shows after residential or commercial is chosen
    $("input[name=industry]").change(function() {
      $("#industry_type").empty().append(option("", "Select"));
      $.each(industries[this.value], function(i, t) { $("#industry_type").append(option(t, t)); });
      $("#industry_type").prop("hidden", false).trigger("refresh");
    });

    // an error goes away once its field is filled in
    $("#business_name").on("input", function() { if ($.trim(this.value)) $("#business_name_error").text(""); });
    $("input[name=industry]").on("change", function() { $("#industry_error").text(""); });
    $("#industry_type").on("change", function() { if (this.value) $("#industry_type_error").text(""); });
    $("#state").on("change", function() { if (this.value) $("#state_error").text(""); });
  }

  if ($("#preferences_form").length) {
    var zones = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : [];
    if (zones.indexOf("Asia/Kolkata") < 0) zones.unshift("Asia/Kolkata");
    $.each(zones, function(i, z) {
      var name = z === "Asia/Kolkata" ? "(+05:30) India Standard Time ( Asia/Kolkata )" : z;
      $("#timezone").append(option(z, name));
    });
    $("#timezone").val("Asia/Kolkata");
    $.each(languages, function(i, l) { $("#language").append(option(l, l)); });
    $("#language").val("English - United States");
  }

  $("select.input").each(function() { makeDropdown(this); });

  // only a signed in user can see these pages
  $.getJSON(AUTH + "session.php")
    .done(function(res) {
      if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }
      $("#user_name").text(res.name);
      $("#avatar").text(res.name.charAt(0).toUpperCase()).attr("title", res.name + " (click to sign out)");
      $("body").css("visibility", "visible");
    })
    .fail(function() { location.replace(SIGNIN_PAGE); });

  $("#avatar").click(function() {
    $.post(AUTH + "signout.php").always(function() { location.replace(SIGNIN_PAGE); });
  });

  $("#business_form").submit(function(e) {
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

    var valid = true;
    if (data.business_name === "") { $("#business_name_error").text("Enter the name of your Business"); valid = false; }
    if (data.industry === "") { $("#industry_error").text("Please choose an industry"); valid = false; }
    else if (data.industry_type === "") { $("#industry_type_error").text("Please select your industry type"); valid = false; }
    if (data.state === "") { $("#state_error").text("Please select a state"); valid = false; }
    if (!valid) return;

    $(".green_btn").prop("disabled", true);
    $.ajax({ url: "business.php", type: "POST", dataType: "json", data: data })
      .done(function(res) {
        if (res.success) {
          location.href = "timezone.html";
        } else {
          $("#form_error").text(res.message);
        }
      })
      .fail(function() { $("#form_error").text("Server not reachable, please try again"); })
      .always(function() { $(".green_btn").prop("disabled", false); });
  });

  $("#preferences_form").submit(function(e) {
    e.preventDefault();
    $(".error").text("");

    $(".green_btn").prop("disabled", true);
    $.ajax({ url: "timezone.php", type: "POST", dataType: "json", data: { timezone: $("#timezone").val(), language: $("#language").val() } })
      .done(function(res) {
        if (res.success) {
          location.href = APP_PAGE;
        } else {
          $("#form_error").text(res.message);
        }
      })
      .fail(function() { $("#form_error").text("Server not reachable, please try again"); })
      .always(function() { $(".green_btn").prop("disabled", false); });
  });

});
