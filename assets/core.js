/* Adventure Activity Waiver & Safety-Briefing Logger — pure core logic.
   No DOM, no network. Shared verbatim by the browser (window.AAW) and by node --test.
   Money is not handled here; all evidence is text, dates and signatures. */
(function (global) {
  "use strict";

  /* ---------------------------------------------------------------------- *
   * SHA-256 (pure JS, synchronous). Works on file://, localhost and node
   * identically, so the hash chain never depends on WebCrypto/secure context.
   * Operates on a Uint8Array; strings are UTF-8 encoded first.
   * ---------------------------------------------------------------------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256Bytes(bytes) {
    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
        h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    var l = bytes.length;
    var bitLen = l * 8;
    // padded length: message + 0x80 + zeros + 8-byte length, multiple of 64
    var withOne = l + 1;
    var total = withOne + ((56 - (withOne % 64) + 64) % 64) + 8;
    var msg = new Uint8Array(total);
    msg.set(bytes, 0);
    msg[l] = 0x80;
    // 64-bit big-endian bit length; JS bitwise is 32-bit so split hi/lo.
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    msg[total - 8] = (hi >>> 24) & 0xff; msg[total - 7] = (hi >>> 16) & 0xff;
    msg[total - 6] = (hi >>> 8) & 0xff;  msg[total - 5] = hi & 0xff;
    msg[total - 4] = (lo >>> 24) & 0xff; msg[total - 3] = (lo >>> 16) & 0xff;
    msg[total - 2] = (lo >>> 8) & 0xff;  msg[total - 1] = lo & 0xff;

    var w = new Array(64);
    for (var off = 0; off < total; off += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = (msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) |
               (msg[off + i * 4 + 2] << 8) | (msg[off + i * 4 + 3]);
      }
      for (var t = 16; t < 64; t++) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, hh = h7;
      for (var j = 0; j < 64; j++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (hh + S1 + ch + K[j] + w[j]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + hh) | 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(function (x) {
      return ("00000000" + (x >>> 0).toString(16)).slice(-8);
    }).join("");
  }

  var ENC = new TextEncoder();
  function sha256hex(str) { return sha256Bytes(ENC.encode(String(str))); }

  /* ---------------------------------------------------------------------- *
   * Canonical form + hash chain (traps 5, 13, 15).
   * Keys sorted recursively so the hash is stable regardless of field order.
   * A version tag (ENTRY_VERSION) is folded into the hash: adding a field to
   * the schema later bumps the version and leaves old entries verifying under
   * their own stored _v, so the chain does not read as broken (trap 13).
   * ---------------------------------------------------------------------- */
  var ENTRY_VERSION = "aaw-entry-v1";
  var GENESIS = "GENESIS";

  function canonicalize(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
    var keys = Object.keys(value).sort();
    return "{" + keys.map(function (k) {
      return JSON.stringify(k) + ":" + canonicalize(value[k]);
    }).join(",") + "}";
  }

  // The hashed payload excludes the chain fields themselves (hash, prevHash),
  // and pins the version that was used, so a later schema change cannot
  // retroactively alter an old entry's hash.
  function hashableContent(entry) {
    var c = {};
    for (var k in entry) {
      if (!entry.hasOwnProperty(k)) continue;
      if (k === "hash" || k === "prevHash") continue;
      c[k] = entry[k];
    }
    return c;
  }

  function computeHash(prevHash, entry) {
    var v = entry._v || ENTRY_VERSION;
    return sha256hex(v + "\n" + prevHash + "\n" + canonicalize(hashableContent(entry)));
  }

  // Build a new entry linked to the tail of `log`. Pure: does not mutate log.
  // `content` must already carry recordedAt (machine time, set by the caller).
  function makeEntry(log, content) {
    var prevHash = log.length ? log[log.length - 1].hash : GENESIS;
    var entry = {};
    for (var k in content) if (content.hasOwnProperty(k)) entry[k] = content[k];
    entry._v = ENTRY_VERSION;
    entry.prevHash = prevHash;
    entry.hash = computeHash(prevHash, entry);
    return entry;
  }

  function appendEntry(log, content) {
    return log.concat([makeEntry(log, content)]);
  }

  // Re-walk the chain. Returns the FIRST break, named by index (trap 5, 11).
  function verifyChain(log) {
    for (var i = 0; i < log.length; i++) {
      var e = log[i];
      var expectedPrev = i === 0 ? GENESIS : log[i - 1].hash;
      if (e.prevHash !== expectedPrev) {
        return { ok: false, brokenAt: i, reason: "entry " + i + " does not link to the previous entry" };
      }
      if (computeHash(e.prevHash, e) !== e.hash) {
        return { ok: false, brokenAt: i, reason: "entry " + i + " was altered after it was recorded" };
      }
    }
    return { ok: true, brokenAt: -1, reason: "" };
  }

  /* ---------------------------------------------------------------------- *
   * Append-only replay (traps 4, 16).
   * A correction is a NEW entry carrying supersedes = <id of the entry it
   * replaces>. The effective version of a record is the leaf of its supersede
   * chain. Derived purely from the log and independent of array order, so a
   * correction recorded late gives the same result as one recorded in order.
   * ---------------------------------------------------------------------- */
  function effectiveById(log, type) {
    var byId = {}, superseded = {};
    for (var i = 0; i < log.length; i++) {
      var e = log[i];
      if (type && e.type !== type) continue;
      byId[e.id] = e;
      if (e.supersedes) superseded[e.supersedes] = true;
    }
    var out = [];
    for (var id in byId) {
      if (superseded[id]) continue;           // replaced by a later correction
      var e2 = byId[id];
      if (e2.voided) continue;                // a correction may retract a record
      out.push(e2);
    }
    return out;
  }

  // A trip's identity is its tripKey, which stays constant across corrections
  // (a correction is a new entry with a new id but the SAME tripKey). Child
  // records reference tripKey, so correcting a trip never orphans them (trap 24).
  function trips(log) { return effectiveById(log, "trip"); }
  function participantsOf(log, tripKey) {
    return effectiveById(log, "participant").filter(function (p) { return p.tripKey === tripKey; });
  }
  function signoffOf(log, tripKey) {
    var s = effectiveById(log, "signoff").filter(function (x) { return x.tripKey === tripKey; });
    return s.length ? s[s.length - 1] : null;
  }

  /* ---------------------------------------------------------------------- *
   * Dates & minors (traps 3, 21).
   * Age of majority is 18 in both India (Indian Majority Act 1875, as amended)
   * and the Philippines (RA 6809). "today" is taken at the moment the caller
   * passes it, never cached.
   * ---------------------------------------------------------------------- */
  var AGE_OF_MAJORITY = 18;

  // Whole years from dob to onDate, both "YYYY-MM-DD". null if either is unparseable.
  function ageOn(dob, onDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || "") || !/^\d{4}-\d{2}-\d{2}$/.test(onDate || "")) return null;
    var b = dob.split("-").map(Number), o = onDate.split("-").map(Number);
    var age = o[0] - b[0];
    if (o[1] < b[1] || (o[1] === b[1] && o[2] < b[2])) age--;   // birthday not yet reached
    return age;
  }
  function isMinor(age) { return age !== null && age < AGE_OF_MAJORITY; }

  // Collapse spacing/case/punctuation so "A. Rao" and "a rao" compare equal (trap 20).
  function normName(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }
  function duplicateNames(participants) {
    var seen = {}, dups = {};
    participants.forEach(function (p) {
      var k = normName(p.name);
      if (!k) return;
      if (seen[k]) dups[k] = true; else seen[k] = true;
    });
    return participants.filter(function (p) { return dups[normName(p.name)]; }).map(function (p) { return p.name; });
  }

  /* ---------------------------------------------------------------------- *
   * Completeness verdicts (traps 1, 10, 11).
   * `ready` means ONLY: every piece of evidence this tool tracks has been
   * captured. It is NOT a statement that a waiver is legally enforceable or
   * that the operator is compliant — the UI and README say so plainly.
   * A medical condition or a minor never silently passes: they surface as
   * flags/missing, never as a clean "all good".
   * ---------------------------------------------------------------------- */
  var MEDICAL_QUESTIONS = [
    { id: "heart", q: "Heart condition, chest pain or high blood pressure" },
    { id: "resp", q: "Asthma or other breathing/respiratory condition" },
    { id: "epilepsy", q: "Epilepsy, seizures, fainting or dizziness" },
    { id: "pregnancy", q: "Pregnant" },
    { id: "surgery", q: "Surgery, injury or hospital stay in the last 12 months" },
    { id: "medication", q: "Currently taking prescription medication" },
    { id: "allergy", q: "Serious allergy (food, sting, medication)" }
  ];

  // participant: { name, dob, emergencyName, emergencyPhone, medical:{<id>:true...},
  //   otherConditions, declaredFit, waiverSigned, signature, briefingAck,
  //   guardianName, guardianSignature }
  // `onDate` = the trip/activity date the age is judged against.
  function recordCompleteness(p, onDate) {
    p = p || {};
    var missing = [], flags = [];
    if (!String(p.name || "").trim()) missing.push("participant name");
    var age = ageOn(p.dob, onDate);
    if (age === null) missing.push("date of birth");
    if (!String(p.emergencyName || "").trim()) missing.push("emergency contact name");
    if (!String(p.emergencyPhone || "").trim()) missing.push("emergency contact phone");
    if (!p.declaredFit) missing.push("signed medical self-declaration");
    if (!p.briefingAck) missing.push("safety-briefing acknowledgement");

    // Who signs the liability waiver depends on age. An adult signs for themselves;
    // for a minor the participant's own signature does not stand, so a parent/guardian
    // signs INSTEAD (not in addition) — matching the instruction shown in the UI
    // ("a parent/guardian must sign, not the participant"). Requiring both would make
    // a correctly-completed minor record read as incomplete forever.
    if (isMinor(age)) {
      flags.push({ level: "warn", text: "Participant is a minor (" + age + "): a parent/guardian must sign, not the participant." });
      if (!String(p.guardianName || "").trim() || !p.guardianSignature) {
        missing.push("parent/guardian signature");
      }
    } else if (!p.waiverSigned || !p.signature) {
      missing.push("liability waiver signature");
    }

    // A declared condition is a self-declaration, never medical clearance.
    var declared = [];
    MEDICAL_QUESTIONS.forEach(function (m) { if (p.medical && p.medical[m.id]) declared.push(m.q); });
    if (String(p.otherConditions || "").trim()) declared.push("other: " + p.otherConditions);
    if (declared.length) {
      flags.push({
        level: "bad",
        text: "Declared medical condition(s) — a self-declaration is NOT medical clearance. The instructor must assess fitness before the activity: " + declared.join("; ")
      });
    }

    return { ready: missing.length === 0, missing: missing, flags: flags, age: age, declared: declared };
  }

  // Trip is "pack ready" only if the trip is defined, the briefing is logged,
  // the instructor has signed off, there is at least one participant, and every
  // participant record is ready. Zero participants is NOT "all clear" (trap 11).
  function tripCompleteness(trip, participants, signoff) {
    trip = trip || {};
    var issues = [];
    if (!String(trip.activity || "").trim()) issues.push("activity not named");
    if (!String(trip.date || "").trim()) issues.push("activity date not set");
    if (!String(trip.operator || "").trim()) issues.push("operator name not set");
    if (!String(trip.instructor || "").trim()) issues.push("lead instructor not named");
    if (!String(trip.briefing || "").trim()) issues.push("safety-briefing content not recorded");
    if (!signoff || !signoff.signature) issues.push("instructor safety-briefing sign-off not recorded");
    if (!participants || participants.length === 0) {
      issues.push("no participant records on this trip");
    } else {
      var notReady = 0;
      participants.forEach(function (p) {
        if (!recordCompleteness(p, trip.date).ready) notReady++;
      });
      if (notReady) issues.push(notReady + " of " + participants.length + " participant record(s) incomplete");
    }
    var dups = participants ? duplicateNames(participants) : [];
    return { ready: issues.length === 0, issues: issues, duplicateNames: dups };
  }

  /* ---------------------------------------------------------------------- *
   * Storage parse (trap 23): a damaged / empty / truncated file is refused
   * loudly. A refusal is NOT an empty log. A genuinely fresh store (no key)
   * is distinct from a corrupt one.
   * ---------------------------------------------------------------------- */
  var STORE_VERSION = 1;
  function parseStore(text) {
    if (text === null || text === undefined) return { ok: true, log: [], fresh: true };
    if (typeof text !== "string" || text.trim() === "") {
      return { ok: false, error: "The saved data is empty or unreadable. Do not continue — restore from a backup." };
    }
    var data;
    try { data = JSON.parse(text); }
    catch (e) { return { ok: false, error: "The saved data is damaged (not valid JSON). Restore from a backup rather than overwrite it." }; }
    if (!data || typeof data !== "object" || !Array.isArray(data.log)) {
      return { ok: false, error: "The saved data is not in this tool's format. Restore from a backup." };
    }
    for (var i = 0; i < data.log.length; i++) {
      var e = data.log[i];
      if (!e || typeof e !== "object" || typeof e.hash !== "string" || typeof e.prevHash !== "string") {
        return { ok: false, error: "Entry " + i + " in the saved data is malformed. Restore from a backup." };
      }
    }
    return { ok: true, log: data.log, fresh: false };
  }
  function serializeStore(log) {
    return JSON.stringify({ v: STORE_VERSION, log: log });
  }

  function uid() {
    return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  var api = {
    ENTRY_VERSION: ENTRY_VERSION, GENESIS: GENESIS, STORE_VERSION: STORE_VERSION,
    AGE_OF_MAJORITY: AGE_OF_MAJORITY, MEDICAL_QUESTIONS: MEDICAL_QUESTIONS,
    sha256hex: sha256hex, canonicalize: canonicalize,
    makeEntry: makeEntry, appendEntry: appendEntry, computeHash: computeHash, verifyChain: verifyChain,
    effectiveById: effectiveById, trips: trips, participantsOf: participantsOf, signoffOf: signoffOf,
    ageOn: ageOn, isMinor: isMinor, normName: normName, duplicateNames: duplicateNames,
    recordCompleteness: recordCompleteness, tripCompleteness: tripCompleteness,
    parseStore: parseStore, serializeStore: serializeStore, uid: uid
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.AAW = api;
})(typeof self !== "undefined" ? self : this);
