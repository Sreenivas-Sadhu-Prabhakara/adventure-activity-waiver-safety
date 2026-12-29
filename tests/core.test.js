"use strict";
// Tests for the Adventure Activity Waiver & Safety-Briefing Logger core logic.
// Each block is tied to one way the tool could mislead its user (see README / BRIEF step 3).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const A = require("../assets/core.js");

// A fully-complete adult participant, used as a baseline the risk tests chip away at.
function fullAdult() {
  return {
    name: "Asha Rao", dob: "1990-05-01",
    emergencyName: "R Rao", emergencyPhone: "+91 90000 00000",
    medical: {}, otherConditions: "", declaredFit: true,
    waiverSigned: true, signature: "data:image/png;base64,AAAA",
    briefingAck: true
  };
}
const TRIP_DATE = "2026-12-29";

// ---- SHA-256 correctness: the hash chain is only as trustworthy as the hash ----
test("sha256hex matches published NIST vectors", () => {
  assert.equal(A.sha256hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(A.sha256hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  // multi-block message (> 55 bytes) exercises the padding branch
  assert.equal(
    A.sha256hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
  );
});

// ---- RISK 1: an incomplete record shown as "ready" ----
test("RISK1 every missing evidence field blocks ready and is named", () => {
  assert.equal(A.recordCompleteness(fullAdult(), TRIP_DATE).ready, true);
  const fields = {
    name: "participant name", dob: "date of birth",
    emergencyName: "emergency contact name", emergencyPhone: "emergency contact phone",
    declaredFit: "signed medical self-declaration",
    waiverSigned: "liability waiver signature", briefingAck: "safety-briefing acknowledgement"
  };
  for (const [k, label] of Object.entries(fields)) {
    const p = fullAdult();
    if (typeof p[k] === "boolean") p[k] = false; else p[k] = "";
    const r = A.recordCompleteness(p, TRIP_DATE);
    assert.equal(r.ready, false, `${k} should block ready`);
    assert.ok(r.missing.includes(label), `${k} should appear in missing as "${label}"`);
  }
});

test("RISK1 a signed flag with no signature image is still incomplete", () => {
  const p = fullAdult(); p.signature = "";
  const r = A.recordCompleteness(p, TRIP_DATE);
  assert.equal(r.ready, false);
  assert.ok(r.missing.includes("liability waiver signature"));
});

// ---- RISK 11: an empty trip must never read as "all clear" ----
test("RISK11 a trip with zero participants is not pack-ready", () => {
  const trip = { activity: "River rafting", date: TRIP_DATE, operator: "Op", instructor: "Guide", briefing: "x" };
  const signoff = { signature: "data:..." };
  const r = A.tripCompleteness(trip, [], signoff);
  assert.equal(r.ready, false);
  assert.ok(r.issues.some(s => /no participant/.test(s)));
});

test("RISK11 a trip is pack-ready only when the trip, sign-off and every record are complete", () => {
  const trip = { activity: "River rafting", date: TRIP_DATE, operator: "Op", instructor: "Guide", briefing: "wear the vest" };
  const signoff = { signature: "data:sig" };
  assert.equal(A.tripCompleteness(trip, [fullAdult()], signoff).ready, true);
  assert.equal(A.tripCompleteness(trip, [fullAdult()], null).ready, false);       // no instructor sign-off
  const bad = fullAdult(); bad.briefingAck = false;
  assert.equal(A.tripCompleteness(trip, [fullAdult(), bad], signoff).ready, false); // one record short
  const noBrief = Object.assign({}, trip, { briefing: "" });
  assert.equal(A.tripCompleteness(noBrief, [fullAdult()], signoff).ready, false);   // briefing not recorded
});

// ---- RISK 5: a declared medical condition silently passing as "clear" ----
test("RISK5 declaring a condition raises a loud flag, never a clean pass", () => {
  const p = fullAdult(); p.medical = { heart: true }; p.declaredFit = true;
  const r = A.recordCompleteness(p, TRIP_DATE);
  assert.ok(r.declared.length >= 1);
  assert.ok(r.flags.some(f => f.level === "bad" && /not medical clearance/i.test(f.text)));
  // still "ready" as evidence, but the flag makes the condition impossible to miss
  assert.equal(r.ready, true);
});

test("RISK5 a free-text other-condition also raises the flag", () => {
  const p = fullAdult(); p.otherConditions = "recent knee operation";
  const r = A.recordCompleteness(p, TRIP_DATE);
  assert.ok(r.flags.some(f => f.level === "bad"));
  assert.ok(r.declared.some(d => /knee/.test(d)));
});

// ---- RISK: minors — the participant's own signature does not stand ----
test("minor needs a guardian signature; adult does not", () => {
  const minor = fullAdult(); minor.dob = "2015-01-01"; // age 11 on trip date
  let r = A.recordCompleteness(minor, TRIP_DATE);
  assert.equal(r.ready, false);
  assert.ok(r.missing.includes("parent/guardian signature"));
  assert.ok(r.flags.some(f => /minor/i.test(f.text)));
  minor.guardianName = "Parent"; minor.guardianSignature = "data:sig";
  r = A.recordCompleteness(minor, TRIP_DATE);
  assert.equal(r.ready, true);
});

test("a minor is complete on the guardian signature alone — not blocked for the minor's own", () => {
  // The UI tells the guide the participant must NOT sign — the guardian signs instead.
  // A guide who follows that instruction captures only the guardian signature.
  const minor = {
    name: "Tara", dob: "2012-03-10", // 14 on the trip date
    emergencyName: "R Rao", emergencyPhone: "+91 90000 00000",
    medical: {}, otherConditions: "", declaredFit: true,
    waiverSigned: false, signature: "",            // minor did NOT sign (as instructed)
    briefingAck: true,
    guardianName: "R Rao", guardianSignature: "data:sig"
  };
  const r = A.recordCompleteness(minor, TRIP_DATE);
  assert.ok(!r.missing.includes("liability waiver signature"),
    "a minor must not be asked for their own waiver signature");
  assert.equal(r.ready, true, "guardian signature completes a minor record");

  // An adult, by contrast, still owes their own signature.
  const adult = Object.assign({}, minor, { dob: "1990-05-01", guardianName: "", guardianSignature: "" });
  const ra = A.recordCompleteness(adult, TRIP_DATE);
  assert.equal(ra.ready, false);
  assert.ok(ra.missing.includes("liability waiver signature"));
});

test("ageOn counts whole years and handles a birthday not yet reached", () => {
  assert.equal(A.ageOn("2009-12-30", "2026-12-29"), 16); // day before 17th birthday
  assert.equal(A.ageOn("2009-12-29", "2026-12-29"), 17); // exactly 17th birthday
  assert.equal(A.ageOn("2008-12-30", "2026-12-29"), 17); // turns 18 tomorrow -> still a minor
  assert.equal(A.ageOn("bad", "2026-12-29"), null);
});

// ---- RISK 4 + 16: append-only; corrections supersede; replay is order-independent ----
test("RISK4 no exported mutate/delete path; a correction is a new superseding entry", () => {
  assert.equal(typeof A.appendEntry, "function");
  assert.equal(A.update, undefined);
  assert.equal(A.deleteEntry, undefined);
  let log = [];
  log = A.appendEntry(log, { id: "t1", type: "trip", activity: "Zip-line", recordedAt: "2026-12-29T10:00:00Z" });
  const original = JSON.stringify(log[0]);
  log = A.appendEntry(log, { id: "t1b", type: "trip", supersedes: "t1", activity: "Zip-line (corrected)", recordedAt: "2026-12-29T11:00:00Z" });
  assert.equal(JSON.stringify(log[0]), original, "original entry must be untouched");
  const eff = A.trips(log);
  assert.equal(eff.length, 1);
  assert.equal(eff[0].activity, "Zip-line (corrected)");
});

test("RISK16 corrections give the same effective state in any log order", () => {
  const base = [
    { id: "t1", type: "trip", activity: "A", recordedAt: "t0" },
    { id: "t1b", type: "trip", supersedes: "t1", activity: "A2", recordedAt: "t2" },
    { id: "t2", type: "trip", activity: "B", recordedAt: "t1" }
  ];
  const inOrder = A.trips(base).map(t => t.id + ":" + t.activity).sort().join("|");
  const shuffled = A.trips([base[2], base[1], base[0]]).map(t => t.id + ":" + t.activity).sort().join("|");
  assert.equal(inOrder, shuffled);
  assert.equal(inOrder, "t1b:A2|t2:B"); // t1 superseded out, t1b and t2 remain
});

// ---- RISK24: correcting a trip must not orphan its participants ----
test("RISK24 participants/sign-off follow tripKey across a trip correction", () => {
  let log = [];
  log = A.appendEntry(log, { id: "t1", type: "trip", tripKey: "k1", activity: "Rafting", date: "2026-12-29", recordedAt: "t0" });
  log = A.appendEntry(log, { id: "p1", type: "participant", tripKey: "k1", name: "Asha", recordedAt: "t1" });
  log = A.appendEntry(log, { id: "s1", type: "signoff", tripKey: "k1", signature: "x", recordedAt: "t2" });
  // correct the trip: new entry id, SAME tripKey
  log = A.appendEntry(log, { id: "t1b", type: "trip", tripKey: "k1", supersedes: "t1", activity: "Rafting (corrected)", date: "2026-12-29", recordedAt: "t3" });
  const trip = A.trips(log)[0];
  assert.equal(trip.id, "t1b");
  assert.equal(trip.tripKey, "k1");
  assert.equal(A.participantsOf(log, trip.tripKey).length, 1, "participant must still belong to the corrected trip");
  assert.ok(A.signoffOf(log, trip.tripKey), "sign-off must still belong to the corrected trip");
});

// ---- RISK: "tamper-evident" is real — a mutated serialized entry is caught ----
test("verifyChain passes a clean chain and names the index of any tampering", () => {
  let log = [];
  log = A.appendEntry(log, { id: "t1", type: "trip", activity: "Rafting", recordedAt: "t0" });
  log = A.appendEntry(log, { id: "p1", type: "participant", tripId: "t1", name: "Asha", recordedAt: "t1" });
  log = A.appendEntry(log, { id: "s1", type: "signoff", tripId: "t1", instructor: "Guide", recordedAt: "t2" });
  assert.deepEqual(A.verifyChain(log), { ok: true, brokenAt: -1, reason: "" });

  // Simulate an edit to a persisted entry (round-trip through JSON like real storage).
  const tampered = JSON.parse(JSON.stringify(log));
  tampered[1].name = "Someone Else";
  const v = A.verifyChain(tampered);
  assert.equal(v.ok, false);
  assert.equal(v.brokenAt, 1);

  // Deleting a middle entry breaks the prevHash link, and is also caught.
  const removed = JSON.parse(JSON.stringify(log));
  removed.splice(1, 1);
  assert.equal(A.verifyChain(removed).ok, false);
});

test("hash is version-tagged and order-independent in field order", () => {
  let log = [];
  log = A.appendEntry(log, { id: "x", type: "trip", a: 1, b: 2, recordedAt: "t0" });
  const e = log[0];
  assert.equal(e._v, A.ENTRY_VERSION);
  // reordering keys must not change the computed hash
  const reordered = { recordedAt: "t0", type: "trip", b: 2, a: 1, id: "x", _v: e._v, prevHash: e.prevHash };
  assert.equal(A.computeHash(e.prevHash, reordered), e.hash);
  // changing the version tag changes the hash (old entries keep their own _v)
  const otherV = Object.assign({}, e, { _v: "aaw-entry-v2" });
  assert.notEqual(A.computeHash(e.prevHash, otherV), e.hash);
});

// ---- RISK 23: a damaged save must be refused loudly, not read as empty ----
test("RISK23 parseStore refuses damaged data and never reports it as an empty log", () => {
  assert.deepEqual(A.parseStore(null), { ok: true, log: [], fresh: true });     // genuinely fresh
  assert.equal(A.parseStore("").ok, false);                                     // empty string = damaged
  assert.equal(A.parseStore("{not json").ok, false);                            // truncated
  assert.equal(A.parseStore('{"v":1}').ok, false);                              // no log array
  assert.equal(A.parseStore('{"log":[{"nope":1}]}').ok, false);                 // malformed entry
  const good = A.serializeStore(A.appendEntry([], { id: "t1", type: "trip", recordedAt: "t0" }));
  const r = A.parseStore(good);
  assert.equal(r.ok, true);
  assert.equal(r.log.length, 1);
  assert.equal(r.fresh, false);
});

// ---- RISK 20: one name typed two ways must not quietly split ----
test("RISK20 look-alike names are matched and surfaced", () => {
  assert.equal(A.normName("A. Rao"), A.normName("a  rao"));
  const dups = A.duplicateNames([{ name: "A. Rao" }, { name: "a rao" }, { name: "Ben" }]);
  assert.deepEqual(dups.sort(), ["A. Rao", "a rao"]);
});
