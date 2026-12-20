# Careers architecture

The public website stays a static HTML/CSS/JS site. Hiring is a **standalone careers backend** on the same Vercel project. It does not talk to SiteWatch.

## What the visitor uses

| Page | Role |
| --- | --- |
| `jobs.html` / `/jobs` | Redirects to `careers.html` |
| `careers.html` | Lists published roles from `GET /api/jobs` |
| `apply.html` | Submits name, contact details, consent, and a resume to `POST /api/applications` |
| `careers-admin.html` | Hiring inbox. Requires `CAREERS_ADMIN_TOKEN` |
| `careers-admin-jobs.html` | Jobs editor. Same token as the inbox. Create, edit, publish, unpublish, and feature roles |

If `/api/jobs` is unavailable, the careers page falls back to `jobs.json` so openings still appear. Application submit does **not** fall back to `localStorage`. A failed save is shown as an error, with `balltejinfra@gmail.com` as the contact.

Local `server.js` serves only public site files (HTML, CSS, JS, JSON, images, PDF, PPTX). Dotfiles, `.git`, `data/`, `node_modules`, `lib/`, `api/`, and `tests/` are not served. `jobs.json` stays readable. `/jobs` redirects to `/careers.html`; Vercel keeps the `/jobs` rewrite.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /api/jobs` | Public | Published roles from the jobs catalog |
| `GET /api/jobs?id=` | Public | One published role by id or title |
| `POST /api/applications` | Public | Multipart application + resume |
| `GET /api/admin` | Bearer token | List applications |
| `GET /api/admin?resume=` | Bearer token | Download a resume |
| `PATCH /api/admin` | Bearer token | Update status: `new`, `reviewing`, `shortlisted`, `rejected` |
| `GET /api/admin-jobs` | Bearer token | List every job, including unpublished drafts |
| `POST /api/admin-jobs` | Bearer token | Create a job |
| `PATCH /api/admin-jobs` | Bearer token | Edit a job, publish or unpublish it, or mark it featured |

Resume rules: PDF or Word (`.pdf`, `.doc`, `.docx`), matching MIME type when the browser sends one, **4 MB max**. Request bodies are rejected above 4.5 MB − 1 byte so they stay under Vercel's 4.5 MB function body cap.

### Guardrails

- Oversized bodies are rejected **before** multipart or JSON parsing (`413`).
- `POST /api/applications` accepts only `multipart/form-data`. Resume extension and content type are checked. Stored filenames are sanitized; resume reads reject path traversal in `resumeKey`.
- Public `POST /api/applications` is rate-limited per IP. Failed `/api/admin` auth is rate-limited per IP. Limits are in-memory: fine for one local process; **on Vercel they are best-effort and per function instance**, not a global quota.
- Forwarded client IPs (`X-Forwarded-For` and related headers) are trusted only when `VERCEL` is set. Locally, rate limits use the socket address.
- `/api/admin` and `/api/admin-jobs` require `CAREERS_ADMIN_TOKEN`. Comparison is timing-safe. The token is never logged. Resume download stays behind the same auth.
- Admin job writes are validated on the server. Title, team, location, type, experience, summary, and at least one requirement are required. Status is `published` or `draft`. Featuring a job clears the featured flag on every other role.
- API responses send `Cache-Control: no-store, private` and `X-Content-Type-Options: nosniff`. Resumes are not publicly cacheable.
- Clients receive generic error messages. Stack traces, `EACCES`, and internal paths stay in server logs. Save failures tell the applicant to email `balltejinfra@gmail.com`.
- On Vercel, applications and job edits are not written to the ephemeral disk if Blob is not configured (`503`).
- The apply form includes a visually hidden `company_website` honeypot. If that field is non-empty, the API rejects the submission.

## Storage

- **Local / `npm run dev`**: applications and resumes go to `data/careers/` (gitignored), or `CAREERS_DATA_DIR` if set. Job edits go to `data/careers/jobs.json` in that same directory. Blob is not required locally.
- **Vercel**: create a **private** Blob store on the **same** project that hosts this site. Connected projects receive `BLOB_READ_WRITE_TOKEN` and/or `BLOB_STORE_ID`. Applications index is `careers/applications.json`. Resumes are private blobs under `careers/resumes/`. The jobs catalog is the private blob `careers/jobs.json`.
- `jobs.json` in the repo is the seed catalog. The first public or admin read uses that seed until an admin save writes the durable catalog. After that, `/api/jobs` and the careers page read the saved catalog.
- Without Blob on Vercel, application submit and admin job saves return 503 instead of writing to the ephemeral function disk. Public `GET /api/jobs` can still serve the seed file.

## Environment

| Variable | Local | Vercel | Notes |
| --- | --- | --- | --- |
| `CAREERS_ADMIN_TOKEN` | **Required** for the hiring inbox and jobs editor | **Required** | Long random secret. Admin routes return 503 if unset. |
| `BLOB_READ_WRITE_TOKEN` | Optional | **Required** unless `BLOB_STORE_ID` is set | Private Blob read-write token. |
| `BLOB_STORE_ID` | Optional | **Required** unless `BLOB_READ_WRITE_TOKEN` is set | Used with Vercel OIDC (`VERCEL_OIDC_TOKEN`, injected by the platform). |
| `CAREERS_DATA_DIR` | Optional | Unused when Blob is configured | Defaults to `data/careers`. |
| `PORT` | Optional | Unused | Local `server.js` port. Defaults to `8765`. |
| `CAREERS_APPLY_RATE_LIMIT` | Optional | Optional | Max application posts per IP per window. Default `8`. |
| `CAREERS_APPLY_RATE_WINDOW_MS` | Optional | Optional | Application window in ms. Default `900000`. |
| `CAREERS_ADMIN_RATE_LIMIT` | Optional | Optional | Max failed admin auth attempts per IP per window. Default `8`. |
| `CAREERS_ADMIN_RATE_WINDOW_MS` | Optional | Optional | Admin auth window in ms. Default `900000`. |
| `VERCEL` | Do not set | Set by the platform | Enables forwarded-IP trust and the Blob storage requirement. |

`VERCEL` and `VERCEL_OIDC_TOKEN` are set by Vercel. Do not set `VERCEL` locally unless you are testing the Blob requirement.

Copy `.env.example` to `.env.local` for local runs. `server.js` loads `.env.local` and `.env`.

## Local run

```
npm install
cp .env.example .env.local   # set CAREERS_ADMIN_TOKEN
npm run dev                  # http://127.0.0.1:8765
npm test
```

Open `careers.html`, apply, then `careers-admin.html` and `careers-admin-jobs.html` with the same token.

## Production checklist

1. Deploy this repo to the Vercel project that already serves the public site.
2. Create a **private** Blob store on that project and confirm `BLOB_READ_WRITE_TOKEN` and/or `BLOB_STORE_ID` is present.
3. Set `CAREERS_ADMIN_TOKEN` to a long random value.
4. Confirm `GET /api/jobs` returns the six published seed roles.
5. Submit a test application and open `careers-admin.html`.
6. Open `careers-admin-jobs.html`, save a job change, and confirm the published list on `careers.html`.

Hiring staff change openings in the jobs editor. `jobs.json` remains the seed file for a new environment. Do not edit it and redeploy to publish day-to-day role changes.

Production deployment needs access to the Vercel project and a private Blob store. Rate limits on Vercel are per instance only.
