// Setup > General > Currency
// Everything on this page is plain jQuery. The markup lives in currency.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables
//   2. Small helpers (server calls, toast, pop-ups, confirm window)
//   3. Page frame (side menu, top bar, panels)
//   4. Currency list
//   5. Add / edit currency form
//   6. Start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "../settings.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var SERVICES_PAGE = "../../Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
  var DEFAULT_BACK = "../../Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";

  // Zoho's currency names with their ISO codes ("Name=CODE|Name=CODE|...")
  var CURRENCY_LIST = "Afghan Afghani=AFN|Albanian Lek=ALL|Algerian Dinar=DZD|Angolan Kwanza=AOA|Argentine Peso=ARS|Armenian Dram=AMD|Aruban Florin=AWG|Australian Dollar=AUD|Azerbaijani New Manat=AZN|Bahamian Dollar=BSD|Bahraini Dinar=BHD|Bangladeshi Taka=BDT|Barbadian Dollar=BBD|Belarusian Ruble=BYR|Belarusian Ruble=BYN|Belize Dollar=BZD|Bermudan Dollar=BMD|Bhutanese Ngultrum=BTN|Bolivian Boliviano=BOB|Bosnia-Herzegovina Convertible Mark=BAM|Botswanan Pula=BWP|Brazilian Real=BRL|British Pound Sterling=GBP|Brunei Dollar=BND|Bulgarian Lev=BGN|Burundian Franc=BIF|Cambodian Riel=KHR|Canadian Dollar=CAD|Cape Verdean Escudo=CVE|Cayman Islands Dollar=KYD|CFA Franc BCEAO=XOF|CFA Franc BEAC=XAF|CFP Franc=XPF|Chilean Peso=CLP|Chinese Yuan=CNY|Colombian Peso=COP|Comorian Franc=KMF|Congolese Franc=CDF|Costa Rican Colón=CRC|Croatian Kuna=HRK|Cuban Convertible Peso=CUC|Cuban Peso=CUP|Czech Republic Koruna=CZK|Danish Krone=DKK|Djiboutian Franc=DJF|Dominican Peso=DOP|East Caribbean Dollar=XCD|Caribbean Guilder=XCG|Egyptian Pound=EGP|Eritrean Nakfa=ERN|Ethiopian Birr=ETB|Euro=EUR|Falkland Islands Pound=FKP|Fijian Dollar=FJD|Gambian Dalasi=GMD|Georgian Lari=GEL|Ghanaian Cedi=GHS|Gibraltar Pound=GIP|Guatemalan Quetzal=GTQ|Guinean Franc=GNF|Guyanaese Dollar=GYD|Haitian Gourde=HTG|Honduran Lempira=HNL|Hong Kong Dollar=HKD|Hungarian Forint=HUF|Icelandic Króna=ISK|Indonesian Rupiah=IDR|Iranian Rial=IRR|Iraqi Dinar=IQD|Israeli New Sheqel=ILS|Jamaican Dollar=JMD|Japanese Yen=JPY|Jordanian Dinar=JOD|Kazakhstani Tenge=KZT|Kenyan Shilling=KES|Kuwaiti Dinar=KWD|Kyrgystani Som=KGS|Laotian Kip=LAK|Latvian Lats=LVL|Lebanese Pound=LBP|Lesotho Loti=LSL|Liberian Dollar=LRD|Libyan Dinar=LYD|Lithuanian Litas=LTL|Macanese Pataca=MOP|Macedonian Denar=MKD|Malagasy Ariary=MGA|Malawian Kwacha=MWK|Malaysian Ringgit=MYR|Maldivian Rufiyaa=MVR|Mauritanian Ouguiya=MRO|Mauritanian Ouguiya=MRU|Mauritian Rupee=MUR|Mexican Peso=MXN|Moldovan Leu=MDL|Mongolian Tugrik=MNT|Moroccan Dirham=MAD|Mozambican Escudo=MZE|Mozambican Metical=MZN|Myanma Kyat=MMK|Namibian Dollar=NAD|Nepalese Rupee=NPR|Netherlands Antillean Guilder=ANG|New Taiwan Dollar=TWD|New Zealand Dollar=NZD|Nicaraguan Córdoba=NIO|Nigerian Naira=NGN|North Korean Won=KPW|Norwegian Krone=NOK|Omani Rial=OMR|Pakistani Rupee=PKR|Panamanian Balboa=PAB|Papua New Guinean Kina=PGK|Paraguayan Guarani=PYG|Peruvian Nuevo Sol=PEN|Philippine Peso=PHP|Polish Zloty=PLN|Qatari Rial=QAR|Romanian New Leu=RON|Russian Ruble=RUB|Rwandan Franc=RWF|Saint Helena Pound=SHP|Salvadoran Colón=SVC|Samoan Tala=WST|São Tomé and Príncipe Dobra=STN|Saudi Riyal=SAR|Serbian Dinar=RSD|Seychellois Rupee=SCR|Sierra Leonean Leone=SLE|Singapore Dollar=SGD|Solomon Islands Dollar=SBD|Somali Shilling=SOS|South African Rand=ZAR|South Korean Won=KRW|Sri Lankan Rupee=LKR|Sudanese Pound=SDG|Surinamese Dollar=SRD|Swazi Lilangeni=SZL|Swedish Krona=SEK|Swiss Franc=CHF|Syrian Pound=SYP|Tajikistani Somoni=TJS|Tanzanian Shilling=TZS|Thai Baht=THB|Tongan Paʻanga=TOP|Trinidad and Tobago Dollar=TTD|Tunisian Dinar=TND|Turkish Lira=TRY|Turkmenistani Manat=TMT|Ugandan Shilling=UGX|Ukrainian Hryvnia=UAH|Unidad de Fomento=CLF|United Arab Emirates Dirham=AED|Uruguayan Peso=UYU|US Dollar=USD|Uzbekistan Som=UZS|Venezuelan Bolivar Digital=VED|Vanuatu Vatu=VUV|Venezuelan Bolívar=VEF|Vietnamese Dong=VND|Yemeni Rial=YER|Zambian Kwacha=ZMK|Zambian Kwacha=ZMW|Zimbabwean Dollar=ZWL|Zimbabwe Gold=ZWG|Venezuelan Bolívar Soberano=VES|Mexican Unidad de Inversion=MXV";
  var ALL_CURRENCIES = $.map(CURRENCY_LIST.split("|"), function (text) {
    var p = text.split("=");
    return { name: p[0], code: p[1] };
  });

  var user = null;          // the signed-in person
  var rows = [];            // the currencies of this account
  var editing = null;       // the currency being edited (null when adding)
  var snapshot = "";        // form values when the drawer opened
  var saving = false;
  var openToast = null;
  var confirmAction = null;


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change.
  // The promise fails (and a red toast is shown) when the server says success:false,
  // except for field errors, which the form shows next to the field.
  function callApi(action, data, method) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(data || {}));
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json"
      });
    } else {
      request = $.ajax({ url: API, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        if (!res.field) showToast(res.message || "Something went wrong", true);
        return $.Deferred().reject(res);
      }
      return res;
    }, function () {
      showToast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  function showToast(message, isError) {
    $("#toast_text").text(message);
    $("#toast").toggleClass("error", !!isError).prop("hidden", false);
    $("#toast_icon").attr("class", "ok bi " + (isError ? "bi-exclamation-circle-fill" : "bi-check-circle-fill"));
    clearTimeout(openToast);
    openToast = setTimeout(function () { $("#toast").prop("hidden", true); }, 4000);
  }
  $("#toast_close").on("click", function () { $("#toast").prop("hidden", true); });

  function closePopups() { $(".pop").prop("hidden", true); }
  function openPopup($pop, $anchor, alignRight) {
    closePopups();
    $pop.prop("hidden", false);
    var box = $anchor[0].getBoundingClientRect();
    var left = alignRight ? box.right - $pop.outerWidth() : box.left;
    $pop.css({ left: Math.max(6, left), top: box.bottom + 4 });
  }
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
  });

  function askConfirm(title, text, okLabel, onOk) {
    $("#confirm_title").text(title);
    $("#confirm_text").text(text);
    $("#confirm_ok").text(okLabel);
    confirmAction = onOk;
    $("#confirm_modal").prop("hidden", false);
  }
  $("#confirm_cancel").on("click", function () { $("#confirm_modal").prop("hidden", true); });
  $("#confirm_ok").on("click", function () {
    $("#confirm_modal").prop("hidden", true);
    if (confirmAction) confirmAction();
  });

  // the symbol of a currency: INR -> ₹, USD -> $
  function currencySymbol(code) {
    try {
      var parts = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0);
      for (var i = 0; i < parts.length; i++) if (parts[i].type === "currency") return parts[i].value;
    } catch (e) { /* unknown code */ }
    return code;
  }
  // 83 -> "83.000000000"
  function rateText(value) { return Number(value).toFixed(9); }

  function showUserEverywhere() {
    if (!user) return;
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }


  /* ==========================================================
     3. PAGE FRAME: side menu, top bar, panels
     ========================================================== */

  // the back arrow returns to the page that opened Setup
  function backUrl() {
    var stored = sessionStorage.getItem("fsm_setup_back");
    if (!stored) return DEFAULT_BACK;
    try {
      var url = new URL(stored, location.href);
      if (url.origin === location.origin && url.pathname.indexOf("/ERP/") >= 0) return url.href;
    } catch (e) { /* nothing stored */ }
    return DEFAULT_BACK;
  }
  $("#set_back").attr("href", backUrl());

  $(".ss_nav").on("click", ".ss_group", function () { $(this).toggleClass("open"); });

  // typing in the menu search hides the items that do not match
  $("#menu_search").on("input", function () {
    var term = $.trim(this.value).toLowerCase();
    var any = false;
    $(".ss_group").each(function () {
      var $group = $(this);
      var hits = 0;
      $group.next(".ss_items").children().each(function () {
        var show = !term || $(this).text().toLowerCase().indexOf(term) >= 0 || $group.text().toLowerCase().indexOf(term) >= 0;
        $(this).toggle(show);
        if (show) hits++;
      });
      $group.toggle(hits > 0).toggleClass("open", hits > 0 || !term);
      if (hits) any = true;
    });
    $("#menu_none").prop("hidden", any);
  });

  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });
  $("#pop_quick .pop_item").on("click", function () {
    sessionStorage.setItem("fsm_create", $(this).data("create"));
    location.href = SERVICES_PAGE;
  });
  $("#btn_bell").on("click", function () { $("#notify_panel").prop("hidden", false); });
  $("#btn_user").on("click", function () { $("#profile_panel").prop("hidden", false); });
  $(".panel_wrap").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $(".panel_wrap .x").on("click", function () { $(this).closest(".panel_wrap").prop("hidden", true); });
  $(".p_chips").on("click", "button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  $("#btn_signout").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });

  // Escape closes the top-most thing that is open
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#cur_drawer:visible").length) { tryCloseDrawer(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. CURRENCY LIST
     ========================================================== */

  function loadRows() {
    return callApi("currencies", {}, "GET").then(function (res) { rows = res.currencies; });
  }

  function drawRows() {
    var $body = $("#cur_rows").empty();
    $.each(rows, function (i, c) {
      var isBase = Number(c.is_base) === 1;
      var $tr = $($.trim($("#row_template").html()));
      var $cells = $tr.children("td");
      $tr.find(".c_name").text(c.name + " - " + c.code);
      $tr.find(".base").prop("hidden", !isBase);
      $cells.eq(1).text(currencySymbol(c.code));
      $cells.eq(2).text(rateText(c.exchange_rate));
      $cells.eq(3).text(c.code);
      $tr.find(".del").toggle(!isBase);          // the base currency cannot be deleted
      $tr.data("id", c.currency_id);
      $body.append($tr);
    });
  }

  function findRow(id) {
    var found = null;
    $.each(rows, function (i, c) { if (Number(c.currency_id) === Number(id)) found = c; });
    return found;
  }

  $("#btn_add").on("click", function () { openForm(null); });
  $("#cur_rows").on("click", ".edit", function () { openForm(findRow($(this).closest("tr").data("id"))); });
  $("#cur_rows").on("click", ".del", function () {
    var c = findRow($(this).closest("tr").data("id"));
    askConfirm("Delete Currency", "Are you sure you want to delete " + c.name + " - " + c.code + "?", "Delete", function () {
      callApi("currency_delete", { id: c.currency_id }, "POST").then(function () {
        showToast("Currency deleted");
        return loadRows();
      }).then(drawRows);
    });
  });


  /* ==========================================================
     5. ADD / EDIT CURRENCY FORM
     ========================================================== */

  // c = the currency to edit, or null to add a new one
  function openForm(c) {
    editing = c;
    $("#drawer_title").text(c ? "Edit Currency" : "Add Currency");
    $("#drawer_save").text(c ? "Save" : "Create");
    clearErrors();

    // the currency drop-down is only for new currencies, and lists the ones not added yet
    $("#row_currency").prop("hidden", !!c);
    var have = $.map(rows, function (r) { return r.code; });
    var $select = $("#f_cur").empty().append("<option value=''>Select</option>");
    $.each(ALL_CURRENCIES, function (i, x) {
      if (have.indexOf(x.code) < 0) $select.append($("<option></option>").val(x.code).text(x.name));
    });

    $("#cur_more").prop("hidden", !c);
    $("#f_rate").val(c ? rateText(c.exchange_rate) : "").prop("readonly", !!c && Number(c.is_base) === 1);
    $("#f_thousand").val(c ? c.thousand_sep : "");
    $("#f_places").val(c ? c.decimal_places : "");
    $("#f_decimal").val(c ? c.decimal_sep : "");

    $("#cur_drawer").prop("hidden", false);
    (c ? $("#f_rate") : $("#f_cur")).trigger("focus");
    snapshot = readForm();
  }

  function readForm() {
    return JSON.stringify([$("#f_cur").val(), $("#f_rate").val(), $("#f_thousand").val(), $("#f_places").val(), $("#f_decimal").val()]);
  }

  // choosing a currency reveals the other fields
  $("#f_cur").on("change", function () {
    if (this.value) $("#cur_more").prop("hidden", false);
  });

  function clearErrors() {
    $("#cur_drawer .err").prop("hidden", true).text("");
    $("#cur_drawer .inp").removeClass("bad");
  }
  function showError(field, inputId, message) {
    $("#e_" + field).text(message).prop("hidden", false);
    $("#" + inputId).addClass("bad");
  }
  // an error disappears as soon as the person starts fixing it
  $("#cur_drawer").on("input change", ".inp", function () {
    $(this).removeClass("bad").closest(".field").find(".err").prop("hidden", true);
  });

  function closeDrawer() { $("#cur_drawer").prop("hidden", true); }
  function tryCloseDrawer() {
    if (saving) return;
    if (readForm() === snapshot) { closeDrawer(); return; }
    askConfirm("Discard changes?", "The changes you made have not been saved.", "Discard", closeDrawer);
  }
  $("#drawer_close, #drawer_cancel").on("click", tryCloseDrawer);
  $("#cur_drawer").on("mousedown", function (e) { if (e.target === this) tryCloseDrawer(); });

  $("#drawer_save").on("click", function () {
    clearErrors();
    var code = editing ? editing.code : $("#f_cur").val();
    var rate = $.trim($("#f_rate").val());
    var thousand = $("#f_thousand").val();
    var places = $.trim($("#f_places").val());
    var decimal = $("#f_decimal").val();

    var bad = false;
    if (!editing && !code) { showError("code", "f_cur", "Currency is mandatory"); bad = true; }
    if (editing || code) {          // the other fields only show after a currency is chosen
      if (!rate) { showError("rate", "f_rate", "Exchange Rate is mandatory"); bad = true; }
      if (!thousand) { showError("thousand", "f_thousand", "Thousand Seperator is mandatory"); bad = true; }
      if (!places) { showError("places", "f_places", "Decimal Spaces is mandatory"); bad = true; }
      if (!decimal) { showError("decimal", "f_decimal", "Decimal Seperator is mandatory"); bad = true; }
    }
    if (bad) return;

    var name = editing ? editing.name : $.grep(ALL_CURRENCIES, function (x) { return x.code === code; })[0].name;
    var data = { id: editing ? editing.currency_id : 0, code: code, name: name, rate: rate, thousand: thousand, places: places, decimal: decimal };

    saving = true;
    $("#drawer_save").prop("disabled", true);
    callApi("currency_save", data, "POST").then(function () {
      closeDrawer();
      showToast(editing ? "Currency updated" : "Currency added");
      return loadRows();
    }).then(drawRows, function (res) {
      // the server names the field that is wrong
      if (res && res.field) {
        var inputs = { code: "f_cur", rate: "f_rate", thousand: "f_thousand", places: "f_places", decimal: "f_decimal" };
        if (inputs[res.field]) showError(res.field, inputs[res.field], res.message);
      }
    }).always(function () {
      saving = false;
      $("#drawer_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     6. START-UP
     ========================================================== */

  // the loader stays at least 2.4 seconds so the van animation can finish
  var loaderStart = Date.now();
  function hideLoader() {
    var wait = Math.max(0, 2400 - (Date.now() - loaderStart));
    setTimeout(function () {
      $("#loader").addClass("fsm_ld_out");
      setTimeout(function () { $("#loader").remove(); }, 200);
    }, wait);
  }

  // who is signed in -> load the currencies -> draw the table
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadRows();
  }).then(function () {
    drawRows();
    hideLoader();
  }, hideLoader);

});
