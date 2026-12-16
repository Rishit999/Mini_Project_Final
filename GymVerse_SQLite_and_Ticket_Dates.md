# GymVerse 3D | Final implementation brief for Antigravity

Work in the current GymVerse 3D repository. Read LOGIC_VERIFICATION.md, inspect the current implementation and preserve completed work. Implement all five sections, test the results and give a concise handover in chat. If sections 1–4 are already implemented, focus on section 5 and verify the entire password recovery journey. Do not stop after making a plan. No Antigravity extension is required.

| Section | Outcome |
|---|---|
| 1 | Dated tickets in member history and the QR dialog |
| 2 | Local SQLite storage and repeatable startup |
| 3 | One sign-in with restricted admin access |
| 4 | Seven password and session controls |
| 5 | Password recovery screens, email delivery and local testing |

**Access rules** — Replace the public Try Demo Mode option with an Admin section on signed-in dashboards. Everyone uses one sign-in. Only active accounts explicitly authorized as administrators can open the admin dashboard. Keep all instructions for this change in this root file. Do not create a second prompt, registration page or admin instructions file.

## 1. Show dates in Member History and the QR ticket

When a member opens a ticket, make it clear when they booked, when the session was scheduled, and when they actually entered. Apply this to existing history as well as new bookings. Start with client/src/pages/BookingHistoryPage.tsx, the booking history API and the shared time helpers. Use the current code's field names if they have changed.

- Keep the session date and booking date visible on history cards. When the user clicks the QR icon, show the date information inside the popup, directly above the QR, alongside the zone, time and status. Preserve the QR size, contrast and surrounding clear space.
- Give completed, expired and cancelled entries a View ticket action that opens the same details in read-only mode. Keep their status visible. A completed ticket should say Used or Attended. A missed session must never appear as attended. Do not offer entry or display a reusable QR for an invalid ticket. Preserve the current QR behavior for valid bookings and staff check-in rules. Only the server can authorize admission.
- Use slot.date and slot.startTime / endTime for Session. Use bookedAt for Booked on, the original order timestamp. Use checkedInAt for Checked in when present. Never infer actual entry from a scheduled time. Omit an absent optional check-in time. For missing required dates, display Date unavailable. Never substitute the current date, payment date or last update.
- Always show an absolute date with the year. Add Today, Yesterday, 2 days ago or Tomorrow for the corresponding gym calendar day. Calculate each field independently. For older or more distant dates show the full date alone. Use the gym's configured timezone, currently Asia/Kolkata. Treat date-only session values as calendar dates. Convert timestamps to gym time before comparing calendar days. Recompute on opening and at local midnight if still open.
- Use a shared formatter across history and the ticket dialog. Reuse the project's shared gymTime utility where appropriate. Keep the existing visual style and ensure the dialog fits small screens. Keep the existing QR payload unchanged. Never put extra personal information inside it.
- Check that the authenticated member's API response includes the existing fields. Add missing response fields if necessary. Do not add redundant date columns or store relative labels in SQLite. A member must see only their own records.

### Example with the gym clock set to 13 December 2026

Yoga · Used

Session — Yesterday, 12 Dec 2026 · 6:00–7:00 PM IST  
Booked on — 2 days ago, 11 Dec 2026 · 8:15 PM IST  
Checked in — Yesterday, 12 Dec 2026 · 5:55 PM IST

This used ticket is read-only. A valid confirmed ticket shows its own session and booking dates above its existing QR code.

### Required ticket tests

1. Book on 11 December, attend on 12 December, view on 13 December. Verify the example in the history and the opened ticket. The two date labels must differ.
2. At 00:05 IST on 13 December, an order at 23:55 IST on 12 December is Yesterday. Run under UTC and Asia/Kolkata host settings. Check year rollover and reopening a ticket after midnight.
3. Open two bookings for the same zone and time on different days. Each dialog shows the selected booking's own dates. Check today, tomorrow, older dates, missing values and a cancelled booking.
4. Verify valid QR scanning still works and repeat admission fails. Opening a used ticket must never update occupancy, reward points or the attendance timestamp. Confirm no active QR is shown for used, expired or cancelled tickets.
5. Verify member history after refresh and restart. Check desktop and mobile layouts. Include screenshots with any actual entry codes obscured if a browser is available.

## 2. Keep the database in the project folder

Use SQLite through Prisma for local operation. Keep the React, 3D, Express and shared TypeScript architecture. The target file is server/prisma/gymverse.db. Avoid any dependency on a running MySQL server, Docker or XAMPP for local use.

- Preserve the original MySQL data, configuration and migration history separately. Do not connect to, reset or overwrite the old database. If there is no authorized data export, use fresh synthetic data and document optional import. An empty SQLite file cannot display records that exist only in MySQL. Preserve original booking, session and check-in dates during any authorized future import.
- Create SQLite-specific migrations and adapt native date, decimal and string types, constraints, indexes, relationships, enums and raw SQL. Preserve exact monetary totals, unique active bookings, valid capacity bounds, coupon limits and transaction rollback. Never run MySQL migration SQL on SQLite.
- Replace MySQL row locks with SQLite-compatible transactions, guarded writes, uniqueness checks and bounded retries for transient contention. Keep idempotency and prevent duplicate reservations, charges, refunds, redemptions, trainer credits, QR entries and rewards. Preserve the existing policy configuration, authentication, role restrictions, memberships, reports, admin rules, bookings, refunds, QR checks and attendance. Retain sandbox payments and isolate development fixtures from real accounts. Do not introduce silent fallback or use browser storage as the primary database.
- Keep secrets, the database and its journal, WAL and SHM files out of version control. Preserve existing configuration safely. Provide an idempotent pnpm setup command to generate Prisma Client, build shared code, initialize local configuration, apply pending SQLite migrations and seed only missing development records. Ensure pnpm dev starts the API and client without erasing or reseeding data. Ensure pnpm db:studio opens the correct database.
- Test a clean installation with MySQL unavailable, then repeat setup and restart. Verify persistence of a member, booking, historical dates, payment and attendance. Port the eight MySQL integration checks to a disposable SQLite file. Never use the user's database as a test fixture. Run the build, both timezone suites, all applicable 75 regression cases and 22 integration scenarios from LOGIC_VERIFICATION.md, plus the new ticket tests.
- Verify 20 concurrent eligible requests for the last of 30 seats across 20 fresh rounds. Require exactly one new confirmation in every round, a final count of 30, no duplicate charges and no unexpected server failures. Test simultaneous cancellations, redemptions, trainer conflicts and repeated scans. Check the final database state after each run.

## 3. One sign-in and an Admin section for approved team members

The project owner controls who has admin access outside the public website. A member, trainer or other staff account gets no admin access by default. A team member must be explicitly approved as an administrator. An approved person uses their existing account and password. Never ask them to register a second account.

### What visitors and users see

| Account or state | Dashboard behaviour | Admin access |
|---|---|---|
| Signed out | Use the standard sign-in at `/auth`. Keep the ordinary member registration option. | Require sign-in first. |
| Ordinary member, trainer or other staff | Show a compact locked **Admin** section with “Restricted to authorized administrators.” | No admin link, data, previews or actions. |
| Existing active administrator | Use the shared sign-in. Open `/admin` directly if the account has no ordinary dashboard. | Allow. |
| Approved team member with a member or trainer account | Keep their normal dashboard and add **Open Admin Dashboard**. Provide a return link to their usual dashboard. | Allow with the same authenticated session. |
| Suspended, disabled or deleted account | End the invalid session and clear protected data. | Deny. |
| Admin permission withdrawn | Remove admin controls and data. Retain ordinary access only if still authorized. | Deny, including during an existing session. |

1. Replace the public demo entry. Do not add Try Admin Demo, a shared admin password, an admin sign-up form, a role selector or a public request-access flow. Remove public demo sign-in shortcuts and example credentials. Keep any existing simulated fixtures isolated for development or tests only. No demo identity may access real admin data. Never fall back to demo access after an authentication or database error.
2. Put the Admin section in the shared signed-in dashboard navigation or layout, including mobile. Reuse it on the member dashboard, trainer dashboard where present and other authenticated dashboards. If a trainer has no dedicated page, use the existing authorized dashboard shell. Avoid inventing trainer records or assuming every trainer has a member profile. Preserve normal member functions and separately authorized trainer tasks such as QR check-in.
3. Use one login form and one authenticated session. Adapt the current portal-specific login checks so approved administrators, members and supported trainer accounts can use the same credentials through the standard login. Redirect the legacy `/admin/login` page to the shared sign-in for signed-out visitors. For signed-in users, apply the same access decision as `/admin`. After login, honor an internal admin destination only when authorized. Prevent redirect loops. Do not render or fetch admin content while permissions are loading.
4. Keep the current UI and 3D experience. For a restricted user opening an admin URL, show the access restriction and a way back to their own dashboard. Do not prompt them to register again or show any administrator details.

### How the project owner authorizes people

- Use the existing server-side user identity and database. Preserve legitimate active ADMIN accounts. For an approved member or trainer, record an explicit admin grant against their existing immutable user ID. Reuse a suitable existing permission mechanism where available. Preserve their underlying profile, membership, booking history and trainer permissions.
- Provide private operator commands callable from the project root, for example `pnpm admin:grant --user-id <ID>` and `pnpm admin:revoke --user-id <ID>`. Implement and test these commands before documenting them as available. The operator must have trusted access to the server environment. Never expose these commands as a registration or self-promotion API.
- Verify the intended identity before granting access. Reject unknown, ambiguous, inactive or demo accounts. Repeating an operation must be safe. Record permission changes and ensure revocation removes every source of admin access for the selected account, including any legacy ADMIN assignment. Do not grant anyone a new role by accident on revocation. Keep a recovery path for the last legitimate administrator.
- Do not automatically promote the first signup, every trainer, a matching display name or an unverified email address. Do not hardcode team identities or passwords in this file, client code, SQLite seeds or browser storage. No team roster has been supplied. Do not select team members yourself.
- For a fresh SQLite setup, allow the owner to approve an existing verified account locally. Use the normal member account flow if someone needs an initial identity. No separate administrator registration is needed. Setup and seeding must never restore revoked privileges or enable known default administrator credentials.

### Server and client implementation

- Inspect the current versions of `client/src/App.tsx`, `AuthPage.tsx`, `AdminLoginPage.tsx`, the shared navigation, `authStore.ts`, `server/src/modules/auth/auth.controller.ts`, `server/src/middleware/auth.middleware.ts`, admin routes, user schema and seed script. Follow the latest repository if paths changed.
- Centralize one server decision for admin access. Verify the session, load the current active user and check their effective admin permission on every protected request. Apply this to all admin reads, writes, exports and privileged operations even when routed outside `/api/admin`. Staff-only check-in permission alone is insufficient. Preserve existing protections for member-owned records.
- Return HTTP 401 for missing or invalid authentication and HTTP 403 for authenticated users without admin permission. Deny access if authorization cannot be verified. Never return protected rows, dashboard totals or partial results on denial. Registration always creates a normal member. Public sign-up and profile edits cannot set roles or grants.
- Return a server-derived permission such as `canAccessAdmin` to render the navigation. Never trust client-supplied roles, local storage, URL flags or an outdated token claim as authority. Recheck on opening admin, reload, tab focus and account changes. Revoke on the server immediately. On permission loss or logout, clear protected queries, ignore late responses and remove stale admin content across tabs. Avoid caching sensitive responses for a different user.

### Required acceptance tests

Run the following with synthetic identities and an isolated test database. Cover both the visible UI and actual server responses.

1. Registration creates an ordinary member. There is one sign-in and no public demo, admin registration or selectable administrator role. Verify existing member and trainer workflows still work.
2. A signed-out visitor opening `/admin` reaches the shared login. An unauthenticated admin API request returns 401. The legacy login URL cannot grant access independently.
3. Ordinary members, trainers and other staff see only the locked section. They receive 403 for protected reads and writes, including direct requests. No admin payload is returned. A trainer can still perform the separately authorized attendance actions.
4. A registered active admin signs in through the same form and can use the real dashboard. An approved member or trainer can enter admin and return to their original view without a second registration or login. Confirm that bookings and profile links remain intact.
5. Confirm that changes to client state or public profile fields cannot grant access. A demo session and a failed database lookup never authorize an admin action.
6. Grant and revoke access for a test identity. Verify effective permissions after each change, during an open session, in a second tab and after restart. Cover legacy admin accounts too. Repeating setup must not restore revoked privileges.
7. Sign out as an admin, then sign in as a regular member in the same browser. No earlier dashboard data may appear during loading, refresh or back navigation. Verify the locked and authorized views on mobile and desktop.
8. Update obsolete tests that assumed separate login portals, retaining tests for role separation, account suspension, session validity and staff duties. Run the full authentication, booking, ticket and SQLite regression suites. Record observed results and blockers.

## 4. Password management and sign-in sessions

Use the shared sign-in form for members, trainers and approved admins. Put account controls in **Account Settings → Security** for every role. Use the existing registration page. Password recovery must never create another account, change roles, grant admin rights or reactivate a disabled account.

### Seven features to implement

1. **Remember Me** — Add an unchecked “Remember me on this device” checkbox and a short reminder to leave it off on shared computers. When unchecked, use a session cookie with no persistent expiry. When checked, allow a persistent session for up to seven days by default. Make that duration configurable. Enforce server-side idle and absolute expiry in both modes and retain any stricter admin limits. Show the choice on sign-in only. Logging out ends the session even when the box was checked.
2. **Save Password and autofill** — Support the browser's password manager. Use semantic forms, visible labels and stable field names. Use `autoComplete="username"` for the email identifier, `autoComplete="current-password"` for the sign-in and old password, and `autoComplete="new-password"` for registration, reset and new-password confirmation. Allow paste, generated passwords and the existing show/hide control. Clear or close the form after success. The browser decides whether to offer saving or updating credentials. Do not build a password vault or a second Save Password checkbox. Remember Me only controls the session.
3. **Forgot Password** — Add “Forgot password?” to the shared login. Accept an email address, then show the same response for all addresses, such as “If this address is eligible, we’ll send a reset link.” Apply rate limits per account and source, use consistent response timing and send mail only to the eligible account’s registered recovery address. The private link verifies mailbox access. A request by itself must leave the password, sessions and account status unchanged.
4. **Reset Password** — Issue a cryptographically random, single-use link with a configurable 15-minute default lifetime. Bind it to the account and recovery address, store only a digest of the token, and invalidate prior links on replacement or email change. Build links from a trusted configured site URL with HTTPS in production. Loading the page must not consume the link. Require a new password and confirmation. On submission, atomically validate and consume the token, update the password hash, invalidate other reset links and revoke all sessions. Only one concurrent submission can succeed. Show a safe retry option for expired or invalid links. Notify the account owner and return them to normal sign-in.
5. **Change Password** — In Security settings, require an authenticated session, the correct current password, a new password and matching confirmation. Verify the current password on the server and reject reuse of that password. Apply the same new-password policy as registration and reset. On success, revoke all sessions including this device, invalidate reset links, notify the owner and require sign-in again. Leave the old password and active sessions unchanged on validation failure.
6. **Log out of all devices** — Keep ordinary “Log out” for the current session. Add a distinct “Log out of all devices” action with confirmation that it includes the current browser. Invalidate all sessions and refresh credentials for that user on the server. Clear protected client state across open tabs. Reject old sessions on the next request from every device, including remembered sessions. Leave other accounts unaffected. Browser-saved passwords stay under the user's control.
7. **Password strength indicator** — On registration, reset and change, show accessible text feedback such as “Weak”, “Fair” or “Strong” with actionable suggestions as the user types. Do not rely on colour alone. Evaluate locally, permit passphrases and never send the typed password to a scoring service or analytics. Display the actual acceptance rules separately and enforce them consistently on the server. Do not block existing users from signing in solely because the new rules changed.

### Implementation details for this project

- Inspect `AuthPage.tsx`, `authStore.ts`, the API client, auth middleware, token utilities, Prisma user model and account settings before editing. The reviewed version persisted a token under `gymverse-auth`. Migrate away from browser-readable persistent bearer credentials. Remove only obsolete authentication state and require a fresh sign-in for legacy sessions that cannot be revoked. Never wipe unrelated user preferences.
- Use individually revocable sessions backed by the server. Keep session credentials in HttpOnly, SameSite cookies, with Secure enabled over HTTPS in production. Protect state-changing cookie-authenticated requests against CSRF and allow only trusted origins. Rotate credentials on sign-in. Check revocation, account state and current permissions on each protected request. Ensure the previous JWT flow cannot bypass these checks. Handle sign-out, expiry and suspended accounts consistently across roles and tabs.
- Preserve existing bcrypt login compatibility. Use a vetted password hashing library with unique salts. Avoid silent truncation, including bcrypt's 72-byte limit for new credentials if bcrypt remains in use. Never store readable passwords in SQLite, browser storage, logs, emails or state persisted by the app. Exclude session secrets and reset tokens from logging, analytics and referrer data. Never return a password hash or reset link in a public API response.
- Configure delivery with server-only mail settings and the trusted application URL. For local tests, use a private test inbox or mock mail transport and synthetic addresses. Do not send test messages to real members. If delivery is unconfigured, report real delivery as unverified and surface the configuration issue privately to the operator. Never expose reset links on the public website or mark mail as delivered without evidence.
- Preserve existing users, role grants, ticket history and active memberships during any schema changes. Keep reset and change actions bound to the correct account. Default durations above are proposed settings and must be documented with the actual values tested.

### Required password and session tests

| Test | Expected result |
|---|---|
| Remember Me on and off | Verify the cookie lifetime for each choice and server expiry with a controlled clock. Test reopening a browser with session restoration disabled. Revoked or expired sessions always fail. |
| Browser password manager | Verify sign-in autofill and new-password fields on desktop and mobile where available. Check that declining password saving does not prevent login. Report separately whether a real browser offered to save or update. |
| Recovery request | Check registered, unknown and disabled accounts, repeat requests, mail delivery failure and rate limits. No account details or links appear in responses. Only an eligible test mailbox receives mail. |
| Reset link | Test valid, expired, replaced, used and invalid links. Previewing a link does not consume it. Two simultaneous submissions produce one update. The old password and every old session stop working. |
| Account settings | Check wrong current password, mismatched confirmation, current password reuse and success. Ensure failed attempts do not change the account. The new password works after fresh sign-in. |
| Two devices and two accounts | Ordinary logout ends one session. Global logout ends all sessions for that account, including remembered ones. Another user remains signed in. Back navigation cannot reveal old admin data. |
| Strength and accessibility | Test keyboard use, screen-reader feedback, pasted passphrases, Unicode and long input. Ensure client guidance matches server validation and nothing is silently truncated. |
| Access boundaries | Repeat for a member, trainer and approved admin. Password actions preserve identities and grants. Demoted or disabled users never recover admin access through an old session, saved login or reset link. |

## 5. Password recovery screens and email delivery

Build on section 4. Use the existing React client and Express server. Keep the site's styling, mobile layout and role boundaries. The member receives recovery mail in the inbox for their registered address, such as Gmail or Outlook. GymVerse needs no inbox page, mailbox access or recipient email password.

### A. Where each action takes the user

| Starting point | Destination | What the user sees or does |
|---|---|---|
| **Forgot password?** on `/auth` | `/forgot-password` | Enter the registered email, then choose **Send reset link**. Include **Back to sign in**. |
| Submit a valid email format | `/check-email` | Show “If this address is eligible, we’ll send a reset link. Check your inbox and spam folder.” Provide **Resend email** with a cooldown and **Back to sign in**. |
| **Reset my password** in the email | `/reset-password?token=<single-use-token>` | Show new password, strength feedback, confirmation and **Reset password**. No current password is needed. |
| Invalid, used or expired link | `/forgot-password` via **Request a new link** | Explain that the link is no longer valid. Do not reveal the account identity. |
| Successful reset | `/auth` | Show “Password updated. Sign in with your new password.” Require a fresh login. |
| Signed-in user opens **Account Settings → Security** | `/settings/security` | Show **Change password** and **Log out of all devices**. |
| **Change password** | `/settings/security/change-password` | Verify current password, new password and confirmation. On success end sessions and return to `/auth`. |

- Keep the email address out of URLs. If the resend page has lost its request context after a refresh, return to the email form. Enforce resend limits on the server. An email preview or a GET request must never change a password.
- Construct reset links from the validated `CLIENT_URL` setting. Set `Referrer-Policy: no-referrer` for the reset page. Avoid third-party scripts and redact query strings from logs. Remove the token from the address bar after safely capturing it for the current form. A direct load of the email link must work without an existing login.
- In local development, open a link containing `localhost` on the computer running GymVerse. On a phone, `localhost` points to the phone. Use a trusted, reachable HTTPS frontend address for cross-device testing and deployment. Ensure the site serves the React app when a user directly opens the reset route.

### B. Project dependencies and editor tools

From the project root, inspect `server/package.json` and install only missing packages using PowerShell. Keep the workspace lockfile up to date. Add TypeScript declarations only if the installed package needs them.

```powershell
pnpm --filter server add nodemailer
pnpm --filter server add -D @types/nodemailer
```

Nodemailer runs in the backend. Gmail SMTP is a service configured on the server. Use the built-in Node.js `node:crypto` module and the existing password hashing library. Keep Prisma and SQLite in the project. No additional editor extension is needed to start GymVerse, send mail or reset a password.

Prisma, SQLite Viewer, ESLint, Prettier and Thunder Client are optional development tools if supported by the editor. Do not install them automatically or make startup depend on them. Use the existing Prisma Studio command if available. Keep real credentials, reset tokens and live member data out of editor tools and sample requests.

### C. Gmail SMTP for the college project

**For the project owner** — Choose a sender mailbox that the team is authorized to use. For Gmail App Password authentication, enable 2-Step Verification on the sender account and open [Google App Passwords](https://myaccount.google.com/apppasswords). If eligible, create one for GymVerse and enter it privately in the backend environment. Never use the ordinary Google password. If the option is unavailable, use an approved OAuth 2.0 or SMTP provider configuration. Do not weaken account protection. After changing the Google account password, replace a revoked app password.

**For Antigravity** — Implement these settings in the server's configuration loader. Include only blank values or examples in `server/.env.example`. The owner fills in `server/.env` locally. Preserve existing database, JWT, admin and other settings. Merge keys once and do not overwrite existing secrets. Never solicit or print a credential. Keep `server/.env` out of version control and keep mail secrets out of the React bundle and all `VITE_` variables.

Example for Gmail on the development computer. Replace the example address in both fields and fill the blank secret privately. The sample intentionally contains no usable credential.

```dotenv
MAIL_MODE=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_REQUIRE_TLS=true
SMTP_USER=your-sender@gmail.com
SMTP_PASS=
EMAIL_FROM="GymVerse 3D <your-sender@gmail.com>"
CLIENT_URL=http://localhost:5173
PASSWORD_RESET_TTL_MINUTES=15
```

- Load the settings before constructing one reusable server-side mail transport. Parse the port as an integer and booleans explicitly. The string `"false"` must become the boolean `false`. Map `SMTP_REQUIRE_TLS` to Nodemailer's `requireTLS`. With Gmail on port 587 require STARTTLS and preserve server certificate verification. Use the authenticated sender address or an authorized alias.
- Restart the backend after changing settings. Keep the rest of the local application usable if mail is absent. Report an unavailable mail transport privately to the operator, without logging sensitive values. Do not silently send through a different provider, expose reset links on screen or pretend delivery succeeded.
- Use `transporter.verify()` in an operator-only check for configured SMTP. This tests the connection and authentication without sending a message. A successful check alone does not prove inbox delivery. Give the exact check command in the handover if implemented.

### D. Local tests with no Gmail login

Use an in-memory test transport with synthetic accounts by default for automated tests. Tests must override any live transport settings. No additional software is needed for those tests.

To preview a full email in a private local inbox, optionally use [Mailpit](https://mailpit.axllent.org/docs/). With the executable available on the Windows PATH, run the following in a separate PowerShell terminal. Keep the inbox and SMTP listener limited to this computer.

```powershell
mailpit --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025
```

Select the following alternative values for development only. Use one mail mode at a time. Never send Gmail authentication details to the local collector.

```dotenv
MAIL_MODE=mailpit
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_REQUIRE_TLS=false
EMAIL_FROM="GymVerse 3D <no-reply@gymverse.test>"
CLIENT_URL=http://localhost:5173
PASSWORD_RESET_TTL_MINUTES=15
```

In Mailpit mode, ignore SMTP credentials and omit the authentication object. Reject this mode in production and require a loopback host. Use a disposable database and synthetic users. Do not enable forwarding. Open [the local test inbox](http://127.0.0.1:8025) on the development computer. Clear captured test messages after testing. This mailbox only captures test messages and does not deliver to the recipient's personal inbox.

### E. Email template and data handling

- Use the subject **Reset your GymVerse password**. Send both HTML and plain text. Include one clear **Reset my password** action, the configured expiry and a note that recipients who did not request a reset can ignore the message. Use the same destination in both versions. Do not put tokens in the subject. Send a separate confirmation after a successful reset or change with no password or reset link.
- Reuse equivalent Prisma models if present. Otherwise relate reset records and sessions to the user's ID. Store a unique token digest, creation and expiry times, a used or invalidated timestamp and a binding to the current recovery address. Store session identifiers as digests, with remember preference, creation, expiry, last activity and revocation times. Track when the password was changed. Apply the one-time update and revocation rules in section 4.
- Keep network delivery outside database transactions. On a definite reset delivery failure, invalidate only that undelivered request, preserve the current password and active sessions, and allow a rate-limited retry. A failed confirmation email must not undo a completed password change. Never log secrets, email content or full recovery URLs.

### F. Verification before handover

1. Run the server and client builds, applicable regression suites and the tests in section 4. Check the recovery screen flow on desktop and mobile. Confirm that the same pages serve all three roles.
2. With a synthetic eligible account, request a reset, inspect the test email, open the link, change the password and sign in again. Confirm the previous password and sessions fail. Confirm the original role, memberships, tickets and bookings are intact.
3. Repeat with an expired link, a second request, duplicate submission, an unknown address, an inactive account, missing mail settings and an unavailable mail server. Confirm the recovery request screen does not disclose account status or a raw link.
4. Verify the 15-minute default with a controlled clock. The link must expire at its deadline. Check that notification text matches any configured lifetime. Verify a forwarded or previewed GET cannot consume the link by itself.
5. Record mocked tests, Mailpit capture, SMTP verification, provider acceptance and receipt in a real inbox separately. Do not send external messages during implementation. A live check requires the owner's explicit approval and a designated test recipient. Mark unavailable checks as unverified and continue the remaining work.

### Configuration references

- [Google account eligibility and App Passwords](https://support.google.com/accounts/answer/185833?hl=en)
- [Google SMTP addresses and ports](https://developers.google.com/workspace/gmail/imap/imap-smtp)
- [Nodemailer SMTP and verification](https://nodemailer.com/smtp)
- [Mailpit listener options](https://mailpit.axllent.org/docs/configuration/runtime-options/)
- [OWASP password recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

## Handover

Return a concise implementation summary in the Antigravity chat. Keep this root file as the single instruction document. Give the exact tested Windows commands for setup, startup, database backup and restore, and owner-only admin approval and revocation. Explain the visible difference between a locked section and an authorized account. Report changed files, any database migration or import requirements, and which tests passed, failed, were blocked or were not run. Distinguish browser results from component tests and SQLite results from previous MySQL results. Include the actual session and reset-link lifetimes, required configuration names, browser autofill results and each email verification result from section 5. State what the owner must still configure privately. Never include credentials, reset links or personal account details. Do not deploy, push, or modify real user access during testing.
