// Zoho FSM page loader.
// "start" : full white page, the van is drawn and "Zoho FSM" slides in (entering the app, reload).
// "content": sidebar and top bar stay, a small van loader sits in the content area (moving between app pages).
// The loader hides itself when the page makes <body> visible (both app shells already do that when ready).
// This file is included as the first thing inside <body>: the loader runs at once,
// the rest of the file waits until the page is parsed and jQuery is loaded.
(function () {
  "use strict";

  var VAN = "M286,58 V18 H99 L72,76 L13,106 V194 H58 A26.4,26.4 0 0 0 110.8,194 H188 A26.4,26.4 0 0 0 240.8,194 C240.8,186 238,180 233,174.5 L208.3,145.8 A44,44 0 1 1 275.7,145.8 L268,155";
  var BAR = "M72,76 H149.4";
  var TEXT = ["M359,112.5h75.7v17.3h-53.4v33.9h42.5v16.9h-42.5v46.8H359V112.5z", "M458.2,192.7c4.7,13.1,16.3,19.9,30.3,19.9c10.6,0,21.7-5.6,21.7-17.6c0-12.7-12.6-15-26.5-17.5 c-17.8-3.2-37.4-7-37.4-33.4c0-22.1,19.8-33.3,39.6-33.3c18.4,0,34.6,7.5,41.7,25.4l-16.3,7.4c-4.9-10.1-14-16.2-25.7-16.2 c-9.3,0-18.7,3.9-18.7,15.1c0,12.4,11.6,14.6,25.6,17.1c18,3.2,38.8,6.8,38.8,33.7c0,23.3-21.7,35.6-42.9,35.6 c-20.6,0-41.4-7.4-47.6-28.7L458.2,192.7z", "M549.1,112.5h28.2l33.1,83.7l32.9-83.7h27.5v114.9h-20.6v-87.6l-36.2,87.6h-9.9l-35-87.6v87.6h-20.1V112.5z", "M359.2,76.1l37-53.4h-33.2V12.1h50.6v5.2l-36.1,53.4h35v10.5h-53.3V76.1z", "M445.2,29.6c15.4,0,27.2,10.8,27.2,26.3c0,15.9-12.4,26.4-27.7,26.4c-15.4,0-27.8-10.7-27.8-26.1 C416.9,40.3,430,29.6,445.2,29.6z M459.4,56c0-9.3-4.7-17.1-14.7-17.1c-10.2,0-14.3,8.1-14.3,17.4c0,9,4.8,16.6,14.6,16.6 C455.1,73,459.4,64.8,459.4,56z", "M481.2,7.8h12.1v31c3.3-6.3,9.9-9.1,16.9-9.1c12.1,0,18.2,8.5,18.2,20v31.7h-12.2V50.9c0-7.3-3.8-11.3-10.8-11.3 c-7.8,0-12.1,4.8-12.1,12v29.7h-12.1V7.8z", "M564.6,29.6c15.4,0,27.2,10.8,27.2,26.3c0,15.9-12.4,26.4-27.7,26.4c-15.4,0-27.8-10.7-27.8-26.1 C536.2,40.3,549.3,29.6,564.6,29.6z M578.7,56c0-9.3-4.7-17.1-14.7-17.1c-10.2,0-14.3,8.1-14.3,17.4c0,9,4.8,16.6,14.6,16.6 C574.5,73,578.7,64.8,578.7,56z"];
  var MIN_MS = { start: 2400, content: 600 };   // shortest time the loader stays, so it never just flickers
  var MAX_MS = 15000;                            // never block the page forever

  // inside the app and moving between pages -> content loader, everything else -> start loader
  var nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
  var fromApp = false;
  try { fromApp = /\/(ERP|Web\/Settings)\//.test(new URL(document.referrer).pathname) && new URL(document.referrer).origin === location.origin; } catch (e) {}
  var mode = fromApp && nav.type !== "reload" ? "content" : "start";

  function strokes(cls) {
    var head = "";
    if (cls) {
      ["red", "yellow", "blue"].forEach(function (c) {
        head += '<path class="fsm_ld_head fsm_ld_' + c + '" pathLength="1000" d="' + VAN + '"/>';
      });
    }
    return '<path class="fsm_ld_body" pathLength="1000" d="' + VAN + '"/>' +
      '<path class="fsm_ld_bar" pathLength="1000" d="' + BAR + '"/>' + head;
  }

  var svg;
  if (mode === "start") {
    svg = '<svg class="fsm_ld_logo" viewBox="0 0 680 240" aria-hidden="true">' +
      '<g class="fsm_ld_van">' + strokes(true) + '</g>' +
      '<g class="fsm_ld_text">' + TEXT.map(function (d) { return '<path d="' + d + '"/>'; }).join("") + '</g></svg>';
  } else {
    svg = '<svg class="fsm_ld_logo" viewBox="-10 0 320 240" aria-hidden="true"><g class="fsm_ld_van">' + strokes(true) + '</g></svg>';
  }

  var box = document.createElement("div");
  box.className = "fsm_loader fsm_loader_" + mode;
  box.setAttribute("role", "status");
  box.setAttribute("aria-label", "Loading");
  // pages built on the shared app shell keep a copy of their sidebar and top bar when left,
  // so the next page's loader can show the same chrome while the content loads, like Zoho
  var shell = true;
  var setup = !!(document.body && document.body.getAttribute("data-layout") === "settings");
  var key = setup ? "fsm_ld_setup" : shell ? "fsm_ld_app" : "";
  var sel = setup ? [".set_side", ".set_top"] : [".sidebar", ".topbar"];
  if (key) {
    window.addEventListener("pagehide", function () {
      var side = document.querySelector(sel[0]), top = document.querySelector(sel[1]);
      if (!side || !top || box.isConnected) return;
      try {
        sessionStorage.setItem(key, (side.outerHTML + top.outerHTML)
          .replace(/\sid="[^"]*"/g, "").replace(/\sstyle="display: none;"/g, ""));
      } catch (e) { /* storage full or blocked: plain placeholders are used */ }
    });
  }

  if (mode === "content") {
    var narrow = window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
    var small = shell && !setup && (localStorage.getItem("fsm_side_small") === "1" || narrow);
    if (setup) box.classList.add("fsm_ld_light");
    var bare = setup && document.body.classList.contains("set_index");
    box.style.setProperty("--fsm_ld_side", bare ? "0px" : setup ? "260px" : small ? "64px" : "240px");
    var snap = key && !bare ? sessionStorage.getItem(key) : "";
    if (snap) {
      if (small) document.body.classList.add("side_small");
      box.innerHTML = '<div class="fsm_ld_chrome">' + snap + '</div><div class="fsm_ld_area">' + svg + "</div>";
      // mark this page in the copied menu and clear the old page's title
      [].forEach.call(box.querySelectorAll("a[href]"), function (a) {
        var here = a.pathname === location.pathname;
        a.classList.toggle("active", here && (a.classList.contains("side_item") || a.classList.contains("ss_item")));
      });
      var crumb = box.querySelector(".crumb");
      if (crumb) crumb.innerHTML = "";
    } else {
      box.innerHTML = '<div class="fsm_ld_side"></div><div class="fsm_ld_top"></div><div class="fsm_ld_area">' + svg + "</div>";
    }
  } else {
    box.innerHTML = svg;
  }
  (document.body || document.documentElement).appendChild(box);

  var shownAt = Date.now(), finished = false;
  function hide() {
    if (finished) return;
    finished = true;
    setTimeout(function () {
      box.classList.add("fsm_ld_out");
      setTimeout(function () { box.remove(); }, 200);
    }, Math.max(0, MIN_MS[mode] - (Date.now() - shownAt)));
  }
  window.FSMLoader = { hide: hide, mode: mode };

  // the page is ready when <body> becomes visible
  function bodyVisible() {
    return document.body && getComputedStyle(document.body).visibility === "visible";
  }
  function watch() {
    if (bodyVisible()) { hide(); return; }
    var mo = new MutationObserver(function () { if (bodyVisible()) { mo.disconnect(); hide(); } });
    mo.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  setTimeout(hide, MAX_MS);
})();

document.addEventListener("DOMContentLoaded", function () {

// Shared shell of the Catalog & Pricing module: sidebar, navbar, widgets and the list view engine.
window.FSM = (function ($) {
  "use strict";

  var API = document.body.getAttribute("data-api") || "../settings.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var user = null;

  // every module shows its icon and name; only Catalog & Pricing has submodules
  // submodule: [name, icon x, icon y, page, selected icon x, selected icon y]
  var MENU = [
    ["Home", [-20, -30], []],
    ["Customers", [-99, -30], []],
    ["Work Order Management", [-174, -30], []],
    ["Work Plan", [-501, -279], []],
    ["Billing", [-326, -30], []],
    ["Catalog & Pricing", [-128, -281], [
      ["Services And Parts", -43, -183, "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html", -43, -213],
      ["Price Books", -398, -248, "../../../ERP/Catalog%20and%20Pricing/Price%20Books/price_books.html", -425, -248]
    ]],
    ["Workforce", [-250, -30], []],
    ["Team Hub", [-318, -280], []],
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
  // Help opens Zoho FSM's own help site
  function help() { window.open("https://www.zoho.com/fsm/help/", "_blank", "noopener"); }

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
        html += '<a class="side_item' + (s[0] === active ? " active" : "") + '" href="' + s[3] + '"><i class="ico16" style="background-position:' + (s[0] === active ? s[4] : s[1]) + "px " + (s[0] === active ? s[5] : s[2]) + 'px"></i><span>' + esc(s[0]) + "</span></a>";
      });
      html += "</div>";
    });
    html += '</nav><button type="button" class="side_toggle" aria-label="Collapse sidebar"><i></i></button></aside>';
    html += '<header class="topbar"><div class="crumb"></div><div class="top_right"><span class="top_plan">Premium Trial</span><span class="top_div"></span>' +
      '<button type="button" class="top_btn" id="btn_quick" aria-label="Quick create"><i class="i_plus"></i></button><button type="button" class="top_btn" id="btn_settings" aria-label="Settings"><i class="i_gear"></i></button><button type="button" class="top_btn" id="btn_bell" aria-label="Notifications"><i class="i_bell"></i></button>' +
      '<span id="btn_user">' + avatar() + "</span></div></header>";
    $("body").prepend(html);
    crumb(active);

    // the sidebar shrinks to icons on narrow windows; the user's own choice is kept for wide ones
    var narrow = window.matchMedia("(max-width: 900px)");
    function sideSize() {
      $("body").toggleClass("side_small", narrow.matches || localStorage.getItem("fsm_side_small") === "1");
    }
    sideSize();
    if (narrow.addEventListener) narrow.addEventListener("change", sideSize);
    $(".side_toggle").on("click", function () {
      $("body").toggleClass("side_small");
      if (!narrow.matches) localStorage.setItem("fsm_side_small", $("body").hasClass("side_small") ? "1" : "0");
    });
    $(".side_menu").on("click", ".side_group", function () {
      var $g = $(this);
      if (!$g.next(".side_sub").children().length) return;
      if ($("body").hasClass("side_small")) {
        $("body").removeClass("side_small");
        if (!narrow.matches) localStorage.setItem("fsm_side_small", "0");
        $(".side_group").removeClass("open");
        $g.addClass("open");
        return;
      }
      var was = $g.hasClass("open");
      $(".side_group").removeClass("open");
      $g.toggleClass("open", !was);
    });
    $("#btn_settings").on("click", openSetup);
    $("#btn_quick").on("click", function () {
      var $b = $(this);
      menu($b, [
        { label: "Service", fn: function () { goCreate("Service"); } },
        { label: "Part", fn: function () { goCreate("Goods"); } }
      ], { align: "right", title: "SERVICE AND PART" });
    });
    $("#btn_bell").on("click", notifications);
    $("#btn_user").on("click", profile);
  }
  // Setup lives in ERP/Setup, its back arrow returns to the page that opened it
  function openSetup() {
    sessionStorage.setItem("fsm_setup_back", location.href);
    location.href = "../../../ERP/Settings/Organization/organization.html";
  }
  function goCreate(type) {
    var url = "../../../ERP/Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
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
    var $p = panel('<div class="p_head u_head"><button type="button" class="x" aria-label="Close"><i class="bi bi-x-lg"></i></button>' + avatar("lg") +
      '<span class="name">' + esc(user.full_name) + '</span><span class="uid">User Id: ' + esc(user.id) + '</span>' +
      '<div class="u_btns"><button type="button" class="btn clear" id="btn_signout">Sign Out</button></div></div>' +
      '<div class="u_card"><h4>' + esc(user.business_name || "My Business") + "</h4>" + esc(user.email) + "</div>" +
      '<div class="u_card"><h4>Subscription <span class="pill_active">PremiumTrial</span></h4><small>Premium edition trial</small></div>' +
      '<div class="u_foot">Get Zoho FSM mobile application</div>');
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
      $top.find(".help").on("click", help);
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
    init: init, api: api, toast: toast, help: help, menu: menu, closeMenu: closeMenu, select: select, modal: modal, confirm: confirmBox, drawer: drawer,
    list: list, crumb: crumb, esc: esc, money: money, symbol: symbol, fmtDate: fmtDate, fmtDay: fmtDay, fmtTime: fmtTime, duration: duration, avatar: avatar,
    parseDate: parseDate, match: match, OPERATORS: OPERATORS,
    user: function () { return user; },
    useUser: function (u) { user = u; },
    notifications: notifications, profile: profile, panel: panel,
    UNITS: ["-None-", "Box", "Carton", "Dozen", "Each", "Hours", "Impressions", "Lb", "M", "Pack", "Pages", "Pieces", "Quantity", "Reams", "Sheet", "Spiral Binder", "Sq Ft"]
  };
})(jQuery);

// Catalog & Pricing > Price Books
(function ($) {
  "use strict";
  var F = window.FSM, esc = F.esc;
  var $page = $("#page");
  var TITLE = "Price Books";
  var data = { books: [], items: [] };
  var listApi = null, listShown = false, tab = "Overview";
  var ROUNDING = ["No Rounding", "Nearest Whole Number", "0.99", "0.50", "0.49", "Decimal Places"];
  var PER_PAGE = 100, MAX_RANGES = 50;

  function load() {
    return F.api("books", {}, { get: true }).then(function (res) { data = { books: res.books, items: res.items }; });
  }
  function person() { return '<span class="person">' + F.avatar("sm") + "<span>" + esc(F.user().full_name) + "</span></span>"; }
  function owner() { return F.user().full_name; }
  function col(key, label, val, extra) { return $.extend({ key: key, label: label, val: val }, extra || {}); }
  var COLUMNS = [
    col("name", "Price Book Name", function (r) { return r.name; }),
    col("is_active", "Is Active", function (r) { return r.is_active == 1 ? "Selected" : "Not Selected"; }, {
      options: ["Selected", "Not Selected"], single: true,
      html: function (r) { return r.is_active == 1 ? '<span class="pill_active">Active</span>' : '<span class="pill_inactive">Inactive</span>'; }
    }),
    col("type", "Price Book Type", function (r) { return r.type; }),
    col("created_by", "Created By", owner, { html: person }),
    col("created_at", "Created Time", function (r) { return F.fmtDate(r.created_at); }, { sortVal: function (r) { return r.created_at; } }),
    col("currency", "Currency", function () { return F.user().currency || "INR"; }, { hidden: true }),
    col("modified_by", "Modified By", owner, { hidden: true, html: person }),
    col("modified_at", "Modified Time", function (r) { return F.fmtDate(r.modified_at); }, { hidden: true, sortVal: function (r) { return r.modified_at; } }),
    col("owner", "PriceBooks Owner", owner, { hidden: true, html: person }),
    col("scheme", "Pricing Scheme", function (r) { return r.type === "Individual Items" ? r.pricing_scheme : ""; }, { hidden: true }),
    col("description", "Description", function (r) { return r.description || ""; }, { hidden: true })
  ];

  function views() {
    return [
      { label: "Active Price Books", test: function (r) { return r.is_active == 1; } },
      { label: "All Price Books", test: function () { return true; } },
      { label: "Inactive Price Books", test: function (r) { return r.is_active != 1; } }
    ];
  }

  function showList() {
    F.crumb(TITLE);
    listShown = true;
    if (!data.books.length) {
      listApi = null;
      $page.html('<div class="empty"><button type="button" class="link help_link">Help <i class="bi bi-question-circle"></i></button><div class="empty_box"><img src="../../../Assets/CataloguePricing/price-books-empty.svg" alt=""><div class="empty_text"><h1>Price Books</h1><p>Easily manage pricing for your services and parts. Apply global markups or markdowns, or set custom prices for individual items. Price Books help you maintain consistency, control margins, and speed up billing across all your field operations.</p><div class="empty_actions"><button type="button" class="btn green e_create">Create Price Book</button></div></div></div></div>');
      $page.find(".e_create").on("click", function () { bookForm(null); });
      $page.find(".help_link").on("click", F.help);
      return;
    }
    if (listApi) { listApi.draw(); return; }
    listApi = F.list($page, {
      key: "books", title: TITLE, id: "price_book_id", columns: COLUMNS, view: "All Price Books",
      rows: function () { return data.books; }, views: views,
      simple: ["name", "is_active"],
      filterFields: ["is_active", "name", "created_by", "created_at", "currency", "modified_by", "modified_at", "type", "owner", "scheme"],
      createHtml: '<button type="button" class="btn green l_create">Create</button>',
      bindCreate: function ($top) { $top.find(".l_create").on("click", function () { bookForm(null); }); },
      open: function (r) { tab = "Overview"; location.hash = "#/view/" + r.price_book_id; },
      remove: function (ids) {
        return F.api("book_delete", { ids: ids }).then(function () {
          return load().then(function () {
            F.toast(ids.length > 1 ? "Records deleted successfully." : "Record deleted successfully.");
            if (!data.books.length) showList();
          });
        });
      }
    });
  }

  /* ---------- create / edit ---------- */
  function bookForm(src) {
    var b = src ? src.book : {};
    var d = F.drawer(src ? "Edit Price Book" : "Create Price Book");
    var type = b.type || "All Items";
    var scheme = b.pricing_scheme || "Unit Pricing";
    var discount = b.include_discount == 1;
    var dir = b.percent_type || "Markup";
    var round = (src && b.type === "All Items" && b.round_off) || "No Rounding";
    var places = String(b.decimal_places || 1);
    // one group per product; unit pricing uses the first range only
    var groups = [], page = 1;
    function range(r) {
      return { start: r && r.start_qty != null ? String(Number(r.start_qty)) : "", end: r && r.end_qty != null ? String(Number(r.end_qty)) : "", rate: r ? String(Number(r.custom_rate)) : "", discount: r ? String(Number(r.discount)) : "" };
    }
    if (src) src.rows.forEach(function (r) {
      var g = groups.filter(function (x) { return x.id == r.item_id; })[0];
      if (!g) { g = { id: r.item_id, ranges: [] }; groups.push(g); }
      g.ranges.push(range(r));
    });

    d.$body.addClass("pb_form").html('<div class="sec_title">Price Books Information</div>' +
      '<div class="row"><label>Price Book Name</label><div class="field"><input class="inp req f_name" maxlength="255"><div class="err e_name" hidden></div></div></div>' +
      '<div class="row"><label>Description</label><div class="field"><textarea class="inp f_desc"></textarea></div></div>' +
      '<div class="row"><label>Price Book Type</label><div class="field wide"><div class="type_cards"><button type="button" class="type_card" data-t="All Items"><b>All Items</b><small>Mark up or mark down the rates of all items</small><i class="bi bi-check-circle-fill"></i></button><button type="button" class="type_card" data-t="Individual Items"><b>Individual Items</b><small>Customize the rate of each item</small><i class="bi bi-check-circle-fill"></i></button></div></div></div>' +
      '<div class="variant"></div>');
    var $b = d.$body, $v = $b.find(".variant");
    $b.find(".f_name").val(b.name || "");
    $b.find(".f_desc").val(b.description || "");
    var pct = src && b.type === "All Items" ? String(Number(b.percentage)) : "";
    function drawType() {
      $b.find(".type_card").each(function () { $(this).toggleClass("on", $(this).data("t") === type); });
      if (type === "All Items") drawAll(); else drawIndividual();
    }
    // like Zoho, the type and the pricing scheme cannot change once the price book is created
    $b.find(".type_card").on("click", function () { if (src) return; type = $(this).data("t"); drawType(); }).toggleClass("locked", !!src);

    function drawAll() {
      $v.html('<div class="row"><label>Percentage</label><div class="field"><div class="pct"><div class="dir"></div><input class="f_pct" inputmode="decimal"><em>%</em></div><div class="err e_pct" hidden></div></div></div>' +
        '<div class="row"><label>Round Off To</label><div class="field"><div class="w_round"></div><div class="err e_round" hidden></div><div class="examples"><button type="button" class="link view_ex">View Examples</button></div></div></div>' +
        '<div class="row places"><label>Decimal Places</label><div class="field"><div class="w_places"></div></div></div>');
      F.select($v.find(".dir"), { options: ["Markup", "Markdown"], value: dir, onChange: function (x) { dir = x; } });
      $v.find(".f_pct").val(pct).on("input", function () { pct = this.value; });
      F.select($v.find(".w_round"), { options: ROUNDING, value: round || null, search: true, required: true, onChange: function (x) { round = x; $v.find(".places").toggle(x === "Decimal Places"); } });
      F.select($v.find(".w_places"), { options: ["1", "2", "3", "4", "5", "6"], value: places, required: true, onChange: function (x) { places = x; } });
      $v.find(".places").toggle(round === "Decimal Places");
      $v.find(".view_ex").on("click", function () {
        var rows = [["Never Mind", "1000.678", "1000.678"], ["Nearest Whole No", "1000.678", "1001"], ["0.99", "1000.678", "1000.99"], ["0.50", "1000.678", "1000.50"], ["0.49", "1000.678", "1000.49"], ["Decimal Places", "--", "--"]];
        var $p = F.menu($(this), [{ label: "", keep: true, html: '<table class="ex_tbl"><caption>Rounding Examples</caption><thead><tr><th>Round Off No</th><th>Input Value</th><th>Round Value</th></tr></thead><tbody>' + rows.map(function (r) { return "<tr><td>" + r.join("</td><td>") + "</td></tr>"; }).join("") + "</tbody></table>" }]);
        $p.find(".pop_item").css({ padding: 0, background: "none", cursor: "default" });
      });
    }

    function itemName(id) {
      var it = data.items.filter(function (x) { return x.item_id == id; })[0];
      return it ? it.name : "";
    }
    function labels() {
      // product names are not unique, so repeated names get a numbered label
      var seen = {}, out = {};
      data.items.forEach(function (it) {
        seen[it.name] = (seen[it.name] || 0) + 1;
        out[it.item_id] = seen[it.name] > 1 ? it.name + " (" + seen[it.name] + ")" : it.name;
      });
      return out;
    }
    function drawIndividual() {
      var vol = scheme === "Volume Pricing";
      var pages = Math.max(1, Math.ceil(groups.length / PER_PAGE));
      if (page > pages) page = pages;
      $v.html('<div class="row"><label>Pricing Scheme</label><div class="field wide"><div class="pills"><button type="button" class="pill" data-s="Unit Pricing">Unit Pricing</button><button type="button" class="pill" data-s="Volume Pricing">Volume Pricing</button><i class="tip bi bi-info-circle" title="Choose Unit Pricing for a flat rate per unit, or Volume Pricing to apply tiered rates based on quantity ranges."></i></div></div></div>' +
        '<div class="row"><label>Discount</label><div class="field wide"><label class="check_line"><input type="checkbox" class="f_disc"> I want to include discount percentage for the items' + '</label>' + (discount ? '<p class="pb_note"><i class="bi bi-info-circle"></i><span>When a price list is applied, the discount percentage will be applied only if discount is enabled at the line-item level.</span></p>' : "") + '</div></div>' +
        '<div class="pb_sec"><h4>Service &amp; Parts Pricing</h4><span class="pb_pages"></span></div>' +
        '<div class="pb_tbl_wrap"><table class="pb_tbl"><thead><tr><th>Service / Parts</th><th>Sales Rate</th>' + (vol ? "<th>Start Quantity</th><th>End Quantity</th>" : "") + "<th>Custom Rate</th>" + (discount ? "<th>Discount (%)</th>" : "") + '<th></th></tr></thead><tbody></tbody></table></div>' +
        '<div class="err pb_err" hidden></div><button type="button" class="link pb_add"><i class="bi bi-plus-lg"></i> Add New Product</button>');
      $v.find(".pill").each(function () { $(this).toggleClass("on", $(this).data("s") === scheme); }).on("click", function () { if (src) return; scheme = $(this).data("s"); drawIndividual(); }).toggleClass("locked", !!src);
      $v.find(".f_disc").prop("checked", discount).on("change", function () { discount = this.checked; drawIndividual(); });
      var $pg = $v.find(".pb_pages");
      if (pages > 1 || src) {
        $pg.html('<span class="pager" style="display:inline-flex;margin-right:12px"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num"></span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></span>');
        $pg.find(".num").text(page);
        $pg.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; drawIndividual(); });
        $pg.find(".next").prop("disabled", page >= pages).on("click", function () { page++; drawIndividual(); });
      }
      $('<button type="button" class="link"><i class="bi bi-plus-lg"></i> Add New Page</button>').prop("disabled", groups.length < pages * PER_PAGE).appendTo($pg).on("click", function () {
        groups.push({ id: null, ranges: [range()] }); page = Math.ceil(groups.length / PER_PAGE); drawIndividual();
      });
      var $tb = $v.find("tbody"), cols = 4 + (vol ? 2 : 0) + (discount ? 1 : 0);
      if (!groups.length) $tb.append('<tr class="empty_row"><td colspan="' + cols + '">No services or parts added yet!</td></tr>');
      var names = labels();
      groups.slice((page - 1) * PER_PAGE, page * PER_PAGE).forEach(function (g) {
        var ranges = vol ? g.ranges : g.ranges.slice(0, 1);
        ranges.forEach(function (r, ri) {
          var $tr = $('<tr><td class="prod"></td><td class="rate"></td>' + (vol ? '<td><input class="inp q_start" inputmode="decimal"></td><td><input class="inp q_end" inputmode="decimal"></td>' : "") + '<td><span class="money"><em></em><input class="q_rate" inputmode="decimal"></span></td>' + (discount ? '<td><input class="inp q_disc" inputmode="decimal"></td>' : "") + '<td><button type="button" class="rm" aria-label="Remove line"><i class="bi bi-dash-circle"></i></button></td></tr>');
          if (!ri) {
            var taken = groups.filter(function (x) { return x !== g && x.id; }).map(function (x) { return String(x.id); });
            var opts = data.items.filter(function (it) { return taken.indexOf(String(it.item_id)) < 0; }).map(function (it) { return names[it.item_id]; });
            if (g.id) {
              var $chip = $('<span class="tag"><span></span><i class="bi bi-x"></i></span>');
              $chip.find("span").text(itemName(g.id));
              $chip.find("i").on("click", function () { g.id = null; drawIndividual(); });
              $tr.find(".prod").append($chip).css("padding-top", 11);
            } else {
              F.select($tr.find(".prod"), { options: opts, placeholder: "Search Service / Parts", search: true, onChange: function (n) {
                for (var id in names) if (names[id] === n) g.id = id;
                drawIndividual();
              } });
            }
            var it = data.items.filter(function (x) { return x.item_id == g.id; })[0];
            $tr.find(".rate").text(it ? F.money(it.unit_price) : "");
          }
          $tr.find(".money em").text(F.symbol());
          $tr.find(".q_rate").val(r.rate).on("input", function () { r.rate = this.value; });
          $tr.find(".q_start").val(r.start).on("input", function () { r.start = this.value; });
          $tr.find(".q_end").val(r.end).on("input", function () { r.end = this.value; });
          $tr.find(".q_disc").val(r.discount).on("input", function () { r.discount = this.value; });
          $tr.find(".rm").on("click", function () {
            if (vol && g.ranges.length > 1) g.ranges.splice(ri, 1); else groups.splice(groups.indexOf(g), 1);
            drawIndividual();
          });
          $tb.append($tr);
        });
        if (vol) {
          var $add = $('<tr class="range_add"><td colspan="2"></td><td colspan="' + (cols - 2) + '"><button type="button" class="link"><i class="bi bi-plus-lg"></i> Add New Range</button></td></tr>');
          $add.find("button").prop("disabled", g.ranges.length >= MAX_RANGES).on("click", function () {
            // the next range starts right after the previous one ends
            var next = range(), end = g.ranges[g.ranges.length - 1].end.trim();
            if (end !== "" && !isNaN(end)) next.start = String(Number(end) + 1);
            g.ranges.push(next); drawIndividual();
          });
          $tb.append($add);
        }
      });
      $v.find(".pb_add").on("click", function () {
        groups.push({ id: null, ranges: [range()] }); page = Math.ceil(groups.length / PER_PAGE); drawIndividual();
      });
    }
    drawType();

    function showErr(sel, msg) {
      var $e = $b.find(sel).text(msg).prop("hidden", false);
      $e[0].scrollIntoView({ block: "nearest" });
    }
    d.$save.on("click", function () {
      $b.find(".err").prop("hidden", true);
      var name = $b.find(".f_name").val().trim(), ok = true;
      if (!name) { showErr(".e_name", "Price Book Name is mandatory"); ok = false; }
      var payload = { id: src ? b.price_book_id : 0, name: name, description: $b.find(".f_desc").val(), type: type };
      if (type === "All Items") {
        var p = pct.trim();
        if (p === "") { showErr(".e_pct", "Percentage is mandatory"); ok = false; }
        else if (isNaN(p) || Number(p) < 0 || (dir === "Markdown" && Number(p) > 100)) { showErr(".e_pct", "Please enter a valid percentage"); ok = false; }
        if (!round) { showErr(".e_round", "Round Off To is mandatory"); ok = false; }
        $.extend(payload, { percent_type: dir, percentage: p, round_off: round, decimal_places: places });
      } else {
        var vol = scheme === "Volume Pricing", rows = [], msg = "";
        if (!groups.length) msg = "Add at least one service or part";
        groups.forEach(function (g) {
          if (!g.id) { msg = msg || "Select a service or part in every line"; return; }
          var prevEnd = null, list = vol ? g.ranges : g.ranges.slice(0, 1);
          if (list.length > MAX_RANGES) msg = msg || "A service or part can have up to " + MAX_RANGES + " quantity ranges";
          list.forEach(function (r, ri) {
            if (r.rate.trim() === "" || isNaN(r.rate) || Number(r.rate) < 0) msg = msg || "Enter a valid custom rate for " + itemName(g.id);
            if (discount && r.discount.trim() !== "" && (isNaN(r.discount) || r.discount < 0 || r.discount > 100)) msg = msg || "Discount should be between 0 and 100";
            if (vol) {
              // only the last range may have an empty end, which means "and above"
              var s = Number(r.start), open = r.end.trim() === "", e = open ? Infinity : Number(r.end);
              if (r.start.trim() === "" || isNaN(s) || isNaN(e) || s < 0) msg = msg || "Enter the start and end quantity for " + itemName(g.id);
              else if (open && ri < list.length - 1) msg = msg || "Only the last quantity range can have an empty End Quantity";
              else if (e < s) msg = msg || "End Quantity should be greater than Start Quantity";
              else if (prevEnd !== null && s <= prevEnd) msg = msg || "Quantity ranges of an item cannot overlap";
              else if (prevEnd !== null && s > prevEnd + 1) msg = msg || "Quantity ranges of an item must be continuous";
              prevEnd = e;
            }
            rows.push({ item_id: g.id, start_qty: r.start, end_qty: r.end, custom_rate: r.rate, discount: r.discount });
          });
        });
        if (msg) { showErr(".pb_err", msg); ok = false; }
        $.extend(payload, { pricing_scheme: scheme, include_discount: discount ? 1 : 0, rows: rows });
      }
      if (!ok) return;
      d.$save.prop("disabled", true);
      F.api("book_save", payload).then(function (res) {
        d.close();
        F.toast("Price Book " + (src ? "updated" : "created") + " successfully.");
        var wasEmpty = !listApi;
        load().then(function () {
          if (wasEmpty) showList(); else listApi.draw();
          if (location.hash === "#/view/" + res.id) route(); else { tab = "Overview"; location.hash = "#/view/" + res.id; }
        });
      }, function () { d.$save.prop("disabled", false); });
    });
  }

  /* ---------- record drawer ---------- */
  function kv(icon, label, value) {
    return '<div class="pv_kv"><div class="k"><i class="bi ' + icon + '"></i>' + label + '</div><div class="v">' + value + "</div></div>";
  }
  function showBook(res) {
    var b = res.book, u = F.user();
    var d = F.drawer("Price Book");
    d.$el.addClass("pb_view");
    d.$el.find(".x").on("click", function () { history.replaceState(null, "", "#/"); });
    d.$el.on("mousedown", function (e) {
      if (e.target === this) { d.close(); history.replaceState(null, "", "#/"); }
    });
    d.$body.html('<div class="pv_head"><div style="min-width:0"><div class="nm"></div><div class="own"><i class="bi bi-award"></i>' + esc(u.full_name) + '</div></div><span class="split"><button type="button" class="btn green b_edit">Edit</button><button type="button" class="btn green b_more" aria-label="More actions"><i class="bi bi-caret-down-fill"></i></button></span></div><div class="pv_tabs"></div><div class="pv_body"></div>');
    d.$body.find(".nm").text(b.name);
    d.$body.find(".b_edit").on("click", function () { bookForm(res); });
    d.$body.find(".b_more").on("click", function () {
      F.menu($(this).parent(), [
        { label: "Delete", fn: function () {
          F.confirm("Confirm Delete", "Are you sure to delete this record?", "Delete", function () {
            F.api("book_delete", { ids: [b.price_book_id] }).then(load).then(function () {
              F.toast("Price Book deleted successfully.");
              if (!data.books.length) listApi = null;
              location.hash = "#/";
            });
          });
        } },
        { label: b.is_active == 1 ? "Mark as Inactive" : "Mark as Active", fn: function () {
          F.api("book_active", { id: b.price_book_id }).then(load).then(function () {
            F.toast("Price Book marked as " + (b.is_active == 1 ? "inactive." : "active."));
            if (listApi) listApi.draw();
            route();
          });
        } }
      ], { align: "right" });
    });
    var individual = b.type === "Individual Items";
    if (!individual) tab = "Overview";
    function drawTab() {
      var $t = d.$body.find(".pv_tabs").empty();
      (individual ? ["Overview", "Services and parts"] : ["Overview"]).forEach(function (n) {
        $('<button type="button" class="pv_tab"></button>').text(n).toggleClass("on", n === tab).appendTo($t).on("click", function () { tab = n; drawTab(); });
      });
      var $p = d.$body.find(".pv_body").empty();
      if (tab === "Overview") {
        var info = kv("bi-toggle-on", "Is Active", b.is_active == 1 ? "true" : "false") + kv("bi-journal-bookmark", "Price Book Type", esc(b.type));
        if (individual) info += kv("bi-sliders", "Pricing Scheme", esc(b.pricing_scheme));
        else {
          info += kv("bi-percent", "Percentage", esc(b.percent_type + " " + Number(b.percentage) + " %"));
          info += kv("bi-bullseye", "Round Off To", esc(b.round_off + (b.round_off === "Decimal Places" ? " (" + b.decimal_places + ")" : "")));
        }
        if (b.description) info += kv("bi-text-left", "Description", esc(b.description));
        var who = function (when) { return '<span class="g">' + esc(u.full_name) + "</span><small>on " + F.fmtDate(when) + "</small>"; };
        $p.html('<div class="pv_card"><h4>Price Books Information</h4>' + info + '</div><div class="pv_card"><h4>Other Information</h4>' +
          kv("bi-person", "Owner", '<span class="g">' + esc(u.full_name) + "</span><small>" + esc(u.email) + "</small>") + kv("bi-person-plus", "Created By", who(b.created_at)) + kv("bi-person-gear", "Modified By", who(b.modified_at)) + "</div>");
      } else drawRows($p);
    }
    function drawRows($p) {
      var vol = b.pricing_scheme === "Volume Pricing", disc = b.include_discount == 1, page = 1;
      var pages = Math.max(1, Math.ceil(res.rows.length / PER_PAGE));
      function draw() {
        $p.html('<div class="pv_tools"><button type="button" class="link add"><i class="bi bi-plus-lg"></i> Add New Page</button><button type="button" class="btn edit">Edit</button></div><div class="pb_tbl_wrap"><table class="pb_tbl pv_tbl"><thead><tr><th>Service / Parts</th><th>Sales Rate</th>' + (vol ? "<th>Start Quantity</th><th>End Quantity</th>" : "") + "<th>Custom Rate</th>" + (disc ? '<th>Discount (%) <i class="tip bi bi-info-circle" title="When a price list is applied, the discount percentage will be applied only if discount is enabled at the line-item level."></i></th>' : "") + '</tr></thead><tbody></tbody></table></div><div class="pv_foot"><span>Total records : ' + res.rows.length + '</span><span class="pager"><button type="button" class="prev" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><span class="num">' + page + '</span><button type="button" class="next" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></span></div>');
        var $tb = $p.find("tbody");
        if (!res.rows.length) $tb.append('<tr class="empty_row"><td colspan="6">No services or parts added yet!</td></tr>');
        res.rows.slice((page - 1) * PER_PAGE, page * PER_PAGE).forEach(function (r) {
          var cells = [r.name, F.money(r.unit_price)];
          if (vol) cells.push(Number(r.start_qty), r.end_qty === null ? "" : Number(r.end_qty));
          cells.push(F.money(r.custom_rate));
          if (disc) cells.push(Number(r.discount));
          $tb.append("<tr>" + cells.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>");
        });
        $p.find(".add, .edit").on("click", function () { bookForm(res); });
        $p.find(".prev").prop("disabled", page <= 1).on("click", function () { page--; draw(); });
        $p.find(".next").prop("disabled", page >= pages).on("click", function () { page++; draw(); });
      }
      draw();
    }
    drawTab();
  }

  /* ---------- routing ---------- */
  function route() {
    F.closeMenu();
    $(".drawer_wrap, .modal_wrap").remove();
    var m = /^#\/view\/(\d+)$/.exec(location.hash);
    if (!listShown || !listApi || !m) showList();
    if (m) {
      F.api("book", { id: m[1] }, { get: true }).then(showBook, function () { history.replaceState(null, "", "#/"); });
    }
  }

  F.init(TITLE, function () {
    load().then(function () {
      $(window).on("hashchange", route);
      route();
    });
  });
})(jQuery);

});
