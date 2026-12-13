# Junior Scientist 2K26 – Deployment & Setup Guide

**Organizer:** Prof. Ram Meghe Institute of Technology and Research, Badnera-Amravati  
**System:** Offline Registration & Student Pass Management System (SPA + PWA + Supabase)

---

## 1. Prerequisites

- Node.js 20+ and npm
- A [Supabase](https://supabase.com) project
- Supabase CLI (optional, for deploying Edge Functions)

---

## 2. Database & Security Setup (Supabase)

1. Open your Supabase Dashboard → **SQL Editor**.
2. Copy the entire contents of `supabase/migrations/001_initial_schema.sql` and run it.
   This creates:
   - Normalized tables: `profiles`, `event_settings`, `schools`, `teams`, `students`, `passes`, `audit_logs`
   - Sequential ID generators (`SCH-26-0001`, `TM-26-0001`, `JS26-000001`)
   - Row Level Security (RLS) policies isolating coordinator records while giving admins full access
   - Idempotent server-side RPCs (`register_school_idempotent`, `register_team_with_students`, `verify_pass_public`, `mark_pass_verified`)
   - Storage buckets (`event-assets` public, `student-passes` private)

### Create the First Admin Account
1. In Supabase Dashboard → **Authentication → Users → Add User**, create your admin user (e.g. `admin@prmitr.ac.in`).
2. In **SQL Editor**, promote that user to `admin`:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', full_name = 'Event Administrator'
   WHERE email = 'admin@prmitr.ac.in';
   ```

---

## 3. Deploy the Coordinator Creation Edge Function

The `create-coordinator` Edge Function allows Admins to create coordinator accounts from the UI without exposing `SUPABASE_SERVICE_ROLE_KEY` in the frontend.

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase functions deploy create-coordinator
```

---

## 4. Frontend Environment Configuration

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in your Supabase Project URL and **anon public key** (never put the `service_role` key in `.env`):
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

---

## 5. Build, Test & Deploy

```bash
# Install dependencies
npm install

# Run unit tests
npx vitest run

# Type-check and build production PWA bundle
npm run build
```

Deploy the generated `dist/` folder to **Vercel**, **Netlify**, or **Cloudflare Pages** with the same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables configured.
