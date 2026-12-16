// Shared shell of the Catalog & Pricing module: sidebar, navbar, widgets and the list view engine.
window.FSM = (function ($) {
  "use strict";

  var API = "../api.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/authentication/signout.php";
  var user = null;

  var MENU = [
    ["Home", [-20, -30], [["Inbox", -536, -183], ["Dashboard", -485, -183], ["Reminders", -345, -248], ["Getting Started", -43, -183]]],
    ["Customers", [-99, -30], [["Contacts", -17, -183], ["Companies", -43, -183], ["Assets", -69, -183]]],
    ["Work Order Management", [-174, -30], [["Requests", -121, -183], ["Estimates", -147, -183], ["Work Orders", -173, -183], ["Service Appointments", -199, -183], ["Service Reports", -225, -183], ["Scheduled Maintenances", -251, -183]]],
    ["Work Plan", [-501, -279], [["Dispatch Console", -383, -281]]],
    ["Billing", [-326, -30], [["Retainer Invoice", -397, -248], ["Invoices", -277, -183], ["Payments", -303, -183]]],
    ["Catalog & Pricing", [-128, -281], [["Services And Parts", -43, -183, "../Services%20%26%20Parts/services_parts.html"], ["Price Books", -425, -248, "../Price%20Books/price_books.html"]]],
    ["Workforce", [-250, -30], [["Users", -329, -183], ["Crew", -355, -183], ["Equipment", -381, -183, "../../Workforce/Equipment/equipment.html"], ["Attendance", -407, -183], ["Time Off", -433, -183], ["Trips", -459, -183]]],
    ["Team Hub", [-318, -280], [["Tasks", -296, -248]]],
    ["Reports", [-403, -30], []]
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) {
    var cur = (user && user.currency) || "INR";
    var sym = /INR|Rupee|₹/i.test(cur) ? "₹" : /USD|\$/i.test(cur) ? "$" : /EUR|€/i.test(cur) ? "€" : /GBP|£/i.test(cur) ? "£" : cur;
    return sym + " " + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function symbol() { return money(0).split(" ")[0]; }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function parseDate(s) {
    var p = String(s).split(/[- :]/);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0, p[5] || 0);
  }
  function fmtDay(s) { var d = parseDate(s); return MONTHS[d.getMonth()] + " " + ("0" + d.getDate()).slice(-2) + ", " + d.getFullYear(); }
  function fmtTime(s) {
    var d = parseDate(s), h = d.getHours();
    return ("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + (h < 12 ? " AM" : " PM");
  }
  function fmtDate(s) { return fmtDay(s) + " " + fmtTime(s); }
  function duration(min) {
    min = Number(min) || 0;
    if (!min) return "< 1 min";
    var h = Math.floor(min / 60), m = min % 60, out = [];
    if (h) out.push(h + (h > 1 ? " hrs" : " hr"));
    if (m) out.push(m + (m > 1 ? " mins" : " min"));
    return out.join(" ");
  }
  function avatar(cls) {
    return '<span class="avatar ' + (cls || "") + '">' + esc((user.full_name || "?").trim().charAt(0).toUpperCase()) + "</span>";
  }

  function api(action, data, opts) {
    opts = opts || {};
    var req;
    if (opts.get) {
      req = $.ajax({ url: API, data: $.extend({ action: action }, data || {}), dataType: "json", cache: false });
    } else {
      var fd = new FormData();
      fd.append("data", JSON.stringify(data || {}));
      $.each(opts.files || [], function (i, f) { fd.append("files[]", f, f.name); });
      req = $.ajax({ url: API + "?action=" + encodeURIComponent(action), method: "POST", data: fd, processData: false, contentType: false, dataType: "json" });
    }
    return req.then(function (res) {
      if (res.signed_in === false) { location.replace(SIGNIN_PAGE); return $.Deferred().promise(); }
      if (!res.success) { toast(res.message || "Something went wrong", true); return $.Deferred().reject(res); }
      return res;
    }, function () {
      toast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  var toastTimer;
  function toast(msg, error) {
    $(".toast").remove();
    var $t = $('<div class="toast' + (error ? " error" : "") + '" role="status"><i class="ok bi ' + (error ? "bi-exclamation-circle-fill" : "bi-check-circle-fill") + '"></i><span></span><button type="button" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>');
    $t.find("span").text(msg);
    $t.find("button").on("click", function () { $t.remove(); });
    $("body").append($t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.remove(); }, 4000);
  }
  function notBuilt(name) { toast(name + " is not part of this build yet", true); }

  /* ---------- popup menu ---------- */
  function closeMenu() {
    $(".pop").remove();
    $(".sel.open").removeClass("open");
    $(document).off(".fsmpop");
  }
  // items: {label, fn, on, html, keep, del}; opts: {search, title, foot, width, align, empty}
  function menu($anchor, items, opts) {
    opts = opts || {};
    closeMenu();
    var $p = $('<div class="pop"></div>');
    if (opts.search) $p.append('<div class="pop_search"><i class="bi bi-search"></i><input type="text" placeholder="Search"></div>');
    var $list = $("<div></div>").appendTo($p);
    function draw(term) {
      $list.empty();
      if (opts.title) $list.append($('<div class="pop_title"></div>').text(opts.title));
      var shown = 0;
      items.forEach(function (it) {
        if (term && it.label.toLowerCase().indexOf(term) < 0) return;
        shown++;
        var $i = $('<div class="pop_item' + (it.on ? " on" : "") + '"></div>');
        if (it.html) $i.html(it.html); else $i.text(it.label);
        if (it.del) $('<i class="del bi bi-trash"></i>').appendTo($i).on("click", function (e) { e.stopPropagation(); closeMenu(); it.del(); });
        $i.on("click", function (e) {
          e.stopPropagation();
          if (!it.keep) closeMenu();
          if (it.fn) it.fn($i);
        });
        $list.append($i);
      });
      if (!shown) $list.append($('<div class="pop_empty"></div>').text(opts.empty || "No Results found"));
    }
    draw("");
    if (opts.foot) {
      $('<div class="pop_foot"><div class="pop_item"></div></div>').appendTo($p).find(".pop_item").text(opts.foot.label)
        .on("click", function (e) { e.stopPropagation(); closeMenu(); opts.foot.fn(); });
    }
    $p.find(".pop_search input").on("input", function () { draw(this.value.trim().toLowerCase()); });
    $p.on("mousedown click", function (e) { e.stopPropagation(); });
    $("body").append($p);
    var r = $anchor[0].getBoundingClientRect();
    if (opts.width) $p.css("width", opts.width === "anchor" ? r.width : opts.width);
    var w = $p.outerWidth(), h = $p.outerHeight();
    var left = opts.align === "right" ? r.right - w : r.left;
    var top = r.bottom + 4;
    if (top + h > innerHeight - 6) top = Math.max(6, r.top - h - 4 > 6 ? r.top - h - 4 : innerHeight - h - 6);
    $p.css({ left: Math.max(6, Math.min(left, innerWidth - w - 6)), top: top });
    $p.find(".pop_search input").trigger("focus");
    setTimeout(function () {
      $(document).on("mousedown.fsmpop", closeMenu).on("keydown.fsmpop", function (e) { if (e.key === "Escape") closeMenu(); });
    });
    return $p;
  }

  /* ---------- select widget ---------- */
  // cfg: {options, value, placeholder, search, required, multi, disabled, onChange, foot, empty}
  function select($host, cfg) {
    var value = cfg.multi ? (cfg.value || []).slice() : (cfg.value == null ? null : cfg.value);
    var $s = $('<div class="sel" tabindex="0" role="combobox"></div>');
    if (cfg.required) $s.addClass("req");
    if (cfg.multi) $s.addClass("multi");
    if (cfg.disabled) $s.addClass("disabled");
    function options() { return typeof cfg.options === "function" ? cfg.options() : cfg.options; }
    function draw() {
      $s.empty();
      if (cfg.multi) {
        value.forEach(function (v) {
          var $t = $('<span class="tag"><span></span><i class="bi bi-x"></i></span>');
          $t.find("span").text(v);
          $t.find("i").on("click", function (e) { e.stopPropagation(); value.splice(value.indexOf(v), 1); draw(); changed(); });
          $s.append($t);
        });
      } else {
        var empty = value === null || value === "";
        $('<span class="val"></span>').toggleClass("ph", empty).text(empty ? (cfg.placeholder || "Select") : value).appendTo($s);
      }
      $s.append('<i class="caret bi bi-caret-down-fill"></i>');
    }
    function changed() { if (cfg.onChange) cfg.onChange(value); }
    function open() {
      if (cfg.disabled) return;
      var items = options().map(function (o) {
        return {
          label: o,
          on: cfg.multi ? value.indexOf(o) >= 0 : o === value,
          fn: function () {
            if (cfg.multi) {
              var i = value.indexOf(o);
              if (i < 0) value.push(o); else value.splice(i, 1);
            } else value = o === "-None-" ? "" : o;
            draw(); changed();
          }
        };
      });
      menu($s, items, { search: cfg.search, width: "anchor", foot: cfg.foot, empty: cfg.empty });
      $s.addClass("open");
    }
    $s.on("click", open).on("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    draw();
    $host.empty().append($s);
    return {
      $el: $s,
      get: function () { return cfg.multi ? value.slice() : (value == null ? "" : value); },
      set: function (v) { value = cfg.multi ? v.slice() : v; draw(); }
    };
  }

  /* ---------- modal ---------- */
  function modal(body, okLabel, opts) {
    opts = opts || {};
    closeMenu();
    var $w = $('<div class="modal_wrap"><div class="modal' + (opts.wide ? " wide" : "") + '"><div class="modal_body"></div><div class="modal_foot"><button type="button" class="btn m_cancel">Cancel</button><button type="button" class="btn green m_ok"></button></div></div></div>');
    $w.find(".modal_body").html(body);
    $w.find(".m_ok").text(okLabel);
    $w.find(".m_cancel").on("click", function () { $w.remove(); });
    $("body").append($w);
    return { $el: $w, close: function () { $w.remove(); }, ok: function (fn) { $w.find(".m_ok").on("click", fn); return this; } };
  }
  function confirmBox(title, text, okLabel, fn) {
    var m = modal("<h3>" + esc(title) + "</h3><p>" + esc(text) + "</p>", okLabel);
    m.ok(function () { m.close(); fn(); });
    return m;
  }

  /* ---------- drawer ---------- */
  function drawer(title) {
    closeMenu();
    $(".drawer_wrap").remove();
    var $w = $('<div class="drawer_wrap"><div class="drawer"><div class="drawer_head"><h2></h2><div class="head_extra"></div><button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="drawer_body"></div><div class="drawer_foot"><button type="button" class="btn d_cancel">Cancel</button><button type="button" class="btn green d_save">Save</button></div></div></div>');
    $w.find("h2").text(title);
    function close() { closeMenu(); $w.remove(); }
    $w.find(".x, .d_cancel").on("click", close);
    $("body").append($w);
    return { $el: $w, $body: $w.find(".drawer_body"), $extra: $w.find(".head_extra"), $save: $w.find(".d_save"), $foot: $w.find(".drawer_foot"), close: close };
  }

  /* ---------- shell ---------- */
  function renderShell(active) {
    var html = '<aside class="sidebar"><div class="side_logo"><i class="logo_icon"></i><span>Zoho FSM</span></div><nav class="side_menu">';
    MENU.forEach(function (g) {
      var cur = g[0] === "Catalog & Pricing";
      html += '<div class="side_group' + (cur ? " open current" : "") + '" title="' + esc(g[0]) + '"><i class="ico18" style="background-position:' + g[1][0] + "px " + g[1][1] + 'px"></i><span class="side_label">' + esc(g[0]) + "</span>" + (g[2].length ? '<i class="side_arrow"></i>' : "") + '</div><div class="side_sub">';
      g[2].forEach(function (s) {
        html += '<a class="side_item' + (s[0] === active ? " active" : "") + '" href="' + (s[3] || "#") + '"' + (s[3] ? "" : ' data-soon="' + esc(s[0]) + '"') + '><i class="ico16" style="background-position:' + s[1] + "px " + s[2] + 'px"></i><span>' + esc(s[0]) + "</span></a>";
      });
      html += "</div>";
    });
    html += '</nav><button type="button" class="side_toggle" aria-label="Collapse sidebar"><i></i></button></aside>';
    html += '<header class="topbar"><div class="crumb"></div><div class="top_right"><span class="top_plan">Premium Trial</span><span class="top_dot"></span><button type="button" class="link top_upgrade">Upgrade</button><span class="top_div"></span>' +
      '<button type="button" class="top_btn" id="btn_quick" aria-label="Quick create"><i class="i_plus"></i></button><button type="button" class="top_btn" id="btn_settings" aria-label="Settings"><i class="i_gear"></i></button><button type="button" class="top_btn" id="btn_bell" aria-label="Notifications"><i class="i_bell"></i></button>' +
      '<span id="btn_user">' + avatar() + "</span></div></header>";
    $("body").prepend(html);
    crumb(active);

    if (localStorage.getItem("fsm_side_small") === "1") $("body").addClass("side_small");
    $(".side_toggle").on("click", function () {
      $("body").toggleClass("side_small");
      localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
    });
    $(".side_menu").on("click", ".side_group", function () {
      var $g = $(this);
      if (!$g.next().children().length) { notBuilt($g.attr("title")); return; }
      if ($("body").hasClass("side_small")) {
        $("body").removeClass("side_small");
        localStorage.setItem("fsm_side_small", "0");
        $(".side_group").removeClass("open");
        $g.addClass("open");
        return;
      }
      var was = $g.hasClass("open");
      $(".side_group").removeClass("open");
      $g.toggleClass("open", !was);
    }).on("click", "[data-soon]", function (e) {
      e.preventDefault();
      notBuilt($(this).data("soon"));
    });
    $(".top_upgrade").on("click", function () { notBuilt("Upgrade"); });
    $("#btn_settings").on("click", function () { notBuilt("Setup"); });
    $("#btn_quick").on("click", function () {
      var $b = $(this);
      var items = ["Contact", "Company", "Request", "Estimate", "Work Order", "Service Appointment"].map(function (n) {
        return { label: n, fn: function () { notBuilt(n); } };
      });
      items.push({ label: "Service And Part", keep: true, html: 'Service And Part<i class="more bi bi-chevron-right"></i>', fn: function () {
        setTimeout(function () {
          menu($b, [
            { label: "Service", fn: function () { goCreate("Service"); } },
            { label: "Part", fn: function () { goCreate("Goods"); } }
          ], { align: "right", title: "SERVICE AND PART" });
        });
      } });
      items.push({ label: "Asset", fn: function () { notBuilt("Asset"); } });
      menu($b, items, { align: "right" });
    });
    $("#btn_bell").on("click", notifications);
    $("#btn_user").on("click", profile);
  }
  function goCreate(type) {
    var url = "../Services%20%26%20Parts/services_parts.html";
    if (window.FSM.createItem) window.FSM.createItem(type);
    else { sessionStorage.setItem("fsm_create", type); location.href = url; }
  }
  function crumb(current, link) {
    var $c = $(".crumb").empty();
    $c.append('<span class="c_root">Catalog &amp; Pricing</span><i class="c_sep"></i>');
    if (link) $('<a></a>').attr("href", link).text(current).appendTo($c);
    else $("<span></span>").text(current).appendTo($c);
  }

  function panel(html) {
    closeMenu();
    var $w = $('<div class="panel_wrap"><div class="panel"></div></div>');
    $w.find(".panel").html(html);
    $w.on("mousedown", function (e) { if (e.target === this) $w.remove(); });
    $w.on("click", ".x", function () { $w.remove(); });
    $("body").append($w);
    return $w;
  }
  function notifications() {
    var $p = panel('<div class="p_head">Notifications<button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>' +
      '<div class="p_search"><input class="inp" placeholder="Search Notifications"></div><div class="p_chips">' +
      ["All", "Mentions", "Appointments", "Estimates", "WhatsApp"].map(function (c, i) { return '<button type="button"' + (i ? "" : ' class="on"') + ">" + c + "</button>"; }).join("") +
      '</div><div class="p_empty"><i class="bi bi-bell"></i><b>No Notifications Available</b>There are no notifications to display. Please check back later.</div>');
    if (window.Notification && Notification.permission === "denied") $p.find(".p_head").after('<div class="p_warn">You\'ve blocked notifications from our site, please enable in your browser settings.</div>');
    $p.on("click", ".p_chips button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  }
  function profile() {
    var help = [["bi-book", "Help Guide"], ["bi-question-circle", "FAQ"], ["bi-envelope", "Write to us"], ["bi-people", "Community"], ["bi-camera-video", "Live Webinar"], ["bi-display", "Request Demo"]];
    var $p = panel('<div class="p_head u_head"><button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button>' + avatar("lg") +
      '<span class="name">' + esc(user.full_name) + '</span><span class="uid">User Id: ' + esc(user.id) + '</span>' +
      '<div class="u_btns"><button type="button" class="btn green" data-soon="My Account">My Account</button><button type="button" class="btn clear" id="btn_signout">Sign Out</button></div></div>' +
      '<div class="u_card"><h4>' + esc(user.business_name || "My Business") + "</h4>" + esc(user.email) + "</div>" +
      '<div class="u_card"><h4>Subscription <span class="pill_active">PremiumTrial</span></h4><small>Premium edition trial</small><small><button type="button" class="link" data-soon="Manage Subscription">Manage Subscription</button> | <button type="button" class="link" data-soon="Try Other Editions">Try Other Editions</button></small></div>' +
      '<div class="u_card"><h4>Need Help?</h4><div class="u_grid">' + help.map(function (h) { return '<span><i class="bi ' + h[0] + '"></i>' + h[1] + "</span>"; }).join("") + "</div></div>" +
      '<div class="u_card"><h4>Having a great experience so far?</h4><button type="button" class="link" data-soon="Add Review">Add Review</button></div>' +
      '<div class="u_foot">Get Zoho FSM mobile application</div>');
    $p.on("click", "[data-soon]", function () { notBuilt($(this).data("soon")); });
    $p.on("click", "#btn_signout", function () {
      $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
    });
  }

  function init(active, ready) {
    api("me", {}, { get: true }).then(function (res) {
      user = res.user;
      renderShell(active);
      $("body").removeClass("hide_until_ready");
      ready();
    }, function () { $("body").removeClass("hide_until_ready"); });
  }

  /* ---------- criteria ---------- */
  var OPERATORS = ["contains", "doesn't contains", "is", "isn't", "starts with", "ends with", "is empty", "is not empty"];
  function match(actual, op, wanted) {
    var a = String(actual == null ? "" : actual).toLowerCase(), w = String(wanted == null ? "" : wanted).trim().toLowerCase();
    switch (op) {
      case "contains": return a.indexOf(w) >= 0;
      case "doesn't contains": return a.indexOf(w) < 0;
      case "is": return a === w;
      case "isn't": return a !== w;
      case "starts with": return a.indexOf(w) === 0;
      case "ends with": return w === "" || a.slice(-w.length) === w;
      case "is empty": return a === "";
      case "is not empty": return a !== "";
    }
    return true;
  }

  /* ---------- list view ---------- */
  // cfg: {key, title, rows, columns, allColumns, id, views(), view, createHtml, bindCreate, filterFields, simple, open, remove, createView}
  function list($host, cfg) {
    var storeKey = "fsm_list_" + cfg.key;
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { prefs = {}; }
    function save() { localStorage.setItem(storeKey, JSON.stringify(prefs)); }
    var byKey = {};
    cfg.columns.forEach(function (c) { byKey[c.key] = c; });
    var first = cfg.columns[0].key;
    function defaults() { return cfg.columns.filter(function (c) { return !c.hidden; }).map(function (c) { return c.key; }); }
    if (!prefs.cols || !prefs.cols.length) prefs.cols = defaults();
    prefs.cols = prefs.cols.filter(function (k) { return byKey[k]; });
    if (prefs.cols.indexOf(first) < 0) prefs.cols.unshift(first);
    if (!prefs.pinned) prefs.pinned = [first];
    if (!prefs.widths) prefs.widths = {};
    if (!prefs.per) prefs.per = 10;

    var view = null, page = 1, selected = {}, sort = null, showTotal = false;
    var criteria = [];
    var advanced = false, filterClosed = false;
    var simpleVals = {}, advVals = {};

    function views() { return cfg.views(); }
    function setView(label) {
      view = views().filter(function (v) { return v.label === label; })[0] || views().filter(function (v) { return v.label === cfg.view; })[0] || views()[0];
      prefs.view = view.label; save();
      page = 1; selected = {};
    }
    setView(prefs.view || cfg.view);

    function visibleCols() {
      var keys = view.columns && view.columns.length ? view.columns.filter(function (k) { return byKey[k]; }) : prefs.cols;
      var pins = keys.filter(function (k) { return prefs.pinned.indexOf(k) >= 0; });
      return pins.concat(keys.filter(function (k) { return pins.indexOf(k) < 0; }));
    }
    function rows() {
      var out = cfg.rows().filter(function (r) {
        if (!view.test(r)) return false;
        return criteria.every(function (c) {
          var v = byKey[c.key].val(r);
          if (c.any) return c.any.indexOf(v) >= 0;
          return match(v, c.op, c.value);
        });
      });
      if (sort) {
        var col = byKey[sort.key], get = col.sortVal || col.val;
        out.sort(function (a, b) {
          var x = get(a), y = get(b);
          var d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
          return sort.dir * d;
        });
      }
      return out;
    }

    $host.html('<div class="list"><div class="list_top"></div><div class="list_body"><div class="filter"></div><div class="grid"><div class="grid_scroll"></div><button type="button" class="grid_gear" aria-label="Table settings"><i class="bi bi-sliders"></i></button><div class="grid_foot"></div></div></div></div>');
    var $top = $host.find(".list_top"), $filter = $host.find(".filter"), $scroll = $host.find(".grid_scroll"), $foot = $host.find(".grid_foot");

    function selectedIds() { return Object.keys(selected); }
    function drawTop() {
      $top.empty();
      var n = selectedIds().length;
      if (n) {
        $top.append('<div class="sel_info"><span>' + n + ' Records Selected</span><span class="top_div"></span><button type="button" class="link clear_sel">Clear Selection</button></div><div class="right"><button type="button" class="btn red bulk_del">Delete</button><button type="button" class="icon_btn help" aria-label="Help"><i class="bi bi-question-lg"></i></button></div>');
        $top.find(".clear_sel").on("click", function () { selected = {}; draw(); });
        $top.find(".bulk_del").on("click", function () {
          confirmBox("Confirm Delete", n > 1 ? "Are you sure to delete these records?" : "Are you sure to delete this record?", "Delete", function () {
            cfg.remove(selectedIds()).then(function () { selected = {}; draw(); });
          });
        });
      } else {
        $top.append('<button type="button" class="view_btn"><span></span><i class="bi bi-chevron-down"></i></button><div class="right">' + cfg.createHtml + '<button type="button" class="icon_btn help" aria-label="Help"><i class="bi bi-question-lg"></i></button></div>');
        $top.find(".view_btn span").text(view.label);
        $top.find(".view_btn").on("click", function () {
          var items = views().map(function (v) {
            return { label: v.label, on: v.label === view.label, del: v.id ? function () {
              confirmBox("Confirm Delete", "Are you sure to delete this custom view?", "Delete", function () { cfg.removeView(v.id); });
            } : null, fn: function () { setView(v.label); draw(); } };
          });
          menu($(this), items, { search: true, width: 250, title: "DEFAULT VIEWS", foot: cfg.createView ? { label: "+ Create Custom View", fn: cfg.createView } : null });
        });
        cfg.bindCreate($top);
      }
      $top.find(".help").on("click", function () { notBuilt("Help"); });
    }

    function drawFilter() {
      $filter.toggleClass("closed", filterClosed);
      $filter.html('<div class="filter_head"><button type="button" class="f_toggle" aria-label="Toggle filter"><i class="bi bi-chevron-left"></i></button><span></span></div><div class="filter_scroll"></div>');
      $filter.find(".filter_head span").text("Filter " + cfg.title);
      $filter.find(".f_toggle").on("click", function () { filterClosed = !filterClosed; $filter.toggleClass("closed", filterClosed); });
      var $b = $filter.find(".filter_scroll");
      if (!advanced) {
        cfg.simple.forEach(function (k) {
          var c = byKey[k], $f = $('<div class="f_field"><label></label><div></div></div>');
          $f.find("label").text(c.label);
          if (c.options) {
            select($f.find("div"), { options: c.options, multi: !c.single, placeholder: "", value: simpleVals[k] || (c.single ? "" : []), onChange: function (v) { simpleVals[k] = v; applySimple(); } });
          } else {
            $('<input class="inp" placeholder="Type here">').val(simpleVals[k] || "").on("input", function () { simpleVals[k] = this.value; applySimple(); }).appendTo($f.find("div"));
          }
          $b.append($f);
        });
        $('<span class="f_switch">Switch to Advanced Filter &raquo;</span>').appendTo($b).on("click", function () { advanced = true; simpleVals = {}; criteria = []; drawFilter(); draw(); });
      } else {
        var $s = $('<input class="inp f_search" placeholder="Search" style="width:100%">').appendTo($b);
        var $list = $("<div></div>").appendTo($b);
        cfg.filterFields.forEach(function (k) {
          var c = byKey[k], $f = $('<div class="f_item"><label class="f_check"><input type="checkbox"><span></span></label><div class="f_sub" hidden><div class="f_op"></div><div class="f_val"></div></div></div>');
          $f.attr("data-label", c.label.toLowerCase());
          $f.find(".f_check span").text(c.label);
          function on() {
            var bool = c.single;
            advVals[k] = advVals[k] || { op: bool ? "is" : "contains", value: bool ? c.options[0] : "" };
            var a = advVals[k], $val = $f.find(".f_val").empty();
            function drawVal() {
              $val.empty();
              if (bool) select($val, { options: c.options, value: a.value, onChange: function (v) { a.value = v; } });
              else if (a.op.indexOf("empty") < 0) $('<input class="inp" placeholder="Type here">').val(a.value).on("input", function () { a.value = this.value; }).appendTo($val);
            }
            select($f.find(".f_op"), { options: bool ? ["is", "isn't"] : OPERATORS, value: a.op, onChange: function (v) { a.op = v; drawVal(); } });
            drawVal();
            $f.find(".f_sub").prop("hidden", false);
          }
          $f.find("input[type=checkbox]").prop("checked", !!advVals[k]).on("change", function () {
            if (this.checked) on(); else { delete advVals[k]; $f.find(".f_sub").prop("hidden", true); }
            drawFoot();
          });
          if (advVals[k]) on();
          $list.append($f);
        });
        $s.on("input", function () {
          var t = this.value.trim().toLowerCase();
          $list.children().each(function () { $(this).toggle($(this).attr("data-label").indexOf(t) >= 0); });
        });
        $('<span class="f_switch" style="display:inline-block;margin-top:12px">Switch to Simple Filter &raquo;</span>').appendTo($b).on("click", function () { advanced = false; advVals = {}; criteria = []; drawFilter(); draw(); });
        drawFoot();
      }
    }
    function drawFoot() {
      $filter.find(".filter_foot").remove();
      if (!advanced || !Object.keys(advVals).length) return;
      $('<div class="filter_foot"><button type="button" class="btn f_clear">Clear</button><button type="button" class="btn green f_apply">Apply Filter</button></div>').appendTo($filter);
      $filter.find(".f_clear").on("click", function () { advVals = {}; criteria = []; drawFilter(); page = 1; draw(); });
      $filter.find(".f_apply").on("click", function () {
        var bad = false;
        criteria = Object.keys(advVals).map(function (k) {
          var a = advVals[k];
          if (a.op.indexOf("empty") < 0 && !String(a.value).trim()) bad = true;
          return { key: k, op: a.op, value: a.value };
        });
        if (bad) { criteria = []; toast("Please enter a value for the selected fields", true); return; }
        page = 1; selected = {}; draw();
      });
    }
    function applySimple() {
      criteria = [];
      cfg.simple.forEach(function (k) {
        var v = simpleVals[k];
        if (Array.isArray(v)) { if (v.length) criteria.push({ key: k, any: v }); }
        else if (v && String(v).trim()) criteria.push({ key: k, op: byKey[k].options ? "is" : "contains", value: v });
      });
      page = 1; selected = {}; draw();
    }

    function drawGrid() {
      var all = rows();
      var pages = Math.max(1, Math.ceil(all.length / prefs.per));
      if (page > pages) page = pages;
      var slice = all.slice((page - 1) * prefs.per, page * prefs.per);
      var cols = visibleCols();
      var $t = $('<table><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table>').toggleClass("wrap", !!prefs.wrap);
      var width = 31, left = 31, lefts = {};
      $t.find("colgroup").append('<col style="width:31px">');
      cols.forEach(function (k) {
        var w = prefs.widths[k] || 150;
        $t.find("colgroup").append($("<col>").attr("data-key", k).css("width", w));
        if (prefs.pinned.indexOf(k) >= 0) { lefts[k] = left; left += w; }
        width += w;
      });
      $t.find("colgroup").append('<col style="width:40px">');
      $t.css("width", width + 40);
      var $hr = $t.find("thead tr").append('<th class="chk"><input type="checkbox" class="chk_all" aria-label="Select all"></th>');
      cols.forEach(function (k) {
        var pin = k in lefts;
        var $th = $('<th><div class="th_in"><span class="th_label"></span>' + (pin ? '<i class="bi bi-pin-angle"></i>' : "") + (sort && sort.key === k ? '<i class="bi bi-arrow-' + (sort.dir > 0 ? "up" : "down") + '"></i>' : "") + '<button type="button" class="th_more" aria-label="Column options"><i class="bi bi-three-dots-vertical"></i></button></div><span class="resize"></span></th>');
        $th.find(".th_label").text(byKey[k].label);
        if (pin) $th.addClass("pinned").css("left", lefts[k]);
        $th.find(".th_more").on("click", function () {
          var $b = $(this);
          menu($b, [
            { label: "Sort", keep: true, html: 'Sort<i class="more bi bi-chevron-right"></i>', fn: function () {
              setTimeout(function () {
                menu($b, [
                  { label: "Ascending", on: sort && sort.key === k && sort.dir > 0, fn: function () { sort = { key: k, dir: 1 }; draw(); } },
                  { label: "Descending", on: sort && sort.key === k && sort.dir < 0, fn: function () { sort = { key: k, dir: -1 }; draw(); } }
                ]);
              });
            } },
            { label: pin ? "Unpin" : "Pin", fn: function () {
              if (pin) prefs.pinned.splice(prefs.pinned.indexOf(k), 1); else prefs.pinned.push(k);
              save(); draw();
            } }
          ]);
        });
        $th.find(".resize").on("mousedown", function (e) {
          e.preventDefault();
          var x0 = e.clientX, w0 = prefs.widths[k] || 150;
          $(document).on("mousemove.fsmcol", function (ev) {
            var w = Math.max(80, w0 + ev.clientX - x0);
            prefs.widths[k] = w;
            $t.find('col[data-key="' + k + '"]').css("width", w);
          }).one("mouseup", function () { $(document).off("mousemove.fsmcol"); save(); drawGrid(); });
        });
        $hr.append($th);
      });
      $hr.append("<th></th>");
      var $tb = $t.find("tbody");
      slice.forEach(function (r) {
        var id = String(r[cfg.id]);
        var $tr = $("<tr></tr>").toggleClass("selected", !!selected[id]);
        var $c = $('<td class="chk"><input type="checkbox" aria-label="Select row"></td>');
        $c.find("input").prop("checked", !!selected[id]);
        $c.on("click", function (e) {
          e.stopPropagation();
          if (selected[id]) delete selected[id]; else selected[id] = true;
          draw();
        });
        $tr.append($c);
        cols.forEach(function (k) {
          var col = byKey[k], $td = $("<td></td>");
          if (col.html) $td.html(col.html(r)); else $td.text(col.val(r)).attr("title", col.val(r));
          if (k === first) $td.addClass("first");
          if (k in lefts) $td.addClass("pinned").css("left", lefts[k]);
          $tr.append($td);
        });
        $tr.append("<td></td>").on("click", function () { cfg.open(r); });
        $tb.append($tr);
      });
      $t.find(".chk_all").prop("checked", slice.length > 0 && slice.every(function (r) { return selected[r[cfg.id]]; })).on("change", function () {
        var on = this.checked;
        slice.forEach(function (r) { if (on) selected[r[cfg.id]] = true; else delete selected[r[cfg.id]]; });
        draw();
      });
      $scroll.empty().append($t);
      if (!slice.length) $scroll.append('<div class="grid_none">No Records Found</div>');

      $foot.html('<span class="total">Total records : <b></b></span><div class="pager"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num"></span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></div><button type="button" class="per_btn"><span></span><i class="bi bi-chevron-down"></i></button>');
      $foot.find(".total b").text(showTotal ? all.length : "###").on("click", function () { showTotal = true; drawGrid(); });
      $foot.find(".num").text(page);
      $foot.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; drawGrid(); });
      $foot.find(".next").prop("disabled", page >= pages).on("click", function () { page++; drawGrid(); });
      $foot.find(".per_btn span").text(prefs.per + " Records per page");
      $foot.find(".per_btn").on("click", function () {
        menu($(this), [10, 20, 30, 40, 50, 100].map(function (n) {
          return { label: n + " Records per page", on: n === prefs.per, fn: function () { prefs.per = n; page = 1; save(); drawGrid(); } };
        }), { align: "right" });
      });
    }

    function manageColumns($anchor) {
      var order = prefs.cols.concat(cfg.columns.map(function (c) { return c.key; }).filter(function (k) { return prefs.cols.indexOf(k) < 0; }));
      var m = modal('<h3>Manage Column</h3><div class="pop_search"><i class="bi bi-search"></i><input type="text" placeholder="Search"></div><div class="col_list" style="max-height:320px;overflow:auto"></div>', "Apply");
      var $l = m.$el.find(".col_list"), drag = null;
      order.forEach(function (k) {
        var $i = $('<label class="f_check" draggable="true"><i class="bi bi-grip-vertical"></i><input type="checkbox"><span></span></label>').attr("data-key", k);
        $i.find("span").text(byKey[k].label);
        $i.find("input").prop("checked", prefs.cols.indexOf(k) >= 0).prop("disabled", k === first);
        if (k === first) { $i.attr("draggable", "false").append('<i class="bi bi-pin-angle"></i>'); }
        $i.on("dragstart", function () { drag = this; }).on("dragover", function (e) {
          e.preventDefault();
          if (!drag || drag === this || $(this).data("key") === first) return;
          if ($(drag).index() < $(this).index()) $(this).after(drag); else $(this).before(drag);
        });
        $l.append($i);
      });
      m.$el.find(".pop_search input").on("input", function () {
        var t = this.value.trim().toLowerCase();
        $l.children().each(function () { $(this).css("display", $(this).text().toLowerCase().indexOf(t) >= 0 ? "" : "none"); });
      });
      m.ok(function () {
        prefs.cols = $l.children().filter(function () { return $(this).find("input").prop("checked"); }).map(function () { return $(this).attr("data-key"); }).get();
        save(); m.close(); draw();
      });
    }
    $host.find(".grid_gear").on("click", function () {
      var $b = $(this);
      menu($b, [
        { label: "Manage Column", fn: function () { manageColumns($b); } },
        { label: "Reset Column Size", fn: function () { prefs.widths = {}; save(); drawGrid(); } },
        { label: prefs.wrap ? "Clip Text" : "Wrap Text", fn: function () { prefs.wrap = !prefs.wrap; save(); drawGrid(); } }
      ], { align: "right" });
    });

    function draw() { closeMenu(); drawTop(); drawGrid(); }
    drawFilter();
    draw();
    return { draw: draw, setView: function (label) { setView(label); draw(); } };
  }

  return {
    init: init, api: api, toast: toast, notBuilt: notBuilt, menu: menu, closeMenu: closeMenu, select: select, modal: modal, confirm: confirmBox, drawer: drawer,
    list: list, crumb: crumb, esc: esc, money: money, symbol: symbol, fmtDate: fmtDate, fmtDay: fmtDay, fmtTime: fmtTime, duration: duration, avatar: avatar,
    parseDate: parseDate, match: match, OPERATORS: OPERATORS,
    user: function () { return user; },
    UNITS: ["-None-", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"]
  };
})(jQuery);
