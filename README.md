# JEEVA-B — Joint Effort for Emergency Voluntary Assistance

**JEEVA-B** is a blood donor registry and targeted emergency requirement alert web application built for **NSS (National Service Scheme)** college units across Kerala, India.

Instead of posting blood requirements in crowded WhatsApp groups where messages get missed, JEEVA-B:
1. Maintains a campus-wise registry of willing, pre-screened donors across **143 Kerala Engineering Colleges**.
2. Lets approved NSS coordinators post verified blood requirements.
3. Sends targeted **Firebase Cloud Messaging (FCM)** web push alerts only to compatible, eligible donors (on Android Chrome and iPhone Home Screen PWAs).
4. Shows coordinators a live list of who was notified, who viewed the request, who tapped **"I can donate"** or **"Can't donate"**, and who **needs follow-up** after 10 minutes.
5. Provides a **Root Control Panel** to approve college coordinator sign-ups and oversee users, requirements, and notifications across all campuses.

---

## Tech Stack

- **Frontend & API:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Database & Admin Auth:** Supabase (PostgreSQL, Row Level Security, `pg_cron`, Supabase Auth for coordinators & Root)
- **Web Push Notifications:** Firebase Cloud Messaging (FCM HTTP v1 via lightweight Node `crypto` + `fetch`, installable PWA manifest + dynamic service worker)
- **Bot & Brute-Force Protection:** Database-backed rate limiting + Cloudflare Turnstile
- **Hosting:** Vercel + Supabase

---

## Project Structure

```text
├── public/
│   ├── logo.png                      # JEEVA-B header logo
│   ├── manifest.json                 # PWA web manifest (standalone mode)
│   └── icons/                        # 192x192 & 512x512 PNG PWA icons
├── supabase/
│   ├── migrations/
│   │   ├── 0001_initial_schema.sql   # Core enums, tables, constraints, indexes
│   │   ├── 0002_functions_triggers.sql # Blood compatibility, eligibility, triggers, service_role RPCs
│   │   ├── 0003_rls_policies.sql     # Strict RLS on all tables
│   │   ├── 0004_cron_jobs.sql        # pg_cron auto-expiry job (every 5 min)
│   │   ├── 0005_kerala_colleges.sql  # All 143 active Kerala engineering colleges
│   │   ├── 0006_root_and_coordinator_approval.sql # Root role & coordinator approval workflow
│   │   └── 0007_donor_password.sql   # Salted scrypt password hash for Donor Login
│   ├── seed.sql                      # Default organization seed
│   └── tests/
│       └── rls_test.sql              # Transactional RLS & RPC security test suite
└── src/
    ├── config/college.ts             # Configurable class/division/year/semester options & eligibility days
    ├── lib/
    │   ├── auth/require-admin.ts     # Server-side Admin & Root session checks
    │   ├── donor-registration/       # Isolated validation, phone normalisation, rate limit, Turnstile, scrypt password
    │   ├── notifications/fallback-channel.ts # Extension point for future Telegram / SMS escalation
    │   ├── push/                     # FCM client token helper, FCM HTTP v1 sender, batch dispatcher
    │   ├── requests/validation.ts    # Blood request validation & plain-text urgency/status formatters
    │   └── supabase/                 # Browser, Server (cookie RLS), and server-only service_role clients
    ├── components/                   # Plain, accessible form, table, combobox, eligibility, and push banner components
    └── app/                          # App Router pages & server API routes
```

---

## Step-by-Step Setup Guide

### 1. Supabase Project Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. In **Database -> Extensions**, enable **`pg_cron`** (and `pgcrypto` if not already enabled).
3. Open the **SQL Editor** and run the migration files **in exact order**:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_functions_triggers.sql`
   3. `supabase/migrations/0003_rls_policies.sql`
   4. `supabase/migrations/0004_cron_jobs.sql`
   5. `supabase/seed.sql`
   6. `supabase/migrations/0005_kerala_colleges.sql`
   7. `supabase/migrations/0006_root_and_coordinator_approval.sql`
   8. `supabase/migrations/0007_donor_password.sql`
4. **Create your initial Root Administrator account:**
   - Go to **Authentication -> Users -> Add user -> Create new user** (enter your email + strong password and check **Auto Confirm User**).
   - Copy the generated **User UID** and run this in the **SQL Editor**:
     ```sql
     INSERT INTO public.profiles (
       id, organization_id, full_name, role, phone, email, approval_status
     )
     VALUES (
       '<YOUR-AUTH-USER-UUID>',
       '00000000-0000-0000-0000-000000000001',
       'Root Administrator',
       'root',
       '9876543210',
       'your-email@example.com',
       'approved'
     );
     ```
5. **Configure Auth URLs:**
   - In **Authentication -> URL Configuration**, set **Site URL** to your production domain (e.g. `https://jeevab.vercel.app`) and add `https://jeevab.vercel.app/**` + `http://localhost:3000/**` under **Redirect URLs**.

---

### 2. Firebase Cloud Messaging (Web Push) Setup

1. Go to [Firebase Console](https://console.firebase.google.com/) -> **Create a project**.
2. Click **Add app -> Web (`</>`)**, register the app, and copy the 6 config values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. Go to **Project Settings -> Cloud Messaging -> Web configuration -> Web Push certificates** -> click **Generate key pair** and copy the key (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`).
4. Go to **Project Settings -> Service accounts -> Generate new private key** to download the JSON key file.
   - **Important:** Convert the JSON file into a **single line** (remove line breaks, or base64-encode it) when setting `FIREBASE_SERVICE_ACCOUNT_JSON`.

---

### 3. Cloudflare Turnstile Setup

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Turnstile -> Add widget**.
2. Under **Hostnames**, add your bare domain (e.g. `jeevab.vercel.app` — without `https://` or `/`) and `localhost`.
3. Select **Managed** mode -> **Create** -> copy the **Site Key** and **Secret Key**.
4. *(Recommended after deploying)* In **Supabase Dashboard -> Authentication -> Attack Protection**, enable **Captcha protection**, choose **Cloudflare Turnstile**, and paste `TURNSTILE_SECRET_KEY`.

---

### 4. Environment Variables

Copy `.env.example` to `.env.local` for local development, and add the same variables in **Vercel -> Project Settings -> Environment Variables**:

```powershell
Copy-Item .env.example .env.local
```

| Variable | Scope | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase `anon` public key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server Secret** | Supabase `service_role` key (never exposed to browser) |
| `NEXT_PUBLIC_DEFAULT_ORGANIZATION_ID` | Public | Default UUID (`00000000-0000-0000-0000-000000000001`) |
| `NEXT_PUBLIC_COLLEGE_NAME` | Public | Default unit label |
| `NEXT_PUBLIC_CAMPUS_NAMES` | Public | Fallback comma-separated campus names |
| `NEXT_PUBLIC_ELIGIBILITY_DAYS` | Public | Default whole-blood donation wait days for men (`90`; women use `120` in pre-check) |
| `RATE_LIMIT_MAX_REQUESTS` | Server | Max registrations per IP per window (`30` for shared campus Wi-Fi) |
| `RATE_LIMIT_WINDOW_MINUTES` | Server | Rate limit window in minutes (`15`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public | Cloudflare Turnstile Site Key |
| `TURNSTILE_SECRET_KEY` | **Server Secret** | Cloudflare Turnstile Secret Key (required in production) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Public | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Public | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Public | Firebase Project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Public | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Public | Firebase Messaging Sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Public | Firebase App ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Public | Firebase Web Push VAPID public key |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | **Server Secret** | Single-line (or base64) Firebase Service Account JSON |

---

### 5. Local Development & Deployment to Vercel

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # Verify TypeScript types
npm run build      # Verify production build
```

**Deploy to Vercel:**
1. Push the repository to GitHub and import it into [Vercel](https://vercel.com).
2. Ensure **Framework Preset** is set to **Next.js** (leave Build Command and Output Directory at default).
3. Add all environment variables from the table above for **Production** (and **Preview** if desired).
4. Deploy (or redeploy after editing any environment variables).

---

## Verifying Row Level Security (RLS)

Run `supabase/tests/rls_test.sql` in the **Supabase SQL Editor** (or via `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql`).

The test runs inside a `BEGIN ... ROLLBACK` transaction (leaving zero test data) and verifies:
1. `anon` cannot read `donors`, phone numbers, password hashes, `profiles`, or logs.
2. `anon` cannot execute any `service_role`-only RPCs.
3. `anon` can read `active` blood requests only (zero donor data) and cannot see `closed`/`expired` requests.
4. Unapproved (`pending`) coordinators see **0** donor rows.
5. Approved college coordinators see **only** donors in their own college (`organization_id`).
6. `root` can oversee donors, coordinators, requests, and notifications across all colleges.
7. Blood group compatibility matching (`get_eligible_donors`) works accurately.

---

## Real-Device Testing Checklist

- **Android (Chrome):**
  1. Open `https://jeevab.vercel.app/register` directly in **Chrome** (not inside WhatsApp's in-app browser).
  2. Complete **Step 1: Basic Eligibility Check** and **Step 2: Donor details** (selecting your college from the **Campus name** combobox).
  3. On the **Donor Dashboard**, tap **Enable push alerts** and allow notifications.
  4. Sign out and test signing back in at `/donor/login` with mobile number + password.
- **iPhone (iOS 16.4+ Safari):**
  1. Open `https://jeevab.vercel.app/register` in **Safari** -> verify the **Install on Home Screen** guide appears before the form.
  2. Tap **Share -> Add to Home Screen -> Add**, then open **JEEVA-B** from the Home Screen.
  3. Complete registration inside the Home Screen app -> tap **Enable push alerts** -> tap **Allow**.
- **Coordinator & Root Flow:**
  1. Submit a new coordinator request at `/admin/signup` -> confirm login is blocked with **Pending Root Approval**.
  2. Sign in as Root -> open `/root` -> approve the coordinator -> verify `/root/users` tabs and `/root/requests`.
  3. Sign in as the approved coordinator -> create a blood requirement at `/admin/requests/new` -> confirm matching eligible donors receive the push alert, tapping it opens `/requests/[id]`, opening records **Seen**, tapping **"I can donate"** / **"Can't donate"** updates `/admin/requests/[id]` live, and non-responders after 10 minutes show **Needs follow-up (10+ min)**.

---

## Customizing College Options

To customize dropdown values (`CLASS_OPTIONS`, `DIVISION_OPTIONS`, `YEAR_OPTIONS`, `SEMESTER_OPTIONS`) or default `eligibilityDays`:
1. Edit `src/config/college.ts`.
2. Update the matching `CHECK` constraints on `public.donors` in `supabase/migrations/0001_initial_schema.sql`.
