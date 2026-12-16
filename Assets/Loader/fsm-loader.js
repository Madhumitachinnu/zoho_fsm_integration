// Zoho FSM page loader.
// "start" : full white page, the van is drawn and "Zoho FSM" slides in (entering the app, reload).
// "content": sidebar and top bar stay, a small van loader sits in the content area (moving between app pages).
// The loader hides itself when the page makes <body> visible (both app shells already do that when ready).
// Include it as the first thing inside <body>.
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
  try { fromApp = new URL(document.referrer).pathname.indexOf("/ERP/") > -1 && new URL(document.referrer).origin === location.origin; } catch (e) {}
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
  var shell = !!document.querySelector('link[href*="shell.css"]');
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
