# BAA Alumni Portal

The website and member portal of **Bhavan's Alumni Association, Vadodara**: a public site (events, initiatives, committee, gallery, blogs, contact) and a signed-in dashboard (feed, batchmate directory, profiles, event registration, contributions, Alumni Membership), with an admin CMS.

Built with React 18, Material UI 5 and Firebase (Auth, Firestore, Storage, Cloud Functions, Hosting).

---

## Quick start

```bash
npm install
npm start            # http://localhost:3000, talks to the production Firebase project
```

### Local development with emulators (recommended)

Runs the whole app against local Firebase emulators with demo data, without touching production.

```bash
npm install --prefix functions   # once
npm run emulators                # terminal 1: Auth, Firestore, Storage
npm run emulators:seed           # terminal 2: demo users, events, posts…
npm run start:emulators          # terminal 3: http://localhost:3000
```

Demo logins (password `Password123!`): `admin@baa.test` (Superuser), `office@baa.test` (Admin), `asha@baa.test` (member), `rohan@baa.test` (non-member). The emulator UI is at http://127.0.0.1:4411.

### Scripts

| Command | What it does |
|---|---|
| `npm start` / `npm run build` | Dev server / production build |
| `npm run build:deploy` | Production build retaining two preceding releases' static assets |
| `npm run deploy:netlify` | Build with asset retention and publish the existing BAA Netlify site |
| `npm test` | Unit and component tests (Jest) |
| `npm run test:rules` | Firestore security-rules tests (starts the emulator) |
| `npm run test:functions` | Payment logic tests |
| `npm run deploy:rules` | Deploy Firestore + Storage rules |
| `npm run deploy:hosting` | Build and deploy the site |
| `npm run deploy` | Build and deploy everything (hosting, rules, indexes, functions) |

---

## Project structure

```
src/
  App.js                 routes (pages are lazy-loaded)
  theme.js               design tokens + MUI theme (colours from the BAA logo)
  contexts/AuthContext   signed-in user, profile, role flags
  firebase/              config, auth, firestore (data layer), storage, payments, analytics
  utils/format.js        date/time/currency/slug helpers
  components/
    common/              shared UI: PageHeader, SectionHeader, EventCard, InitiativeCard, …
    LandingPage/         public site
    Auth/                sign in / register / reset password
    Dashboard/           member portal (feed, events, initiatives, profiles, membership)
    Admin/               admin panel (/dashboard/admin?tab=…)
functions/               Cloud Functions: CCAvenue checkout + payment verification
rules-tests/             security-rules test suite
scripts/seed-emulator.js demo data for local development
firestore.rules, storage.rules, firestore.indexes.json
```

---

## Roles and access

| Role | How it's set | Can do |
|---|---|---|
| User | Default on sign-up | Dashboard, posts, follow, register for events |
| Member | `is_member: true`, set by a successful membership payment or by an admin | Same, plus member badge |
| Admin | `userRole: "Admin"` | Admin panel: content, events, initiatives, messages; grant membership |
| Superuser | `userRole: "Superuser"` | Everything, plus changing roles |

**Making the first Superuser:** register and verify an account. Then, in the Firebase console → Firestore → `users/<uid>`, set `userRole` to `"Superuser"`. Sign out and back in. After that, manage roles from **Admin panel → Users**.

Users can't change their own `userRole` or `is_member`. The security rules enforce this, and `npm run test:rules` covers it.

---

## Payments (CCAvenue live)

Protocol reference: [CCAvenue integration guide](https://links.avenues.info/downloads/CCAvenue_Integration_Ver_3_3.pdf) and [merchant API guide](https://links.avenues.info/downloads/CCAvenues_API_Vers-1_3.pdf).

Memberships, paid event registrations and initiative contributions use CCAvenue Billing Page (Non-Seamless): the browser posts the encrypted order to CCAvenue and the customer completes payment on its hosted page. This is the hosted billing flow described in the supplied integration instructions; `integration_type=iframe_normal` applies only to the alternative embedded iFrame flow. Required fields include a unique order ID (maximum 40 characters), INR amount with two decimal places, redirect/cancel URLs and `language=en`. Cloud Functions calculate prices, encrypt the request, receive the encrypted POST callback and independently check CCAvenue's Order Status API before granting benefits. Fulfilment runs in a Firestore transaction so repeated callbacks cannot duplicate contributions.

Credentials are **backend only**. Root `.env` contains public React configuration; `functions/.env` contains `CCAVENUE_ENV`, `CCAVENUE_MERCHANT_ID`, `CCAVENUE_ACCESS_CODE` and `PAYMENT_SITE_URL`. The working key must be stored in Firebase Secret Manager for production. Never use a `REACT_APP_` prefix for gateway credentials.

Set `CCAVENUE_ENV=production` for live checkout (`secure.ccavenue.com`) and status requests (`api.ccavenue.com`). Set `CCAVENUE_ENV=test` for checkout on `test.ccavenue.com` and status requests on `apitest.ccavenue.com`. Use matching MARS credentials, including the working key, for the selected environment. The local configuration remains `production` as requested.

Website membership numbers start at **LM-1001**. On 2 December 2026, the four confirmed production website membership payments of ₹4,130 were assigned LM-1001 through LM-1004 in payment-confirmation date order, replacing the previous reservation for manual entries. The live `counters/lifetimeMembership.lastNumber` counter was set to 1004, leaving **LM-1005** as the next available number. The payment fulfilment code advances this private counter atomically; do not reset or delete it after numbers have been issued. Concurrent payments and repeated callbacks cannot issue the same number or renumber an existing member. Members can see their number on the Membership page and dashboard card.

`scripts/backfill-membership-numbers.py` performs a dry-run by default; it requires explicit `--project`, `--account` and `--audit-file` arguments. `--apply` commits assignments, the sequence counter and a private `membershipNumberMigrations` audit entry together in one Firestore transaction. It requires matching completed production ₹4,130 membership payment/order records, sorts by recorded payment-confirmation timestamp, uses each member's first matching payment, and refuses conflicting legacy/member numbers. The local audit file retains the pre-update snapshot; keep it private. Issued invoices with conflicting LM numbers require review rather than silent alteration.

Test checkouts record `test_paid` orders and `test_completed` payments, show an explicit test result, and never grant real membership, event registrations or contributions or consume LM numbers. Use an isolated Firebase project for staging. Each order records its environment; a pending order cannot be verified using credentials switched to another environment. Verify pending orders before switching credentials or switch back to their environment to reconcile them.

To enable live payments (Firebase Blaze plan required):

1. Review `functions/.env` against `functions/.env.example`. Use the credentials issued for the registered production domain.
2. Run `firebase functions:secrets:set CCAVENUE_WORKING_KEY` and paste the working key from the CCAvenue merchant portal at the hidden prompt. The ignored `functions/.secret.local` holds the existing key for emulator use only; deployment does not import it.
3. In CCAvenue MARS, confirm the registered website is `https://bhavansalumniassociation.org` and Order Status API access is enabled. If CCAvenue requires outbound IP allowlisting for this account, configure static egress for the functions and register that IP before taking payments.
4. Run `npm run test:functions`, `npm run build`, then `firebase deploy --only functions:createPaymentOrder,functions:ccavenueResponse,functions:verifyPayment,functions:ccavenueNotification` and deploy the rebuilt frontend to its existing host. Deploy the backend and frontend together because the old Razorpay checkout is incompatible.
5. The live redirect and cancel URL is `https://asia-south1-stationachyut.cloudfunctions.net/ccavenueResponse`. It must accept public POST requests. If MARS requires callback registration, register this exact URL. The callback sends customers to `/dashboard/payment-result` on `PAYMENT_SITE_URL`.

6. Complete a controlled live payment and confirm its order, payment record and entitlement in Firestore. Check cancelled payments too. Local tests do not prove merchant activation or live credentials.

**Latest retry (25 October 2026):** Firebase access was restored and all three payment functions (`createPaymentOrder`, `ccavenueResponse`, `verifyPayment`) were successfully created in `asia-south1` on project `stationachyut`. The working key is stored as version 1 of `CCAVENUE_WORKING_KEY` in Secret Manager with access granted to the functions runtime. Public endpoint checks reached the handlers: both callable functions reject unsigned requests with HTTP 401, and the callback rejects GET with HTTP 405. All 18 backend payment tests and 4 frontend payment tests passed, and the production build succeeded. The rebuilt CCAvenue frontend was subsequently deployed to the existing Netlify site `baa-baroda` at `https://bhavansalumniassociation.org` (deploy `6add07687aa4d96c8bb49e08`). A read-only live Order Status API request returned `Access_code: Invalid Parameter` (HTTP 200, gateway status `1`); verify the environment, API credentials and API activation in MARS or with CCAvenue support before launch. Hosted checkout has not been validated by an end-to-end payment, and no payment was initiated by these checks.

**Static payment egress (31 October 2026):** Project `stationachyut` now has the `baa-payments` custom VPC, the `baa-payments-egress` subnet (`10.80.0.0/28`) and `baa-payments` Serverless VPC Access connector in `asia-south1`. Router `baa-payments-router` and Cloud NAT gateway `baa-payments-nat` route that subnet through reserved regional address `baa-ccavenue-ip`: **`34.93.184.151`**. The shared payment function options specify this connector and `ALL_TRAFFIC`; retain these settings on future deployments. A temporary Cloud Run diagnostic job verified the outbound IP and made a read-only production Order Status request, which still returned gateway status `1`, `Access_code: Invalid Parameter`. The diagnostic job was deleted. CCAvenue must allowlist this IP and confirm Order Status API activation/credentials before pending orders can be verified. Netlify's inbound IP does not identify these outbound requests. The connector, NAT and external address incur ongoing Google Cloud charges; keep the reserved address while it is allowlisted.

**Status API verification (4 November 2026):** Read both supplied guides, `Updated_API_Document_CCAvenue.pdf` (Status API, pp. 17–26; authentication and error handling) and `Dynamic Event Notification1.pdf` (server notification handling, pp. 1–7). A temporary Cloud Run diagnostic job using the same connector, runtime service account, production access code and Secret Manager working key confirmed outbound IP **`34.93.184.151`** and a successful API envelope (`status=0`). A deliberately nonexistent order returned the decrypted application error `51313`, `No record found.` This confirms that the previous `51407` access rejection has cleared; it does not establish that a payment succeeded.

**Confirmed parser bug:** live successful Order Status responses append two trailing whitespace characters to `enc_response` (for example, 2,530 characters received versus 2,528 after trimming). Our shared decrypt helper correctly requires hex input with an AES block-aligned length, so it rejected these responses even after whitelisting worked. The API handler now trims surrounding transport whitespace before calling that strict decrypt helper. Regression tests include the live trailing-CRLF response format and still reject non-hex ciphertext. The browser callback retains strict validation.

The API guide lists currency as `order_curr` in its field table but uses `order_currncy` in its JSON example. Verification accepts both while still requiring the exact stored order, currency and amount. Gateway failures now log numeric API error codes without logging response bodies or credentials. Documented `Unsuccessful` and `Auto-Reversed` results are treated as failed for unfulfilled orders. Reversals/refunds of already fulfilled payments still require merchant review; this change does not automatically revoke benefits.

**Deployment and recovery (4 November 2026):** Updated `ccavenueResponse`, `verifyPayment` and the new public `ccavenueNotification` in `asia-south1` on `stationachyut`, retaining the VPC connector and `ALL_TRAFFIC`. All 24 backend tests passed. Reconciled all nine existing production orders through the deployed notification handler, which queried CCAvenue independently: **3 paid, 3 pending, 1 failed, 2 still created**. Verified the three completed payment records against their stored orders and confirmed membership was enabled. The two unchanged orders returned `51313` (no record found) and were not credited. No new checkout/payment was initiated. Temporary diagnostic Cloud Run jobs were deleted. MARS notification URL registration remains an account-side setup step.

For asynchronous recovery when the customer closes the browser, register **`https://asia-south1-stationachyut.cloudfunctions.net/ccavenueNotification`** in MARS Dynamic Event Notification settings for **Order status echo URL** and **Order Reconciliation Status**. Keep the browser redirect/cancel URL pointing to `ccavenueResponse`. The notification endpoint decrypts `encResp`, matches the stored order details, independently queries the Status API and acknowledges with HTTP 200 after verification. It returns HTTP 503 if verification is unavailable. Do not assume delivery retries: users can still use **Check again**. Register only the two order events here; risk and payment-option notifications have different payloads.

The return page only shows success after the backend confirms payment. If confirmation is delayed, use **Check again**, or open `/dashboard/payment-result` in the same browser to recover the last checkout. Do not pay again while a payment is pending. The account owner or an admin can also find the reference in `paymentOrders`.

Membership pricing is managed in **Admin panel → Website content → Membership**. Free event registration continues without the gateway. Refunds are handled through CCAvenue's merchant dashboard; automated refunds are not implemented.

---

## Deploying

### Website on Netlify

`netlify.toml` already has the build command, the publish folder, the SPA redirect that keeps deep links working, and caching headers.

Use `npm run build:deploy` for Netlify releases. After building, `scripts/retain-deploy-assets.mjs` reads the public production asset manifest and history and copies the two preceding releases' static assets into `build/`. This lets open tabs continue loading their original lazy chunks after a deployment. The retention step rejects HTML masquerading as JavaScript and stops the deployment if required assets cannot be fetched. Ordinary local builds remain available through `npm run build`.

Missing `/static/*` files return a real 404 before the SPA catch-all. Responses revalidate rather than caching missing-asset HTML for a year. The root error boundary refreshes once on a chunk-loading error, with a session guard against reload loops and a manual refresh fallback. Test recovery with `CI=true npm test -- --watchAll=false --runInBand src/utils/chunkRecovery.test.js` and retention with `node --test scripts/retain-deploy-assets.test.mjs`.

**Chunk recovery release (2 December 2026):** Netlify deploy `6b0fecf0ed6a9dd178f1675d` restored the older `main.a134e918.js` runtime and its lazy chunks, retaining 33 static assets from the two preceding releases. Verified the three reported missing chunk URLs return HTTP 200 JavaScript with matching file hashes, the live app routes serve the new bundle, and a nonexistent static asset returns HTTP 404 with `Cache-Control: no-cache`. Six recovery tests and three asset-retention tests passed; the production build succeeded. Browsers that cached the previous HTML fallback as an immutable script response need a one-time hard refresh.

1. Netlify → **Add new site → Import an existing project** → pick the GitHub repo. The build settings are read from `netlify.toml`.
2. Environment variables are optional: the app falls back to the production Firebase config. To set them explicitly, copy the `REACT_APP_*` values from `.env.example` into Site settings → Environment variables.
3. **Required:** Firebase console → Authentication → Settings → **Authorized domains** → add your Netlify domain (e.g. `your-site.netlify.app` and any custom domain). Without this, Google sign-in and email links fail on the new domain.

### Firebase (rules, indexes, functions)

```bash
firebase login
npm run deploy:rules                         # security rules first
firebase deploy --only firestore:indexes
firebase deploy --only functions             # when ready to take payments
npm run deploy:hosting                       # only if you host on Firebase instead of Netlify
```

Both Netlify and Firebase Hosting serve `build/` with an SPA rewrite. Deep links such as `/events/<id>` work because assets are served from the site root (`"homepage": "/"`).

---

## Data model (Firestore)

Registration requires full name, batch year, phone, email and a complete postal address. Google signups and existing accounts can fill missing details inside the membership gate; members can update them from Edit profile. All online checkout purposes enforce these details again on the server, before creating an order. Orders and successful payments retain a billing snapshot.

**Admin → Finance** (`/dashboard/admin?tab=finance`) lists member accounts, online orders/payments, recorded offline event credits and invoices. Search by name, email, LM number or payment reference; filter payment status, purpose, environment and dates (IST), export CSV, and check unresolved orders against the gateway. Online receipts are merged with orders to avoid double counting. Offline credits are shown separately; unclaimed legacy records remain in the LM register. A created or pending order is not a confirmed receivable.

Before issuing an invoice, save the organisation name and address under **Finance → Invoice settings**. Admins can issue a numbered payment invoice against a completed production payment, then view, print or save it as PDF. `invoices/{paymentId}` retains customer and issuer snapshots, sequential `BAA-INV-000001` numbers, and issue/void audit metadata. Repeated issuance returns the same invoice; voiding retains its record and does not change or refund the payment. Tax/GST calculation is not configured. Historical payments can be invoiced when member billing details are available; invoices are not automatically backfilled. Deploy Firestore rules, payment functions and the new `issueInvoice`, `voidInvoice`, `adminReconcilePayment` functions with the frontend. The private invoice counter must not be reset.

**Production release (2 December 2026):** Published Firestore rules and seven functions in `asia-south1` on `stationachyut`: updated `createPaymentOrder`, `ccavenueResponse`, `ccavenueNotification`, `verifyPayment`; created `issueInvoice`, `voidInvoice`, `adminReconcilePayment`. All seven are ACTIVE; payment functions retain the existing `baa-payments` VPC connector and `ALL_TRAFFIC`. Published the production frontend to the existing Netlify site `baa-baroda`, deploy `6b0fe6aab0746fe761a1c687`, at `https://bhavansalumniassociation.org`. Validation includes 47 backend, 64 frontend and 44 emulator/rules/integration tests, a successful production build, live authentication/method checks on all seven functions, and matching live frontend asset hashes. The release checks did not initiate payments or issue invoices. BAA's issuer billing address still needs to be saved in Finance settings before the first invoice.

| Collection | Notes |
|---|---|
| `users/{uid}` | Profile. `batchyear` (number), `userRole`, `is_member`, `following[]`, `followers[]`, `show_email`, `show_phone`, … |
| `posts/{id}` | `user_id`, `username`, `userPhoto`, `content`, `image_url`, `likesCount`, `commentsCount`, `sharesCount` |
| `likes/{postId_uid}`, `comments/{id}`, `shares/{id}` | Social interactions |
| `events/{id}` | `name`, dates/times, `location`, `amount` (fee per alumnus), `guest_amount`, `image` |
| `eventRegistrations/{eventId_uid}` | `status`: `confirmed` / `pending_payment`; `payment_status`: `free` / `pending` / `paid` |
| `initiatives/{id}` | `total_funds_required`, `raised_amount`, `contributors_count` |
| `contributions`, `payments`, `paymentOrders` | Written only by Cloud Functions |
| `invoices`, `financeSettings` | Admin-only reads; invoices are issued/voided through server handlers; admins edit issuer settings |
| `websiteContent/{aboutUs, heroImages, contact, footer, membership}` | Public site content, edited in the admin panel |
| `committee`, `achievements`, `testimonials`, `blogs`, `gallery` | Public content |
| `contactSubmissions`, `feedback` | Public forms; only admins can read them |

Older documents that use `school_graduation_year`, `image` or `author` are still read correctly.

## Transactional alumni emails

Automated emails use `support@bhavansalumniassociation.org` through GoDaddy
Professional Email SMTP (`smtpout.secureserver.net:465`, TLS). The mailbox password
is stored as the `SMTP_PASSWORD` Secret Manager secret and is bound only to the
delivery worker. Never put it in frontend configuration or commit it to the repo.
The settings follow [GoDaddy's SMTP documentation](https://www.godaddy.com/help/set-up-third-party-plugins-or-websites-using-smtp-settings-42788).

- `recordFirstLogin`: the verified sign-in listener queues one welcome email per
  user. Existing users receive it on their next sign-in after this feature launches;
  refreshing or signing in again does not queue another welcome.
- `emailPaymentReceipt`: completed production payments queue contribution and paid
  membership receipts. Test and incomplete payments do not send receipts.
- `emailEventRegistration`: a new registration queues a pending-payment or confirmed
  email as appropriate. Successful payment queues a confirmation. Both include the
  event's complete programme for every day, guests, venue, fees and registration ID.
- `processAlumniEmails`: every five minutes, generates reminders from 08:00 IST and
  processes up to 20 due jobs. Confirmed registrations receive reminders three days
  before, one day before, and on each event day. Cancelled, rescheduled or expired
  reminder jobs are skipped; the latest event schedule is loaded at delivery time.

Emails use responsive table layouts, inline styles, a mobile breakpoint, escaped
content and plain-text alternatives. Recipient addresses are read from verified
Firebase Authentication accounts, never from client-editable profile email fields.
No historic payment or registration backfill runs on deployment.

`emailOutbox`, `emailDailyUsage` and `emailReminderRuns` are private backend collections
covered by the default-deny rules. Queue entries record `queued`, `sending`, `sent`,
`skipped`, or `failed`, with sanitized failure codes and attempt counts. Retries use
backoff up to six attempts. Delivery leases and deterministic message IDs reduce
duplicates; SMTP acceptance followed by an interrupted status write can still cause
a duplicate because SMTP does not provide exactly-once delivery. Payment settlement,
registration and login do not wait for email delivery.

The worker reserves at most **450 delivery attempts per IST calendar day**, leaving
headroom under the [500-per-day Professional Email SMTP quota](https://www.godaddy.com/en-uk/help/professional-email-powered-by-titan-account-limitations-31970).
Excess jobs wait until the next day; expired reminders are skipped. Sending from
other clients also uses the mailbox's provider quota. Confirm the purchased plan's
allowance before increasing this limit or sending to a larger audience.

Set `EMAIL_ENABLED=false` in `functions/.env` and redeploy `processAlumniEmails` to
pause delivery while continuing to queue new transactions. Enable it with `true`.
To change the password, update `SMTP_PASSWORD` in Secret Manager and redeploy the
worker. Preview templates locally with `node scripts/preview-emails.js`; previews
are written under ignored `private-data/email-previews/`. Adding `--send` requires
`SMTP_PASSWORD` in the process environment and sends clearly labelled previews only
to the association's support mailbox. The backend-only `smtp_test` queue type also
sends exclusively to that mailbox for production delivery checks.

Release the four email functions listed above, then publish the frontend to the
existing Netlify site. These functions do not modify the payment gateway's VPC or
payment functions. Validate with the backend, frontend, rules/integration tests and
production build; use only a support-mailbox test for a live send check.

**27 November 2026:** Deployed all four email functions in `asia-south1` on
`stationachyut`; all report `ACTIVE`. Eventarc's initial service-agent permission
propagation required a retry when creating the payment and registration triggers.
The scheduled worker returned HTTP 200 and sent a backend-only SMTP setup test;
the four template previews and the production setup test were confirmed in the
support mailbox's inbox. The callable rejects unsigned requests with HTTP 401.
Published the first-login integration to Netlify (`6b097fddb7a3a111cc6001eb`).
Validation passed: 34 backend tests, 40 rules/integration tests, 40 frontend tests,
and the production build. No real payment, contribution, or registration was
created for these checks.

## Existing lifetime members and reunion pricing

Existing members sign in with Google or the usual verified-email registration, then open
**Dashboard → Membership → Claim my LM account**. Entering an LM number shows the
registered name and batch. If a phone is recorded, the member enters that registered
phone to claim. If the phone is missing, the member confirms the name and batch and
supplies a phone and contact email. The backend reserves ownership in a Firestore transaction and copies the
registered name, batch, phone and membership information to the existing login.
It preserves the authentication email and role. One login can claim one LM account;
one LM account can belong to one login. No password accounts are created by importing.

The private `legacyMembers/{LM-number}` register is readable only by administrators.
Clients cannot write it or forge the linked membership fields. Claims require a
verified login and allow five attempts per login per 15-minute window. There is no
SMS OTP: matching the supplied LM number and registered phone is the claim check for
records with a phone. Missing-phone records require explicit confirmation and valid
contact details; these are saved to the register atomically with the claim. The supplied
contact email is saved as the profile's alternative email when different from the
sign-in email. Lookup returns no private contact details and shares the claim attempt
limit. Records disabled solely for `missing_phone` can be completed this way; missing
or placeholder names still need an administrator's correction in **Admin panel → LM register**.
Claimed records cannot be reassigned there.

Prepare the source files locally (the output contains personal data and is gitignored):

```bash
python3 -m pip install -r scripts/import-requirements.txt
python3 scripts/prepare-members.py --pdf '/path/to/LM list.pdf' --workbook '/path/to/member fees.xlsx'
node scripts/import-members.js --project YOUR_PROJECT --input private-data/members.json
# Review private-data/members-review.csv and the dry-run summary, then:
node scripts/import-members.js --project YOUR_PROJECT --input private-data/members.json --apply
```

The PDF serial-to-LM mapping was explicitly confirmed by the association owner.
The supplied PDF and workbook reconcile to **648 unique LM numbers**, including the
overlapping LM-473. There are **41 claim-ready records**, **607 missing phones**,
and **47 placeholder names**. Incomplete records are imported with claiming disabled.
The LM-648 receipt matches the spreadsheet. Sources and historical fees are preserved;
names are not used to deduplicate different LM numbers.

The importer uses Application Default Credentials, or `--gcloud-auth` for the active
gcloud login. It is create-only for member records and preserves all existing claims
and administrator corrections on reruns. `--event-id ID` selects the reunion explicitly;
otherwise it reuses the single event starting on 2027-01-16, failing if ambiguous.
It sets the current lifetime membership fee to **₹4,130** and the reunion to **₹10,000**
per alumnus, **₹7,000 for batches 2011 onwards**, and **₹5,000 for one spouse**.
The backend calculates checkout prices from the stored profile; a claimed member's
imported batch takes precedence over their editable profile batch.

Three ₹10,000 offline reunion receipts and one ₹5,870 payment are retained. Claiming
links those receipts to the user's reunion registration. A full payment confirms
registration; a partial payment is credited and checkout charges the remaining balance.
Registrations with offline credit cannot be cancelled by the member, so the credit is
not lost. Already-paid online registrations are preserved for administrator review.

Validate with `npm run test:functions`, `npm run test:rules` (includes real concurrent
claim transactions), `CI=true npm test -- --watchAll=false --runInBand`, and `npm run build`.
For release, deploy Firestore rules plus `lookupLifetimeMembership`, `claimLifetimeMembership`, `updateLegacyMember`,
`createPaymentOrder`, `ccavenueResponse`, `ccavenueNotification` and `verifyPayment`, then
publish the rebuilt frontend to its existing Netlify host. Retain the payment functions'
existing VPC settings. The claim endpoints do not use gateway credentials or that VPC.

**25 November 2026:** Imported and verified LM-1 through LM-648 on `stationachyut`.
Reused the existing `ALUMNI MEET 2.0` event (`kAd06ZJpy8mV6ZsnhIbk`), preserving its
content and attaching the offline receipts to that event. Deployed the updated
Firestore rules. All 29 backend, 28 frontend, and 26 emulator/rules/integration tests
passed, and the production build succeeded. After the account owner restored billing
and the restoration propagated through Secret Manager and Artifact Registry, deployed
all six functions successfully in `asia-south1`: `claimLifetimeMembership`,
`updateLegacyMember`, `createPaymentOrder`, `ccavenueResponse`, `ccavenueNotification`
and `verifyPayment`. All report `ACTIVE`. Corrected the callable services' invocation
policies left by the interrupted first deployment; Firebase authentication remains
required inside both membership handlers. Payment VPC routing remains `baa-payments`
with `ALL_TRAFFIC`.

Published the frontend to the existing Netlify site `baa-baroda` at
https://bhavansalumniassociation.org (deploy `6b06f2dc376413ae9c62d6f5`). Live checks
confirmed the homepage, membership route and admin register route serve the new
`main.47943252.js` bundle. All four callable endpoints reject unsigned requests with
HTTP 401; both gateway callback endpoints reject GET with HTTP 405; anonymous access
to the LM register is denied with HTTP 403. These release checks did not initiate a
payment or claim any real member's account. Members can claim from **Dashboard →
Membership**; administrators complete missing records in **Admin panel → LM register**.

The admin sidebar links directly to **LM register**. The Users page lists website
logins and includes a link to the imported register; the Membership overview shows
the LM register total separately from members with website logins. Imported members
remain in the register before they sign in or claim their membership.
