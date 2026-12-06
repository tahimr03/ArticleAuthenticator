# Article Authenticator

Ask a research question in plain English ("Does sleep improve memory?") and get the three most relevant,
trustworthy papers, with a short summary of what they found. Each search is saved to your account history.

**Stack:** React 19 + Vite · Node/Express 5 · PostgreSQL · JWT auth (httpOnly cookies) · node:test + supertest

## Features

- **Cross-checked search:** queries Crossref and Semantic Scholar in parallel, merges duplicate records by DOI, and
  ranks results by relevance, publisher reputation, cross-indexing and recency.
- **Findings vs opinion:** the top 8 candidates are *read* before anything is shown. OpenAlex fills in missing
  abstracts and publication types, and `services/evidence.js` classifies each paper as a **scientific finding**
  (methods, samples, statistics, measured results), **opinion/commentary** (editorials, letters, position
  statements, argument-led or discussion-only text) or **couldn't verify** (not enough text to judge, so we say so
  rather than guess). Results are shown in separate sections, each with the reason for its classification.
- **Summaries that can't quote opinion:** an extractive summariser takes sentences only from the scientific papers
  and cites each one ([1], [2]…), so it never invents claims or presents a viewpoint as evidence.
- **Trust is separate from content:** a paper can come from a *Trusted source* and still be opinion; both labels
  are shown.
- **Accounts and history:** sign up with email and password, and every search is saved to your history. You can
  search and filter it by topic, run a search again, or delete it.
- **Mobile-first UI:** a bottom tab bar, large tap targets, swipeable chips, a share sheet and one-tap citation copy.

## Architecture

```
client/  React SPA ── /api (Vite proxy in dev, same origin in prod)
server/
  app.js            Express app (helmet, rate limits, cookie sessions, error handler)
  routes/auth.js    register / login / logout / me
  routes/discover.js  POST /discover, GET /history, DELETE /history/:id
  services/         crossref.js, semanticScholar.js, openalex.js, scholarlyMerge.js,
                    ranking.js (relevance + trust), evidence.js (findings vs opinion)
  db.js             schema migrations + queries (all history queries scoped by user_id)
  test/             API integration tests on an in-memory Postgres (pg-mem)
```

### Security notes
- Passwords hashed with bcrypt (cost 12). Sessions are signed JWTs in `httpOnly`, `SameSite=Lax` cookies (`Secure` in production).
- Login gives one generic error, so it doesn't reveal which emails are registered. Auth and search endpoints are rate limited.
- Each user can only read or delete their own history; tests cover this.

## Running locally

Requires Node 20+.

```bash
npm run install:all

# Option A: no database needed (in-memory, data resets on restart)
npm run dev:server:memory

# Option B: real Postgres
npm run db:up                    # needs Docker
cp server/.env.example server/.env   # then set JWT_SECRET
npm run dev:server

# in another terminal
npm run dev:client               # http://localhost:5173
```

## Tests

```bash
npm test
```

## Deployment

**Render (one click):** the repo includes a `render.yaml` Blueprint. In the Render dashboard choose
**New → Blueprint**, pick this repository, and Render creates the web service and a free Postgres database,
and generates `JWT_SECRET` automatically.

**Anywhere else:** build the client (`npm run build`), set `NODE_ENV=production`, `DATABASE_URL` and `JWT_SECRET`, then run
`npm start --prefix server`. Express serves the built SPA and the API from the same origin.
