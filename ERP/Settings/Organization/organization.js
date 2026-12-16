// Setup > General > Organization Details (tabs: Organization Details, Fiscal Year)
(function ($, F, S, D) {
  "use strict";

  var HELP = "https://www.zoho.com/fsm/help/";
  var DEFAULT_PROFILES = ["Administrator (Default)", "Dispatcher (Default)"];
  var HOURS_LABEL = { "24x7": "24 Hours X 7 days", "24x5": "24 Hours X 5 days", custom: "Custom Hours" };
  var data = null;

  function esc(s) { return F.esc(s); }
  function dash(v) { return v ? esc(v) : "--"; }

  function load() {
    return F.api("org", {}, { get: true }).then(function (res) { data = res; }, function (res) {
      if (res && res.no_business) location.replace("../../../Web/GettingStarted/welcome.html");
    });
  }
  function tab() { return location.hash === "#fiscal" ? "fiscal" : "details"; }

  function render() {
    var t = tab();
    document.title = (t === "fiscal" ? "Fiscal Year" : "Organization Details") + " - Zoho FSM";
    $("#page").html('<div class="set_card"><nav class="set_tabs"><a href="#details" class="' + (t === "details" ? "on" : "") + '">Organization Details</a><a href="#fiscal" class="' + (t === "fiscal" ? "on" : "") + '">Fiscal Year</a></nav><div class="tab_body" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>');
    if (t === "fiscal") fiscalView(); else detailsView();
  }

  /* ================= Organization Details ================= */
  function addressLines(b, s) {
    var lines = [];
    if (s.street) lines.push(s.street);
    var cityLine = [s.city, [b.state, s.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (cityLine) lines.push(cityLine);
    if (b.country) lines.push(b.country);
    return lines;
  }
  function kv(k, v, raw) { return '<div class="kv"><span class="k">' + esc(k) + '</span><span class="v">' + (raw === undefined ? dash(v) : raw) + "</span></div>"; }
  function section(key, title, body, extra) {
    return '<div class="org_sec" data-sec="' + key + '"><div class="org_sec_head"><span class="tg"><i class="bi bi-caret-down-fill"></i>' + esc(title) + "</span>" + (extra || "") + '</div><div class="org_sec_body">' + body + "</div></div>";
  }
  function hoursSummary(s) {
    if (!s.hours) return "";
    var h = s.hours, out = kv("Business Hours", HOURS_LABEL[s.hours_type]);
    out += kv("Week Starts On", s.week_start);
    if (s.hours_type !== "24x7") out += kv("Business Days", h.days.join(", "));
    if (s.hours_type === "custom") {
      if (s.timing_mode === "same") out += kv("Business Timing", h.start + " - " + h.end);
      else out += kv("Business Timing", "", h.days.map(function (d) { return esc(d + ": " + h.per_day[d].start + " - " + h.per_day[d].end); }).join("<br>"));
    }
    return out;
  }

  function detailsView() {
    var b = data.business, s = data.settings, cur = data.currency;
    var industry = b.industry_type ? b.industry_type + " (" + b.industry + ")" : "";
    var addr = addressLines(b, s);
    var profiles = DEFAULT_PROFILES.map(function (p) { return '<span class="chip">' + esc(p) + "</span>"; }).concat(s.profiles.map(function (p) {
      return '<span class="chip">' + esc(p) + '<button type="button" class="rm_profile" data-p="' + esc(p) + '" aria-label="Remove ' + esc(p) + '"><i class="bi bi-x-lg"></i></button></span>';
    })).join("");

    var html = '<div class="org_head"><div class="logo_box' + (s.has_logo ? " has" : "") + '" title="' + (s.has_logo ? esc(s.logo_name) : "Add Logo") + '">' +
      (s.has_logo ? '<img alt="Organization logo" src="../api.php?action=logo&t=' + Date.now() + '"><div class="lb_tools"><button type="button" id="logo_change" aria-label="Change logo"><i class="bi bi-pencil"></i></button><button type="button" id="logo_delete" aria-label="Delete logo"><i class="bi bi-trash"></i></button></div>'
        : '<i class="bi bi-buildings bld"></i><span class="add">Add Logo</span>') +
      '</div><input type="file" id="logo_file" accept=".jpg,.jpeg,.png,.gif,.bmp" hidden>' +
      '<div class="org_title"><h2>Organization Profile</h2><p>Summary of your Organization. You can set up your organization details, address and locale preferences over here, which will reflect in the documents like estimates, Service Reports and invoices.</p></div>' +
      '<div class="org_actions"><a class="help_q" href="' + HELP + '" target="_blank" rel="noopener"><i class="bi bi-question-circle"></i>Help</a><button type="button" class="btn green set_btn" id="org_edit">Edit</button></div></div>';

    html += '<div class="set_scroll"><div class="org_body">' +
      section("basic", "Basic Information", kv("Company Name", b.business_name) + kv("Industry", industry) + kv("Website", s.website) + kv("Phone", s.phone) + kv("Mobile", s.mobile) + kv("Fax", s.fax)) +
      section("location", "Location Information", addr.length ? kv("Address", "", addr.map(esc).join("<br>")) : '<div class="kv"><span class="k">Address</span><span class="v none">No Location Information</span></div>') +
      section("pref", "Preference", kv("Currency", cur.name + " - " + cur.code) + kv("Time Zone", S.tzLabel(b.timezone)) + kv("Date Format", s.date_format) + kv("Time Format", s.time_format) + kv("Distance Unit", s.distance_unit)) +
      section("hours", "Business Hours Details", hoursSummary(s), '<button type="button" class="link" id="hours_cfg">Configure</button>') +
      section("profiles", "Profiles", '<p class="org_note">The time zone switching option allows users to switch to a different time zone temporarily. Add the profiles whose users you want to provide access to the time zone switching option.</p><div class="chips">' + profiles + "</div>",
        s.profiles.length < D.PROFILES.length ? '<button type="button" class="link" id="add_profile">Add Profile</button>' : "") +
      '<div class="org_delete"><button type="button" class="btn danger set_btn" id="org_delete">Delete Zoho FSM Organization</button></div></div></div>';

    var $body = $(".tab_body").html(html);
    $body.find(".org_sec_head .tg").on("click", function () { $(this).closest(".org_sec").toggleClass("closed"); });
    $body.find("#org_edit").on("click", editCompany);
    $body.find("#hours_cfg").on("click", businessHours);
    $body.find("#add_profile").on("click", addProfile);
    $body.find(".rm_profile").on("click", function () {
      var p = $(this).data("p");
      saveProfiles(s.profiles.filter(function (x) { return x !== p; }), "Profile removed");
    });
    $body.find("#org_delete").on("click", deleteOrg);

    var $file = $body.find("#logo_file");
    $body.find(".logo_box").on("click", function (e) { if (!s.has_logo && !$(e.target).closest("button").length) $file.trigger("click"); });
    $body.find("#logo_change").on("click", function () { $file.trigger("click"); });
    $body.find("#logo_delete").on("click", function () {
      F.confirm("Delete Logo", "Are you sure you want to delete the organization logo?", "Delete", function () {
        F.api("logo_delete").then(function () { F.toast("Logo deleted"); refresh(); });
      });
    });
    $file.on("change", function () {
      var f = this.files[0];
      this.value = "";
      if (!f) return;
      if (!/\.(jpe?g|png|gif|bmp)$/i.test(f.name)) { F.toast("Upload a logo of type jpg, jpeg, png, gif or bmp", true); return; }
      if (f.size > 1024 * 1024) { F.toast("Logo size should not exceed 1 MB", true); return; }
      F.api("logo_upload", {}, { files: [f] }).then(function () { F.toast("Logo updated"); refresh(); });
    });
  }

  function refresh() { return load().then(render); }

  /* ---------- Edit Company drawer ---------- */
  function editCompany() {
    var b = data.business, s = data.settings;
    var d = S.drawer("Edit Company");
    var inp = function (name, val, req) { return '<input class="inp' + (req ? " req" : "") + '" name="' + name + '" maxlength="' + (name === "company" ? 150 : name === "website" || name === "street" ? 255 : name === "zip" ? 20 : name === "city" || name === "state" ? 100 : 30) + '" value="' + esc(val || "") + '">'; };
    d.$body.html(
      '<div class="dsec">Basic Information</div>' +
      S.row("Company Name", inp("company", b.business_name, true)) +
      S.row("Industry", '<div class="radios"><label><input type="radio" name="industry" value="Residential"' + (b.industry === "Residential" ? " checked" : "") + '>Residential</label><label><input type="radio" name="industry" value="Commercial"' + (b.industry === "Commercial" ? " checked" : "") + '>Commercial</label></div><div class="sub" id="f_type"></div>') +
      S.row("Website", inp("website", s.website)) + S.row("Phone", inp("phone", s.phone)) + S.row("Mobile", inp("mobile", s.mobile)) + S.row("Fax", inp("fax", s.fax)) +
      '<div class="dsec">Location Information</div>' +
      S.row("Business Location", '<div id="f_country"></div>') + S.row("Street", inp("street", s.street)) + S.row("City", inp("city", s.city)) + S.row("State", inp("state", b.state)) + S.row("Zip Code", inp("zip", s.zip)) +
      '<div class="dsec">Preference</div>' +
      S.row("Time Zone", '<div id="f_tz"></div>') + S.row("Date Format", '<div id="f_date"></div>') + S.row("Time Format", '<div id="f_time"></div>') + S.row("Distance Unit", '<div id="f_dist"></div>')
    );
    var $b = d.$body, typeSel = null;
    function drawType(keep) {
      var ind = $b.find("[name=industry]:checked").val();
      var $h = $b.find("#f_type");
      if (!ind) { $h.empty(); typeSel = null; return; }
      var list = D.INDUSTRIES[ind];
      typeSel = F.select($h, { options: list, value: keep && list.indexOf(b.industry_type) >= 0 ? b.industry_type : null, search: true });
    }
    drawType(true);
    $b.find("[name=industry]").on("change", function () { drawType(false); });
    var country = F.select($b.find("#f_country"), { options: D.COUNTRIES, value: b.country || null, search: true });
    var tz = S.keyedSelect($b.find("#f_tz"), { items: D.TIMEZONES.map(function (z) { return { label: z.label, value: z.id }; }), value: b.timezone, search: true });
    var date = F.select($b.find("#f_date"), { options: D.DATE_FORMATS, value: s.date_format, search: true });
    var time = F.select($b.find("#f_time"), { options: D.TIME_FORMATS, value: s.time_format, search: true });
    var dist = F.select($b.find("#f_dist"), { options: D.DISTANCE_UNITS, value: s.distance_unit, search: true });
    $b.find("[name=company]").trigger("focus");

    d.$save.on("click", function () {
      S.clearErrors($b);
      var v = function (n) { return $.trim($b.find("[name=" + n + "]").val()); };
      var payload = {
        company: v("company"), industry: $b.find("[name=industry]:checked").val() || "", industry_type: typeSel ? typeSel.get() : "",
        website: v("website"), phone: v("phone"), mobile: v("mobile"), fax: v("fax"),
        country: country.get(), street: v("street"), city: v("city"), state: v("state"), zip: v("zip"),
        timezone: tz.get(), date_format: date.get(), time_format: time.get(), distance_unit: dist.get()
      };
      if (!payload.company) { S.showError($b.find("[name=company]"), "Company Name is mandatory"); $b.find("[name=company]").trigger("focus"); return; }
      d.$save.prop("disabled", true);
      F.api("org_save", payload).then(function () {
        d.close(); F.toast("Organization details updated"); refresh();
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field) {
          var map = { timezone: tz.$el, date_format: date.$el, time_format: time.$el, distance_unit: dist.$el, country: country.$el, industry: $b.find(".radios").first(), industry_type: typeSel ? typeSel.$el : $b.find(".radios").first() };
          var $f = map[res.field] || $b.find("[name=" + res.field + "]");
          if ($f.length) { $(".toast").remove(); S.showError($f, res.message); $f.trigger("focus"); }
        }
      });
    });
  }

  /* ---------- Business Hours drawer ---------- */
  function businessHours() {
    var s = data.settings, h = s.hours || { days: [], start: null, end: null, per_day: {} };
    var slots = S.timeSlots();
    var d = S.drawer("Business Hours");
    d.$body.html('<div class="dsec">Business Hours Details</div>' +
      S.row("Business Hours", '<div class="radios col">' + ["24x7", "24x5", "custom"].map(function (k) {
        return '<label><input type="radio" name="htype" value="' + k + '"' + ((s.hours ? s.hours_type : "24x7") === k ? " checked" : "") + ">" + HOURS_LABEL[k] + "</label>";
      }).join("") + "</div>") +
      S.row("Week Starts On", '<div id="f_week"></div>') +
      '<div id="h_timing"></div><div id="h_days"></div>');
    var $b = d.$body;
    var week = F.select($b.find("#f_week"), { options: D.WEEKDAYS, value: s.week_start || null, placeholder: "Select Weekday", search: true });
    var state = {
      days: h.days.slice(), mode: s.hours ? s.timing_mode : "same",
      start: h.start || "09:00 AM", end: h.end || "06:00 PM", per: $.extend(true, {}, h.per_day)
    };
    var sameSel = {}, perSel = {};
    function type() { return $b.find("[name=htype]:checked").val(); }
    function draw() {
      var t = type();
      var $t = $b.find("#h_timing").empty(), $d = $b.find("#h_days").empty();
      sameSel = {}; perSel = {};
      if (t === "24x7") return;
      if (t === "custom") {
        $t.html(S.row("Business Timing", '<div class="radios col"><label><input type="radio" name="hmode" value="same"' + (state.mode === "same" ? " checked" : "") + '>Same Hours Everyday</label>' +
          (state.mode === "same" ? '<div class="same_times"><div id="t_start"></div><div id="t_end"></div></div>' : "") +
          '<label><input type="radio" name="hmode" value="different"' + (state.mode === "different" ? " checked" : "") + ">Different Hours Everyday</label></div>"));
        if (state.mode === "same") {
          sameSel.start = F.select($t.find("#t_start"), { options: slots, value: state.start, search: true, onChange: function (v) { state.start = v; } });
          sameSel.end = F.select($t.find("#t_end"), { options: slots, value: state.end, search: true, onChange: function (v) { state.end = v; } });
        }
        $t.find("[name=hmode]").on("change", function () { state.mode = this.value; draw(); });
      }
      if (t === "custom" && state.mode === "different") {
        $d.html(S.row("Business Days", '<div class="day_rows">' + D.WEEKDAYS.map(function (day) {
          return '<div class="day_row"><label><input type="checkbox" value="' + day + '"' + (state.days.indexOf(day) >= 0 ? " checked" : "") + ">" + day + '</label><div class="time_pair"><div class="ts" data-day="' + day + '" data-k="start"></div><div class="ts" data-day="' + day + '" data-k="end"></div></div></div>';
        }).join("") + "</div>"));
        $d.find(".ts").each(function () {
          var day = $(this).data("day"), k = $(this).data("k");
          state.per[day] = state.per[day] || { start: "09:00 AM", end: "06:00 PM" };
          perSel[day + k] = F.select($(this), { options: slots, value: state.per[day][k], search: true, onChange: function (v) { state.per[day][k] = v; } });
        });
      } else {
        $d.html(S.row("Business Days", '<div class="days">' + D.WEEKDAYS.map(function (day) {
          return '<label><input type="checkbox" value="' + day + '"' + (state.days.indexOf(day) >= 0 ? " checked" : "") + ">" + day + "</label>";
        }).join("") + "</div>"));
      }
      $d.find("input[type=checkbox]").on("change", function () {
        var day = this.value, i = state.days.indexOf(day);
        if (this.checked && i < 0) state.days.push(day);
        if (!this.checked && i >= 0) state.days.splice(i, 1);
      });
    }
    $b.find("[name=htype]").on("change", draw);
    draw();

    d.$save.on("click", function () {
      S.clearErrors($b);
      var t = type();
      var days = D.WEEKDAYS.filter(function (x) { return state.days.indexOf(x) >= 0; });
      if (t !== "24x7" && !days.length) { S.showError($b.find("#h_days .days, #h_days .day_rows").first(), "Please select the business days"); return; }
      var per = {};
      days.forEach(function (x) { per[x] = state.per[x] || { start: "09:00 AM", end: "06:00 PM" }; });
      d.$save.prop("disabled", true);
      F.api("hours_save", { type: t, week_start: week.get(), mode: state.mode, days: days, start: state.start, end: state.end, per_day: per }).then(function () {
        d.close(); F.toast("Business hours updated"); refresh();
      }, function (res) {
        d.$save.prop("disabled", false);
        if (res && res.field === "start" && sameSel.start) { $(".toast").remove(); S.showError(sameSel.start.$el.closest(".same_times"), res.message); }
        else if (res && res.field === "days") { $(".toast").remove(); S.showError($b.find("#h_days .days, #h_days .day_rows").first(), res.message); }
      });
    });
  }

  /* ---------- Profiles ---------- */
  function saveProfiles(list, msg) {
    return F.api("profiles_save", { profiles: list }).then(function () { F.toast(msg); refresh(); });
  }
  function addProfile() {
    var have = data.settings.profiles;
    var left = D.PROFILES.filter(function (p) { return have.indexOf(p) < 0; });
    var m = F.modal('<h3>Add Profile</h3><p>Select the profiles that should have access to the time zone switching option.</p><div class="field" style="margin-top:12px"><div id="m_prof"></div></div>', "Add", { wide: true });
    var sel = F.select(m.$el.find("#m_prof"), { options: left, multi: true, search: true, onChange: function () { m.$el.find(".err").remove(); } });
    m.ok(function () {
      var picked = sel.get();
      if (!picked.length) { S.showError(sel.$el, "Please select a profile"); return; }
      m.close();
      saveProfiles(have.concat(picked), picked.length > 1 ? "Profiles added" : "Profile added");
    });
  }

  /* ---------- Delete organization ---------- */
  function deleteOrg() {
    var m = F.modal('<h3>Delete Zoho FSM Organization</h3><p>This permanently deletes the organization with its services, parts, price books, currencies, service locations and settings. This cannot be undone.</p><p style="margin-top:10px">Type <b>DELETE</b> to confirm.</p><div class="field" style="margin-top:8px"><input class="inp" id="del_confirm" autocomplete="off"></div>', "Delete", { wide: true });
    m.$el.find(".m_ok").removeClass("green").addClass("danger");
    m.$el.find("#del_confirm").trigger("focus");
    m.ok(function () {
      var $i = m.$el.find("#del_confirm");
      S.clearErrors(m.$el);
      if ($.trim($i.val()) !== "DELETE") { S.showError($i, "Type DELETE to confirm"); return; }
      F.api("org_delete", { confirm: "DELETE" }).then(function () {
        sessionStorage.removeItem("fsm_setup_back");
        location.replace("../../../Web/GettingStarted/welcome.html");
      });
    });
  }

  /* ================= Fiscal Year ================= */
  function fmtShort(d) { return F.fmtDay(d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate()); }
  function formatById(id) { return D.FISCAL_FORMATS.filter(function (f) { return f.id === id; })[0] || D.FISCAL_FORMATS[0]; }
  // weeks per period of a custom fiscal year (12 or 13 periods)
  function periodWeeks(f) {
    if (f.weeks) return f.weeks;
    var out = [];
    f.quarters.forEach(function (n) { for (var i = 0; i < n; i++) out.push(4); });
    return out;
  }
  function quarterOf(f, index) {
    var sizes = f.quarters || [3, 3, 3, 3], acc = 0;
    for (var q = 0; q < sizes.length; q++) { acc += sizes[q]; if (index < acc) return { q: q + 1, p: index - (acc - sizes[q]) + 1 }; }
    return { q: 4, p: 1 };
  }
  // the custom fiscal year that is running today
  function fiscalStart(day, month) {
    var m = D.MONTHS.indexOf(month), now = new Date(), y = now.getFullYear();
    var start = new Date(y, m, day);
    if (start > now) start = new Date(y - 1, m, day);
    return start;
  }
  function periods(cfg) {
    var f = formatById(cfg.format), weeks = periodWeeks(f), start = fiscalStart(cfg.day, cfg.month), out = [], cur = new Date(start);
    weeks.forEach(function (w, i) {
      var s = new Date(cur), e = new Date(cur);
      e.setDate(e.getDate() + w * 7 - 1);
      out.push({ n: i + 1, start: s, end: e, qp: quarterOf(f, i) });
      cur.setDate(cur.getDate() + w * 7);
    });
    var year = cfg.display === "end" ? out[out.length - 1].end.getFullYear() : start.getFullYear();
    return { list: out, year: year };
  }
  function periodName(p, cfg, year) {
    return cfg.period === "Number by Quarter" ? "Q" + p.qp.q + " P" + p.qp.p + " " + year : "P" + p.n + " " + year;
  }

  function fiscalView() {
    var s = data.settings;
    var rows = '<div class="r"><span class="k">Fiscal Year Type</span>' + (s.fiscal_type === "custom" ? "Custom Fiscal Year" : "Standard Fiscal Year") + "</div>";
    if (s.fiscal_type === "custom") {
      rows += '<div class="r"><span class="k">Format</span>' + esc(s.fiscal_format) + "</div>" +
        '<div class="r"><span class="k">Start Date</span>' + esc(s.fiscal_start_day + " " + s.fiscal_start_month) + "</div>" +
        '<div class="r"><span class="k">Display Fiscal Year</span>' + (s.fiscal_display === "end" ? "Ending Year" : "Starting Year") + "</div>" +
        '<div class="r"><span class="k">Period display option</span>' + esc(s.fiscal_period_display) + "</div>";
    } else {
      rows += '<div class="r"><span class="k">Fiscal Year begins in</span>' + esc(s.fiscal_month) + "</div>";
    }
    rows += '<div class="r"><span class="k">Set by</span>' + (s.fiscal_set_by ? esc(s.fiscal_set_by) + " (" + esc(F.fmtDay(s.fiscal_set_at)) + ")" : "-") + "</div>";
    $(".tab_body").html('<div class="set_scroll"><div class="fy"><h3>Fiscal Year</h3><div class="fy_top"><p>A defined accounting period can be set to measure financial performance and reporting.</p><button type="button" class="btn green set_btn" id="fy_manage">Manage Fiscal Year</button></div><div class="fy_box">' + rows + "</div></div></div>");
    $("#fy_manage").on("click", fiscalForm);
  }

  function fiscalForm() {
    var s = data.settings;
    var cfg = {
      type: s.fiscal_type, month: s.fiscal_month, format: s.fiscal_format, day: +s.fiscal_start_day, startMonth: s.fiscal_start_month,
      display: s.fiscal_display, period: s.fiscal_period_display, surplus: +s.fiscal_surplus === 1
    };
    var initial = JSON.stringify(cfg);
    var $tb = $(".tab_body").html('<div class="fy_form"><div class="set_scroll"><div class="fy_form_head"><h3>Manage Fiscal Year</h3><button type="button" class="btn green set_btn" id="fy_cal" hidden>Preview in Calendar</button></div><div id="fy_fields"></div></div>' +
      '<div class="fy_foot"><button type="button" class="btn green set_btn" id="fy_save" disabled>Save</button><button type="button" class="btn set_btn" id="fy_cancel">Cancel</button></div></div>');
    function changed() { $("#fy_save").prop("disabled", JSON.stringify(cfg) === initial); }
    function maxDay() { return new Date(2023, D.MONTHS.indexOf(cfg.startMonth) + 1, 0).getDate(); }
    function draw() {
      var html = '<div class="frow"><span class="lbl">Fiscal Year Type</span><div class="field"><div class="radios"><label><input type="radio" name="fytype" value="standard"' + (cfg.type === "standard" ? " checked" : "") + '>Standard Fiscal Year</label><label><input type="radio" name="fytype" value="custom"' + (cfg.type === "custom" ? " checked" : "") + ">Custom Fiscal Year</label></div></div></div>";
      if (cfg.type === "standard") {
        html += '<div class="frow"><label>Fiscal Year begins in</label><div class="field"><div id="fy_month"></div></div></div>';
      } else {
        var f = formatById(cfg.format), pr = periods({ format: cfg.format, day: cfg.day, month: cfg.startMonth, display: cfg.display, period: cfg.period });
        var names = pr.list.map(function (p) { return periodName(p, cfg, pr.year); }), lines = [], i = 0;
        (f.quarters || [3, 3, 3, 3]).forEach(function (n) { lines.push(names.slice(i, i + n).join(", ")); i += n; });
        html += '<div class="frow"><label>Format</label><div class="field"><div id="fy_format"></div><div class="fy_desc"><b>' + esc(f.title) + "</b>" + f.lines.map(esc).join("<br>") + "</div></div></div>" +
          '<div class="frow"><label>Start Date</label><div class="field"><div class="two"><div id="fy_day"></div><div id="fy_smonth"></div></div></div></div>' +
          '<div class="fy_sec">Display Options</div>' +
          '<div class="frow"><span class="lbl">Display Fiscal Year Based on Q-YYYY</span><div class="field"><div class="radios"><label><input type="radio" name="fydisp" value="start"' + (cfg.display === "start" ? " checked" : "") + '>Starting Year</label><label><input type="radio" name="fydisp" value="end"' + (cfg.display === "end" ? " checked" : "") + ">Ending Year</label></div></div></div>" +
          '<div class="frow"><label>Period display option</label><div class="field"><div id="fy_period"></div><div class="fy_desc"><b>Preview</b>' + lines.map(esc).join("<br>") + "</div></div></div>" +
          '<div class="frow"><span class="lbl">Surplus week add-on option</span><div class="field"><p class="fy_note">Since each fiscal year in ' + esc(cfg.format) + " format will include only 364days, left out day in each year can be accumulated in 6th year and added as an extra week in any quarter or period.</p>" +
          '<label class="check_line"><input type="checkbox" id="fy_surplus"' + (cfg.surplus ? " checked" : "") + ">Add Surplus Week</label></div></div>";
      }
      var $f = $("#fy_fields").html(html);
      $("#fy_cal").prop("hidden", cfg.type !== "custom");
      $f.find("[name=fytype]").on("change", function () { cfg.type = this.value; draw(); changed(); });
      if (cfg.type === "standard") {
        F.select($f.find("#fy_month"), { options: D.MONTHS, value: cfg.month, search: true, onChange: function (v) { cfg.month = v; changed(); } });
      } else {
        F.select($f.find("#fy_format"), { options: D.FISCAL_FORMATS.map(function (x) { return x.id; }), value: cfg.format, search: true, onChange: function (v) { cfg.format = v; draw(); changed(); } });
        var days = [];
        for (var n = 1; n <= maxDay(); n++) days.push(String(n));
        F.select($f.find("#fy_day"), { options: days, value: String(cfg.day), search: true, onChange: function (v) { cfg.day = +v; draw(); changed(); } });
        F.select($f.find("#fy_smonth"), { options: D.MONTHS, value: cfg.startMonth, search: true, onChange: function (v) { cfg.startMonth = v; if (cfg.day > maxDay()) cfg.day = maxDay(); draw(); changed(); } });
        $f.find("[name=fydisp]").on("change", function () { cfg.display = this.value; draw(); changed(); });
        F.select($f.find("#fy_period"), { options: ["Number by Year", "Number by Quarter"], value: cfg.period, search: true, onChange: function (v) { cfg.period = v; draw(); changed(); } });
        $f.find("#fy_surplus").on("change", function () { cfg.surplus = this.checked; changed(); });
      }
    }
    draw();
    $("#fy_cancel").on("click", fiscalView);
    $("#fy_cal").on("click", function () {
      var pr = periods({ format: cfg.format, day: cfg.day, month: cfg.startMonth, display: cfg.display, period: cfg.period }), lastQ = 0, rows = "";
      pr.list.forEach(function (p) {
        if (p.qp.q !== lastQ) { lastQ = p.qp.q; rows += '<tr class="q"><td colspan="3">Quarter ' + p.qp.q + "</td></tr>"; }
        rows += "<tr><td>" + esc(periodName(p, cfg, pr.year)) + "</td><td>" + esc(fmtShort(p.start)) + "</td><td>" + esc(fmtShort(p.end)) + "</td></tr>";
      });
      var m = F.modal('<h3>Preview in Calendar</h3><p style="margin-bottom:12px">Fiscal year ' + pr.year + " in " + esc(cfg.format) + ' format</p><div class="cal_list"><table><thead><tr><th>Period</th><th>Start Date</th><th>End Date</th></tr></thead><tbody>' + rows + "</tbody></table></div>", "Close", { wide: true });
      m.$el.find(".m_cancel").remove();
      m.ok(function () { m.close(); });
    });
    $("#fy_save").on("click", function () {
      var $b = $(this).prop("disabled", true);
      var payload = cfg.type === "standard" ? { type: "standard", month: cfg.month } :
        { type: "custom", format: cfg.format, day: cfg.day, start_month: cfg.startMonth, display: cfg.display, period: cfg.period, surplus: cfg.surplus };
      F.api("fiscal_save", payload).then(function () {
        F.toast("Fiscal year updated");
        load().then(fiscalView);
      }, function () { $b.prop("disabled", false); });
    });
  }

  S.init("Organization Details", function () {
    return load().then(function () {
      render();
      $(window).on("hashchange", render);
    });
  });
})(jQuery, FSM, SETUP, SETTINGS_DATA);
