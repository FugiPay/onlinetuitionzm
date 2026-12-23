# Putting onlinetuitionzm online

The platform has three parts, and each one goes to its own home:

| Part | Where it goes | Cost |
| --- | --- | --- |
| Website (`client/`) | **Firebase Hosting**, with `firebase deploy` | Free (Spark plan: 10 GB storage, 10 GB of traffic a month) |
| API server (`server/`) | **Railway**, always on | Hobby plan, about US$5 a month (includes $5 of usage, which a small API like this stays within) |
| Database | **MongoDB Atlas** | Free (M0, 512 MB, no backups) or Flex from US$8 a month with daily backups |

The API runs SMS reminders and subscription renewals every minute, so it must never sleep. Railway keeps it running all the time, and it can be deployed straight from your Mac with no GitHub account.

Allow about an hour the first time. You need Node.js 22 or newer for the Firebase tools: check with `node -v`.

---

## 1. Database: MongoDB Atlas

1. Sign up at <https://www.mongodb.com/cloud/atlas/register> and create a cluster. Free (M0) is fine to start; Flex adds daily backups. Pick a region close to Railway's (for example Europe).
2. **Database Access** → add a database user with a strong password. Save the password.
3. **Network Access** → add `0.0.0.0/0` (Railway's address can change, so it must be allowed from anywhere; the user and password still protect it).
4. **Connect** → Drivers → copy the connection string. Put the password in, and add the database name after `.net/`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/onlinetuitionzm?retryWrites=true&w=majority`

Keep this string: it is your `MONGO_URI`.

## 2. API server: Railway

1. Sign up at <https://railway.com> and choose the **Hobby** plan.
2. In Terminal, from the project folder:
   ```bash
   cd server
   npx @railway/cli login
   npx @railway/cli init        # name it onlinetuitionzm-api
   npx @railway/cli up          # uploads the server folder and starts the first deploy
   ```
   The first deploy will fail until the settings below are added. That's expected.
3. In the Railway dashboard, open the service → **Variables** → **Raw Editor**, paste this, and replace each `CHANGE_ME`:
   ```
   NODE_ENV=production
   MONGO_URI=CHANGE_ME
   JWT_SECRET=CHANGE_ME
   PAYMENTS_MOCK=false
   FLW_SECRET_KEY=CHANGE_ME
   FLW_WEBHOOK_HASH=CHANGE_ME
   CLIENT_URL=https://CHANGE_ME.web.app
   CORS_ORIGINS=https://CHANGE_ME.firebaseapp.com
   TEACHER_ONBOARDING_FEE=100
   PLATFORM_COMMISSION_PERCENT=10
   SMS_PROVIDER=log
   COMPANY_NAME=FugiPay Technology Limited
   CONTACT_EMAIL=hello@fugipay.com
   CONTACT_PHONE=+260 572 253 599
   CONTACT_ADDRESS=Lusaka, Zambia
   ```
   - `MONGO_URI`: the Atlas string from step 1.
   - `JWT_SECRET`: a long random string. Run `openssl rand -hex 32` in Terminal and paste the result.
   - `FLW_SECRET_KEY`: your **live** secret key from the Flutterwave dashboard (see step 4).
   - `FLW_WEBHOOK_HASH`: any long random string (`openssl rand -hex 24`). You type the same one into Flutterwave in step 4.
   - `CLIENT_URL` and `CORS_ORIGINS`: your Firebase project ID from step 3. You can fill these in after step 3.
   - SMS: `log` only writes reminders to the logs. When your Africa's Talking account is ready, set `SMS_PROVIDER=africastalking` and add `AT_USERNAME`, `AT_API_KEY` and `AT_SENDER_ID`.
   - Live video: add `DAILY_API_KEY` when you have one.
   - Leave `PORT` out: Railway sets it. Never set `PAYMENTS_MOCK=true` here.
4. **Settings → Networking → Generate Domain**. You get an address like `https://onlinetuitionzm-api-production.up.railway.app`. Open `<that address>/api/health` in a browser: it should say `"ok":true`.

The server checks its settings when it starts in production, and refuses to run with a Flutterwave test key, a short `JWT_SECRET`, a missing webhook hash, a non-https `CLIENT_URL` or a local database. The Railway **Deploy Logs** list exactly what to fix.

## 3. Website: Firebase Hosting

1. In the Firebase console (<https://console.firebase.google.com>), click **Create a project**, name it (for example `onlinetuitionzm`), and finish. Google Analytics is optional. The project ID you choose becomes the free address `https://PROJECT-ID.web.app`.
2. Tell the website where the API is. Copy `client/.env.production.example` to `client/.env.production` and set:
   ```
   VITE_API_URL=https://onlinetuitionzm-api-production.up.railway.app
   ```
   (your Railway address from step 2, without `/api`).
3. In Terminal, from the project folder:
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add     # pick your project, and type "default" as the alias
   npm run deploy:web               # builds the site and runs firebase deploy
   ```
   Don't run `firebase init`: `firebase.json` is already set up.
4. Back in Railway, make sure `CLIENT_URL` is your `https://PROJECT-ID.web.app` address (and `CORS_ORIGINS` the `firebaseapp.com` one), and let it redeploy.

Optional: add your own domain (for example `onlinetuitionzm.com`) in Firebase → Hosting → **Add custom domain**. Then change `CLIENT_URL` in Railway to that address, and put the `web.app` one in `CORS_ORIGINS`.

## 4. Flutterwave (live payments)

1. Switch the Flutterwave dashboard to **Live** mode (your business must be approved for live payments), and copy the live **secret key** into `FLW_SECRET_KEY` on Railway.
2. **Settings → Webhooks**: URL `https://YOUR-RAILWAY-ADDRESS/api/payments/webhook`, and secret hash = the same value as `FLW_WEBHOOK_HASH`. Tick the option to receive charge/payment events.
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

- Website changes: `npm run deploy:web`
- API changes: `npm run deploy:api` (runs `railway up` in the `server` folder)

Both take a minute or two, and the old version keeps running until the new one is ready.
