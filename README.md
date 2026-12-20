# Baltej Infra website

Public site for M/s Baltej Infra LLP, with a standalone careers API for job listings, applications, and a hiring inbox.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the careers backend, storage, guardrails, and deploy checklist.

## Local

```bash
npm install
cp .env.example .env.local   # set CAREERS_ADMIN_TOKEN
npm run dev
```

The site runs at http://127.0.0.1:8765. Careers: `/careers.html`. Hiring inbox: `/careers-admin.html`. Jobs editor: `/careers-admin-jobs.html`.

## Careers environment

| Variable | Required? | Where |
| --- | --- | --- |
| `CAREERS_ADMIN_TOKEN` | Required locally and on Vercel | Hiring inbox, jobs editor, `/api/admin`, `/api/admin-jobs` |
| `BLOB_READ_WRITE_TOKEN` | Required on Vercel unless `BLOB_STORE_ID` is set | Private Blob persistence |
| `BLOB_STORE_ID` | Required on Vercel unless `BLOB_READ_WRITE_TOKEN` is set | Blob store id (OIDC) |
| `CAREERS_DATA_DIR` | Optional locally | Disk storage path for applications, resumes, and `jobs.json`; default `data/careers` |
| `PORT` | Optional locally | `server.js` port; default `8765` |
| `CAREERS_APPLY_RATE_LIMIT` | Optional | Application posts per IP; default `8` |
| `CAREERS_APPLY_RATE_WINDOW_MS` | Optional | Application window ms; default `900000` |
| `CAREERS_ADMIN_RATE_LIMIT` | Optional | Failed admin auth attempts per IP; default `8` |
| `CAREERS_ADMIN_RATE_WINDOW_MS` | Optional | Admin auth window ms; default `900000` |

On Vercel, rate limits are in-memory and apply per function instance. Applications and job edits persist only when a private Blob store is connected. `jobs.json` is the seed catalog; hiring staff publish openings from `/careers-admin-jobs.html`.
