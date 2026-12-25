# onlinetuitionzm

> Version 1.0: tutorials, enrollment and Flutterwave payments, teacher payouts (bank or mobile money), admin dashboard, in-platform live classes, SMS reminders, parent accounts, Exam-Hub and tests, ratings and reviews, and monthly subscriptions.

Live tutorials for school children, built on the MERN stack (MongoDB, Express, React, Node).

**Going live:** see [DEPLOY.md](DEPLOY.md) (website on Firebase Hosting, API on Render, database on MongoDB Atlas).

onlinetuitionzm is a service of **FugiPay Technology Limited**. Contact details (email, phone, address) come from `CONTACT_EMAIL`, `CONTACT_PHONE` and `CONTACT_ADDRESS` in `server/.env`, and the footer company name from `COMPANY_NAME` (default FugiPay Technology Limited).

- **Teachers** sign up, pay a one-off onboarding fee, then create tutorials with a subject, grade, price, class size, weekly schedule, live-class link and study videos.
- **Students** sign up, browse tutorials, pay when they enroll, and then get the live-class link, study videos and a weekly timetable.
- **Payments** use Flutterwave Standard (hosted checkout: card, mobile money, bank). Every payment is verified server-side with Flutterwave before access is granted, from both the redirect and the webhook, and fulfilment is idempotent.

## Project layout

```
server/   Express API + Mongoose models
  src/models        User, Tutorial, Enrollment, Payment
  src/routes        auth, tutorials (+ enroll), me (timetable, videos, payments), payments (Flutterwave), meta (fees, contact)
  src/services      flutterwave.js (checkout, verify, webhook check), fulfillment.js
client/   React (Vite) app
  src/pages         Home, Tutorials, TutorialDetail, Join, Login, Dashboard, TutorialEditor, Pricing, PaymentComplete
```

## Run locally

You need **Node.js 20+** and **MongoDB** (either installed locally or a free MongoDB Atlas database).

```bash
# 1. One-time setup: installs everything and creates server/.env
npm run setup

# 2. Make sure MongoDB is running
#    macOS (Homebrew):  brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community
#    or use MongoDB Atlas and paste its connection string into MONGO_URI in server/.env

# 3. Optional: demo teacher, student and tutorials
npm run seed

# 4. Start the API and the website together
npm run dev
```

Open http://localhost:5173. The terminal should show `MongoDB connected` and `onlinetuitionzm API on :5050`.

Demo logins after seeding: `teacher@demo.onlinetuitionzm` and `student@demo.onlinetuitionzm`, password `password`.

Payments are simulated (`PAYMENTS_MOCK=true` in `server/.env`) until you add your Flutterwave keys and set it to `false`. The server refuses to start with mock payments when `NODE_ENV=production`.

**Troubleshooting**
- *"Can't reach the onlinetuitionzm API"* on the website: the API isn't running. Use `npm run dev` (runs both), or `npm run dev:server` in a second terminal.
- *"Could not connect to MongoDB"* in the terminal: start MongoDB or fix `MONGO_URI`.
- *"Missing required setting"*: `server/.env` is missing. Run `npm run setup` or copy `server/.env.example` to `server/.env`.
- *403 Forbidden* on every `/api` request (macOS): something else owns the API port. Port 5000 belongs to AirPlay Receiver, which is why the API now uses **5050**. If you created `server/.env` from an older version, change `PORT=5000` to `PORT=5050`.
- Check the API directly: http://localhost:5050/api/health should show `"db":"connected"`.

## Teacher payouts (split payments)

Teachers add a payout account under **My space → Payouts & earnings**. They choose **Mobile money** (MTN, Airtel, Zamtel, set by `MOBILE_MONEY_PROVIDERS`, plus any mobile money entries in Flutterwave's bank list) and enter their number, which is converted to international format (`0977 123 456` → `260977123456`), or **Bank account**, where the bank list comes live from Flutterwave's `GET /v3/banks/{country}`, and enter the account number. The API registers it as a Flutterwave **collection subaccount** (`POST /v3/subaccounts`, or `PUT` when they change it) and stores the `RS_…` id.

Every enrollment checkout then includes `subaccounts: [{ id, transaction_charge_type: "percentage", transaction_charge: 0.10 }]`, so Flutterwave keeps `PLATFORM_COMMISSION_PERCENT` (default 10%) in the onlinetuitionzm account and settles the rest to the teacher on the normal settlement cycle. Flutterwave's processing fees come out of the settlement.

- A paid tutorial can't be published until its teacher has a payout account, and enrollment is refused if the teacher has none.
- Each `Payment` records the subaccount, commission rate, platform amount and teacher amount, shown to the teacher as an earnings table.
- Flutterwave's docs don't list Zambian mobile money codes, so confirm the provider codes for `MOBILE_MONEY_PROVIDERS` with Flutterwave (for example by creating one subaccount in the dashboard and reading its bank code).
- Only the last 4 digits of the account number are shown back in the app.

## Live classes (Daily.co)

Classes run inside onlinetuitionzm at **/live/:tutorialId** using [Daily](https://www.daily.co) video, embedded in the page.

- Each tutorial gets one **private** Daily room (`otzm-<tutorialId>`), created on first use.
- Nobody can enter without a personal meeting token from the API. Students only get one if they have an active (paid) enrollment **and** a session is live: from `JOIN_EARLY_MINUTES` (default 10) before a scheduled slot until it ends, in `SCHOOL_TIMEZONE` (default `Africa/Lusaka`). Teachers can open their room any time and join as room owners.
- **Attendance**: joining records the student for that session, and the page sends a heartbeat every minute to count minutes in class. Teachers see a register per session; students see their own history.
- **Recordings**: teachers press Record inside the class (Daily cloud recording). Enrolled students and the teacher can play recordings from the class page through short-lived links.
- Without `DAILY_API_KEY`, the classroom falls back to the teacher's own meeting link (Zoom, Meet…), and attendance is still recorded when students join.

Setup: create a Daily account, copy the API key into `DAILY_API_KEY`. Cloud recording may need a paid Daily plan.

## Class reminders (SMS)

The API checks every minute for classes starting within `REMINDER_MINUTES_BEFORE` (default 30) and texts:

- each enrolled student's **guardian phone** (or the student's phone if no guardian number is set), and
- the teacher.

Each reminder is logged once per person per session (`ReminderLog`, unique index), so restarts or several server instances never double-send. People can switch reminders off under **My space → Settings**. Numbers are converted to international format for `PAYOUT_COUNTRY` (e.g. `0977…` → `+260977…`).

Providers (`SMS_PROVIDER`):
- `africastalking`: set `AT_USERNAME`, `AT_API_KEY` and optionally an approved `AT_SENDER_ID`. Use username `sandbox` to test with Africa's Talking's simulator.
- `log` (default): prints messages to the server log instead of sending.

## Sign-up pages and themes

Each kind of account has its own sign-up page and colour theme, which carries on into its dashboard: `/join/student` (blue), `/join/parent` (purple) and `/join/teacher` (teal). `/join` asks who is signing up, and old links such as `/join?role=teacher` still work. The wording lives in `client/src/themes.js` and the colours in `styles.css` (`.theme-student`, `.theme-parent`, `.theme-teacher`). The admin area keeps the standard green.

## Link previews

When someone shares a link on WhatsApp or Facebook, those apps read the page's preview tags without running the site's code. The build therefore writes a small page for each address people share, with its own title, description and picture. The wording is in `client/share-pages.js`, the pictures are in `client/public/og/`, and `firebase.json` points each address at its page. To add another address, add it in both places. The icons are in `client/public/`.

## Google sign-in

Set `GOOGLE_CLIENT_ID` (see DEPLOY.md) and "Sign up with Google" appears on every sign-up page and "Sign in with Google" on the sign-in page. Sign-up with Google still asks for the role's details and consent ticks. If someone already has an account with that email, Google signs them into it. The server checks Google's signature and audience itself (`server/src/services/google.js`).

## Passwords

- **Forgot password** (`/forgot-password`): with an email address, the account gets a one-time link (valid 60 minutes). With a phone number, it gets a 6-digit SMS code (valid 15 minutes, 5 tries). The page never reveals whether an account exists. A phone number shared by several accounts (a family phone) gets a message asking to use the email address instead.
- **Change password**: My space → Settings. Changing or resetting a password signs the account out on every other device.
- **Admin → Users → Reset link**: a one-time link (valid 24 hours) to pass on privately, for anyone who can't receive the email or SMS.
- Emails go through Resend when `EMAIL_PROVIDER=resend` and `RESEND_API_KEY` are set. Otherwise (`EMAIL_PROVIDER=log`, the default) they are printed in the server log. New passwords need at least 8 characters; existing shorter passwords keep working.

## Terms, consent and sign-up checks

- `/privacy` and `/terms` (in `client/src/pages/Legal.jsx`, linked in the footer). They are plain-language drafts for a lawyer to review. When they change, update the date there and `termsVersion` in `server/src/config.js`.
- Sign-up requires agreeing to the terms. Students also need a parent or guardian's name and phone and a tick that the guardian agrees. The account stores `termsVersion`, `termsAcceptedAt` and `guardianConsentAt`.
- New accounts get an email confirmation link (48 hours). Once emails are really sent (`EMAIL_PROVIDER=resend`), an account created since v1.11 must confirm its email before paying for a tutorial or the teacher onboarding fee. Free tutorials, sign-in and everything else stay open. Accounts created before v1.11 are never held back.
- Phones can be confirmed with an SMS code from Settings once SMS is switched on. This is shown to admins but not required.
- Admin → Users shows each account's checks, with **Mark email confirmed** for anyone whose email can't be reached.

## Learning Lab (free, no sign-in)

`/learn` has free games for children, grouped by subject (`/learn/maths`, `/learn/english`, `/learn/science`, `/learn/social-studies`). Each subject page shows its games, the live tutorials whose subject matches, and study tips. The games are Times-table sprint, Fraction pizza, Listen and spell (uses the browser's speech), Word scramble, Sort it out (science sorting) and Know your Zambia. Stars and best scores are kept in the browser (`localStorage` key `otzm_learn`). On the front page the subject bubbles link to their subject page, the chalkboard asks a quick sum, and the study tips flip when tapped. Content lives in `client/src/learn/`.

## Monthly subscriptions

When creating a tutorial, a teacher chooses how students pay:

- **Monthly (standard, the default)**: the price is per month, and each payment covers one month of classes.
- **Fixed-term course**: the teacher sets a start and end date, and one payment covers every class in that period. Access runs to the end date. Enrollment closes once the course has ended, and there are no renewal texts.

Since v1.6 the old open-ended "one payment for the course" option is gone. On start-up the server converts old tutorials: those with start and end dates become fixed-term courses, and the rest become monthly. Students who already paid keep their access.

- Each monthly payment adds one month of access (`Enrollment.paidUntil`). Renewing early extends from the current end date, so nobody loses days.
- Students and parents can renew in the last 7 days from the tutorial page; **My classes** shows a renewal banner.
- An SMS reminder goes out `RENEWAL_REMINDER_DAYS` (default 3) before the month ends.
- After `RENEWAL_GRACE_DAYS` (default 3) past the end date, the enrollment expires: the class link, recordings and tests lock and the seat is freed. Subscribing again restores access.
- Every renewal is a normal Flutterwave checkout, so **mobile money works** as well as cards, and the 90/10 split to the teacher applies to every month. (Flutterwave's automatic recurring charges only work with saved cards, so renewals are pay-each-month by design.)

## Ratings and reviews

Students can rate (1–5 stars) and review a tutorial once they've attended at least one class, and update their review later. Ratings show on tutorial cards and pages (with the teacher's overall rating), and **Find a tutorial** can sort by top rated. Teachers see and reply to reviews under **My space → Reviews**; admins can hide abusive reviews (hidden reviews don't count towards ratings).

## Exam-Hub and tests

Teachers create **quizzes** (practice) and **exams** for any of their tutorials from **My space → Exam-Hub**:

- Question types: multiple choice and short answer (marked automatically, short answers match any accepted answer ignoring case and spacing), and written answers that the teacher marks with optional feedback.
- Optional time limit (the page counts down and submits automatically; late submissions are flagged), opening and closing times, and whether students see the correct answers after submitting.
- One attempt per student. Answers are saved on the device while the student works. Questions lock once anyone has started.
- Results page per test: class average, who still needs marking, and marking with feedback.

Students see open tests, upcoming ones, their results and average mark in Exam-Hub. Parents see each child's tests and marks too.

## Parents

Parents sign up with the **Parent** role. A student finds their 6-letter **family code** under **My space → Settings**; the parent enters it to link the child (one parent can link several children, and a child can have several parents).

The parent's **My children** view shows, per child: their tutorials and schedule, sessions attended and minutes in class, and every payment for them. Parents can also **enroll and pay for a child** from any tutorial page; the payment is in the parent's name and the enrollment is the child's. The parent's timetable and study videos cover all their children.

## Admin

Create the first admin from the server folder (there is no public admin sign-up):

```bash
npm --prefix server run create-admin -- admin@yourdomain.com "a-long-password" "Your Name"
```

Admins sign in normally and land on **/admin**:

- **Overview**: onlinetuitionzm earnings (commission + onboarding fees), money paid to teachers, user and enrollment counts.
- **Teachers**: approve, reject or suspend teachers. New teachers pay the onboarding fee, then wait for approval (`REQUIRE_TEACHER_APPROVAL=true`, the default). Rejecting or suspending hides their tutorials.
- **Users**: search everyone, block or unblock accounts.
- **Tutorials**: hide or show any tutorial.
- **Payments & refunds**: every payment with its teacher share; full refunds through Flutterwave (`POST /v3/transactions/:id/refund`). A refund cancels the enrollment, or, for an onboarding fee, puts the teacher back to unpaid.

## Flutterwave setup

1. In the Flutterwave dashboard, copy your **secret key** into `FLW_SECRET_KEY` (use the test key first).
2. Under **Settings → Webhooks**, set the URL to `https://<your-domain>/api/payments/webhook` and choose a **secret hash**. Put the same value in `FLW_WEBHOOK_HASH`.
3. Set `CURRENCY` (default `ZMW`), `TEACHER_ONBOARDING_FEE` (default 100), `PLATFORM_COMMISSION_PERCENT` (default 10) and `PAYOUT_COUNTRY` (default `ZM`).
5. Split payments (subaccounts) must be available on your Flutterwave account. If subaccount creation fails, ask Flutterwave support to enable it.
4. Set `CLIENT_URL` to the public URL of the app. Flutterwave redirects to `CLIENT_URL/payment/complete` after checkout.

### Payment flow

1. Student clicks **Enroll and pay** (or teacher clicks **Pay onboarding fee**). The API creates a `Payment` with a unique `tx_ref` and asks Flutterwave for a hosted checkout link (`POST /v3/payments`).
2. The browser goes to Flutterwave, the user pays, and Flutterwave redirects back with `tx_ref` and `transaction_id`.
3. The app calls `POST /api/payments/confirm`. The API calls `GET /v3/transactions/:id/verify` and only grants access if the status is `successful` and the `tx_ref`, currency and amount all match.
4. The `charge.completed` webhook runs the same check, so access is granted even if the user closes the tab before the redirect.

## Production

```bash
npm run build      # builds client/dist
NODE_ENV=production npm start   # Express serves the API and the built app on one port
```

Use a long random `JWT_SECRET`, a MongoDB Atlas (or other managed) database, and HTTPS.

## API summary

| Method | Path | Who |
| --- | --- | --- |
| POST | /api/auth/register, /api/auth/login | anyone |
| GET/PATCH | /api/auth/me | signed in |
| GET | /api/tutorials?subject=&gradeLevel=&q= | anyone |
| GET | /api/tutorials/:id | anyone (class link and video URLs only for the teacher and enrolled students) |
| POST/PATCH | /api/tutorials, /api/tutorials/:id | active teachers |
| GET | /api/tutorials/mine, /api/tutorials/:id/students | teachers |
| POST | /api/tutorials/:id/enroll | students → returns `checkoutUrl` |
| POST | /api/payments/teacher-onboarding | teachers → returns `checkoutUrl` |
| POST | /api/payments/confirm | signed in |
| POST | /api/payments/webhook | Flutterwave |
| GET | /api/me/enrollments, /api/me/timetable, /api/me/videos, /api/me/payments | signed in |
| GET | /api/payouts/banks, /api/payouts/account, /api/payouts/earnings | teachers |
| PUT | /api/payouts/account | teachers (bank code, account number, phone) |
| GET | /api/admin/stats, /api/admin/users, /api/admin/tutorials, /api/admin/payments | admins |
| PATCH | /api/admin/teachers/:id/status, /api/admin/users/:id, /api/admin/tutorials/:id | admins |
| POST | /api/admin/payments/:id/refund | admins |
| GET | /api/live/:id, /api/live/:id/attendance, /api/live/:id/recordings(/:recId) | teacher or enrolled student |
| POST | /api/live/:id/join, /api/live/:id/heartbeat | teacher or enrolled student |
| GET | /api/family/link-code | students |
| GET/POST/DELETE | /api/family/children(/:id) | parents |
| GET | /api/tests/hub, /api/tests/:id | signed in |
| POST | /api/tests/:id/start, /api/tests/:id/submit | enrolled students |
| POST/PATCH/DELETE | /api/tests(/:id), GET /api/tests/:id/results, PATCH /api/tests/attempts/:id | teachers |
| GET | /api/reviews/tutorial/:id, /api/reviews/teacher/:id | anyone |
| POST | /api/reviews/tutorial/:id | students who attended |
| GET /api/reviews/mine, POST /api/reviews/:id/reply | | teachers |
| GET /api/reviews, PATCH /api/reviews/:id | | admins |
| GET | /api/fees, /api/contact, /api/filters | anyone |
