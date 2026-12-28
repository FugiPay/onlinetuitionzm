# onlinetuitionzm: the live setup

| Part | Where it runs | Address |
| --- | --- | --- |
| Website (`client/`) | **Firebase Hosting** (free Spark plan) | https://onlinetuitionzm.web.app |
| API server (`server/`) | **Render** web service, deployed from GitHub `FugiPay/onlinetuitionzm` (root directory `server`) | https://onlinetuitionzm-api.onrender.com |
| Database | **MongoDB Atlas** | (connection string in Render's `MONGO_URI`) |
| Emails (password reset, sign-up checks) | **Resend** | free up to 3,000 emails a month (100 a day) |

The API sends SMS reminders and processes renewals every minute, so it must never sleep. On Render that means a paid instance (Starter or above): the free instance spins down when idle.

## 1. Database: MongoDB Atlas

1. Sign up at <https://www.mongodb.com/cloud/atlas/register> and create a cluster. Free (M0) is fine to start; Flex adds daily backups. Pick a region close to your Render region.
2. **Database Access** → add a database user with a strong password. Save the password.
3. **Network Access** → add `0.0.0.0/0` (Render's addresses can change, so it must be allowed from anywhere; the user and password still protect it).
4. **Connect** → Drivers → copy the connection string. Put the password in, and add the database name after `.net/`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/onlinetuitionzm?retryWrites=true&w=majority`

Keep this string: it is your `MONGO_URI`.

## 2. API server: Render

The service builds from the `server` folder of the GitHub repo, with build command `npm install` and start command `npm start`. Every push to the main branch redeploys it.

**Environment** (Render → the service → Environment). Needed:

```
NODE_ENV=production
MONGO_URI=CHANGE_ME
JWT_SECRET=CHANGE_ME
PAYMENTS_MOCK=false
FLW_SECRET_KEY=CHANGE_ME
FLW_WEBHOOK_HASH=CHANGE_ME
CLIENT_URL=https://onlinetuitionzm.web.app
CORS_ORIGINS=https://onlinetuitionzm.firebaseapp.com
TEACHER_ONBOARDING_FEE=100
PLATFORM_COMMISSION_PERCENT=10
SMS_PROVIDER=log
COMPANY_NAME=FugiPay Technology Limited
CONTACT_EMAIL=hello@fugipay.com
CONTACT_PHONE=+260 572 253 599
CONTACT_ADDRESS=Lusaka, Zambia
```

- `JWT_SECRET`: a long random string (`openssl rand -hex 32`). Changing it signs everyone out.
- `FLW_WEBHOOK_HASH`: any long random string; the same value goes into Flutterwave (step 4).
- Leave `PORT` out: Render sets it. Never set `PAYMENTS_MOCK=true` here.

**Email (Resend)**, for password reset links and sign-up checks:

1. Sign up at <https://resend.com> (free plan).
2. **Domains → Add domain** → `fugipay.com`, then add the DNS records Resend shows wherever fugipay.com's DNS is managed. Wait until Resend shows the domain as verified.
3. **API Keys → Create API key** (sending access).
4. Add to Render:
   ```
   EMAIL_PROVIDER=resend
   RESEND_API_KEY=re_...
   EMAIL_FROM=onlinetuitionzm <no-reply@fugipay.com>
   ```
Until then, emails are only written to Render's logs (`EMAIL_PROVIDER=log`), and an admin can give anyone a reset link from **Admin → Users → Reset link**.

**SMS (Africa's Talking)**, for class reminders and reset codes by phone: set `SMS_PROVIDER=africastalking`, `AT_USERNAME`, `AT_API_KEY` and `AT_SENDER_ID`.

**Live video:** add `DAILY_API_KEY` when you have one.

**Google sign-in** (the "Sign up with Google" and "Sign in with Google" buttons):

1. Open <https://console.cloud.google.com> and pick the **onlinetuitionzm** project (the one Firebase made).
2. **Google Auth Platform → Branding:** app name `onlinetuitionzm`, support email `hello@fugipay.com`, home page `https://onlinetuitionzm.web.app`, and the privacy and terms links (`/privacy`, `/terms`).
3. **Audience:** choose **External**, then **Publish app** so anyone can sign in (only name and email are asked for, so Google doesn't need to review it).
4. **Clients → Create client → Web application.** Under **Authorized JavaScript origins** add `https://onlinetuitionzm.web.app` and `https://onlinetuitionzm.firebaseapp.com`. No redirect URIs are needed.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it isn't secret) and add it to Render as `GOOGLE_CLIENT_ID`.

The buttons appear on the sign-in and sign-up pages as soon as Render restarts. Without it they stay hidden and everything else works as before. People who join with Google have no password; they can set one any time with **Forgot your password?**

Check it: <https://onlinetuitionzm-api.onrender.com/api/health> should say `"ok":true`. The server refuses to start with unsafe production settings (a Flutterwave test key, a short `JWT_SECRET`, no webhook hash, a non-https `CLIENT_URL`, a local database, or `EMAIL_PROVIDER=resend` without a key), and Render's **Logs** say exactly what to fix.

## 3. Website: Firebase Hosting

`client/.env.production` must contain:
```
VITE_API_URL=https://onlinetuitionzm-api.onrender.com
```
Then, from the project folder:
```bash
npm run build && firebase deploy --only hosting --project onlinetuitionzm
```
Don't run `firebase init`: `firebase.json` is already set up.

## 4. Flutterwave (live payments)

1. Switch the Flutterwave dashboard to **Live** mode (your business must be approved for live payments), and copy the live **secret key** into `FLW_SECRET_KEY` on Render.
2. **Settings → Webhooks**: URL `https://onlinetuitionzm-api.onrender.com/api/payments/webhook`, and secret hash = the same value as `FLW_WEBHOOK_HASH`. Tick the option to receive charge/payment events.
3. Do one real small payment (for example a ZMW 1 test tutorial) and check that it shows up under Admin → Payments.

## 5. First admin, and no demo data

- Do **not** run `npm run seed` against the live database. The demo accounts use the password `password` (the seed now refuses to run when `NODE_ENV=production`).
- Create your real admin account from your Mac, pointing at Atlas just for this one command:
  ```bash
  cd server
  MONGO_URI="mongodb+srv://..." npm run create-admin -- you@example.com "a-strong-password" "Your Name"
  ```
- If you ever pointed the seed at Atlas by mistake, remove the users ending in `@demo.onlinetuitionzm` and their tutorials from Admin → Users.

## Updating later

- **API:** apply the update on your Mac, then `git add -A && git commit -m "Update" && git push`. Render redeploys by itself.
- **Website:** `npm run build && firebase deploy --only hosting --project onlinetuitionzm`.

Do both for an update that touches `server/` and `client/`. Deploying the API first is safest.

## Teacher documents (1.24)

Teachers upload their NRC and a qualification or proof of experience. Files are encrypted and kept in MongoDB (no extra service), photos are shrunk on the phone first (usually 200 to 600 KB each), and each file is deleted automatically 90 days after the decision. On Atlas's free M0 (512 MB) that is room for several hundred teachers' documents at once.

On Render, add once and never change it:
```
DOCS_ENCRYPTION_KEY=<a long random string, e.g. from `openssl rand -hex 32`>
```
If you skip it, a key derived from JWT_SECRET is used, so changing JWT_SECRET would make stored documents unreadable. Adding DOCS_ENCRYPTION_KEY later is fine: older documents still open as long as JWT_SECRET hasn't changed.

## Operator access (1.25)

A narrow key for the assistant that runs daily follow-ups. With it, the assistant can:
- `GET /api/operator/summary?since=YYYY-MM-DD`: teachers and parents by stage (id and first name only), student counts, admin queue counts, sign-ups per day and by invite source.
- `POST /api/operator/reminders` and `/api/operator/reminders/batch`: send the fixed-wording teacher reminders (with `dryRun: true` to preview). Limits: 3 days between reminders to one person, 2 per stage, 20 a day. Teachers can stop them from Settings or the link in the email.

It can't approve, reject, refund, suspend, delete, edit or write free text, and it is not an admin login.

To turn it on:
1. Make a key in Terminal: `openssl rand -hex 32`
2. Render → Environment: `OPERATOR_KEY=<that key>`. Save (the API restarts).
3. Give the same key to the assistant through the project's secrets, not in chat.
4. Admin → Overview → Operator access → Turn on. Turn it off there any time.
Without OPERATOR_KEY the routes don't exist (404).

## Teacher check call (1.29)

Teachers call the site number (CONTACT_PHONE, default +260 572 253 599) when they're ready. Two optional settings on Render, shown only when set:
- `CONTACT_CALL_HOURS`, for example `Mon to Fri, 9:00 to 17:00`
- `CONTACT_WHATSAPP=true` if that number takes WhatsApp, or a different WhatsApp number
