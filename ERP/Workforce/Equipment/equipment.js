// Equipment module (front end only). Data is kept in the browser's localStorage for now,
// so the screens can be used without a backend.

(function () {

  var STORE_KEY = "zfsm_equipments";
  var OWNER = { name: "Madhumita chinnusamy", email: "madhumitachinnusamy@gmail.com" };
  var DEFAULT_TERRITORY = "field service";
  var TERRITORIES = ["field service", "North Zone", "South Zone", "East Zone", "West Zone"];

  var STATUS_LIST = ["Active", "Inactive", "Out of Service", "Under Maintenance"];
  var TYPE_LIST = ["Power Tools", "Vehicle"];
  var WARRANTY_LIST = ["Active", "Expired"];
  var VIEWS = ["All Equipment"].concat(STATUS_LIST);

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MON_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // all the columns of the list, "show" is the default visibility
  var COLUMNS = [
    { key: "name", label: "Equipment Name", show: true, fixed: true },
    { key: "description", label: "Description", show: true },
    { key: "status", label: "Status", show: true },
    { key: "type", label: "Type", show: true },
    { key: "serial", label: "Serial Number", show: true },
    { key: "model", label: "Model Number", show: true },
    { key: "warrantyStatus", label: "Warranty Status", show: false },
    { key: "warrantyExpiry", label: "Warranty Expiry Date", show: false },
    { key: "purchaseDate", label: "Purchase Date", show: false },
    { key: "owner", label: "Equipment Owner", show: false },
    { key: "createdBy", label: "Created By", show: true },
    { key: "created", label: "Created Time", show: true },
    { key: "modified", label: "Modified Time", show: false }
  ];

  var state = {
    view: "All Equipment",
    filters: { name: "", status: "", type: "", serial: "", model: "", warrantyStatus: "" },
    advanced: false,
    advRows: [{ field: "name", op: "contains", value: "" }],
    sortKey: "created",
    sortDir: "desc",
    page: 1,
    perPage: 10,
    picked: {},
    columns: COLUMNS.map(function (c) { return c.show; })
  };

  var editingId = null;

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }

  function esc(text) {
    return String(text == null ? "" : text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; }
  }
  function save(list) { localStorage.setItem(STORE_KEY, JSON.stringify(list)); }
  function find(id) { return load().filter(function (e) { return e.id === id; })[0]; }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function toIso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fromIso(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmtDate(iso) {
    if (!iso) return "";
    var d = fromIso(iso);
    return MON_SHORT[d.getMonth()] + " " + pad(d.getDate()) + ", " + d.getFullYear();
  }
  function fmtDateTime(ts) {
    if (!ts) return "";
    var d = new Date(ts), h = d.getHours(), ap = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return MON_SHORT[d.getMonth()] + " " + pad(d.getDate()) + ", " + d.getFullYear() + " " + pad(h) + ":" + pad(d.getMinutes()) + " " + ap;
  }
  function fmtTime(ts) {
    var d = new Date(ts), h = d.getHours(), ap = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return pad(h) + ":" + pad(d.getMinutes()) + " " + ap;
  }
  function dayKey(ts) { return toIso(new Date(ts)); }

  function toast(message, isError) {
    var t = $("toast");
    t.textContent = message;
    t.className = "toast show" + (isError ? " error" : "");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.className = "toast"; }, 2600);
  }

  function statusClass(s) { return "st_" + String(s).replace(/\s/g, ""); }

  // ---------- list: filter, sort, page ----------
  function cellValue(e, key) {
    switch (key) {
      case "name": return e.name;
      case "description": return e.description;
      case "status": return e.status;
      case "type": return e.type;
      case "serial": return e.serial;
      case "model": return e.model;
      case "warrantyStatus": return e.warrantyStatus;
      case "warrantyExpiry": return e.warrantyExpiry;
      case "purchaseDate": return e.purchaseDate;
      case "owner": return e.owner;
      case "createdBy": return e.createdBy;
      case "created": return e.created;
      case "modified": return e.modified;
    }
    return "";
  }

  function advMatch(e, row) {
    var val = String(cellValue(e, row.field) || "").toLowerCase();
    var q = String(row.value || "").toLowerCase();
    if (row.op === "is_empty") return val === "";
    if (row.op === "is_not_empty") return val !== "";
    if (q === "") return true;
    if (row.op === "is") return val === q;
    if (row.op === "is_not") return val !== q;
    if (row.op === "starts_with") return val.indexOf(q) === 0;
    return val.indexOf(q) !== -1;
  }

  function filtered() {
    var f = state.filters;
    var list = load().filter(function (e) {
      if (state.view !== "All Equipment" && e.status !== state.view) return false;

      if (state.advanced) {
        return state.advRows.every(function (r) { return advMatch(e, r); });
      }

      if (f.name && e.name.toLowerCase().indexOf(f.name.toLowerCase()) === -1) return false;
      if (f.status && e.status !== f.status) return false;
      if (f.type && e.type !== f.type) return false;
      if (f.serial && (e.serial || "").toLowerCase().indexOf(f.serial.toLowerCase()) === -1) return false;
      if (f.model && (e.model || "").toLowerCase().indexOf(f.model.toLowerCase()) === -1) return false;
      if (f.warrantyStatus && e.warrantyStatus !== f.warrantyStatus) return false;
      return true;
    });

    list.sort(function (a, b) {
      var x = cellValue(a, state.sortKey), y = cellValue(b, state.sortKey);
      if (typeof x === "string") { x = x.toLowerCase(); y = String(y || "").toLowerCase(); }
      var r = x < y ? -1 : x > y ? 1 : 0;
      return state.sortDir === "asc" ? r : -r;
    });
    return list;
  }

  function cellHtml(e, col) {
    var v = cellValue(e, col.key);
    if (col.key === "name") return '<a class="name_link" data-open="' + e.id + '">' + esc(v) + "</a>";
    if (col.key === "status") return '<span class="' + statusClass(v) + '">' + esc(v) + "</span>";
    if (col.key === "created" || col.key === "modified") return esc(fmtDateTime(v));
    if (col.key === "warrantyExpiry" || col.key === "purchaseDate") return esc(fmtDate(v));
    return esc(v);
  }

  // ---------- pages ----------
  function setCrumb(parts) {
    $("crumb").innerHTML = parts.map(function (p, i) {
      return i === parts.length - 1 ? "<b>" + esc(p.text) + "</b>" : '<a href="' + (p.href || "#") + '">' + esc(p.text) + "</a><span>&rsaquo;</span>";
    }).join("");
  }

  function emptyState() {
    return '<div class="empty_wrap">' +
      '<div class="empty_art"><div class="desk"></div><i class="bi bi-tools arm"></i><i class="bi bi-gear-wide-connected gearx"></i><i class="bi bi-box-seam box"></i></div>' +
      '<div class="empty_title">Equipment</div>' +
      '<div class="empty_text">The Equipment Module helps manage and schedule tools, machinery, and company assets, ensuring efficient use and maintenance. It streamlines resource allocation, tracks availability, and improves overall operational efficiency.</div>' +
      '<button class="btn_green" data-action="create">Create Equipment</button></div>';
  }

  function renderList() {
    setCrumb([{ text: "Workforce" }, { text: "Equipment" }]);
    var page = $("page");
    var all = load();

    if (all.length === 0) {
      page.innerHTML = '<a class="help_link" href="#"><i class="bi bi-question-circle"></i> Help</a>' + emptyState();
      return;
    }

    var list = filtered();
    var totalPages = Math.max(1, Math.ceil(list.length / state.perPage));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.perPage;
    var rows = list.slice(start, start + state.perPage);
    var cols = COLUMNS.filter(function (c, i) { return state.columns[i]; });
    var pickedCount = Object.keys(state.picked).length;
    var allPicked = rows.length > 0 && rows.every(function (r) { return state.picked[r.id]; });

    var html = "";

    // header with view selector and create button
    html += '<div class="list_head"><div class="view_wrap">' +
      '<button class="view_btn" id="view_btn">' + esc(state.view) + ' <i class="bi bi-chevron-down"></i></button>' +
      '<div class="menu_pop" id="view_pop">' + VIEWS.map(function (v) {
        return '<div class="pop_item' + (v === state.view ? " selected" : "") + '" data-view="' + esc(v) + '">' + esc(v) + (v === state.view ? '<i class="bi bi-check2"></i>' : "") + "</div>";
      }).join("") + '</div></div>' +
      '<div class="head_actions"><button class="btn_green" data-action="create">Create</button>' +
      '<div class="view_wrap"><button class="gear" id="more_btn" title="More"><i class="bi bi-three-dots"></i></button>' +
      '<div class="menu_pop right" id="more_pop"><div class="pop_item" data-more="export"><span>Export as CSV</span></div><div class="pop_item" data-more="reset"><span>Reset columns</span></div></div></div></div></div>';

    html += '<div class="list_body">';

    // filter panel
    html += '<div class="filter_panel"><h4><i class="bi bi-funnel"></i> Filter Equipment</h4>';
    if (!state.advanced) {
      html += '<label>Equipment Name</label><input id="fl_name" placeholder="Type here" value="' + esc(state.filters.name) + '">' +
        '<label>Status</label>' + selectHtml("fl_status", STATUS_LIST, state.filters.status, true) +
        "<label>Type</label>" + selectHtml("fl_type", TYPE_LIST, state.filters.type, true) +
        '<label>Serial Number</label><input id="fl_serial" placeholder="Type here" value="' + esc(state.filters.serial) + '">' +
        '<label>Model Number</label><input id="fl_model" placeholder="Type here" value="' + esc(state.filters.model) + '">' +
        "<label>Warranty Status</label>" + selectHtml("fl_wstatus", WARRANTY_LIST, state.filters.warrantyStatus, true) +
        '<div><a class="filter_link" id="to_adv">Switch to Advanced Filter</a></div>' +
        '<div class="filter_actions"><button class="btn_plain" id="fl_clear">Clear</button></div>';
    } else {
      html += state.advRows.map(function (r, i) {
        return '<div class="adv_row">' +
          '<select data-adv="field" data-i="' + i + '">' + COLUMNS.map(function (c) { return '<option value="' + c.key + '"' + (c.key === r.field ? " selected" : "") + ">" + esc(c.label) + "</option>"; }).join("") + "</select>" +
          '<select data-adv="op" data-i="' + i + '">' + [["contains", "contains"], ["is", "is"], ["is_not", "isn't"], ["starts_with", "starts with"], ["is_empty", "is empty"], ["is_not_empty", "is not empty"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === r.op ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
          '<input data-adv="value" data-i="' + i + '" placeholder="Type here" value="' + esc(r.value) + '"></div>';
      }).join("") +
        '<div><a class="filter_link" id="add_adv">+ Add condition</a></div>' +
        '<div><a class="filter_link" id="to_basic">Switch to Basic Filter</a></div>' +
        '<div class="filter_actions"><button class="btn_plain" id="fl_clear">Clear</button></div>';
    }
    html += "</div>";

    // table
    html += '<div class="table_card"><div class="mass_bar' + (pickedCount ? " show" : "") + '"><span class="count">' + pickedCount + ' selected</span>' +
      '<button class="btn_plain" data-action="mass_delete"><i class="bi bi-trash"></i> Delete</button></div>' +
      '<div class="table_scroll"><table class="grid"><thead><tr><th class="check_col"><input type="checkbox" id="pick_all"' + (allPicked ? " checked" : "") + "></th>" +
      cols.map(function (c) {
        var arrow = state.sortKey === c.key ? '<i class="bi bi-caret-' + (state.sortDir === "asc" ? "up" : "down") + '-fill"></i>' : "";
        return '<th class="sortable" data-sort="' + c.key + '">' + esc(c.label) + arrow + "</th>";
      }).join("") +
      '<th class="th_gear"><div class="view_wrap"><button id="col_btn" title="Manage Column"><i class="bi bi-gear"></i></button>' +
      '<div class="menu_pop right" id="col_pop">' + '<div class="pop_item" style="font-weight:600;cursor:default">Manage Column</div>' +
      COLUMNS.map(function (c, i) {
        return '<label class="pop_item"><span>' + esc(c.label) + '</span><input type="checkbox" data-col="' + i + '"' + (state.columns[i] ? " checked" : "") + (c.fixed ? " disabled" : "") + "></label>";
      }).join("") + "</div></div></th></tr></thead><tbody>";

    if (rows.length === 0) {
      html += '<tr><td colspan="' + (cols.length + 2) + '"><div class="no_records">No Records Found</div></td></tr>';
    } else {
      html += rows.map(function (e) {
        return '<tr class="' + (state.picked[e.id] ? "picked" : "") + '"><td class="check_col"><input type="checkbox" data-pick="' + e.id + '"' + (state.picked[e.id] ? " checked" : "") + "></td>" +
          cols.map(function (c) { return "<td>" + cellHtml(e, c) + "</td>"; }).join("") + "<td></td></tr>";
      }).join("");
    }
    html += "</tbody></table></div>";

    // footer
    html += '<div class="table_foot"><span>Total records : ' + list.length + '</span><div class="pager">' +
      '<button data-page="prev"' + (state.page === 1 ? " disabled" : "") + '><i class="bi bi-chevron-left"></i></button>' +
      pageButtons(totalPages) +
      '<button data-page="next"' + (state.page === totalPages ? " disabled" : "") + '><i class="bi bi-chevron-right"></i></button>' +
      '<select class="per_page" id="per_page">' + [10, 25, 50, 100].map(function (n) { return '<option value="' + n + '"' + (n === state.perPage ? " selected" : "") + ">" + n + " Records per page</option>"; }).join("") + "</select></div></div>";

    html += "</div></div>";
    page.innerHTML = html;
  }

  function selectHtml(id, options, current, withEmpty) {
    return '<select id="' + id + '">' + (withEmpty ? '<option value="">-None-</option>' : "") +
      options.map(function (o) { return '<option value="' + esc(o) + '"' + (o === current ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select>";
  }

  function pageButtons(total) {
    var out = "";
    for (var i = 1; i <= total; i++) {
      if (total > 7 && i !== 1 && i !== total && Math.abs(i - state.page) > 1) {
        if (i === 2 || i === total - 1) out += "<span>...</span>";
        continue;
      }
      out += '<button data-page="' + i + '" class="' + (i === state.page ? "current" : "") + '">' + i + "</button>";
    }
    return out;
  }

  // ---------- detail page ----------
  var detailTab = "timeline";
  var calState = { year: new Date().getFullYear(), month: new Date().getMonth(), mode: "Month" };
  var tlFilter = { type: "all updates", range: "All Time" };
  var saDate = toIso(new Date());

  function renderDetail(id, tab) {
    var e = find(id);
    if (!e) { location.hash = "#/"; return; }
    detailTab = tab || "timeline";
    setCrumb([{ text: "Workforce" }, { text: "Equipment", href: "#/" }, { text: e.name }]);

    var html = '<div class="detail_head"><div><h1>' + esc(e.name) + "</h1>" +
      '<div class="desc">' + esc(e.description) + "</div>" +
      '<div class="chips"><span class="chip"><i class="bi bi-person"></i>' + esc(e.owner) + '</span><span class="chip ' + statusClass(e.status) + '"><i class="bi bi-circle-fill" style="font-size:8px"></i> ' + esc(e.status) + "</span></div></div>" +
      '<div class="split_wrap"><div class="split_btn"><button class="btn_green" data-action="edit" data-id="' + e.id + '">Edit</button>' +
      '<button class="caret" id="dm_btn"><i class="bi bi-chevron-down"></i></button></div>' +
      '<div class="menu_pop right" id="dm_pop"><div class="pop_item" data-action="delete" data-id="' + e.id + '"><span>Delete</span></div></div></div></div>';

    html += '<div class="detail_body"><div class="left_col">' +
      '<div class="panel"><div class="panel_head">Equipment Information</div><div class="panel_body">' +
      kv("Equipment Name", e.name) + kv("Type", e.type) + kv("Serial Number", e.serial) + kv("Model Number", e.model) + "</div></div>" +
      '<div class="panel"><div class="panel_head">Other Information</div><div class="panel_body">' +
      kv("Warranty Status", e.warrantyStatus) + kv("Warranty Expiry Date", fmtDate(e.warrantyExpiry)) + kv("Purchase Date", fmtDate(e.purchaseDate)) + "</div></div>" +
      '<div class="panel"><div class="panel_body">' +
      '<div class="person"><div class="lbl">Owner</div><div class="nm">' + esc(e.owner) + '</div><div class="sub">' + esc(OWNER.email) + "</div></div>" +
      '<div class="person"><div class="lbl">Created By</div><div class="nm">' + esc(e.createdBy) + '</div><div class="sub">on ' + esc(fmtDateTime(e.created)) + "</div></div>" +
      '<div class="person"><div class="lbl">Modified By</div><div class="nm">' + esc(e.modifiedBy) + '</div><div class="sub">on ' + esc(fmtDateTime(e.modified)) + "</div></div>" +
      "</div></div></div>";

    var tabs = [["timeline", "Timeline"], ["calendar", "Calendar"], ["appointments", "Service Appointments"], ["territories", "Territories"], ["crew", "Crew"]];
    html += '<div class="right_col"><div class="tabs">' + tabs.map(function (t) {
      return '<div class="tab' + (t[0] === detailTab ? " active" : "") + '" data-tab="' + t[0] + '">' + t[1] + "</div>";
    }).join("") + '<div class="tab_more"><button class="icon_btn" id="tm_btn" title="More Options"><i class="bi bi-three-dots"></i></button>' +
      '<div class="menu_pop right" id="tm_pop"><div class="pop_item" data-action="edit" data-id="' + e.id + '">Edit Equipment</div><div class="pop_item" data-action="delete" data-id="' + e.id + '">Delete</div></div></div></div>' +
      '<div class="tab_body" id="tab_body">' + tabContent(e) + "</div></div></div>";

    $("page").innerHTML = html;
  }

  function kv(k, v) { return '<div class="kv"><div class="k">' + esc(k) + '</div><div class="v">' + (v ? esc(v) : "&nbsp;") + "</div></div>"; }

  function tabContent(e) {
    if (detailTab === "timeline") return timelineHtml(e);
    if (detailTab === "calendar") return calendarHtml();
    if (detailTab === "appointments") {
      return '<div class="tab_title"><span>Service Appointments</span></div>' +
        '<div class="cal_bar"><button id="sa_prev"><i class="bi bi-chevron-left"></i></button><input id="sa_date" value="' + esc(saLabel()) + '" readonly><button id="sa_next"><i class="bi bi-chevron-right"></i></button></div>' +
        '<div class="no_records">No Records Found</div>';
    }
    if (detailTab === "territories") {
      return '<div class="tab_title"><span>Territories</span><button class="link_btn" data-action="add_territory" data-id="' + e.id + '"><i class="bi bi-plus-lg"></i> Create</button></div>' +
        '<table class="small_table"><thead><tr><th>Name</th><th>Start Date Time</th><th>End Date Time</th><th></th></tr></thead><tbody>' +
        (e.territories.length ? e.territories.map(function (t, i) {
          return "<tr><td>" + esc(t.name) + "</td><td>" + esc(fmtDate(t.start)) + "</td><td>" + esc(fmtDate(t.end)) + '</td><td><button class="row_del" data-action="del_territory" data-id="' + e.id + '" data-i="' + i + '" title="Remove"><i class="bi bi-trash"></i></button></td></tr>';
        }).join("") : '<tr><td colspan="4"><div class="no_records">No Records Found</div></td></tr>') + "</tbody></table>";
    }
    return '<div class="tab_title"><span>Crew</span></div><div class="no_records">No Records Found</div>';
  }

  function saLabel() {
    var d = fromIso(saDate);
    return pad(d.getDate()) + " " + MON_SHORT[d.getMonth()] + ", " + d.getFullYear();
  }

  function timelineHtml(e) {
    var items = e.timeline.slice().sort(function (a, b) { return b.time - a.time; });
    var now = Date.now();
    items = items.filter(function (t) {
      if (tlFilter.type === "created" && t.kind !== "created") return false;
      if (tlFilter.type === "territory" && t.kind !== "territory") return false;
      if (tlFilter.range === "Today" && dayKey(t.time) !== dayKey(now)) return false;
      if (tlFilter.range === "Last 7 Days" && now - t.time > 7 * 86400000) return false;
      if (tlFilter.range === "Last 30 Days" && now - t.time > 30 * 86400000) return false;
      return true;
    });

    var html = '<div class="tl_info">All the actions and events related to this Equipment are recorded in a chronological order.</div>' +
      '<div class="tl_tools"><select id="tl_type">' +
      [["all updates", "Show all updates"], ["created", "Created"], ["territory", "Territory"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === tlFilter.type ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
      '<select id="tl_range">' + ["All Time", "Today", "Last 7 Days", "Last 30 Days"].map(function (o) { return '<option' + (o === tlFilter.range ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select></div>";

    if (items.length === 0) return html + '<div class="no_records">No Records Found</div>';

    var lastDay = "";
    items.forEach(function (t) {
      var k = dayKey(t.time);
      if (k !== lastDay) {
        lastDay = k;
        var isToday = k === dayKey(now);
        html += '<div class="tl_day">' + (isToday ? "Today - " : "") + esc(fmtDate(k)) + "</div>";
      }
      html += '<div class="tl_item"><div class="tl_text">' + t.html + '</div><div class="tl_time">' + esc(fmtTime(t.time)) + " . " + esc(OWNER.name) + "</div></div>";
    });
    return html;
  }

  function calendarHtml() {
    var y = calState.year, m = calState.month;
    var first = new Date(y, m, 1), startOffset = first.getDay();
    var today = toIso(new Date());
    var html = '<div class="cal_bar"><button id="cal_today" title="Today"><i class="bi bi-calendar-event"></i></button>' +
      '<button id="cal_prev"><i class="bi bi-chevron-left"></i></button><span class="month_label">' + MONTHS[m] + ", " + y + '</span><button id="cal_next"><i class="bi bi-chevron-right"></i></button>' +
      '<select id="cal_live"><option>Live</option></select>' +
      '<select id="cal_mode">' + ["Day", "Week", "Month"].map(function (o) { return "<option" + (o === calState.mode ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select></div>";

    if (calState.mode === "Day") {
      return html + '<div class="day_view">' + MONTHS[m] + " " + new Date().getDate() + ", " + y + " - No service appointments</div>";
    }
    if (calState.mode === "Week") {
      var now = new Date(), ws = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
      html += '<div class="week_list"><div class="wk_row">';
      for (var d = 0; d < 7; d++) { var dd = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + d); html += "<div><b>" + DAYS[d] + "</b><br>" + dd.getDate() + "</div>"; }
      return html + "</div></div>";
    }

    html += '<table class="big_cal"><thead><tr>' + DAYS.map(function (d) { return "<th>" + d + "</th>"; }).join("") + "</tr></thead><tbody>";
    var cell = 0;
    for (var r = 0; r < 6; r++) {
      html += "<tr>";
      for (var c = 0; c < 7; c++, cell++) {
        var dt = new Date(y, m, 1 - startOffset + cell);
        var cls = (dt.getMonth() !== m ? "other " : "") + (toIso(dt) === today ? "today" : "");
        html += '<td class="' + cls + '"><span>' + dt.getDate() + "</span></td>";
      }
      html += "</tr>";
    }
    return html + "</tbody></table>";
  }

  // ---------- drawer (create and edit) ----------
  function fillSelect(id, list) {
    $(id).innerHTML = list.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + "</option>"; }).join("");
  }

  function openDrawer(id) {
    editingId = id || null;
    var e = id ? find(id) : null;

    $("drawer_title").textContent = e ? "Edit Equipment" : "Create Equipment";
    fillSelect("f_status", STATUS_LIST);
    fillSelect("f_type", TYPE_LIST);
    fillSelect("f_wstatus", WARRANTY_LIST);

    $("f_name").value = e ? e.name : "";
    $("f_desc").value = e ? e.description : "";
    $("f_status").value = e ? e.status : "Active";
    $("f_type").value = e ? e.type : "Power Tools";
    $("f_serial").value = e ? e.serial : "";
    $("f_model").value = e ? e.model : "";
    $("f_wstatus").value = e ? e.warrantyStatus : "Active";
    $("f_wexpiry").value = e ? fmtDate(e.warrantyExpiry) : "";
    $("f_wexpiry").dataset.iso = e ? e.warrantyExpiry : "";
    $("f_purchase").value = e ? fmtDate(e.purchaseDate) : "";
    $("f_purchase").dataset.iso = e ? e.purchaseDate : "";
    $("f_name").parentNode.classList.remove("has_error");

    $("drawer_mask").classList.add("show");
    $("drawer").classList.add("show");
    setTimeout(function () { $("f_name").focus(); }, 250);
  }

  function closeDrawer() {
    $("drawer_mask").classList.remove("show");
    $("drawer").classList.remove("show");
    hideCal();
  }

  $("equipment_form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("f_name").value.trim();

    if (name === "") {
      $("f_name").parentNode.classList.add("has_error");
      $("f_name_err").textContent = "Equipment Name is mandatory";
      $("f_name").focus();
      return;
    }

    var list = load(), now = Date.now();
    var data = {
      name: name,
      description: $("f_desc").value.trim(),
      status: $("f_status").value,
      type: $("f_type").value,
      serial: $("f_serial").value.trim(),
      model: $("f_model").value.trim(),
      warrantyStatus: $("f_wstatus").value,
      warrantyExpiry: $("f_wexpiry").dataset.iso || "",
      purchaseDate: $("f_purchase").dataset.iso || ""
    };

    if (editingId) {
      var old = list.filter(function (x) { return x.id === editingId; })[0];
      var labels = { name: "Equipment Name", description: "Description", status: "Status", type: "Type", serial: "Serial Number", model: "Model Number", warrantyStatus: "Warranty Status", warrantyExpiry: "Warranty Expiry Date", purchaseDate: "Purchase Date" };
      Object.keys(data).forEach(function (k) {
        if (String(old[k] || "") !== String(data[k] || "")) {
          var isDate = k === "warrantyExpiry" || k === "purchaseDate";
          old.timeline.push({ time: now, kind: "updated", html: "<b>" + labels[k] + "</b> updated from <b>" + esc(isDate ? fmtDate(old[k]) || "-" : old[k] || "-") + "</b> to <b>" + esc(isDate ? fmtDate(data[k]) || "-" : data[k] || "-") + "</b>" });
          old[k] = data[k];
        }
      });
      old.modified = now;
      old.modifiedBy = OWNER.name;
      save(list);
      closeDrawer();
      toast("Equipment updated successfully");
      route();
      return;
    }

    var item = Object.assign({ id: "eq" + now + Math.floor(Math.random() * 1000), owner: OWNER.name, createdBy: OWNER.name, modifiedBy: OWNER.name, created: now, modified: now,
      territories: [{ name: DEFAULT_TERRITORY, start: toIso(new Date()), end: "" }],
      timeline: [
        { time: now, kind: "territory", html: "Territory <b>" + esc(DEFAULT_TERRITORY) + "</b> linked" },
        { time: now, kind: "created", html: "Equipment created" }
      ] }, data);
    list.push(item);
    save(list);
    closeDrawer();
    toast("Equipment created successfully");
    location.hash = "#/equipment/" + item.id;
  });

  $("f_name").addEventListener("input", function () { this.parentNode.classList.remove("has_error"); });
  $("drawer_close").addEventListener("click", closeDrawer);
  $("drawer_cancel").addEventListener("click", closeDrawer);
  $("drawer_mask").addEventListener("click", closeDrawer);

  // ---------- modal ----------
  function openModal(title, body, foot) {
    $("modal_box").innerHTML = '<div class="modal_head"><span>' + esc(title) + '</span><button class="close_btn" data-action="close_modal"><i class="bi bi-x-lg"></i></button></div>' +
      '<div class="modal_body">' + body + '</div><div class="modal_foot">' + foot + "</div>";
    $("modal_mask").classList.add("show");
  }
  function closeModal() { $("modal_mask").classList.remove("show"); }

  function confirmDelete(ids) {
    openModal("Delete Equipment",
      '<div class="confirm_text">Are you sure you want to delete ' + (ids.length > 1 ? "these " + ids.length + " equipment records" : "this equipment") + "? This action cannot be undone.</div>",
      '<button class="btn_plain" data-action="close_modal">Cancel</button><button class="btn_red" id="confirm_yes">Delete</button>');
    $("confirm_yes").onclick = function () {
      save(load().filter(function (e) { return ids.indexOf(e.id) === -1; }));
      ids.forEach(function (id) { delete state.picked[id]; });
      closeModal();
      toast(ids.length > 1 ? "Equipment deleted successfully" : "Equipment deleted successfully");
      if (location.hash.indexOf("#/equipment/") === 0) location.hash = "#/"; else route();
    };
  }

  function territoryModal(id) {
    openModal("Create Territory",
      '<div class="form_row"><label class="req">Territory</label><div class="control"><select id="t_name"><option value="">Search Territory</option>' + TERRITORIES.map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("") + '</select><div class="err" id="t_err">Please select a territory</div></div></div>' +
      '<div class="form_row"><label>Start Date Time</label><div class="control"><input class="date_input" id="t_start" placeholder="MMM DD, YYYY" readonly></div></div>' +
      '<div class="form_row"><label>End Date Time</label><div class="control"><input class="date_input" id="t_end" placeholder="MMM DD, YYYY" readonly></div></div>',
      '<button class="btn_plain" data-action="close_modal">Cancel</button><button class="btn_green" id="t_save">Create</button>');

    $("t_save").onclick = function () {
      var name = $("t_name").value;
      if (!name) { $("t_name").parentNode.classList.add("has_error"); return; }
      var start = $("t_start").dataset.iso || "", end = $("t_end").dataset.iso || "";
      if (start && end && end < start) { toast("End Date Time should be after Start Date Time", true); return; }
      var list = load(), e = list.filter(function (x) { return x.id === id; })[0];
      e.territories.push({ name: name, start: start, end: end });
      e.timeline.push({ time: Date.now(), kind: "territory", html: "Territory <b>" + esc(name) + "</b> linked" });
      save(list);
      closeModal();
      toast("Territory added successfully");
      renderDetail(id, "territories");
    };
  }

  $("modal_mask").addEventListener("mousedown", function (ev) { if (ev.target === this) closeModal(); });

  // ---------- date picker ----------
  var calTarget = null, calView = null;

  function showCal(input) {
    calTarget = input;
    var iso = input.dataset.iso, base = iso ? fromIso(iso) : new Date();
    calView = { y: base.getFullYear(), m: base.getMonth() };
    drawCal();
    var r = input.getBoundingClientRect(), pop = $("cal_pop");
    pop.classList.add("show");
    pop.style.left = Math.min(r.left + window.scrollX, window.innerWidth - 270) + "px";
    pop.style.top = (r.bottom + window.scrollY + 4) + "px";
  }

  function hideCal() { $("cal_pop").classList.remove("show"); calTarget = null; }

  function drawCal() {
    var y = calView.y, m = calView.m, sel = calTarget.dataset.iso || "", today = toIso(new Date());
    var offset = new Date(y, m, 1).getDay();
    var years = "";
    for (var yy = y - 60; yy <= y + 60; yy++) years += "<option" + (yy === y ? " selected" : "") + ">" + yy + "</option>";

    var html = '<div class="cp_head"><button data-cp="prev"><i class="bi bi-chevron-left"></i></button><span>' +
      '<select data-cp="month">' + MONTHS.map(function (n, i) { return '<option value="' + i + '"' + (i === m ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select>" +
      '<select data-cp="year">' + years + '</select></span><button data-cp="next"><i class="bi bi-chevron-right"></i></button></div>' +
      '<table class="cp_grid"><thead><tr>' + ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(function (d) { return "<th>" + d + "</th>"; }).join("") + "</tr></thead><tbody>";
    for (var r = 0; r < 6; r++) {
      html += "<tr>";
      for (var c = 0; c < 7; c++) {
        var dt = new Date(y, m, 1 - offset + r * 7 + c), iso = toIso(dt);
        var cls = (dt.getMonth() !== m ? "other " : "") + (c === 0 ? "sun " : "") + (iso === today ? "today " : "") + (iso === sel ? "sel" : "");
        html += '<td><span class="' + cls + '" data-day="' + iso + '">' + dt.getDate() + "</span></td>";
      }
      html += "</tr>";
    }
    html += '</tbody></table><div class="cp_foot"><a data-cp="today">Today</a><a data-cp="clear">Clear</a></div>';
    $("cal_pop").innerHTML = html;
  }

  function setDate(iso) {
    calTarget.dataset.iso = iso;
    calTarget.value = iso ? fmtDate(iso) : "";
    hideCal();
  }

  $("cal_pop").addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-day],[data-cp]");
    if (!t) return;
    if (t.dataset.day) return setDate(t.dataset.day);
    var a = t.dataset.cp;
    if (a === "today") setDate(toIso(new Date()));
    else if (a === "clear") setDate("");
    else if (a === "prev") { calView.m--; if (calView.m < 0) { calView.m = 11; calView.y--; } drawCal(); }
    else if (a === "next") { calView.m++; if (calView.m > 11) { calView.m = 0; calView.y++; } drawCal(); }
  });
  $("cal_pop").addEventListener("change", function (ev) {
    if (ev.target.dataset.cp === "month") calView.m = +ev.target.value;
    if (ev.target.dataset.cp === "year") calView.y = +ev.target.value;
    drawCal();
  });
  // the popup should stay above the modal and drawer
  document.addEventListener("click", function (ev) {
    var input = ev.target.closest(".date_input");
    if (input) { showCal(input); return; }
    if (!ev.target.closest("#cal_pop")) hideCal();
  });

  // ---------- export ----------
  function exportCsv() {
    var cols = COLUMNS.filter(function (c, i) { return state.columns[i]; });
    var rows = [cols.map(function (c) { return c.label; })].concat(filtered().map(function (e) {
      return cols.map(function (c) {
        var v = cellValue(e, c.key);
        if (c.key === "created" || c.key === "modified") v = fmtDateTime(v);
        if (c.key === "warrantyExpiry" || c.key === "purchaseDate") v = fmtDate(v);
        return v;
      });
    }));
    var csv = rows.map(function (r) { return r.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "equipment.csv";
    a.click();
  }

  // ---------- routing ----------
  function route() {
    var h = location.hash || "#/";
    var m = h.match(/^#\/equipment\/([^?]+)(?:\?tab=(\w+))?/);
    if (m) renderDetail(m[1], m[2]); else renderList();
  }
  window.addEventListener("hashchange", function () { closeDrawer(); closeModal(); route(); });

  // ---------- clicks on the page ----------
  function closePops() {
    var pops = document.querySelectorAll(".menu_pop.show");
    for (var i = 0; i < pops.length; i++) pops[i].classList.remove("show");
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;

    // dropdown toggles
    var toggles = { view_btn: "view_pop", more_btn: "more_pop", col_btn: "col_pop", dm_btn: "dm_pop", tm_btn: "tm_pop" };
    var btn = t.closest("button");
    if (btn && toggles[btn.id]) {
      var pop = $(toggles[btn.id]), wasOpen = pop.classList.contains("show");
      closePops();
      if (!wasOpen) pop.classList.add("show");
      return;
    }
    if (!t.closest(".menu_pop")) closePops();

    var el = t.closest("[data-action],[data-open],[data-view],[data-more],[data-sort],[data-page],[data-tab]");
    if (!el) return;

    var action = el.dataset.action;
    if (action === "create") return openDrawer();
    if (action === "edit") { closePops(); return openDrawer(el.dataset.id); }
    if (action === "delete") { closePops(); return confirmDelete([el.dataset.id]); }
    if (action === "mass_delete") return confirmDelete(Object.keys(state.picked));
    if (action === "close_modal") return closeModal();
    if (action === "add_territory") return territoryModal(el.dataset.id);
    if (action === "del_territory") {
      var list = load(), e = list.filter(function (x) { return x.id === el.dataset.id; })[0];
      var removed = e.territories.splice(+el.dataset.i, 1)[0];
      e.timeline.push({ time: Date.now(), kind: "territory", html: "Territory <b>" + esc(removed.name) + "</b> unlinked" });
      save(list);
      toast("Territory removed");
      return renderDetail(e.id, "territories");
    }

    if (el.dataset.open) { location.hash = "#/equipment/" + el.dataset.open; return; }

    if (el.dataset.view) { state.view = el.dataset.view; state.page = 1; state.picked = {}; return renderList(); }

    if (el.dataset.more === "export") { closePops(); return exportCsv(); }
    if (el.dataset.more === "reset") { state.columns = COLUMNS.map(function (c) { return c.show; }); closePops(); return renderList(); }

    if (el.dataset.sort) {
      if (state.sortKey === el.dataset.sort) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      else { state.sortKey = el.dataset.sort; state.sortDir = "asc"; }
      return renderList();
    }

    if (el.dataset.page) {
      var p = el.dataset.page;
      if (p === "prev") state.page--; else if (p === "next") state.page++; else state.page = +p;
      return renderList();
    }

    if (el.dataset.tab) {
      var id = location.hash.match(/#\/equipment\/([^?]+)/)[1];
      detailTab = el.dataset.tab;
      history.replaceState(null, "", "#/equipment/" + id + "?tab=" + detailTab);
      return renderDetail(id, detailTab);
    }
  });

  // inputs on the page: filters, checkboxes, selects
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    var map = { fl_name: "name", fl_serial: "serial", fl_model: "model" };
    if (map[t.id]) {
      state.filters[map[t.id]] = t.value; state.page = 1;
      var pos = t.selectionStart; renderList();
      var again = $(t.id); if (again) { again.focus(); again.setSelectionRange(pos, pos); }
      return;
    }
    if (t.dataset.adv === "value") {
      state.advRows[+t.dataset.i].value = t.value; state.page = 1;
      var p2 = t.selectionStart; renderList();
      var nodes = document.querySelectorAll('input[data-adv="value"]');
      var inp = nodes[+t.dataset.i]; if (inp) { inp.focus(); inp.setSelectionRange(p2, p2); }
    }
  });

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    var sel = { fl_status: "status", fl_type: "type", fl_wstatus: "warrantyStatus" };
    if (sel[t.id]) { state.filters[sel[t.id]] = t.value; state.page = 1; return renderList(); }
    if (t.id === "per_page") { state.perPage = +t.value; state.page = 1; return renderList(); }
    if (t.dataset.adv === "field" || t.dataset.adv === "op") { state.advRows[+t.dataset.i][t.dataset.adv] = t.value; state.page = 1; return renderList(); }

    if (t.id === "pick_all") {
      var visible = filtered().slice((state.page - 1) * state.perPage, state.page * state.perPage);
      visible.forEach(function (e) { if (t.checked) state.picked[e.id] = true; else delete state.picked[e.id]; });
      return renderList();
    }
    if (t.dataset.pick) { if (t.checked) state.picked[t.dataset.pick] = true; else delete state.picked[t.dataset.pick]; return renderList(); }
    if (t.dataset.col) { state.columns[+t.dataset.col] = t.checked; renderList(); $("col_pop").classList.add("show"); return; }

    if (t.id === "tl_type") { tlFilter.type = t.value; return renderDetail(location.hash.match(/#\/equipment\/([^?]+)/)[1], "timeline"); }
    if (t.id === "tl_range") { tlFilter.range = t.value; return renderDetail(location.hash.match(/#\/equipment\/([^?]+)/)[1], "timeline"); }
    if (t.id === "cal_mode") { calState.mode = t.value; $("tab_body").innerHTML = calendarHtml(); }
  });

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("button");
    if (!t) return;
    var id = location.hash.match(/#\/equipment\/([^?]+)/);
    if (t.id === "to_adv") { state.advanced = true; return renderList(); }
    if (t.id === "to_basic") { state.advanced = false; return renderList(); }
    if (t.id === "cal_prev" || t.id === "cal_next" || t.id === "cal_today") {
      if (t.id === "cal_today") { var n = new Date(); calState.year = n.getFullYear(); calState.month = n.getMonth(); }
      else { calState.month += t.id === "cal_next" ? 1 : -1; if (calState.month < 0) { calState.month = 11; calState.year--; } if (calState.month > 11) { calState.month = 0; calState.year++; } }
      $("tab_body").innerHTML = calendarHtml();
    }
    if (t.id === "sa_prev" || t.id === "sa_next") {
      var d = fromIso(saDate); d.setDate(d.getDate() + (t.id === "sa_next" ? 1 : -1)); saDate = toIso(d);
      if (id) renderDetail(id[1], "appointments");
    }
  });

  // links that are plain text in the page (not buttons)
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest("a");
    if (!a) return;
    if (a.id === "to_adv") { state.advanced = true; renderList(); }
    if (a.id === "to_basic") { state.advanced = false; renderList(); }
    if (a.id === "add_adv") { state.advRows.push({ field: "name", op: "contains", value: "" }); renderList(); }
    if (a.id === "fl_clear") { clearFilters(); }
  });
  document.addEventListener("click", function (ev) { if (ev.target.id === "fl_clear") clearFilters(); });

  function clearFilters() {
    state.filters = { name: "", status: "", type: "", serial: "", model: "", warrantyStatus: "" };
    state.advRows = [{ field: "name", op: "contains", value: "" }];
    state.page = 1;
    renderList();
  }

  // collapse the left menu
  $("collapse_btn").addEventListener("click", function () { $("side_menu").classList.toggle("collapsed"); });

  // esc closes the drawer, modal and popups
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { closeDrawer(); closeModal(); closePops(); }
  });

  // only a signed in user can see this page
  var AUTH = "../../../Web/authentication/";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";

  fetch(AUTH + "session.php", { credentials: "same-origin" })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      if (!res.signed_in) { location.replace(SIGNIN_PAGE); return; }

      OWNER.name = res.name;
      $("avatar").textContent = res.name.charAt(0).toUpperCase();
      $("avatar").title = res.name + " (click to sign out)";
      document.body.style.visibility = "visible";
      route();
    })
    .catch(function () { location.replace(SIGNIN_PAGE); });

  $("avatar").addEventListener("click", function () {
    fetch(AUTH + "signout.php", { method: "POST", credentials: "same-origin" })
      .then(function () { location.replace(SIGNIN_PAGE); });
  });

})();
