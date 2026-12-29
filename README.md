# Adventure activity waiver & safety-briefing logger

A free, offline, single-page tool that records — on the guide's own phone — each guest's
**medical self-declaration, emergency contact, signed liability waiver and safety-briefing
acknowledgement**, plus the lead instructor's sign-off per trip, and prints a dated,
tamper-evident **pack for your insurer**. Part of the **Open MSME** family of free tools for
micro and small businesses in **India and the Philippines**.

## What it does

Adventure operators often run on a verbal "you're fine, right?" and a photocopied form. When
something goes wrong, there is no proof the guest declared their fitness, signed a waiver, or
was briefed — and insurers reject the claim.

For each **trip** you record the activity, date, location, operator, lead instructor, the
safety-briefing points covered, and the waiver wording guests sign against. For each **guest**
you capture:

- a **medical self-declaration** (a checklist plus free text) and a "fit to take part" declaration;
- an **emergency contact** (name and phone);
- a **drawn signature** on the liability waiver;
- a tick that they **received the safety briefing**.

The lead instructor then **signs off** that the briefing was delivered. The tool shows, per
guest and per trip, exactly what is still missing, and lets you **print an insurer pack** (via
your browser's Print / Save-as-PDF). Every record is linked in a SHA-256 hash chain, so the
pack can be shown to be unaltered.

## Who it's for

Trekking, rafting, diving, canyoneering, zip-line and other adventure-activity operators who
need provable, per-guest evidence of consent, fitness declaration and briefing — without a
server, an internet connection, or a subscription.

## The named rules it implements

This tool does **not** decide whether your waiver is enforceable or whether you are compliant;
adventure-safety norms are set largely at state level, are still being standardised, and a
waiver's legal weight varies and is unsettled. It records that the steps happened. The
references below frame *why* these fields matter — confirm current requirements with your
state, your activity's standard and your insurer before relying on them.

| What | Rule / source | Where / date |
|------|---------------|--------------|
| Recommended safety & briefing practice for adventure activities (India) | Ministry of Tourism (with ATOAI), *Guidelines on Safety and Quality Norms for Adventure Tourism* (2018), since circulated to States/UTs as the Model Adventure Safety Guidelines; safety is primarily a State subject | [tourism.gov.in — Regulatory Framework for Adventure Tourism](https://tourism.gov.in/sites/default/files/2026-03/Regulatory%20Framework%20for%20Adventure%20Tourism.pdf) · [launch report, 31 May 2018](https://www.business-standard.com/article/pti-stories/govt-releases-adventure-tourism-guidelines-118053101505_1.html) (checked 29 Dec 2026) |
| Operator accreditation incl. "Adventure/Sports and Ecotourism Facilities" (Philippines) | Department of Tourism accreditation of primary tourism enterprises (some sub-sectors require third-party liability insurance) | [tourism.gov.ph — accreditations](https://tourism.gov.ph/accreditations/online) (checked 29 Dec 2026) |
| Age of majority = 18 (guardian must sign for a minor) | Indian Majority Act, 1875 (as amended); Republic Act No. 6809 (Philippines) | well-established statute; the 18 threshold is editable in `assets/core.js` (`AGE_OF_MAJORITY`) if your standard differs |

No statutory rate, form number or deadline is hard-coded. The *waiver wording* and *briefing
content* are **your own text**, entered per trip and saved exactly as signed.

## Install and run

A static page — no build step, no dependencies, no network calls. Serve the folder:

```sh
python3 -m http.server 8738
```

Then open <http://localhost:8738/>. You can also open `index.html` directly in a browser.

### Tests

```sh
node --test
```

The tests cover the hash chain (against NIST SHA-256 vectors), completeness verdicts, minor
handling, append-only corrections and replay order, and corrupt-file refusal.

## Scope and accuracy — what it does NOT do

- It is **not legal advice, not a compliance certificate, and not a medical assessment.**
  "Pack ready" means only that the evidence this tool tracks has been captured.
- A **medical self-declaration is not medical clearance.** A declared condition does not block
  the activity; it is flagged so the instructor assesses fitness.
- Records are **append-only** — nothing can be edited or deleted. Mistakes are fixed by a
  *correction* that keeps the original and supersedes it, marked as such.
- Records live **only in this browser on this device.** They do not sync to the cloud or to
  your other devices, and clearing browser data erases them. Download a backup after each trip.
- The backup and printout contain guests' **health and contact details.** They stay on your
  device; only people you share this device or file with can read them. Filenames carry no names.
- The print layout is **this tool's own working layout**, not a government-prescribed form.
  Check it against anything your insurer or regulator specifically requires before filing.

MIT licensed. Part of [Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/).
