# ZAK COACH — Your Intelligent Personal Trainer

> Assess me. Understand my body. Build my program. Train me. Track me. Correct me. Transform me.

Monorepo:

| Package | What it is |
| --- | --- |
| `packages/engine` | Pure TypeScript coaching engine: safety gates, conversational assessment (categories A–J), report, NASM-OPT-informed programming, readiness, adaptive progression, exercise library. |
| `apps/api` | Express + Postgres API: auth, profile/goals, resumable assessments with attempt history, versioned programs, check-ins, idempotent workout confirmation with audit log, progress, mock AI coach. |
| `apps/mobile` | Expo Router app for iOS, Android and web. Dark/light themes, English and Arabic (RTL). |

## Run locally

Requirements: Node 22.13+ (Expo SDK 58), Docker.

```bash
docker run -d --name zak-pg -e POSTGRES_USER=zak -e POSTGRES_PASSWORD=zak -e POSTGRES_DB=zak -p 127.0.0.1:5432:5432 postgres:16
npm install
npm run build:engine
DATABASE_URL=postgres://zak:zak@localhost:5432/zak npm run dev:api   # http://localhost:4000 (runs migrations)
EXPO_PUBLIC_API_URL=http://localhost:4000 npm run dev:mobile          # web; use `npx expo start` in apps/mobile for devices
```

Tests: `npm run build:engine && DATABASE_URL=... npm test`

## Environment

| Variable | Used by | Notes |
| --- | --- | --- |
| `DATABASE_URL` | api | Postgres connection string |
| `JWT_SECRET` | api | Required in production |
| `EXPO_PUBLIC_API_URL` | mobile | API base URL |

## Phase 1 limitations

- The coach uses a deterministic mock (`apps/api/src/coach.ts`) behind a `CoachProvider` interface until an AI key is configured. Live voice is not yet enabled.
- In-workout coach (`POST /workouts/:id/coach`, `apps/api/src/gymCoach.ts`): knows the current exercise and logged sets, and answers "what's next", "this is hard", "too easy", "machine taken", pain and form questions with actions the app applies (lighter load, fewer reps, more rest, regression or substitute swap, skip). Rules always handle red flags and decide which actions are allowed; set `OPENAI_API_KEY` (optional `OPENAI_MODEL`) or `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`) to have an LLM write the reply and choose among those actions.
- Exercise videos: "Watch how" plays the licensed/original video uploaded via `PUT /admin/exercises/:id/media`, or opens a YouTube demo search until one exists.
- Workout photos (camera or library, `POST /workouts/:id/photo`) are stored on the account, but the reader (`apps/api/src/vision.ts`) is a stand-in that pre-fills the planned sets for the user to edit. Swap `photoReader` for an AI vision implementation of `WorkoutPhotoReader` once a key is configured.
- Apple/Google sign-in endpoints return `501` until provider credentials are configured.
- Exercise videos are intentionally empty. Admins attach licensed media via `PUT /admin/exercises/:id/media`.
- Nutrition shows estimated targets only; meal plans, food photos, marketplace, payments and dashboards are later phases.
