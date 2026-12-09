# PDF Editor Backend

FastAPI + PyMuPDF + Tesseract OCR (`eng` + `ind`) backend for **PDF Editor**, packaged with Docker for **Render (Free Web Service)**.

## Render Web Service Settings

- **Root Directory:** `backend`
- **Language / Runtime:** `Docker`
- **Instance Type:** `Free`
- **Health Check Path:** `/health`

## Environment Variables (Render Dashboard)

- `SUPABASE_URL`: Your Supabase project URL (`https://<project-ref>.supabase.co`)
- `SUPABASE_SECRET_KEY`: Your Supabase secret / `service_role` key
- `ANALYTICS_PASSWORD`: Admin password for the `/admin` dashboard
- `ALLOWED_ORIGINS` *(optional)*: Comma-separated frontend URLs (e.g. `https://your-app.vercel.app`)
