/* Adventure Activity Waiver & Safety-Briefing Logger — DOM wiring.
   All logic lives in core.js (window.AAW). No network, no inline styles. */
(function () {
  "use strict";
  var A = window.AAW;
  var KEY = "aaw-log-v1";

  // ---- tiny DOM helpers (no innerHTML with style attributes; trap 14) ----
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function show(node, on) { if (node) node.hidden = !on; }
  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function fmtDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return iso || "—";
    var p = iso.split("-");
    return p[2] + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+p[1]-1] + " " + p[0];
  }

  // ---- state + persistence ----
  var state = { log: [], selectedTrip: null, blocked: false };

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = undefined; }
    var r = A.parseStore(raw);
    if (!r.ok) {                       // trap 23: refuse loudly, never treat as empty
      state.blocked = true;
      var card = $("tripDetail").parentNode;
      var banner = el("div", "verdict not");
      banner.appendChild(el("h3", null, "Saved records could not be read"));
      banner.appendChild(el("p", null, r.error));
      card.insertBefore(banner, card.querySelector(".toolbar"));
      return;
    }
    state.log = r.log;
  }
  function persist() {
    try { localStorage.setItem(KEY, A.serializeStore(state.log)); }
    catch (e) { alert("Could not save: this browser's storage is full or blocked. Download a backup now and free space."); }
  }

  // ---- signature pad ----
  function SignaturePad(canvas) {
    var ctx = canvas.getContext("2d"), drawing = false, drawn = false;
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      var y = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
      return { x: x * (canvas.width / r.width), y: y * (canvas.height / r.height) };
    }
    function start(e) { drawing = true; var p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); }
    function move(e) { if (!drawing) return; var p = pos(e); ctx.lineTo(p.x, p.y); ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.strokeStyle = "#111"; ctx.stroke(); drawn = true; e.preventDefault(); }
    function end() { drawing = false; }
    canvas.addEventListener("pointerdown", start);
    canvas.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    this.clear = function () { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; };
    this.isEmpty = function () { return !drawn; };
    this.toData = function () { return drawn ? canvas.toDataURL("image/png") : ""; };
    this.set = function (data) {
      this.clear();
      if (!data) return;
      var img = new Image();
      img.onload = function () { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); };
      img.src = data; drawn = true;
    };
  }
  var pads = {};

  // ---- effective data accessors ----
  function selectedTripEntry() {
    if (!state.selectedTrip) return null;   // selectedTrip is a stable tripKey
    return A.trips(state.log).filter(function (t) { return t.tripKey === state.selectedTrip; })[0] || null;
  }

  // ==================================================================
  // RENDER
  // ==================================================================
  function render() {
    if (state.blocked) return;
    var tripList = A.trips(state.log).sort(function (a, b) { return (a.date || "") < (b.date || "") ? 1 : -1; });
    var sel = $("tripSel");
    sel.textContent = "";
    var ph = el("option", null, tripList.length ? "— choose a trip —" : "— no trips yet —");
    ph.value = "";                       // trap 12: explicit value
    sel.appendChild(ph);
    tripList.forEach(function (t) {
      var o = el("option", null, fmtDate(t.date) + " · " + (t.activity || "untitled"));
      o.value = t.tripKey;               // trap 12; stable key
      sel.appendChild(o);
    });
    if (state.selectedTrip && tripList.some(function (t) { return t.tripKey === state.selectedTrip; })) sel.value = state.selectedTrip;
    else { sel.value = ""; state.selectedTrip = null; }

    var trip = selectedTripEntry();
    show($("emptyState"), !trip);
    show($("tripDetail"), !!trip);
    if (trip) renderTrip(trip);
  }

  function renderTrip(trip) {
    var parts = A.participantsOf(state.log, trip.tripKey);
    var signoff = A.signoffOf(state.log, trip.tripKey);

    // facts
    var dl = $("tripFacts"); dl.textContent = "";
    [["Activity", trip.activity], ["Date", fmtDate(trip.date)], ["Location", trip.location || "—"],
     ["Operator", trip.operator], ["Lead instructor", trip.instructor],
     ["Instructor sign-off", signoff ? "signed by " + (signoff.instructor || "—") : "NOT recorded"],
     ["Briefing recorded", trip.briefing ? "yes" : "no"]].forEach(function (row) {
      dl.appendChild(el("dt", null, row[0]));
      dl.appendChild(el("dd", null, row[1] || "—"));
    });
    if (trip.supersedes) dl.appendChild(el("dd", "meta", "(this trip's details were corrected)"));

    // verdict
    var v = A.tripCompleteness(trip, parts, signoff);
    var vb = $("tripVerdict");
    vb.className = "verdict " + (v.ready ? "ready" : "not");
    vb.textContent = "";
    vb.appendChild(el("h3", null, v.ready
      ? "Pack ready — every tracked item is captured for all " + parts.length + " participant(s)"
      : "Not ready — complete the items below before exporting"));
    if (!v.ready) {
      var ul = el("ul");
      v.issues.forEach(function (i) { ul.appendChild(el("li", null, i)); });
      vb.appendChild(ul);
    }
    if (v.duplicateNames.length) {
      vb.appendChild(el("p", null, "Look-alike names on this trip (may be the same person typed twice): " + v.duplicateNames.join(", ")));
    }
    vb.appendChild(el("p", "sighint", "\u201cReady\u201d means the evidence is captured — not that the waiver is enforceable or anyone is compliant."));

    // roster
    var r = $("roster"); r.textContent = "";
    if (!parts.length) { r.appendChild(el("li", "empty", "No participants recorded yet.")); }
    parts.forEach(function (p) { r.appendChild(participantCard(p, trip)); });
  }

  function participantCard(p, trip) {
    var c = A.recordCompleteness(p, trip.date);
    var li = el("li", "pcard");
    var top = el("div", "top");
    var left = el("div");
    left.appendChild(el("div", "pname", p.name || "(no name)"));
    var meta = (c.age != null ? "age " + c.age : "age unknown") + (p.supersedes ? " · corrected record" : "");
    left.appendChild(el("div", "meta", meta));
    top.appendChild(left);
    top.appendChild(el("span", "badge " + (c.ready ? "ok" : "bad"), c.ready ? "complete" : "incomplete"));
    li.appendChild(top);

    if (c.missing.length) li.appendChild(el("div", "missing", "Missing: " + c.missing.join(", ")));
    if (c.flags.length) {
      var fl = el("ul", "flags");
      c.flags.forEach(function (f) { fl.appendChild(el("li", "flag " + f.level, f.text)); });
      li.appendChild(fl);
    }
    var act = el("div", "actions");
    var fix = el("button", "btn ghost sm", "Record a correction");
    fix.addEventListener("click", function () { openPartForm(trip, p); });
    act.appendChild(fix);
    li.appendChild(act);
    return li;
  }

  // ==================================================================
  // FORMS
  // ==================================================================
  function closeForms() {
    ["tripForm", "partForm", "signoffForm"].forEach(function (f) { show($(f), false); });
  }

  // ---- trip form ----
  var editingTripId = null, editingTripKey = null;
  function openTripForm(existing) {
    closeForms();
    editingTripId = existing ? existing.id : null;
    editingTripKey = existing ? existing.tripKey : null;
    $("tripFormTitle").textContent = existing ? "Correct trip details" : "New trip";
    show($("correctNote"), !!existing);
    $("f_activity").value = existing ? existing.activity || "" : "";
    $("f_date").value = existing ? existing.date || "" : todayISO();  // trap 21: today at entry time
    $("f_location").value = existing ? existing.location || "" : "";
    $("f_operator").value = existing ? existing.operator || "" : "";
    $("f_instructor").value = existing ? existing.instructor || "" : "";
    $("f_briefing").value = existing ? existing.briefing || "" : "";
    $("f_waiver").value = existing ? existing.waiver || "" : "";
    show($("tripForm"), true);
    $("f_activity").focus();
  }
  function saveTrip() {
    var content = {
      id: A.uid(), type: "trip", recordedAt: new Date().toISOString(),
      activity: $("f_activity").value.trim(), date: $("f_date").value,
      location: $("f_location").value.trim(), operator: $("f_operator").value.trim(),
      instructor: $("f_instructor").value.trim(), briefing: $("f_briefing").value.trim(),
      waiver: $("f_waiver").value.trim()
    };
    if (!content.activity || !content.date) { alert("Enter at least the activity and the date."); return; }
    content.tripKey = editingTripId ? editingTripKey : content.id;  // stable identity across corrections
    if (editingTripId) { content.supersedes = editingTripId; }
    state.log = A.appendEntry(state.log, content);
    persist();
    state.selectedTrip = content.tripKey;
    closeForms(); render();
  }

  // ---- participant form ----
  var editingPartId = null;
  function buildMedList() {
    var ul = $("medList"); ul.textContent = "";
    A.MEDICAL_QUESTIONS.forEach(function (m) {
      var li = el("li");
      var cb = el("input"); cb.type = "checkbox"; cb.id = "med_" + m.id; cb.setAttribute("data-med", m.id);
      var lb = el("label", null, m.q); lb.setAttribute("for", "med_" + m.id);
      li.appendChild(cb); li.appendChild(lb); ul.appendChild(li);
    });
  }
  function refreshMinor() {
    var trip = selectedTripEntry();
    var age = trip ? A.ageOn($("p_dob").value, trip.date) : null;
    var minor = A.isMinor(age);
    show($("minorNote"), minor);
    show($("guardianBlock"), minor);
  }
  function openPartForm(trip, existing) {
    closeForms();
    editingPartId = existing ? existing.id : null;
    $("partFormTitle").textContent = existing ? "Correct participant record" : "Add participant";
    show($("partCorrectNote"), !!existing);
    $("waiverShown").textContent = trip.waiver
      ? "You are signing against this trip's waiver: \u201c" + trip.waiver + "\u201d"
      : "No waiver wording was set for this trip — add it under \u201cCorrect trip details\u201d so guests sign against real wording.";
    $("p_name").value = existing ? existing.name || "" : "";
    $("p_dob").value = existing ? existing.dob || "" : "";
    $("p_emName").value = existing ? existing.emergencyName || "" : "";
    $("p_emPhone").value = existing ? existing.emergencyPhone || "" : "";
    $("p_other").value = existing ? existing.otherConditions || "" : "";
    $("p_fit").checked = existing ? !!existing.declaredFit : false;
    $("p_brief").checked = existing ? !!existing.briefingAck : false;
    $("p_gName").value = existing ? existing.guardianName || "" : "";
    buildMedList();
    if (existing && existing.medical) {
      A.MEDICAL_QUESTIONS.forEach(function (m) { var cb = $("med_" + m.id); if (cb) cb.checked = !!existing.medical[m.id]; });
    }
    pads.p.clear(); if (existing && existing.signature) pads.p.set(existing.signature);
    pads.pg.clear(); if (existing && existing.guardianSignature) pads.pg.set(existing.guardianSignature);
    refreshMinor();
    show($("partForm"), true);
    $("p_name").focus();
  }
  function savePart() {
    var trip = selectedTripEntry();
    if (!trip) return;
    var medical = {};
    A.MEDICAL_QUESTIONS.forEach(function (m) { var cb = $("med_" + m.id); if (cb && cb.checked) medical[m.id] = true; });
    var sig = pads.p.toData();
    var content = {
      id: A.uid(), type: "participant", tripKey: trip.tripKey, recordedAt: new Date().toISOString(),
      name: $("p_name").value.trim(), dob: $("p_dob").value,
      emergencyName: $("p_emName").value.trim(), emergencyPhone: $("p_emPhone").value.trim(),
      medical: medical, otherConditions: $("p_other").value.trim(),
      declaredFit: $("p_fit").checked,
      waiverSigned: !!sig, signature: sig,
      waiverText: trip.waiver || "", briefingText: trip.briefing || "",
      briefingAck: $("p_brief").checked,
      guardianName: $("p_gName").value.trim(), guardianSignature: pads.pg.toData()
    };
    if (!content.name) { alert("Enter the participant's name."); return; }
    if (editingPartId) content.supersedes = editingPartId;
    state.log = A.appendEntry(state.log, content);
    persist(); closeForms(); render();
  }

  // ---- instructor sign-off ----
  function openSignoff() {
    closeForms();
    var trip = selectedTripEntry();
    var existing = A.signoffOf(state.log, trip.tripKey);
    $("so_name").value = existing ? existing.instructor || trip.instructor || "" : trip.instructor || "";
    pads.so.clear(); if (existing && existing.signature) pads.so.set(existing.signature);
    show($("signoffForm"), true);
    $("so_name").focus();
  }
  function saveSignoff() {
    var trip = selectedTripEntry();
    var sig = pads.so.toData();
    if (!sig) { alert("The instructor must sign to record the sign-off."); return; }
    var existing = A.signoffOf(state.log, trip.tripKey);
    var content = {
      id: A.uid(), type: "signoff", tripKey: trip.tripKey, recordedAt: new Date().toISOString(),
      instructor: $("so_name").value.trim() || trip.instructor || "", signature: sig
    };
    if (existing) content.supersedes = existing.id;
    state.log = A.appendEntry(state.log, content);
    persist(); closeForms(); render();
  }

  // ==================================================================
  // PRINT PACK
  // ==================================================================
  function buildPrintPack() {
    var trip = selectedTripEntry();
    if (!trip) return false;
    var parts = A.participantsOf(state.log, trip.tripKey);
    var signoff = A.signoffOf(state.log, trip.tripKey);
    var v = A.tripCompleteness(trip, parts, signoff);
    var chain = A.verifyChain(state.log);
    var pp = $("printPack"); pp.textContent = "";

    pp.appendChild(el("h2", null, "Adventure activity record pack"));
    if (!v.ready || !chain.ok) {
      pp.appendChild(el("span", "draft", chain.ok ? "DRAFT — record incomplete" : "DRAFT — integrity check FAILED"));
    }
    var dl = el("dl", "facts");
    [["Activity", trip.activity], ["Date", fmtDate(trip.date)], ["Location", trip.location],
     ["Operator", trip.operator], ["Lead instructor", trip.instructor],
     ["Printed", new Date().toLocaleString()],
     ["Briefing given", trip.briefing]].forEach(function (row) {
      dl.appendChild(el("dt", null, row[0])); dl.appendChild(el("dd", null, row[1] || "—"));
    });
    pp.appendChild(dl);

    parts.forEach(function (p) {
      var c = A.recordCompleteness(p, trip.date);
      var box = el("div", "ppart");
      box.appendChild(el("h3", null, p.name + (c.ready ? "" : "  — INCOMPLETE")));
      var d = el("dl", "facts");
      // The waiver shown is the wording THIS guest signed (snapshotted in the entry),
      // never the trip's current template — editing the template later must not
      // rewrite what a guest already agreed to.
      [["Age", c.age != null ? String(c.age) : "unknown"],
       ["Emergency contact", (p.emergencyName || "—") + " · " + (p.emergencyPhone || "—")],
       ["Declared medically fit", p.declaredFit ? "yes" : "NO"],
       ["Received safety briefing", p.briefingAck ? "yes" : "NO"],
       ["Declared conditions", c.declared.length ? c.declared.join("; ") : "none declared"],
       ["Waiver signed", p.waiverText ? p.waiverText : "(no waiver wording was recorded for this guest)"]].forEach(function (row) {
        d.appendChild(el("dt", null, row[0])); d.appendChild(el("dd", null, row[1]));
      });
      box.appendChild(d);
      c.flags.forEach(function (f) { box.appendChild(el("p", null, "\u26a0 " + f.text)); });
      if (p.signature) { var img = el("img", "sig"); img.src = p.signature; img.alt = "participant signature"; box.appendChild(img); }
      if (p.guardianName || p.guardianSignature) {
        box.appendChild(el("p", null, "Signed by guardian: " + (p.guardianName || "—")));
        if (p.guardianSignature) { var gi = el("img", "sig"); gi.src = p.guardianSignature; gi.alt = "guardian signature"; box.appendChild(gi); }
      }
      pp.appendChild(box);
    });

    var sbox = el("div", "ppart");
    sbox.appendChild(el("h3", null, "Instructor safety-briefing sign-off"));
    if (signoff && signoff.signature) {
      sbox.appendChild(el("p", null, "Signed by " + (signoff.instructor || "—") + " on " + new Date(signoff.recordedAt).toLocaleString()));
      var si = el("img", "sig"); si.src = signoff.signature; si.alt = "instructor signature"; sbox.appendChild(si);
    } else { sbox.appendChild(el("p", null, "NOT recorded.")); }
    pp.appendChild(sbox);

    var tail = (parts.length ? parts.length : 0);
    var stamp = el("div", "stamp");
    stamp.appendChild(el("div", null, "Integrity: " + (chain.ok ? "verified — " + state.log.length + " linked entries" : "FAILED at entry " + chain.brokenAt + " — " + chain.reason)));
    if (state.log.length) stamp.appendChild(el("div", null, "Chain head hash: " + state.log[state.log.length - 1].hash));
    stamp.appendChild(el("div", null, "Generated by Open MSME Adventure Activity Waiver & Safety-Briefing Logger. Evidence record only — not legal advice or a compliance certificate."));
    pp.appendChild(stamp);
    return true;
  }
  function printPack() {
    if (!buildPrintPack()) return;
    window.print();
  }

  // ==================================================================
  // INTEGRITY & BACKUP
  // ==================================================================
  function verify() {
    var out = $("verifyOut");
    var r = A.verifyChain(state.log);
    out.className = "integrity";
    if (r.ok) { out.textContent = "\u2714 Verified: " + state.log.length + " linked entries, none altered. Head hash " + (state.log.length ? state.log[state.log.length - 1].hash : "—"); }
    else { out.textContent = "\u2716 TAMPER DETECTED at entry " + r.brokenAt + ": " + r.reason + ". Restore from a trusted backup."; }
  }
  function exportBackup() {
    var blob = new Blob([A.serializeStore(state.log)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = el("a");
    a.href = url;
    a.download = "aaw-backup-" + todayISO() + ".json";   // trap 9: no names in the filename
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var r = A.parseStore(String(reader.result));
      if (!r.ok) { alert("That file could not be restored: " + r.error); return; }
      if (state.log.length && !confirm("Restoring replaces the " + state.log.length + " record(s) now in this browser with the backup's " + r.log.length + ". Continue?")) return;
      state.log = r.log; state.selectedTrip = null; persist(); render(); verify();
    };
    reader.onerror = function () { alert("Could not read that file."); };
    reader.readAsText(file);
  }

  // ==================================================================
  // WIRE UP
  // ==================================================================
  function init() {
    pads.p = new SignaturePad($("p_sig"));
    pads.pg = new SignaturePad($("p_gSig"));
    pads.so = new SignaturePad($("so_sig"));
    buildMedList();
    load();
    render();

    $("tripSel").addEventListener("change", function () { state.selectedTrip = this.value || null; closeForms(); render(); });
    $("newTrip").addEventListener("click", function () { openTripForm(null); });
    $("editTrip").addEventListener("click", function () { var t = selectedTripEntry(); if (t) openTripForm(t); });
    $("addPart").addEventListener("click", function () { var t = selectedTripEntry(); if (t) openPartForm(t, null); });
    $("signoffBtn").addEventListener("click", openSignoff);
    $("printPackBtn").addEventListener("click", printPack);

    $("saveTrip").addEventListener("click", saveTrip);
    $("cancelTrip").addEventListener("click", function () { closeForms(); });
    $("savePart").addEventListener("click", savePart);
    $("cancelPart").addEventListener("click", function () { closeForms(); });
    $("saveSignoff").addEventListener("click", saveSignoff);
    $("cancelSignoff").addEventListener("click", function () { closeForms(); });

    $("p_dob").addEventListener("change", refreshMinor);
    $("p_sigClear").addEventListener("click", function () { pads.p.clear(); });
    $("p_gSigClear").addEventListener("click", function () { pads.pg.clear(); });
    $("so_sigClear").addEventListener("click", function () { pads.so.clear(); });

    $("verifyBtn").addEventListener("click", verify);
    $("exportBtn").addEventListener("click", exportBackup);
    $("importBtn").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", function () { if (this.files && this.files[0]) importBackup(this.files[0]); this.value = ""; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
