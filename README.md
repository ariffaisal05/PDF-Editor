# PDF Editor

A modern iLovePDF-style web workspace for **PDF Date Filling** (Indonesian & English, text & 300-DPI scanned OCR, signature-safe interactive cleanup), **Merge PDF** (visual drag-and-drop reordering), **Split PDF** (visual page thumbnails + custom ranges), and private **Admin Usage Analytics**.

## Architecture (100% Free / $0 Stack)

- **Frontend (`frontend/`)**: Vite + React + Tailwind CSS — deploys to **Vercel** (Hobby tier, free).
- **Backend (`backend/`)**: FastAPI + Docker + PyMuPDF + Tesseract OCR (`eng` + `ind`) — deploys to **Render** (Free Web Service, Docker, no credit card). Reuses the core PDF/OCR engine from `PDF-Date-FIller` verbatim.
- **Database (`supabase/`)**: **Supabase** Postgres (free tier) with `analytics_events` for usage traffic and a separate `keepalive_pings` table so keep-alive pings never pollute analytics charts.
- **Automation (`.github/workflows/`)**: **GitHub Actions** runs every 3 days to insert a labeled row into `keepalive_pings`, preventing Supabase's 7-day inactivity pause.

```text
PDF-Editor/
├── frontend/                   # React + Tailwind UI (Root Directory -> Vercel)
├── backend/                    # FastAPI + Tesseract Docker API (Root Directory -> Render)
├── supabase/schema.sql         # analytics_events + keepalive_pings tables & RLS
└── .github/workflows/
    └── supabase-keepalive.yml  # Runs every 3 days to keep Supabase active
```

---

## Step-by-Step Deployment Guide ($0/month, No Credit Card)

### 1. Supabase (Database & Analytics)
1. Open your Supabase dashboard. If your free-tier project is paused, click **Restore project** first and wait for it to finish waking up.
2. Open **SQL Editor**, paste the contents of `supabase/schema.sql`, and click **Run** (safe to run even if `analytics_events` already exists).
3. Copy your **Project URL** (`https://<project-ref>.supabase.co`) and **Secret / `service_role` key** from **Project Settings -> API**.

### 2. Push `PDF-Editor` to GitHub
1. Create a new empty repository on GitHub (e.g. `PDF-Editor`).
2. Push this folder to the `main` branch.

### 3. Render (Python + Tesseract Docker Backend)
1. Sign in at [render.com](https://render.com) with GitHub -> **New + -> Web Service**.
2. Connect your `PDF-Editor` repository and configure:
   - **Root Directory:** `backend`
   - **Language / Runtime:** `Docker`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/health`
3. Under **Environment Variables**, add:
   - `SUPABASE_URL` = your Supabase URL
   - `SUPABASE_SECRET_KEY` = your Supabase secret / `service_role` key
   - `ANALYTICS_PASSWORD` = your chosen password for the `/admin` dashboard
   - `ALLOWED_ORIGINS` *(optional)* = your Vercel URL once deployed (e.g. `https://your-app.vercel.app`)
4. Click **Deploy Web Service**. Once live, verify `https://<your-service>.onrender.com/health` returns `{"status": "ok", ...}`.

*(Note: Render Free sleeps after 15 minutes of inactivity and takes ~30–50s to wake on the first visit; the frontend automatically pings `/health` when opened to start waking it right away.)*

### 4. Vercel (Frontend UI)
1. Sign in at [vercel.com/new](https://vercel.com/new) and import your `PDF-Editor` GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `VITE_API_URL` = `https://<your-service>.onrender.com` (no trailing slash)
4. Click **Deploy**.

### 5. GitHub Actions Keep-Alive (Prevents Supabase Pausing)
1. In your GitHub repo, go to **Settings -> Secrets and variables -> Actions -> New repository secret** and add:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
2. Go to **Actions -> Supabase Keep-Alive -> Run workflow** to test it once right away.
3. After that, it runs automatically every 3 days and writes a labeled row to `public.keepalive_pings`, visible at the bottom of your Admin dashboard and excluded from all traffic graphs.

---

## Local Development

### Backend
Requires Python 3.10+ and Tesseract (`tesseract-ocr`, `eng`, `ind`):

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 7860
```

### Frontend
Requires Node.js 18+:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
