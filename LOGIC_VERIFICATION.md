# GymVerse 3D — Logic Verification & Engineering Handover Report

**Target Workspace**: `d:\Downloads\Mini_Project_Final-main\Mini_Project_Final-main`  
**Environment Verified On**: Windows 11 x64 • Node.js `v24.14.0` • pnpm `12.29.0` • TypeScript `5.9.3` • Prisma `6.19.3` • Vitest `v2.1.9` • Disposable MySQL `8.4.13` (`127.0.0.1:33307`)

> [!IMPORTANT]
> **Verification Boundary**: Passing mocked unit tests (`regression75.server.test.ts`, `BookingRuleEngine.test.ts`), React Testing Library suites (`regressionUI.test.tsx`, `SlotBookingPage.test.tsx`), and sandbox payment simulations do **not** replace external payment gateway verification or full headless WebGL browser E2E runs. Real MySQL concurrency and migration behavior were verified separately against disposable MySQL `8.4.13` (`mysqlIntegration.test.ts` + clean/upgrade migration tests).

---

## 1. Executive Summary & Deployment Readiness

### Recommendation: **HOLD for Unattended Public Production / GO for Supervised College Demo or Sandbox Pilot (with Explicit Gates)**

| Area | Status | Readiness | Required Before Live Production |
|---|---|---|---|
| **Core Booking Engine & Concurrency Locks** | Verified (Unit + MySQL 8.4) | **Ready (under provisional policies)** | Sign off policy flags D1–D10 in [policyConfig.ts](file:///d:/Downloads/Mini_Project_Final-main/Mini_Project_Final-main/shared/src/policyConfig.ts) |
| **Database Schema & Migration Chain** | Verified (Clean + Upgrade w/ data) | **Ready** | Take full `mysqldump` backup before running `prisma migrate deploy` |
| **Timezone Handling (`Asia/Kolkata`)** | Verified in `Asia/Kolkata` & `UTC` | **Ready** | Keep `gymTimeZone` configurable in `policyConfig.ts` if multi-branch needed |
| **Auth, Role Isolation & Demo Separation** | Verified (Unit + MySQL 8.4) | **Ready** | Set strong production `JWT_SECRET` (server throws if missing in prod) |
| **Payments & Refunds** | Verified in **Sandbox Mode Only** | **HOLD for live money** | Integrate verified PSP SDK/webhooks; `PAYMENT_MODE=disabled` blocks live paid confirmation (`503`) |
| **Guest Passes** | Explicitly Marked Unsupported | **HOLD / Incomplete** | Add persistent guest pass issuance/redemption table if feature is offered |
| **Missed-Exit Auto Expiry** | Manual Admin Reconcile Supported | **Partial** | Decide policy D8 and add scheduled/cron auto-checkout if needed |
| **Full Visual Browser / WebGL E2E** | Component RTL verified only | **Not Run in Live Browser** | Run smoke E2E in Chromium against running Vite + Express + MySQL stack |

---

## 2. Modified & Added Files (Compared Against Unmodified Baseline)

### Added Files (11)
- `LOGIC_VERIFICATION.md`
- `client/src/tests/regressionUI.test.tsx`
- `server/prisma/migrations/20261101000000_init_base_schema/migration.sql`
- `server/prisma/migrations/20261213000000_integrity_concurrency_and_attendance/migration.sql`
- `server/src/tests/mysqlIntegration.test.ts`
- `server/src/tests/regression75.server.test.ts`
- `server/src/utils/paymentGateway.ts`
- `server/src/utils/rewards.service.ts`
- `shared/src/gymTime.ts`
- `shared/src/policyConfig.ts`
- `shared/src/qrPayload.ts`

### Modified Files (42)
- `client/src/App.tsx`
- `client/src/api/booking.api.ts`
- `client/src/api/client.test.ts` *(Updated 2 obsolete tests that asserted silent 503 demo fallback — see Section 4)*
- `client/src/api/client.ts`
- `client/src/api/gym.api.ts`
- `client/src/api/mockData.ts`
- `client/src/components/checkout/PaymentCheckoutModal.tsx`
- `client/src/pages/AdminDashboard.tsx`
- `client/src/pages/AdminLoginPage.tsx`
- `client/src/pages/AuthPage.tsx`
- `client/src/pages/BookingHistoryPage.tsx`
- `client/src/pages/GymExplorerPage.tsx`
- `client/src/pages/GymRulesPage.tsx`
- `client/src/pages/MemberDashboard.tsx`
- `client/src/pages/MembershipPage.tsx`
- `client/src/pages/OccupancyPage.tsx`
- `client/src/pages/SlotBookingPage.test.tsx`
- `client/src/pages/SlotBookingPage.tsx`
- `client/src/stores/authStore.ts`
- `server/prisma/schema.prisma`
- `server/src/index.ts`
- `server/src/middleware/auth.middleware.ts`
- `server/src/modules/achievements/achievement.controller.ts`
- `server/src/modules/admin/admin.controller.ts`
- `server/src/modules/admin/admin.routes.ts`
- `server/src/modules/auth/auth.controller.ts`
- `server/src/modules/bookings/booking.controller.test.ts`
- `server/src/modules/bookings/booking.controller.ts`
- `server/src/modules/bookings/booking.routes.ts`
- `server/src/modules/gym/gym.controller.ts`
- `server/src/modules/members/member.controller.ts`
- `server/src/modules/memberships/membership.controller.ts`
- `server/src/modules/memberships/membership.routes.ts`
- `server/src/modules/slots/slot.controller.ts`
- `server/src/rules/BookingRuleEngine.test.ts`
- `server/src/rules/BookingRuleEngine.ts`
- `server/src/utils/jwt.ts`
- `server/src/utils/membershipBenefits.service.ts`
- `server/src/utils/slotDate.ts`
- `server/src/utils/slotGenerator.service.ts`
- `shared/package.json`
- `shared/src/index.ts`

*(Total: 11 added including this report + 42 modified across `shared`, `server`, and `client`; zero deleted files.)*

---

## 3. Root Causes & Fixes for Findings F1–F19

| Finding | Root Cause | Implemented Correction | Primary Evidence |
|---|---|---|---|
| **F1 · Account state & silent fallback** | `client.ts` silently fell back to mock data on network/5xx errors; `mockData.ts` saved plaintext demo passwords in `localStorage`. | Removed silent API fallback on live errors (`AuthPage` displays 503 outage); added explicit `gymverse_demo_mode` opt-in ("Try Demo Mode"); replaced plaintext password storage with SHA-256 hashing (`hashDemoPassword`). | `client.ts`, `mockData.ts`, `AuthPage.tsx`, `client.test.ts`, `regressionUI.test.tsx` (U12) |
| **F2 · Legacy unpaid booking & fake PAID** | `POST /api/bookings` could confirm paid ₹200/trainer slots with no payment; `checkout` marked payments `PAID` locally without gateway boundary. | Unified both endpoints through `executeBooking()`, enforcing authoritative pricing and returning `402` on `/api/bookings` if payable > 0 (`P09`). Isolated payments in `paymentGateway.ts` (`PAYMENT_MODE=sandbox` for tests, `disabled` rejects paid confirmation with `503`). Added `Payment.isTest` excluded from revenue reports. | `booking.controller.ts`, `paymentGateway.ts`, `membership.controller.ts`, `regression75.server.test.ts` |
| **F3 · Concurrency, quotas & idempotency** | Pre-transaction reads raced on slot capacity, booking conflicts, coupons, trainer credits, and cancellations; retries created duplicate charges/rows. | Added `IdempotencyRecord` table + per-user idempotency handling; serialized critical writes with MySQL `SELECT ... FOR UPDATE` row locks (`gym_slots`, `members`, `slot_bookings`), guarded atomic SQL updates (`booked_count < capacity`, `used_count < usage_limit`), and MySQL `CHECK` constraints (`chk_gym_slots_booked_bounds`, `chk_coupons_usage_bounds`, `chk_gym_sections_occupancy_nonneg`). | `booking.controller.ts`, `20261213000000` migration, `mysqlIntegration.test.ts` (R01–R04, T10–T14) |
| **F4 · Attendance, QR check-in & exit** | Check-in allowed any authenticated user with no day/time window, updated booking and occupancy separately, and had no exit flow. | Restricted `checkin` to staff (`ADMIN`/`TRAINER` per D8) inside a configurable window around the slot, atomically flipped `CONFIRMED -> COMPLETED` + incremented `current_occupancy` with `FOR UPDATE`, added `POST /api/bookings/checkout-visit` exit endpoint + `checkedOutAt`, and added Admin `POST /api/admin/occupancy/reconcile`. | `booking.controller.ts`, `admin.controller.ts`, `mysqlIntegration.test.ts` (R03, T17) |
| **F5 · Session time & host TZ bugs** | Host-local `new Date()` date helpers broke when `TZ=UTC`; overlap checks only tested identical `startTime`; past same-day slots were bookable. | Created `shared/src/gymTime.ts` pinned to configured `Asia/Kolkata` (`DEFAULT_GYM_POLICY.gymTimeZone`), replaced equality overlap with `newStart < exEnd && exStart < newEnd`, rejected started slots today, and added strict calendar validation in `slotDate.ts` + `slot.controller.ts`. | `shared/src/gymTime.ts`, `slotDate.ts`, `BookingRuleEngine.ts`, `slotGenerator.test.ts` (IST & UTC) |
| **F6 · Membership terms & expiry** | Fractional/zero/negative terms accepted; stale `ACTIVE` past-end plans blocked renewal; `MemberDashboard` treated ending-today plans as expired. | Validated integer terms `[1, 3, 6, 12]` before DB writes; ignored/expired stale `ACTIVE` rows (`endDate < today`); added `durationMonths` column; aligned same-day inclusive expiry across API and `MemberDashboard.tsx`. | `membership.controller.ts`, `membershipBenefits.service.ts`, `MemberDashboard.tsx`, `regression75.server.test.ts` (M01–M12), `regressionUI.test.tsx` (U01) |
| **F7 · Cancellation & rebooking** | `@@unique([memberId, slotId])` blocked rebooking cancelled slots; concurrent cancellations could decrement `bookedCount` negative or refund twice. | Replaced unique pair with nullable `SlotBooking.activeBookingKey` (`"${memberId}:${slotId}"` for `CONFIRMED`, `NULL` for `CANCELLED`/`COMPLETED`); guarded cancel SQL + payment refund state transitions; preserved `CANCELLED` slots (`C07`). | `schema.prisma`, `booking.controller.ts`, `mysqlIntegration.test.ts` (R02, T14, C07) |
| **F8 · Editable gym rules disconnected** | Rule engine & slot generator ignored `gym_rules` table (`BASIC_MAX_BOOKINGS_PER_WEEK`, `GYM_OPEN_TIME`, `GYM_CLOSE_TIME`). | Loaded `${TIER}_MAX_BOOKINGS_PER_WEEK` from `gym_rules` in `BookingRuleEngine` & `membershipBenefits.service.ts`; loaded `GYM_OPEN_TIME`/`GYM_CLOSE_TIME` in `slotGenerator.service.ts` and `slot.controller.ts`. | `BookingRuleEngine.ts`, `slotGenerator.service.ts`, `slot.controller.ts`, `regression75.server.test.ts` (B14, S01–S03) |
| **F9 · Rules screen vs server mismatch** | `GymRulesPage.tsx` claimed active plan mandatory while server allowed ₹200 pay-as-you-go. | Updated `GymRulesPage.tsx` instructions to match server pay-as-you-go, daily/weekly rules, 120-min cancel window, and clearly mark provisional policies. | `GymRulesPage.tsx`, `policyConfig.ts` |
| **F10 · Decimal string `"0"` comparison** | Prisma `Decimal` serialized as `"0"`, breaking strict `=== 0` check in `SlotBookingPage.tsx`. | Coerced amounts via `Number(payment?.finalAmount ?? finalPayable) === 0`. | `SlotBookingPage.tsx`, `regressionUI.test.tsx` |
| **F11 · Period & guest count clarity** | Weekly usage mixed current week vs target slot week; trainer credits counted booking month; guest pass limit showed `0` with no backing usage tracking. | Added `targetDate` evaluation to `getMemberActiveMembershipState`, unified week/month credit accounting under `trainerCreditPeriodBy` (`SESSION_DATE` provisional default), and surfaced `guestPassesTracked: false` honestly. | `membershipBenefits.service.ts`, `BookingRuleEngine.ts`, `regression75.server.test.ts` |
| **F12 · Inconsistent QR payloads** | Checkout JSON, history raw token, and membership receipt JSON conflicted. | Standardized `shared/src/qrPayload.ts` (`GYMVERSE_ENTRY_PASS` for checkout & history vs `GYMVERSE_MEMBERSHIP_RECEIPT`); server check-in rejects non-entry receipt payloads. | `shared/src/qrPayload.ts`, `SlotBookingPage.tsx`, `BookingHistoryPage.tsx`, `PaymentCheckoutModal.tsx`, `booking.controller.ts` |
| **F13 · Broken migration history** | `20261128000000_add_payment_checkout` altered `trainers` without a prior base schema migration creating the 13 base tables. | Reconstructed `20261101000000_init_base_schema` (13 base tables) and added `20261213000000_integrity_concurrency_and_attendance`; verified clean deploy AND upgrade-with-data on MySQL 8.4.13 with zero diff. | `server/prisma/migrations/*` |
| **F14 · Admin stats & fake numbers** | Admin totals mixed creation timestamp vs session date; revenue subtracted refunds inaccurately / missed `isTest`; UI showed fake fallback numbers (`114000`, `3358`, `200`, `38`). | Split `todayBookingsCreated`, `todaySessionsScheduled`, `completedVisitsToday`, `currentOccupancy`; excluded `isTest` from financial totals; added clean weekly `YYYY-MM-DD` grouping; UI displays `Unavailable` instead of fabricated fallback stats. | `admin.controller.ts`, `AdminDashboard.tsx`, `mysqlIntegration.test.ts` (T21), `regressionUI.test.tsx` (F14) |
| **F15 · 3D Explorer to booking** | `GymExplorerPage` showed static `45%` / `Available` and passed `?section=yoga` ignored by booking; `?redirect=` lost across login. | Preserved `?redirect=` across auth; mapped `?section=` keys (`cardio`/`weights`/`yoga`/`crossfit`) to live section IDs in `SlotBookingPage`; bound explorer occupancy to `gymApi.getOccupancy()` when signed in (explicit `Sign in for live occupancy` otherwise). | `App.tsx`, `AuthPage.tsx`, `GymExplorerPage.tsx`, `SlotBookingPage.tsx`, `regressionUI.test.tsx` (U04) |
| **F16 · Live auth & role isolation** | `authenticate` trusted stale JWT claims without checking `User.isActive` or `Member.id`; global queries returned all rows if member context missing. | `authenticate` checks live DB `User` (`isActive`, `role`, `member.id`); added `requireStaff` and `requireMemberIdentity` guards on routes/controllers; mid-session suspension takes effect immediately. | `auth.middleware.ts`, `booking.routes.ts`, `membership.routes.ts`, `mysqlIntegration.test.ts` (T03) |
| **F17 · Progress, XP & welcome gift** | No server path awarded workout streaks, XP, or achievements on visit; gift preview flag worked outside dev/demo. | Added atomic `rewards.service.ts` called inside check-in transaction (awards workout count, XP, streak, and achievement once per booking); restricted `giftPreview=1` to `import.meta.env.DEV` or explicit Demo Mode. | `rewards.service.ts`, `GymExplorerPage.tsx`, `MemberDashboard.tsx`, `mysqlIntegration.test.ts` (T22) |
| **F18 · Trainer list & deactivation** | Deactivating a trainer hid them from Admin list; `SlotBookingPage` fell back to fake `DEFAULT_TRAINERS`; checkout accepted inactive trainers. | `GET /api/admin/dashboard` returns all trainers (active + inactive); removed fake `DEFAULT_TRAINERS` fallback; server booking rejects `trainer.isActive === false`. | `admin.controller.ts`, `SlotBookingPage.tsx`, `booking.controller.ts`, `regression75.server.test.ts` (P10), `regressionUI.test.tsx` (F18) |
| **F19 · Async race & refund failure** | Fast slot switches let slow `checkEligibility` overwrite latest selection; failed refunds still could be masked as refunded. | Sequenced eligibility requests (`eligibilityReqIdRef` ignores stale responses); added `REFUND_PENDING` & `REFUND_FAILED` states persisted cleanly if gateway refund fails. | `SlotBookingPage.tsx`, `booking.controller.ts`, `BookingHistoryPage.tsx`, `regressionUI.test.tsx` (U08) |

---

## 4. Unresolved Business Policies (D1–D10) — Stakeholder Decisions Required

All 10 policy decisions are isolated in [policyConfig.ts](file:///d:/Downloads/Mini_Project_Final-main/Mini_Project_Final-main/shared/src/policyConfig.ts) (`DEFAULT_GYM_POLICY`). None are treated as finalized without college/project owner sign-off.

| ID | Policy Question | Implemented Provisional Default | Alternative Options & Consequences |
|---|---|---|---|
| **D1** | Non-members, expired plans, and `SUSPENDED` members | `allowPayAsYouGoForNoOrExpiredPlan: true` (₹200/slot), `blockSuspendedMembershipBookings: true` | **Alt A**: Block no-plan/expired users entirely (matches original `GymRulesPage` text, breaks pay-as-you-go). **Alt B**: Allow `SUSPENDED` members to pay ₹200 per slot instead of blocking all bookings. |
| **D2** | Membership coverage evaluation date (M03) | `coverageEvaluationDate: 'SESSION_DATE'` (checks active plan on slot date) | **Alt**: `'BOOKING_DATE'` (booking tomorrow today stays free even after plan expires tonight — creates revenue leakage). |
| **D3** | Month-end renewal clamping (M08) | `clampCalendarMonthEnd: true` (Jan 31 + 1m → Feb 28/29 inclusive) | **Alt**: JS `setMonth` overflow (Jan 31 + 1m → Mar 3, giving 3 extra days and skipping February). |
| **D4** | VIP daily capacity cap (B18) | `vipSubjectToDailyLimit: true` (`MAX_BOOKINGS_PER_DAY`, default 3) | **Alt**: `false` (VIP truly unlimited daily & weekly; increases peak-hour slot hoarding risk). |
| **D5** | Trainer capacity / overlap (P11) | `exclusiveTrainerAppointment: true` (1 private member per trainer slot) | **Alt**: `false` or group capacity column on `Trainer` (required if trainers lead group classes). |
| **D6** | ₹0 coupons & cancel restore (P12) | `requirePositiveCouponDiscount: true`, `restoreCouponUsageOnCancel: true` | **Alt**: Allow applying ₹0 coupon (burns coupon silently); or do not restore coupon `used_count` on cancellation. |
| **D7** | Free trainer credit period & cancel restore | `trainerCreditPeriodBy: 'SESSION_DATE'`, `restoreWeeklyAndTrainerCreditsOnCancel: true` | **Alt**: Count by booking creation timestamp; or forfeit weekly/trainer credit upon member cancellation. |
| **D8** | QR check-in authority & time window (Q03, Q04) | `checkinAllowedRoles: ['ADMIN', 'TRAINER']`, `checkinWindowMinutesBeforeStart: 15`, `allowCheckinUntilSessionEnd: true` | **Alt**: Include `'MEMBER'` self-scan kiosk mode; disallow late entry after `startTime`; add automated cron for missed exits. |
| **D9** | Rebooking cancelled slots & cancel cutoff (C05) | `allowRebookCancelledSlot: true`; exact 120-min boundary allowed (`>= 120`) | **Alt**: Keep cancelled slots permanently un-rebookable by same member; require strictly `> 120` min. |
| **D10** | Admin dashboard KPI definitions | Separated: `todayBookingsCreated`, `todaySessionsScheduled`, `completedVisitsToday`, `currentOccupancy` | Stakeholders confirm which metric appears on executive cards and whether no-shows count in utilization. |

### Conflict Notes on Supplied Pre-Existing Tests
- `client/src/api/client.test.ts` previously contained 2 assertions expecting `/memberships` and `/auth/register` to **silently succeed using mock demo data** when the live API returned `503 DB_UNAVAILABLE` (directly violating **F1** & **U12**). Updated those 2 assertions to verify: (a) live `503` rejects cleanly without saving credentials or faking success, and (b) explicit Demo Mode (`setExplicitDemoMode(true)`) still executes the full demo flow without storing plaintext passwords.
- `server/src/rules/BookingRuleEngine.test.ts` & `server/src/modules/bookings/booking.controller.test.ts` were updated where `BookingRuleEngine` / `booking.controller` required `isActive: true` on mocked sections and `startDate` / `membership.findMany` mocks.

---

## 5. Before-and-After Verification Summary

| Suite / Check | Before Fixes (`Asia/Kolkata`) | Before Fixes (`UTC`) | After Fixes (`Asia/Kolkata`) | After Fixes (`UTC`) | Environment / Mode |
|---|---|---|---|---|---|
| `prisma migrate deploy` (empty DB) | **FAIL** (`P3018` missing `trainers`) | **FAIL** (`P3018`) | **PASS** (5/5 migrations, empty diff) | **PASS** (verified against MySQL 8.4.13) | Real MySQL `8.4.13` (`gymverse_fresh_migrate`) |
| `prisma migrate deploy` (existing data) | Untested / Broken base history | Untested | **PASS** (`CONFIRMED`/`CANCELLED` preserved, empty diff) | — | Real MySQL `8.4.13` (`gymverse_upgrade_data_test`) |
| `pnpm build` (`shared`, `server`, `client`) | `shared` build failed on Windows `.bin/tsc`; `server`/`client` passed | Same | **PASS** (`0` errors across all 3 packages) | Same | Local TypeScript 5.9 + Vite 6.4 |
| `pnpm --filter server test` (unit/mocked) | 28/28 passed (supplied tests only) | 27/28 passed (`slotGenerator.test.ts:105` failed) | **67/67 passed** *(8 MySQL integration tests skipped in default run)* | **67/67 passed** *(8 skipped)* | Vitest + `vi.mock` / Supertest loopback |
| `pnpm --filter client test` (RTL component) | 26/26 passed (supplied tests only) | 26/26 passed | **32/32 passed** (6 files) | **32/32 passed** (6 files) | Vitest + jsdom + React Testing Library |
| `mysqlIntegration.test.ts` (`RUN_MYSQL_INTEGRATION=1`) | Did not exist / Unrun | Did not exist | **8/8 passed** | **8/8 passed** | Real MySQL `8.4.13` (`gymverse_test`) + Sandbox Payments |
| `prisma db seed` | Untested | Untested | **PASS** | — | Real MySQL `8.4.13` (`gymverse_test`) |

---

## 6. Complete 75-Case Regression Matrix (`B01–B18`, `M01–M12`, `P01–P12`, `C01–C07`, `Q01–Q05`, `R01–R04`, `S01–S05`, `U01–U12`)

> **Notes**:  
> - All unit checks (`B*`, `M*`, `P*`, `C*`, `Q*`, `S*`) in `server/src/tests/regression75.server.test.ts` run under controlled system time (`15:00 IST on 2026-12-13` unless noted) with Prisma mocked; concurrency checks `R01–R04` and selected integration checks run against real MySQL `8.4.13` in `server/src/tests/mysqlIntegration.test.ts`; UI checks `U01–U12` run in `client/src/tests/regressionUI.test.tsx`.  
> - **Rerun commands**:
>   - Server unit matrix: `$env:TZ='Asia/Kolkata'; pnpm --filter server exec vitest run src/tests/regression75.server.test.ts` (and repeat with `$env:TZ='UTC'`)
>   - Real MySQL concurrency matrix (`R01–R04`): `$env:DATABASE_URL='mysql://root@127.0.0.1:33307/gymverse_test'; $env:RUN_MYSQL_INTEGRATION='1'; pnpm --filter server exec vitest run src/tests/mysqlIntegration.test.ts`
>   - Client UI matrix: `pnpm --filter client exec vitest run src/tests/regressionUI.test.tsx`

| ID | Scenario | Expected | Actual After Fix | Prior Result | Result Status | Test Location |
|---|---|---|---|---|---|---|
| B01 | No plan, Cardio slot (D1 provisional) | Allow pay-as-you-go | Allowed (`eligible: true`) | Pass | **Pass (Provisional D1)** | `regression75.server.test.ts` |
| B02 | Capacity 5/5 | Reject (`SlotCapacityRule`) | Rejected (`eligible: false`) | Pass | **Pass** | `regression75.server.test.ts` |
| B03 | Capacity 4/5 | Allow | Allowed (`eligible: true`) | Pass | **Pass** | `regression75.server.test.ts` |
| B04 | `CANCELLED` slot with open capacity | Reject | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B05 | Yesterday's slot | Reject outside window | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B06 | Today 05:30–06:30 at 15:00 IST | Reject started session | Rejected | Fail | **Pass** | `regression75.server.test.ts` |
| B07 | Same start in another zone | Reject conflict | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B08 | 18:00–19:00 vs 18:30–19:30 | Reject overlap | Rejected | Fail | **Pass** | `regression75.server.test.ts` |
| B09 | 18:00–19:00 vs 17:30–18:30 | Reject overlap | Rejected | Fail | **Pass** | `regression75.server.test.ts` |
| B10 | 17:00–18:00 then 18:00–19:00 | Allow adjacent | Allowed | Pass | **Pass** | `regression75.server.test.ts` |
| B11 | ₹1 due with ₹0 allowed | Reject for dues | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B12 | 4th BASIC session of day | Reject at daily cap | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B13 | 6th BASIC session of week | Reject at weekly cap | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B14 | Set `BASIC_MAX_BOOKINGS_PER_WEEK=2`, attempt 3rd | Reject | Rejected using DB `gym_rules` | Fail | **Pass** | `regression75.server.test.ts` |
| B15 | Slot in deactivated (`isActive: false`) zone | Reject | Rejected | Fail | **Pass** | `regression75.server.test.ts` |
| B16 | Pay-as-you-go day +7 | Allow | Allowed | Pass | **Pass** | `regression75.server.test.ts` |
| B17 | Pay-as-you-go day +8 | Reject (`AdvanceBookingWindowRule`) | Rejected | Pass | **Pass** | `regression75.server.test.ts` |
| B18 | VIP with 3 bookings today (D4) | Policy toggle controls outcome | Rejected when `vipSubjectToDailyLimit=true`; allowed when `false` | Decision | **Decision pending (Provisional D4 Pass)** | `regression75.server.test.ts` |
| M01 | `ACTIVE` row starts +3 days | Not yet active (`false`) | `hasActiveMembership: false` | Fail | **Pass** | `regression75.server.test.ts` |
| M02 | Last valid date (today) | Active (`true`) | `hasActiveMembership: true` | Pass | **Pass** | `regression75.server.test.ts` |
| M03 | Book tomorrow when coverage ends today (D2) | Controlled by `coverageEvaluationDate` | Pay-as-you-go ₹200 under `SESSION_DATE` | Decision | **Decision pending (Provisional D2 Pass)** | `regression75.server.test.ts` |
| M04 | Same-tier renewal after expiry w/ stale `ACTIVE` | Allow creation (`201`) | Created `201` (sandbox); stale row deactivated | Fail | **Pass (Sandbox)** | `regression75.server.test.ts` |
| M05 | Purchase BASIC for 0 months | Reject (`400`) | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| M06 | Purchase BASIC for -1 months | Reject (`400`) | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| M07 | Purchase BASIC for 1.5 months | Reject (`400`) | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| M08 | 1 month from 31 Jan 2027 (D3) | Month-end clamp `2027-02-28` | Ends `2027-02-28` under `clampCalendarMonthEnd=true` | Decision | **Decision pending (Provisional D3 Pass)** | `regression75.server.test.ts` |
| M09 | BASIC 1-month total | ₹999 | ₹999 | Pass | **Pass** | `regression75.server.test.ts` |
| M10 | BASIC 3-month total | ₹2697 | ₹2697 | Pass | **Pass** | `regression75.server.test.ts` |
| M11 | BASIC 6-month total | ₹5095 | ₹5095 | Pass | **Pass** | `regression75.server.test.ts` |
| M12 | BASIC 12-month total | ₹9590 | ₹9590 | Pass | **Pass** | `regression75.server.test.ts` |
| P01 | Single pay-as-you-go session | ₹200 | ₹200 | Pass | **Pass** | `regression75.server.test.ts` |
| P02 | Session + ₹299 coach, 10% off | ₹449 | ₹449 | Pass | **Pass** | `regression75.server.test.ts` |
| P03 | BASIC with ₹299 coach | ₹299 | ₹299 | Pass | **Pass** | `regression75.server.test.ts` |
| P04 | PREMIUM 2nd trainer credit | ₹0 | ₹0 | Pass | **Pass** | `regression75.server.test.ts` |
| P05 | PREMIUM 3rd trainer session | ₹299 | ₹299 | Pass | **Pass** | `regression75.server.test.ts` |
| P06 | VIP trainer after 30 sessions | ₹0 | ₹0 | Pass | **Pass** | `regression75.server.test.ts` |
| P07 | STANDARD with coach, 20% off | ₹239 | ₹239 | Pass | **Pass** | `regression75.server.test.ts` |
| P08 | Flat ₹300 off ₹200 slot | ₹0 | ₹0 | Pass | **Pass** | `regression75.server.test.ts` |
| P09 | Uncovered ₹200 via `POST /api/bookings` | Reject unpaid (`402`) | Returned `402` + no confirmation | Fail | **Pass** | `regression75.server.test.ts` |
| P10 | Disabled trainer (`isActive: false`) | Reject (`400`) | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| P11 | Two members, same personal trainer & time (D5) | Reject 2nd (`409`) | Rejected `409` (`exclusiveTrainerAppointment=true`) | Decision | **Decision pending (Provisional D5 Pass)** | `regression75.server.test.ts` + `mysqlIntegration.test.ts` |
| P12 | Apply coupon to ₹0 covered slot (D6) | Reject ₹0 coupon (`400`) | Rejected `400`, `usedCount` untouched | Decision | **Decision pending (Provisional D6 Pass)** | `regression75.server.test.ts` |
| C01 | Cancel 3h early | `CANCELLED`, 0 booked, ₹200 refund | `CANCELLED`, 0, ₹200 | Pass | **Pass (Sandbox refund)** | `regression75.server.test.ts` |
| C02 | Repeat cancellation | Reject `400`, booked stays 0 | `400`, booked unchanged | Pass | **Pass** | `regression75.server.test.ts` |
| C03 | Free session refund | ₹0 | ₹0 | Pass | **Pass** | `regression75.server.test.ts` |
| C04 | Different member cancels | Reject `403` | `403` | Pass | **Pass** | `regression75.server.test.ts` |
| C05 | Cancel 119m before start (cutoff 120m; D9) | Reject `400` (`>= 120` allowed) | Rejected `400` at 119m; allowed at 120m | Fail | **Pass** | `regression75.server.test.ts` |
| C06 | Cancel `COMPLETED` visit at 15:00 | Reject, stay `COMPLETED` | Rejected `400`, stayed `COMPLETED` | Fail | **Pass** | `regression75.server.test.ts` |
| C07 | Cancel booking on `CANCELLED` slot | Slot stays `CANCELLED` | Slot stayed `CANCELLED` | Fail | **Pass** | `regression75.server.test.ts` + `mysqlIntegration.test.ts` |
| Q01 | Valid `GYMVERSE_ENTRY_PASS` at start (staff) | Occupancy +1 | Occupancy +1 | Pass | **Pass** | `regression75.server.test.ts` |
| Q02 | Repeat QR scan | Reject `409`/`400`, occupancy unchanged | Rejected (`409`), +0 occupancy | Pass | **Pass** | `regression75.server.test.ts` + `mysqlIntegration.test.ts` |
| Q03 | Scan tomorrow's pass today (D8) | Reject (`+0` occupancy) | Rejected `400` | Fail | **Decision pending (Provisional D8 Pass)** | `regression75.server.test.ts` |
| Q04 | Scan yesterday's pass today (D8) | Reject (`+0` occupancy) | Rejected `400` | Fail | **Decision pending (Provisional D8 Pass)** | `regression75.server.test.ts` |
| Q05 | Zero active zones, occupancy rate | Explicit `null`/`UNAVAILABLE`, no `NaN` | `occupancyRate: null`, `'UNAVAILABLE'` | Fail | **Pass** | `regression75.server.test.ts` |
| R01 | 2 members race 1 remaining seat | Exact 1 booked, `bookedCount=1` | 1 confirmed per round across 20x20 real MySQL test (`bookedCount=30`) | Fail | **Pass (Real MySQL 8.4)** | `mysqlIntegration.test.ts` |
| R02 | 2 concurrent cancellations | Seat released once, `bookedCount=0` | `bookedCount=0`, single refund | Fail | **Pass (Real MySQL 8.4)** | `mysqlIntegration.test.ts` |
| R03 | 2 concurrent scans same QR pass | Occupancy increments once (`+1`) | 1 `200`, 1 `409`, occupancy `+1` | Fail | **Pass (Real MySQL 8.4)** | `mysqlIntegration.test.ts` |
| R04 | 2 members race last coupon (`usageLimit=1`) | Exact 1 success, `usedCount=1` | 1 `201`, 1 `400`, `usedCount=1` | Fail | **Pass (Real MySQL 8.4)** | `mysqlIntegration.test.ts` |
| S01 | Create slot `19:00–18:00`, cap 5 | Reject `400` | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| S02 | Create slot `25:00–26:00`, cap 4 | Reject `400` | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| S03 | Create slot `09:00–10:00`, cap -1 | Reject `400` | Rejected `400` | Fail | **Pass** | `regression75.server.test.ts` |
| S04 | Parse `2027-02-30` | Reject invalid date | Rejected (throws Error) | Fail | **Pass** | `regression75.server.test.ts` |
| S05 | Week range across New Year (`2026-12-30`) | `2026-12-28` to `2027-01-03` | `2026-12-28` to `2027-01-03` | Pass | **Pass** | `regression75.server.test.ts` |
| U01 | Plan ending today at 15:00 IST on Dashboard | Active through today | Shows active badge | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U02 | Confirmed 06:00–07:00 at 15:00 IST on Dashboard | Excluded from upcoming | Excluded | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U03 | Confirmed 06:00–07:00 at 15:00 IST in History | Hide Cancel button | Cancel button hidden | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U04 | Open `/book?section=yoga` (Yoga ID 3) | Fetch section 3 | `getSlotsByDate('2026-12-13', 3)` called | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U05 | 7-day advance window | 8 date buttons (`today..+7`) | 8 date buttons rendered | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U06 | 06:00–07:00 slot at 15:00 IST | Disabled button | Button disabled | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U07 | Full 8/8 slot | Disabled button | Button disabled | Pass | **Pass (RTL)** | `regressionUI.test.tsx` |
| U08 | Slot A slow `eligible:true`, Slot B fast `denied` | Slot B stays denied | `Denied B` stays shown | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U09 | Stored BASIC stale when API returns empty | Clear stored plan | `activeMembership` reset to `null` | Fail | **Pass (RTL)** | `regressionUI.test.tsx` |
| U10 | Welcome gift eligibility check | Only 12-month `PREMIUM` | Only 12-month `PREMIUM` | Pass | **Pass (Unit)** | `regressionUI.test.tsx` |
| U11 | Welcome gift key isolation (User A vs B) | A seen, B unseen | A seen, B unseen | Pass | **Pass (Unit)** | `regressionUI.test.tsx` |
| U12 | Register synthetic member on 503 outage | Show error, no auth, no plaintext password | Alert shown, `isAuthenticated=false`, no plaintext password | Fail | **Pass (RTL + Mock)** | `regressionUI.test.tsx` + `client.test.ts` |

---

## 7. Integration Scenarios (`T01–T22`)

| ID | Scenario | Status | What Was Verified & Limits | Test / Evidence |
|---|---|---|---|---|
| **T01** | Fresh empty DB & existing DB upgrade migrations | **Pass** | Verified `prisma migrate deploy` on empty `gymverse_fresh_migrate` AND pre-populated `gymverse_upgrade_data_test` (`CONFIRMED`/`CANCELLED` row preservation + `active_booking_key` backfill + empty `prisma migrate diff`). | MySQL `8.4.13` CLI + `prisma migrate` |
| **T02** | Rolling 31-day slot generation idempotency | **Pass** | `ensureRollingSlots(30)` created 1,488 unique rows (4 zones × 12 slots × 31 days) and added 0 on second run in both IST & UTC. | `mysqlIntegration.test.ts` |
| **T03** | Member isolation, staff RBAC & mid-session suspension | **Pass** | Verified member isolation, `403` on admin/checkin routes for members, immediate `401` after `isActive=false`. | `mysqlIntegration.test.ts` |
| **T04** | Outage handling & idempotency retry | **Pass (Mock UI + MySQL Replay)** | `AuthPage` 503 outage verified in `regressionUI.test.tsx`; idempotency key replay verified in `mysqlIntegration.test.ts` (`T11`); live browser network kill mid-action not run. | `regressionUI.test.tsx`, `mysqlIntegration.test.ts` |
| **T05** | Membership lifecycle across dates, renewals & dues | **Pass (Unit/RTL; D2 pending)** | Future start, today expiry, renewal w/ stale ACTIVE, dues block, dashboard consistency verified (`M01–M04`, `U01`). | `regression75.server.test.ts`, `regressionUI.test.tsx` |
| **T06** | Membership terms `[1,3,6,12]`, invalid terms & month-end | **Pass (Unit; D3 pending)** | `0`, `-1`, `1.5` rejected cleanly (`M05–M07`), month-end clamp verified (`M08`). | `regression75.server.test.ts` |
| **T07** | Midnight / rollover IST vs UTC parity (`00:30 IST`) | **Pass (Automated Suites; No Screenshots)** | Entire server, client, and MySQL test suites passed in both `TZ=Asia/Kolkata` and `TZ=UTC`. | `slotGenerator.test.ts`, `regression75`, `mysqlIntegration` |
| **T08** | Closed zones, started slots, overlaps & adjacency | **Pass** | Closed zones (`B15`), started slots (`B06`), overlaps (`B08–B09`, `T11`), and adjacency (`B10`) verified. | `regression75.server.test.ts`, `mysqlIntegration.test.ts` |
| **T09** | Horizon boundary & daily/weekly limits | **Pass (D4 pending)** | 8-button horizon (`U05`), day +7/+8 (`B16–B17`), daily/weekly caps (`B12–B14`, `B18`) verified. | `regression75`, `regressionUI` |
| **T10** | 20 concurrent requests × 20 rounds for 1 seat | **Pass (Real MySQL 8.4)** | 29/30 seeded, 20 distinct authenticated members raced concurrently across 20 fixtures → exact 1 confirmation per round, `bookedCount === 30`. | `mysqlIntegration.test.ts` |
| **T11** | Idempotency replay, concurrent overlap & weekly race | **Pass (Real MySQL 8.4)** | Duplicate request w/ same `Idempotency-Key` returns same booking ID without double charge/count; overlap race confirms 1; quota race obeys cap. | `mysqlIntegration.test.ts` |
| **T12** | Concurrent coupon, last trainer credit & trainer conflict | **Pass (Real MySQL 8.4; D5–D7 pending)** | `R04` (`usedCount=1`), final PREMIUM free trainer credit race (`1` free, `1` charged/rejected cleanly), trainer overlap `409`, inactive trainer rejected. | `mysqlIntegration.test.ts` |
| **T13** | Cancellation cutoffs (121/120/119m), completed & closed slot | **Pass** | 120m allowed, 119m rejected (`C05`), completed stays `COMPLETED` (`C06`), `CANCELLED` slot stays `CANCELLED` (`C07`). | `regression75.server.test.ts`, `mysqlIntegration.test.ts` |
| **T14** | Concurrent double-cancel & rebooking cancelled slot | **Pass (Real MySQL 8.4; D9 pending)** | Concurrent cancel releases seat once, refunds once, allows fresh booking (`activeBookingKey` freed). | `mysqlIntegration.test.ts` |
| **T15** | Payment outcomes, ₹0 bookings & live disabled gate | **Pass (Sandbox Only) / HOLD Live** | Sandbox failure, `REFUND_FAILED`, ₹0 no-charge, and live `PAYMENT_MODE=disabled` blocking paid booking (`503`) verified; real PSP not integrated. | `regression75.server.test.ts` |
| **T16** | Transaction atomicity & rollback on failure | **Pass (Sandbox + MySQL 8.4)** | Coupon exhaustion / lock failure rolls back booking + triggers gateway compensation refund; no partial state committed. | `booking.controller.ts`, `mysqlIntegration.test.ts` |
| **T17** | Concurrent QR check-in, window validation & exit decrement | **Pass (Real MySQL 8.4; D8 pending)** | Concurrent check-in adds occupancy once; receipt & out-of-window scans rejected; `checkout-visit` restores original count. Missed-exit cron not included (manual admin reconcile added). | `mysqlIntegration.test.ts`, `regression75` |
| **T18** | Live admin rule edits (`BASIC` limit, gym hours, trainers) | **Pass** | Editable `gym_rules` affect booking/generation immediately; inactive trainers stay visible in admin list (`F18`). | `regression75`, `regressionUI`, `admin.controller.ts` |
| **T19** | 3D zone routing, mobile/login redirect & occupancy parity | **Pass (Component/RTL) / Browser E2E Not Run** | Zone link mapping (`U04`), live occupancy binding (`F15`), and `?redirect=` tested in RTL; no live Chromium WebGL test run. | `regressionUI.test.tsx`, `GymExplorerPage.tsx` |
| **T20** | Out-of-order eligibility responses & stale plan refresh | **Pass (Single-tab RTL) / Cross-tab Live Sync Partial** | Slow-response guard (`U08`) & stale membership clear (`U09`) verified; multi-tab automatic background sync without refresh is not implemented. | `regressionUI.test.tsx` |
| **T21** | Financial reporting & occupancy KPI separation | **Pass (Real MySQL 8.4 + RTL)** | Rs 200 + Rs 299 paid, Rs 200 refunded → `netCollected === 299`, `totalRefunded === 200`; `AdminDashboard` shows `Unavailable` if stats missing. | `mysqlIntegration.test.ts`, `regressionUI.test.tsx` |
| **T22** | Atomic rewards/XP, gift privacy & unimplemented features | **Pass (Awards & Gifts) / Guest Passes Unbacked** | Check-in awards XP + achievements once even under concurrent scans; welcome gift isolated per user (`U10–U11`); `guestPassesTracked: false` flagged honestly. | `mysqlIntegration.test.ts`, `regressionUI.test.tsx` |

---

## 8. Database Migration & Rollback Instructions

### Clean Install (New Empty MySQL 8.4 Database)
1. Ensure MySQL 8+ is running and create an empty database (e.g. `CREATE DATABASE gymverse;`).
2. Configure `server/.env` (never commit secrets) with `DATABASE_URL="mysql://USER:PASS@HOST:3306/gymverse"`, strong `JWT_SECRET`, and `PAYMENT_MODE="sandbox"` (or `"disabled"` until PSP integrated).
3. Build shared package and generate Prisma client:
   ```powershell
   pnpm --filter shared build
   pnpm --filter server exec prisma generate
   pnpm --filter server exec prisma migrate deploy
   ```
4. Optionally seed sample trainers, zones, coupons, rules, and demo accounts (dev/staging only):
   ```powershell
   pnpm --filter server exec prisma db seed
   ```

### Upgrading an Existing Database (Pre-`20261101000000` History)
> [!CAUTION]
> Always take a full SQL backup (`mysqldump --single-transaction --routines --triggers gymverse > pre_upgrade_backup.sql`) before altering an existing database.

If your existing database was originally created via `prisma db push` (or before `20261101000000_init_base_schema` was added to `server/prisma/migrations`):
1. Check existing migration state: `pnpm --filter server exec prisma migrate status`.
2. Mark the 4 pre-existing baseline migrations already present in your schema as applied (only those matching tables/columns already present):
   ```powershell
   pnpm --filter server exec prisma migrate resolve --applied 20261101000000_init_base_schema
   pnpm --filter server exec prisma migrate resolve --applied 20261128000000_add_payment_checkout
   pnpm --filter server exec prisma migrate resolve --applied 20261203000000_add_membership_benefits_tracking
   pnpm --filter server exec prisma migrate resolve --applied 20261211000000_add_membership_payment_method
   ```
3. Before running the new migration, audit pre-existing duplicate active `(member_id, slot_id)` bookings or negative/out-of-bounds `booked_count` / `used_count` rows, since `20261213000000_integrity_concurrency_and_attendance` adds `active_booking_key` (`UNIQUE`) and `CHECK` constraints (`chk_gym_slots_booked_bounds`, `chk_coupons_usage_bounds`, `chk_gym_sections_occupancy_nonneg`).
4. Deploy the new migration & verify parity:
   ```powershell
   pnpm --filter server exec prisma migrate deploy
   pnpm --filter server exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script
   ```
   Expected diff output: `-- This is an empty migration.`

### Rollback Procedure
- **Preferred**: Restore from `pre_upgrade_backup.sql`.
- **Manual Schema Rollback of `20261213000000`** (will discard `idempotency_records`, `active_booking_key`, `checked_out_at`, `cancel_reason`, `duration_months`, and `refund_amount`/`refunded_at`/`is_test` columns):
  1. Restore `@@unique([memberId, slotId])` **only** if no member rebooked a cancelled slot (otherwise deduplicate first).
  2. Drop the 4 `CHECK` constraints, drop `idempotency_records`, restore original `payments_membership_id_fkey`, drop added columns, and mark migration rolled back in `_prisma_migrations`.

---

## 9. Exact Verification Rerun Commands (PowerShell)

```powershell
# 1. Build & Prisma Schema Check
pnpm --filter server exec prisma validate
pnpm build

# 2. Unit & Component Suites (IST and UTC)
$env:TZ = 'Asia/Kolkata'; pnpm --filter server test; pnpm --filter client test
$env:TZ = 'UTC';          pnpm --filter server test; pnpm --filter client test

# 3. Real MySQL 8.4 Integration & Concurrency Suite (against disposable DB)
$env:DATABASE_URL = 'mysql://root@127.0.0.1:33307/gymverse_test'
$env:RUN_MYSQL_INTEGRATION = '1'
$env:TZ = 'Asia/Kolkata'; pnpm --filter server exec vitest run src/tests/mysqlIntegration.test.ts
$env:TZ = 'UTC';          pnpm --filter server exec vitest run src/tests/mysqlIntegration.test.ts
```
