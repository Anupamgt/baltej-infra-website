# Baltej Infra website

Public site for M/s Baltej Infra LLP, with a standalone careers API for job listings, applications, and a hiring inbox.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the careers backend, storage, and deploy checklist.

## Local

```bash
npm install
cp .env.example .env.local
npm run dev
```

The site runs at http://127.0.0.1:8765. Careers: `/careers.html`. Hiring inbox: `/careers-admin.html`.
