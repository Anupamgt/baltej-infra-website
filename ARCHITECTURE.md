# Careers architecture

The public website stays a static HTML/CSS/JS site. Hiring is a **standalone careers backend** on the same Vercel project. It does not talk to SiteWatch.

## What the visitor uses

| Page | Role |
| --- | --- |
| `jobs.html` / `/jobs` | Redirects to `careers.html` |
| `careers.html` | Lists published roles from `GET /api/jobs` |
| `apply.html` | Submits name, contact details, consent, and a resume to `POST /api/applications` |
| `careers-admin.html` | Hiring inbox. Requires `CAREERS_ADMIN_TOKEN` |

If `/api/jobs` is unavailable, the careers page falls back to `jobs.json` so openings still appear. Application submit does **not** fall back to `localStorage`. A failed save is shown as an error, with `info@baltejinfra.com` as the contact.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /api/jobs` | Public | Published roles from `jobs.json` |
| `GET /api/jobs?id=` | Public | One role by id or title |
| `POST /api/applications` | Public | Multipart application + resume |
| `GET /api/admin` | Bearer token | List applications |
| `GET /api/admin?resume=` | Bearer token | Download a resume |
| `PATCH /api/admin` | Bearer token | Update status: `new`, `reviewing`, `shortlisted`, `rejected` |

Resume rules: PDF or Word, **4 MB max**. Vercel Functions cap request bodies at 4.5 MB, so the form stays under that limit.

## Storage

- **Local / `npm run dev`**: applications and resumes go to `data/careers/` (gitignored).
- **Vercel**: create a **private** Blob store on the **same** project that hosts this site. Connected projects receive `BLOB_READ_WRITE_TOKEN` and/or `BLOB_STORE_ID`. Applications index is `careers/applications.json`. Resumes are private blobs under `careers/resumes/`.
- Without Blob on Vercel, submit returns 503 instead of writing to the ephemeral function disk.

## Environment

```
CAREERS_ADMIN_TOKEN=...          # required for the hiring inbox
BLOB_READ_WRITE_TOKEN=...        # required on Vercel for persistence
CAREERS_DATA_DIR=data/careers    # optional local override
```

Copy `.env.example` to `.env.local` for local runs. `server.js` loads `.env.local` and `.env`.

## Local run

```
npm install
cp .env.example .env.local   # set CAREERS_ADMIN_TOKEN
npm run dev                  # http://127.0.0.1:8765
npm test
```

Open `careers.html`, apply, then `careers-admin.html` with the same token.

## Production checklist

1. Deploy this repo to the Vercel project that already serves the public site.
2. Create a Blob store on that project and confirm `BLOB_READ_WRITE_TOKEN` is present.
3. Set `CAREERS_ADMIN_TOKEN` to a long random value.
4. Confirm `GET /api/jobs` returns the six published roles.
5. Submit a test application and open `careers-admin.html`.

Job copy lives in `jobs.json`. Edit that file and redeploy to change openings. There is no job-editing UI in this version.
