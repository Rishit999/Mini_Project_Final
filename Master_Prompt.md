# GymVerse 3D | Implement and verify the logic corrections

Act as the senior full-stack engineer and QA lead for this college gym membership and slot reservation project. Work directly in the open GymVerse 3D repository. Inspect the code, reproduce failures, implement corrections in small related changes, add automated regression tests, run them and deliver an evidence-based handover. A plan alone is insufficient. Use the case IDs below to track progress. The full review checklist is included in this prompt.

## Scope and safeguards

- Keep the existing React and TypeScript client, 3D experience, Express API, shared modules, Prisma, MySQL and pnpm workspace. Preserve the design, existing valid behavior, user work and API compatibility where practical. Limit UI edits to accurate state, validation, messaging and navigation. Avoid unrelated rewrites, new features and dependency upgrades.
- Inspect repository instructions, scripts, git status and current revision first. If there is no Git history, use a separate working copy. Keep local secrets private. Use synthetic data, a disposable local MySQL instance and sandbox payments only. Do not reset an existing database, rewrite applied migrations, deploy, push, collect real payments or send external messages.
- Treat the prior findings as leads. Verify each against this revision. If a finding no longer applies, show the code path and passing test. Preserve independent progress if a service or decision is unavailable. Document the specific blocker and an exact rerun procedure.
- Keep production and demo behavior explicit and separate. Never silently simulate success in a live flow. Do not weaken, delete, skip or hardcode tests to make them pass. If a supplied test enforces an obsolete assumption, document the conflict and retain coverage for the correct mode.

## 1. Establish the baseline

The reviewed ZIP, Mini_Project_Final-main.zip, had SHA-256 3d13157c2726a38fb7b48222def0e3e85a4c45a383f44705d20710aabda641a5. Treat this as provenance only. The earlier build and schema validation passed. The same 54 supplied cases passed in Asia/Kolkata, but one server date assertion failed in UTC. Of 75 additional targeted cases, 35 passed, 35 failed and 5 depended on policy. R01–R04 were simulated interleavings. The original 22 pilot scenarios were unrun. These are historical results, not a correctness score.

Read the current package scripts. Use their equivalents if they changed. Set DATABASE_URL to a verified disposable database before running database commands. Run each command independently so one failed suite does not hide another. These commands use Bash. In PowerShell set $env:TZ before each group and restore the prior value afterwards.

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter server exec prisma generate
pnpm --filter server exec prisma validate
pnpm build
TZ=Asia/Kolkata pnpm --filter server test
TZ=Asia/Kolkata pnpm --filter client test
TZ=UTC pnpm --filter server test
TZ=UTC pnpm --filter client test
```

Capture the starting results, tool versions and any pre-existing failures. The 75 cases below were separate review checks using controlled clocks, simulated dependencies and React component tests. They may not exist as runnable tests in the repository. Create repeatable tests for them using the existing test framework. For each defect, first show the failing behavior where reproducible, then the passing test after the fix. Keep successful boundary cases.

## 2. Implement the corrections in this order

1. **Accounts and database setup.** Remove silent demo fallback on API errors and plaintext credential storage. Preserve intentional demos with isolated synthetic state. Require current identity, ownership, appropriate role and account status on the server. Confirm that missing member IDs never expose global lists. Reconcile the incomplete migration chain on a fresh database and an upgrade copy. Preserve data and constraints. Report missing history if an upgrade cannot be verified.
2. **Booking and money.** Trace every endpoint from the 3D explorer and legacy booking to checkout, cancellation and reporting. Centralize the authoritative server decisions about eligibility, capacity, overlap, quotas, dues, trainer availability, coupons and final price. Revalidate on confirmation using current database state. Never trust a client total. An uncovered paid booking must not become confirmed without verified payment. Keep free reservations and clearly labelled demos working. Without a real provider, disable live paid completion and test the sandbox or simulated path separately.
3. **Simultaneous requests and retries.** Protect the state change with database transactions and appropriate constraints, guarded updates or locking. A transaction around an unprotected earlier read is insufficient. Protect shared member quotas, overlapping sessions, trainer credits and coupon limits across slots. Make retries idempotent. Preserve the invariant 0 ≤ bookedCount ≤ capacity and reconcile counts to effective reservations. Prevent duplicate charges, refunds, scans and redemptions. Account for timeouts and external payment failures without holding a database lock during a network call. Verify committed rows using independent MySQL connections.
4. **Dates and memberships.** Use one configured gym timezone, provisionally Asia/Kolkata, independent of host timezone. Compare actual session times. Reject invalid dates, impossible times, nonpositive capacity, reversed intervals, inactive zones and started sessions. Reject overlaps when newStart < existingEnd AND existingStart < newEnd. Allow exact adjacency. Validate supported integer terms of 1, 3, 6 and 12 months before any write. Handle future starts, inclusive last days, expired ACTIVE rows and renewals consistently. Keep cancellation cutoffs and booking horizons aligned across UI and API.
5. **Cancellation and attendance.** Define permitted booking and visit transitions. Reject cancellation after admission or completion. Respect the configured cutoff. Preserve closed slots, historical bookings and payments. Release a seat and process a refund at most once. Ensure checkout and history issue compatible entry passes, distinct from receipts. Validate admission rights, reservation, gym date, allowed time and prior usage. Record entry and occupancy together. Reconcile exits, repeated scans and missing checkouts under the agreed policy. Never display NaN or an invented occupancy percentage.
6. **Screen and admin consistency.** Preserve the selected 3D zone through login and booking. Use authoritative data for current occupancy and future availability separately. Remove fake live figures. Ignore obsolete API responses after changes to slot, member or plan. Clear stale benefits. Apply editable settings, show the final eligible day, filter upcoming visits correctly, reconcile amounts and make unavailable features explicit. Verify guest benefits, gifts and rewards without adding unrelated features.

## 3. Resolve policy without guessing

Review D1–D10 below against written project requirements. Suggestions are proposals only. If a material conflict remains, group the unresolved questions in one short message with choices and consequences. Continue independent fixes. Do not silently change entitlements, charge someone, or treat an undecided case as passed. Keep provisional behavior isolated and documented. If a decision blocks part of a change, mark that part pending.

- **D1 · No plan, expired plan and suspension** (B01, F9) — The rules page blocks members without active plans. Tests expect pay-as-you-go. Proposal for review — Keep ₹200 pay-as-you-go for eligible non-members and expired plans if the college permits it. Define whether suspension blocks all bookings.
- **D2 · Coverage date** (M03) — A session tomorrow was free when coverage ended today. Proposal for review — Check coverage on the session date. If a fee applies, show the new total and ask the member before confirming.
- **D3 · Calendar month** (M08) — 31 January 2027 plus one month became 3 March. Proposal for review — Choose the last valid day of February for a short month, document the inclusive end date and test leap years.
- **D4 · VIP limits** (B18) — Unlimited weekly use still hits the daily limit of three. Proposal for review — Retain daily capacity controls and state the daily limit on the VIP plan if this is intentional.
- **D5 · Trainer capacity** (P11) — Two members booked the same trainer at the same time. Proposal for review — One private appointment at a time. Define separate capacities for group classes.
- **D6 · Coupon at zero** (P12) — A fully covered slot consumed a coupon with ₹0 savings. Proposal for review — Consume a coupon only if it reduces an amount. Decide whether cancellation restores it.
- **D7 · Credit period** (F11) — Trainer credit uses booking month. Weekly use counts the scheduled week. Proposal for review — Count both by scheduled session period in gym time. Define which credits are restored on cancellation.
- **D8 · Check-in policy** (Q03, Q04, F4) — No day or time guard was found on QR entry. Proposal for review — Define a precise scan window, who may scan, when a visit ends and how a missed exit is reconciled.
- **D9 · Rebooking and cancellation** (C05, F7) — The seed specifies two hours. A cancelled booking still owns its database key. Proposal for review — Allow cancellation at exactly 120 minutes. Define if a member can rebook and how old payments stay linked.
- **D10 · Admin statistics** (F14) — A booking created today can refer to a future date. Proposal for review — Label reservations created, sessions scheduled, people present and visits completed as separate measures.

## 4. Verify the changes and return evidence

Run the build, schema validation, both timezone suites and the new regression tests after repairs. Run T01–T22 where dependencies permit. Use real disposable MySQL for integration and concurrency evidence. Use browser tests for user journeys where possible. Keep mocked, sandbox, browser and database results separate. A passing mock cannot establish real database behavior.

Deliver the edited project, automated tests, safe migration instructions and a concise LOGIC_VERIFICATION.md in the project. Include the following.

- List affected files, root causes, changes and remaining limitations in plain language suitable for the college team.
- Map every F, D, case and T ID below to evidence or a remaining action. Give each test an actual result of Pass, Fail, Blocked, Not run or Decision pending. Include before and after results, relevant file or test name, environment, expected versus actual outcome and exact rerun commands. Do not count repeated timezone runs as different logical cases.
- Provide database setup and rollback instructions for a clean install and an existing installation separately. Include assumptions, demo limitations, and any settings or services the team still needs.
- Give a go or hold recommendation for a live pilot. Hold any affected feature with unresolved critical issues, unverified real-world dependencies or material policy gaps. Never claim 100% correctness. If work spans multiple sessions, keep the checklist updated and resume from the first unresolved item.

## Appendix A — Source review

Paths and line numbers are from the reviewed revision. Locate moved code by symbol and behavior. Several findings share causes.

- **F1 · Critical · Account state** — A database outage can move an unauthenticated registration into demo storage. U12 reproduced a saved synthetic password. Use an explicit demo environment. Return an outage state during genuine sign-up failures. Remove plaintext storage. Reference — client/src/api/client.ts 50–83 • mockData.ts 221–229, 768–777
- **F2 · Critical · Booking and money** — The legacy path can confirm an uncovered slot without a payment. The checkout paths set PAID using local transaction IDs. Route both paths through one pricing and authorization decision. Keep test entries out of collected totals. Reference — booking.routes.ts 19–29 • booking.controller.ts 277–363, 386–428 • membership.controller.ts 81–125
- **F3 · Critical · Capacity and retries** — Capacity, quotas, coupon availability and booking status are read before later writes. Repeats can change the same counter twice. Lock or guard changes in one transaction. Give retries the same result once. Recheck duplicate requests in MySQL. Reference — booking.controller.ts 201–222, 303–363, 463–533, 565–585
- **F4 · Critical · Attendance** — Check-in accepts authenticated requests, marks COMPLETED, then increments occupancy separately. No checkout decrement was found. Define who may admit and when. Use one atomic entry per visit and one exit or expiry. Reconcile stale visits. Reference — booking.routes.ts 16–29 • booking.controller.ts 565–585 • schema.prisma 292–322
- **F5 · High · Session time** — Date-only and equal-start comparisons miss some conflicts. The server reads the host date. Use one gym timezone. Check complete start and end times, including cancellation boundaries and custom slots. Reference — BookingRuleEngine.ts 124–151, 201–224 • slotDate.ts 11–17
- **F6 · High · Renewal and term** — Duration is accepted directly. A same-tier row flagged ACTIVE can block renewal even after its end. The same-day display can disagree. Validate supported terms. Compare effective dates and store the actual term. Reconcile membership status across the API and UI. Reference — membership.controller.ts 27–51, 84–108 • MemberDashboard.tsx 63–66
- **F7 · High · Cancellation and rebooking** — Cancelled rows still occupy the unique member and slot pair. A fresh insert can conflict even though eligibility ignores cancellation. Agree on rebooking. If allowed, preserve history and payments while enforcing only one current reservation. Reference — schema.prisma 309–310 • BookingRuleEngine.ts 125–132 • booking.controller.ts 306, 501–514
- **F8 · High · Editable gym rules** — Staff can save plan limits and opening times. Plan checking reads shared constants and the generator uses a fixed timetable. Make each visible setting effective or mark it read-only. Test changed limits and hours against future slots. Reference — seed.ts 14–24 • BookingRuleEngine.ts 291–304 • slotGenerator.service.ts 9–24, 84–101
- **F9 · High · Rules shown to members** — The rules screen says active membership is mandatory. Server rules and tests allow no-plan and expired users to pay per visit. Publish one approved policy. Align access, pricing and instructions for each membership state. Reference — GymRulesPage.tsx 6–11, 33 • BookingRuleEngine.ts 54–70, 165–174
- **F10 · High · Pricing and payment display** — A Prisma Decimal amount can arrive as the string "0". The success view compares the raw value strictly with numeric zero. Use the same normalized amounts for zero-charge messages, receipts and reporting. Verify the real API response type. Reference — schema.prisma 124 • SlotBookingPage.tsx 1086, 1135–1139
- **F11 · High · Membership and counts** — Weekly status describes this week. The engine checks the slot week. Trainer coverage counts booking creation month. Guest usage always equals zero. Label the period used. Define the service-month rule and verify guest usage before promising access. Reference — membershipBenefits.service.ts 55–88, 100–130 • BookingRuleEngine.ts 275–305
- **F12 · High · Attendance QR** — Checkout encodes a JSON object. Booking history encodes the raw token. Membership receipt QR is a third object. Specify one admission payload and validate only the intended reservation. Differentiate receipts from entry passes. Reference — SlotBookingPage.tsx 1099–1108 • BookingHistoryPage.tsx 511 • MembershipPage.tsx 117–125
- **F13 · High · Database setup** — The schema describes 14 tables. The first supplied migration alters trainers before its creation. Only coupons has a CREATE TABLE statement in this history. Recover the original starting migration or reconcile a verified baseline. Use an empty disposable database and an upgrade copy. Reference — server/prisma/migrations/20261128000000_add_payment_checkout/migration.sql 1–9
- **F14 · High · Admin reporting** — Active plans count ACTIVE flags only. Today counts creation time. Weekly data groups exact timestamps. Some payment cards use fallback figures when data is missing. Distinguish sales, sessions and visits. Group by gym-local date. Show unavailable for missing totals. Reconcile every figure to fixtures. Reference — admin.controller.ts 7–29, 143–170 • AdminDashboard.tsx 326–337, 395–431
- **F15 · High · 3D to booking** — The explorer shows Available and a fixed 45% load. Its zone link passes a text key. Booking starts without a filter. Bind load to occupancy or mark it illustrative. Map each zone key to its live ID. Test all four links after sign-in. Reference — GymExplorerPage.tsx 307–324 • GymInterior.tsx 20–62 • SlotBookingPage.tsx 64, 135–145
- **F16 · High · Session and role changes** — Login checks account state. Later authorization relies on the token. Some lists omit the member filter if the member ID is absent. Require a current member identity for member operations and explicit staff permission for global lists. Test a disabled account after login. Reference — auth.middleware.ts 11–28 • booking.controller.ts 440–442 • membership.controller.ts 10–13
- **F17 · Medium · Progress and gifts** — Achievement reads exist. No normal server flow was found awarding streaks, XP or guest passes. The gift preview condition also accepts the query flag outside development. Define each earning event, allow one award per event and show unavailable features clearly. Keep preview behavior in demos. Reference — achievement.controller.ts • member.controller.ts 75–84 • GymExplorerPage.tsx 24–30
- **F18 · High · Trainer selection** — Deactivation filters trainers from the admin list on reload. Booking retains sample trainers if the real list is empty. Checkout accepts an inactive trainer in P10. Show inactive trainers to staff for reactivation and zero choices to members when none are available. Recheck the selection at confirmation. Reference — admin.controller.ts 67–74 • SlotBookingPage.tsx 47–53, 116–123 • booking.controller.ts 228–237
- **F19 · High · Refresh and rollback** — Slot lists discard obsolete responses, but the separate eligibility request can overwrite the latest selection. Cancellation marks refunds locally. Tie eligibility to the selected slot and current response. Distinguish attempted, settled and failed refunds in any paid version. Reference — SlotBookingPage.tsx 128–165 • booking.controller.ts 518–540 • BookingHistoryPage.tsx 116–141

## Appendix B — Regression case matrix

Use an independent fixture per case. Unless a case specifies otherwise, freeze time at 15:00 IST on 13 December 2026 and use an available Cardio session from 18:00 to 19:00 with five places. Use eligible synthetic accounts. The historical result is an observation, never a target to hardcode. For policy changes, preserve evidence of the original test and explain the approved replacement. For HTTP retries, verify the contract and durable effect.

| ID | Scenario | Expected in review | Previous observation | Prior result | Source hint |
|---|---|---|---|---|---|
| B01 | No plan, available Cardio slot under existing pay-as-you-go tests. | Allow | Allow | Pass | BookingRuleEngine.ts 54–70 |
| B02 | 5 bookings for 5 places | Reject for capacity or closure | Reject for capacity or closure | Pass | BookingRuleEngine.ts 102–118 |
| B03 | 4 bookings for 5 places | Allow | Allow | Pass | BookingRuleEngine.ts 102–118 |
| B04 | Closed slot, space left | Reject for capacity or closure | Reject for capacity or closure | Pass | BookingRuleEngine.ts 106 |
| B05 | Yesterday | Reject outside date window | Reject outside date window | Pass | BookingRuleEngine.ts 207 |
| B06 | Today, 05:30–06:30 at 15:00 | Reject | Allow | Fail | BookingRuleEngine.ts 203–211 |
| B07 | Same start in another zone | Reject for conflict | Reject for conflict | Pass | BookingRuleEngine.ts 137–146 |
| B08 | 18:00–19:00 vs 18:30–19:30 | Reject | Allow | Fail | BookingRuleEngine.ts 137–146 |
| B09 | 18:00–19:00 vs 17:30–18:30 | Reject | Allow | Fail | BookingRuleEngine.ts 137–146 |
| B10 | 17:00–18:00 then 18:00–19:00 | Allow | Allow | Pass | BookingRuleEngine.ts 137–146 |
| B11 | ₹1 due with zero allowed | Reject for dues | Reject for dues | Pass | BookingRuleEngine.ts 77–92 |
| B12 | Fourth BASIC session of day | Reject at daily limit | Reject at daily limit | Pass | BookingRuleEngine.ts 232–260 |
| B13 | Sixth BASIC session of week | Reject at weekly limit | Reject at weekly limit | Pass | BookingRuleEngine.ts 275–307 |
| B14 | Set the BASIC weekly limit to 2. Attempt a third booking in that week. | Reject | Allow | Fail | BookingRuleEngine.ts 290–304 |
| B15 | Previously generated slot in deactivated zone | Reject | Allow | Fail | BookingRuleEngine.ts 100–118 |
| B16 | Pay as you go, day +7 | Allow | Allow | Pass | BookingRuleEngine.ts 207–224 |
| B17 | Pay as you go, day +8 | Reject outside date window | Reject outside date window | Pass | BookingRuleEngine.ts 207–224 |
| B18 | VIP with three bookings today | Define daily cap | Reject at daily limit | Decision | BookingRuleEngine.ts 234–256 |
| M01 | ACTIVE row starts three days from now | false | true | Fail | membershipBenefits.service.ts 33–53 |
| M02 | Last valid date, today | true | true | Pass | membershipBenefits.service.ts 42–51 |
| M03 | Book tomorrow when coverage ends today | Decide which date controls cover | MEMBERSHIP ₹0 | Decision | booking.controller.ts 237–277 |
| M04 | Same-tier renewal after expiry with stale ACTIVE flag. Expect creation in demo. | 201 | 400 | Fail | membership.controller.ts 35–46 |
| M05 | Purchase BASIC for 0 months | Reject | Accepted, ₹0 | Fail | membership.controller.ts 27–51 |
| M06 | Purchase BASIC for -1 months | Reject | Accepted, ₹0 final. Negative subtotal. | Fail | membership.controller.ts 27–51 |
| M07 | Purchase BASIC for 1.5 months | Reject | Accepted, ₹1499 | Fail | membership.controller.ts 27–51 |
| M08 | One month from 31 January 2027 | Agree on month-end rule | 3 March 2027 | Decision | membership.controller.ts 84–86 |
| M09 | BASIC, 1 month total in ₹ | 999 | 999 | Pass | membership.controller.ts 49–51 |
| M10 | BASIC, 3 month total in ₹ | 2697 | 2697 | Pass | membership.controller.ts 49–51 |
| M11 | BASIC, 6 month total in ₹ | 5095 | 5095 | Pass | membership.controller.ts 49–51 |
| M12 | BASIC, 12 month total in ₹ | 9590 | 9590 | Pass | membership.controller.ts 49–51 |
| P01 | Single session • ₹ | 200 | 200 | Pass | membershipBenefits.ts 162–214 |
| P02 | Session plus ₹299 coach, 10% off • ₹ | 449 | 449 | Pass | membershipBenefits.ts 162–214 |
| P03 | BASIC with ₹299 coach • ₹ | 299 | 299 | Pass | membershipBenefits.ts 162–214 |
| P04 | PREMIUM second trainer credit • ₹ | 0 | 0 | Pass | membershipBenefits.ts 162–214 |
| P05 | PREMIUM third trainer session • ₹ | 299 | 299 | Pass | membershipBenefits.ts 162–214 |
| P06 | VIP trainer after 30 sessions • ₹ | 0 | 0 | Pass | membershipBenefits.ts 162–214 |
| P07 | STANDARD with coach, 20% off • ₹ | 239 | 239 | Pass | membershipBenefits.ts 162–214 |
| P08 | Flat ₹300 off ₹200 • ₹ | 0 | 0 | Pass | membershipBenefits.ts 162–214 |
| P09 | Uncovered ₹200 session via legacy booking (simulation) | Require checkout | CONFIRMED / 0 payments | Fail | booking.controller.ts 386–428 |
| P10 | Disabled trainer selected (simulation) | Reject | Accepted ₹499 | Fail | booking.controller.ts 228–237 |
| P11 | Two members, same personal trainer and time | Decide group vs private | 2 bookings | Decision | booking.controller.ts 228–237 |
| P12 | Apply coupon to a free slot | Decide zero-saving use | 1 use, ₹0 saved | Decision | booking.controller.ts 355–361 |
| C01 | Cancel 3 hours early. Check status / places booked / recorded refund. | CANCELLED / 0 / ₹200 | CANCELLED / 0 / ₹200 | Pass | booking.controller.ts 497–548 |
| C02 | Repeat cancellation. Check HTTP response / places booked. | 400 / 0 | 400 / 0 | Pass | booking.controller.ts 475–478 |
| C03 | Free session, refund amount in ₹ | 0 | 0 | Pass | booking.controller.ts 526–539 |
| C04 | Different member requests cancellation | 403 | 403 | Pass | booking.controller.ts 471–474 |
| C05 | 119 minutes before a slot with 120-minute minimum | Reject | Cancelled | Fail | booking.controller.ts 480–494 |
| C06 | Cancel completed morning workout at 15:00 | Keep completed | CANCELLED / ₹200 | Fail | booking.controller.ts 475–513 |
| C07 | Cancel a reservation while the slot itself is CANCELLED. Inspect slot status. | CANCELLED | AVAILABLE | Fail | booking.controller.ts 509–516 |
| Q01 | Valid token at start, occupancy change | 1 | 1 | Pass | booking.controller.ts 565–585 |
| Q02 | Repeat scan. Check HTTP response / occupancy. | 404 / 1 | 404 / 1 | Pass | booking.controller.ts 568–572 |
| Q03 | Scan tomorrow’s token today, occupancy change | 0 | 1 | Fail | booking.controller.ts 565–585 |
| Q04 | Scan yesterday’s token today, occupancy change | 0 | 1 | Fail | booking.controller.ts 565–585 |
| Q05 | Zero active zones, aggregate rate | 0 or explicit unavailable | NaN → null | Fail | gym.controller.ts 30–39 |
| R01 | Two members, one place left, both read before writes — final booked count for a capacity of one | 1 | 2 | Fail | booking.controller.ts 201–222, 303–353 |
| R02 | Two cancellations, one booking, final reserved count | 0 | -1 | Fail | booking.controller.ts 463–515 |
| R03 | Two scans read same valid token, occupancy change | 1 | 2 | Fail | booking.controller.ts 568–583 |
| R04 | Two distinct members using last coupon, total uses | 1 | 2 | Fail | booking.controller.ts 245–262, 355–361 |
| S01 | Submit 19:00–18:00 with capacity 5 | Reject | Accepted | Fail | slot.controller.ts 109–118 |
| S02 | Submit 25:00–26:00 with capacity 4 | Reject | Accepted | Fail | slot.controller.ts 109–118 |
| S03 | Submit 09:00–10:00 with capacity -1 | Reject | Accepted | Fail | slot.controller.ts 109–118 |
| S04 | Parse 30 February 2027 | Reject | 2 March 2027 | Fail | slotDate.ts 25–36 |
| S05 | Week spanning New Year | 2026-12-28 to 2027-01-03 | 2026-12-28 to 2027-01-03 | Pass | slotDate.ts 89–96 |
| U01 | Plan ends today. Open the dashboard at 15:00 IST. | Active through today | Expired | Fail | MemberDashboard.tsx 63–66, 228 |
| U02 | Open dashboard after a confirmed 06:00–07:00 session. | Exclude from upcoming | Shown as upcoming | Fail | MemberDashboard.tsx 49–51, 149–180 |
| U03 | Open history for that session at 15:00. | Hide cancellation | Cancel button visible | Fail | BookingHistoryPage.tsx 66–77, 298 |
| U04 | Open /book?section=yoga with Yoga assigned ID 3. | Filter by section 3 | All sections requested | Fail | SlotBookingPage.tsx 64, 135–145 |
| U05 | Show today plus the full seven-day server window. | 8 date buttons | 7 date buttons | Fail | SlotBookingPage.tsx 419–423 |
| U06 | Show the 06:00–07:00 slot at 15:00 IST. | Disable the button | Enabled | Fail | SlotBookingPage.tsx 554–566 |
| U07 | Fill all 8 places in the slot. | Disable the button | Disabled | Pass | SlotBookingPage.tsx 554–566 |
| U08 | Select A then B. B is denied first. A returns eligible last. | B remains denied | Denial disappears | Fail | SlotBookingPage.tsx 162–165 |
| U09 | Store contains BASIC. Membership list returns empty and status says no plan. | Clear stored plan | Plan still stored | Fail | SlotBookingPage.tsx 90–106, 172–179 |
| U10 | Compare 12-month PREMIUM, 6-month PREMIUM and 12-month VIP for the welcome gift. | Only 12-month PREMIUM | Only 12-month PREMIUM | Pass | celebrationConfig.ts 14–44 |
| U11 | Mark gift shown for user A and check the same transaction key for B. | A seen, B unseen | A seen, B unseen | Pass | celebrationConfig.ts 46–94 |
| U12 | Register a synthetic member while the API reports 503. | Service unavailable. No saved password. | 201 demo success. Plaintext value in local storage. | Fail | client.ts 50–83, mockData.ts 221–229 and 768–777 |

## Appendix C — Integration and acceptance tests

All of these were pending at review time. Use clean synthetic data and record both external responses and final stored state. For T10, start requests together with independent sessions, wait for all to finish and check every round separately.

- **T01 · Environment** — Start with a disposable, empty MySQL database and apply only the supplied migration history. Repeat against a copy of the previous schema once repaired. **Pass condition** — Both paths reach the same tables, indexes and constraints. Keep migration logs. The first ALTER statement currently lacks its base table.
- **T02 · Environment** — Compare generated schema and migrated schema. Run the slot generator twice with four active zones and 12 time slots per zone per day, from today through day +30 inclusive (31 dates). **Pass condition** — 1,488 unique rows in an empty fixture and zero added on the second run. Existing reservations stay intact.
- **T03 · Accounts** — Use two separate member sessions and one staff session. Verify each sees its own records, then suspend one account. **Pass condition** — Staff actions require the correct role. Suspension takes effect according to the agreed session rule. No mixed records.
- **T04 · Outage** — With synthetic accounts, stop the test API during sign-up, login, booking and cancellation. Repeat after a timeout with a committed reservation. **Pass condition** — Show an outage, retain no plaintext password and create no demo success. Reopen to confirm exactly one committed result.
- **T05 · Membership** — Use a plan ending today. Test yesterday, today and tomorrow, a future start, renewal, an expired ACTIVE record and a plan change with dues. **Pass condition** — UI, eligibility and final price agree on each date. No duplicate active plan or lost balance.
- **T06 · Membership** — Buy 1, 3, 6 and 12 months from 31 January, 29 February and 31 December. Try zero, fractions, a negative and an unsupported term. **Pass condition** — Calendar and discount follow D3. Invalid terms produce no membership, cancellation or payment.
- **T07 · Time** — Freeze the clock at 00:30 IST on 12 Dec 2026. Repeat with host timezones UTC and Asia/Kolkata. Include Sunday to Monday. **Pass condition** — Both use 12 Dec. The same slots and week counters appear. Retain API dates and screen captures.
- **T08 · Booking** — Try a closed zone, past session, exact start, partial overlaps in both directions and a back-to-back session in another zone. **Pass condition** — Reject closed, started and overlapping sessions. Accept an adjacent available session for an eligible member.
- **T09 · Booking** — Compare server and date picker on the last allowed and first disallowed days for Basic, Standard, Premium and VIP. Test one under and exactly at daily and weekly limits. **Pass condition** — The allowed final day is selectable. One day beyond and every excess booking are rejected consistently.
- **T10 · Concurrency** — Seed 29 of 30 places. Release 20 distinct eligible requests together using separate sessions against MySQL. Repeat on 20 fresh fixtures. **Pass condition** — Exactly one new confirmation per round. Count equals 30. All other requests leave no extra payment, seat or coupon use.
- **T11 · Concurrency** — Replay the same booking request after a timeout. Race one member across overlapping slots and two requests against the last weekly allowance. **Pass condition** — One effective booking per permitted session and no excess quota usage. Check committed rows after each round.
- **T12 · Concurrency** — Offer a coupon with one use left to two members on different slots. Race the final trainer credit. Test a deactivated trainer and overlapping appointments. **Pass condition** — One coupon use, one free credit, no disabled trainer selection. Apply D5 for conflicts.
- **T13 · Cancellation** — Cancel at 121, 120 and 119 minutes before start. Try after check-in, after completion and after the gym closes a slot. **Pass condition** — Enforce D9 and the configured time rule. Completed visits stay completed. A closed slot stays closed.
- **T14 · Cancellation** — Send two cancellations together. Repeat once more after the reply and attempt a valid rebooking. **Pass condition** — One place released, at most one refund, no negative count. Rebooking follows D9 and keeps history.
- **T15 · Payment** — Use a payment sandbox for success, failure, delayed success, duplicate confirmation, refund failure and zero payable. Compare every available booking path. **Pass condition** — One correct ledger entry per financial event. No collection for ₹0. No paid status before verification. Reconcile with sandbox events.
- **T16 · Rollback** — In an isolated test environment, interrupt payment or occupancy updates between dependent writes. Refresh after recovery. **Pass condition** — No partial reservation or half-recorded check-in. Retry leaves one consistent end state.
- **T17 · Attendance** — Scan a valid pass from history and checkout, then repeat with simultaneous scans. Test a cancelled pass and dates outside D8. Complete one exit. **Pass condition** — One entry and one exit only. Out-of-window and cancelled passes add zero. Section count returns to its starting value.
- **T18 · Admin** — Set BASIC to two weekly sessions, change opening hours, deactivate a trainer and reload. Compare subsequent availability with saved settings. **Pass condition** — All editable rules affect new requests as documented. Inactive trainers stay manageable by admins.
- **T19 · 3D and mobile** — Open all four zones on phone and desktop. Choose booking, sign in if needed, and compare live occupancy to future slot availability. **Pass condition** — The chosen zone persists. Actual occupancy and remaining future seats are distinct. No fixed load shown as live.
- **T20 · Interface** — Switch quickly from an eligible slot to an ineligible one on a slow connection. Open two tabs and change the plan from one. **Pass condition** — Slower responses never overwrite the new choice. Refresh resolves stale prices and permissions.
- **T21 · Reports** — Use known receipts for ₹200 and ₹299. Refund ₹200 once. Add a free booking, a cancellation and an old confirmed no-show. **Pass condition** — Net collected ₹299 and refunds ₹200 for the fixture. No double subtraction. Only future sessions appear as upcoming.
- **T22 · Rewards** — Complete one eligible visit, refresh twice and verify rewards. Switch members and test a guest pass and a welcome-gift purchase. **Pass condition** — Earn each award once. Quotas and notifications belong to the current member. Clearly identify features still simulated.

Start now by inspecting the current repository and running the baseline. Then implement and verify the fixes in order of risk. Do not stop after producing a plan.
