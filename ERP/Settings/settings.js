// Shared layout of the Setup pages: top bar, Setup Home panel, drawer and form helpers.
window.SETUP = (function ($, F, D) {
  "use strict";

  var HOME = "../Setup/setup.html";
  var DEFAULT_BACK = "../../Catalogue%20%26%20Pricing/Services%20%26%20Parts/services_parts.html";
  var MENU = [
    ["General", [
      ["Organization Details", "../Organization/organization.html"],
      ["Currency", "../Currency/currency.html"],
      ["Service Locations", "../ServiceLocations/service_locations.html"]
    ]]
  ];

  function esc(s) { return F.esc(s); }

  // the page that opened Setup, the back arrow goes there
  function backUrl() {
    var u = sessionStorage.getItem("fsm_setup_back");
    try {
      var url = new URL(u, location.href);
      if (url.origin === location.origin && url.pathname.indexOf("/ERP/") >= 0 && url.pathname.indexOf("/ERP/Settings/") < 0) return url.href;
    } catch (e) { /* no stored page */ }
    return DEFAULT_BACK;
  }

  function topbar() {
    var user = F.user();
    return '<header class="set_top">' +
      (document.body.classList.contains("set_index") ? '<a class="round_back" id="set_back" href="' + esc(backUrl()) + '" aria-label="Back"><i class="bi bi-arrow-left"></i></a>' : "") +
      '<div class="top_right"><span class="top_plan">Premium Trial</span><span class="top_div"></span>' +
      '<button type="button" class="top_btn" id="btn_quick" aria-label="Quick create"><i class="i_plus"></i></button>' +
      '<a class="top_btn on" href="' + HOME + '" aria-label="Setup"><i class="i_gear"></i></a>' +
      '<button type="button" class="top_btn" id="btn_bell" aria-label="Notifications"><i class="i_bell"></i></button>' +
      '<span id="btn_user">' + F.avatar() + "</span></div></header>";
  }

  function side(active) {
    var html = '<aside class="set_side"><div class="ss_head"><a class="round_back" href="' + esc(backUrl()) + '" aria-label="Back"><i class="bi bi-arrow-left"></i></a><a class="title" href="' + HOME + '">Setup Home</a></div>' +
      '<div class="ss_search"><i class="bi bi-search"></i><input type="text" placeholder="Search" aria-label="Search settings"></div><nav class="ss_nav">';
    MENU.forEach(function (g) {
      html += '<div class="ss_group open" data-group="' + esc(g[0]) + '"><i class="bi bi-caret-down-fill"></i><span>' + esc(g[0]) + '</span></div><div class="ss_items">';
      g[1].forEach(function (it) {
        html += '<a class="ss_item' + (it[0] === active ? " active" : "") + '" href="' + it[1] + '">' + esc(it[0]) + "</a>";
      });
      html += "</div>";
    });
    return html + '<div class="ss_none" hidden>No results found</div></nav></aside>';
  }

  function bindChrome() {
    $(".ss_nav").on("click", ".ss_group", function () { $(this).toggleClass("open"); });
    $(".ss_search input").on("input", function () {
      var term = this.value.trim().toLowerCase(), any = false;
      $(".ss_group").each(function () {
        var $g = $(this), $items = $g.next(".ss_items"), hit = 0;
        $items.children().each(function () {
          var show = !term || $(this).text().toLowerCase().indexOf(term) >= 0 || $g.text().toLowerCase().indexOf(term) >= 0;
          $(this).toggle(show);
          if (show) hit++;
        });
        $g.toggle(hit > 0).toggleClass("open", hit > 0 || !term);
        if (hit) any = true;
      });
      $(".ss_none").prop("hidden", any);
    });
    $("#btn_bell").on("click", F.notifications);
    $("#btn_user").on("click", F.profile);
    $("#btn_quick").on("click", function () {
      var $b = $(this);
      var go = function (type) {
        sessionStorage.setItem("fsm_create", type);
        location.href = "../../Catalogue%20%26%20Pricing/Services%20%26%20Parts/services_parts.html";
      };
      F.menu($b, [
        { label: "Service", fn: function () { go("Service"); } },
        { label: "Part", fn: function () { go("Goods"); } }
      ], { align: "right", title: "SERVICE AND PART" });
    });
  }

  // active: name of the Setup Home item, or null for the Setup index page
  function init(active, ready) {
    F.api("me", {}, { get: true }).then(function (res) {
      F.useUser(res.user);
      var html = topbar();
      if (active) html = side(active) + html;
      $("body").prepend(html);
      bindChrome();
      // the page shows once its own data is loaded
      $.when(ready(res.user)).always(function () { $("body").removeClass("hide_until_ready"); });
    }, function () { $("body").removeClass("hide_until_ready"); });
  }

  /* ---------- form helpers ---------- */
  // half width drawer like Zoho's Setup drawers; returns F.drawer handle
  function drawer(title, saveLabel) {
    var d = F.drawer(title);
    d.$el.addClass("set_drawer");
    if (saveLabel) d.$save.text(saveLabel);
    d.$el.on("mousedown", function (e) { if (e.target === this) d.close(); });
    return d;
  }
  function row(label, inner, cls) {
    return '<div class="drow' + (cls ? " " + cls : "") + '"><label>' + esc(label) + '</label><div class="field">' + inner + "</div></div>";
  }
  function clearErrors($scope) {
    $scope.find(".err").remove();
    $scope.find(".bad").removeClass("bad");
  }
  function showError($field, msg) {
    var $f = $field.closest(".field");
    $f.find(".err").remove();
    $field.addClass("bad");
    $('<div class="err"></div>').text(msg).appendTo($f);
  }
  // a select widget whose value is shown with a label but stored as a key
  function keyedSelect($host, opts) {
    var labels = opts.items.map(function (i) { return i.label; });
    var byLabel = {};
    opts.items.forEach(function (i) { byLabel[i.label] = i.value; });
    var cur = opts.items.filter(function (i) { return i.value === opts.value; })[0];
    var s = F.select($host, $.extend({}, opts, { options: labels, value: cur ? cur.label : null }));
    return {
      $el: s.$el,
      get: function () { var l = s.get(); return l ? byLabel[l] : ""; },
      set: function (v) { var c = opts.items.filter(function (i) { return i.value === v; })[0]; s.set(c ? c.label : null); }
    };
  }
  // drawers and forms warn before leaving with unsaved changes
  function snapshot($scope) {
    return JSON.stringify($scope.find("input, textarea").map(function () {
      return this.type === "checkbox" || this.type === "radio" ? this.checked : this.value;
    }).get()) + $scope.find(".sel .val").text();
  }

  function timeSlots() {
    var out = [];
    for (var m = 0; m < 24 * 60; m += 30) {
      var h = Math.floor(m / 60), mm = m % 60;
      out.push(("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + mm).slice(-2) + (h < 12 ? " AM" : " PM"));
    }
    return out;
  }
  function tzLabel(id) {
    var t = D.TIMEZONES.filter(function (z) { return z.id === id; })[0];
    return t ? t.label : id || "";
  }

  return {
    init: init, drawer: drawer, row: row, clearErrors: clearErrors, showError: showError, keyedSelect: keyedSelect,
    snapshot: snapshot, timeSlots: timeSlots, tzLabel: tzLabel, esc: esc, HOME: HOME
  };
})(jQuery, FSM, SETTINGS_DATA);
