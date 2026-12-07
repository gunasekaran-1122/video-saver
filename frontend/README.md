# VideoSaver — Frontend

React + Vite web app for VideoSaver. It talks only to the backend's `/api/...` endpoints. Backend setup is in [`../backend`](../backend).

## Features

- Landing, login, register, email OTP verification, forgot/reset password
- Download studio: paste a URL, preview, choose quality, download video or MP3
- Live progress bar with speed and a cancel button
- Download history with search, filter, delete, export to CSV / Excel / PDF
- Personal analytics, profile with avatar, password strength meter
- Admin pages: users, all downloads, analytics, audit logs
- Light/dark theme
- JWT auto-refresh and route guards (logged-in and admin-only pages)

## Tech stack

React 18, React Router 6, Axios, Vite 5

## Prerequisites

- Node.js 18+
- Backend running on `http://localhost:8000`

## Setup

```bash
cd frontend
npm install
cp .env.example .env     # Windows: copy .env.example .env
npm run dev              # http://localhost:5173
```

In development, Vite proxies `/api` to `http://127.0.0.1:8000`, so no CORS setup is needed.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serve the production build locally |

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | Backend API base URL |

- Local: keep `/api`.
- Production on a different domain: set the full URL, e.g. `https://api.yourdomain.com/api`.
- Production on the same domain: keep `/api` and proxy it with nginx.

Vite reads this at **build time**, so rebuild after changing it.

## Project structure

```
src/
├── App.jsx, main.jsx, index.css
├── api/          client.js (JWT + auto refresh), errors.js
├── context/      AuthContext, ThemeContext
├── components/   Layout, RouteGuards, DownloadStudio, VideoPreviewCard, ...
├── utils/        password.js
└── pages/        Landing, Login, Register, VerifyOtp, ForgotPassword,
                  Dashboard, Downloads, Analytics, Profile,
                  admin/ Users, UserDetail, Downloads, Analytics, AuditLogs
```

## Routes

| Path | Access |
|---|---|
| `/`, `/login`, `/register`, `/verify-otp`, `/forgot-password` | Public |
| `/dashboard`, `/downloads`, `/analytics`, `/profile` | Logged in |
| `/admin/users`, `/admin/users/:id`, `/admin/downloads`, `/admin/analytics`, `/admin/audit-logs` | Admin only |

## Deployment

1. Set `VITE_API_BASE_URL` for production and run `npm run build`.
2. Host `dist/` on Vercel, Netlify, Cloudflare Pages or nginx. On Vercel/Netlify set **Root Directory** to `frontend`, build command `npm run build`, output `dist`.
3. Add a single-page-app fallback to `index.html`:
   - nginx: `try_files $uri /index.html;`
   - Netlify: `public/_redirects` with `/* /index.html 200`
   - Vercel: `vercel.json` rewrite of `/(.*)` to `/index.html`
4. Add the deployed URL to the backend's `CORS_ALLOWED_ORIGINS`.

## Security notes

- Tokens are stored in `localStorage` for simplicity. For stronger XSS protection, use httpOnly cookies issued by the backend.
- `RequireAdmin` only hides admin pages; the backend re-checks every admin request.

## Troubleshooting

- **Network error on every request:** start the backend on port 8000.
- **CORS error in production:** add the frontend origin to the backend `CORS_ALLOWED_ORIGINS`.
- **Wrong API URL after deploy:** set `VITE_API_BASE_URL` and rebuild.
- **404 on page refresh:** add the SPA fallback to `index.html`.
- **Port 5173 in use:** stop the other process or change `server.port` in `vite.config.js`.