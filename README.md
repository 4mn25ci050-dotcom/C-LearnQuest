# C-Learn Quest

A unified, gamified **C programming** educational platform for students in **Classes 5 to 10**, featuring:
- **School Dashboard (Web — Online)**: Student and Teacher portals built with React, TypeScript, Vite, and TanStack Query.
- **Home Dashboard (Android — Offline-First)**: Kotlin + Jetpack Compose + Material 3 Adaptive mobile/tablet app with local SQLite persistence, built-in offline C evaluator, and automatic idempotent synchronization when internet returns.
- **Cloud Backend & Sync Engine**: Fastify, TypeScript, Prisma ORM, PostgreSQL 16, Argon2 + JWT auth, and Sandboxed GCC C compiler runner.

## Project Structure

- `packages/shared-contracts/` — Shared TypeScript types & Zod validation schemas.
- `backend/` — Fastify REST API, Prisma PostgreSQL schema & seed, Sandboxed GCC C runner, and idempotent `/sync/pull` + `/sync/push` engine.
- `web/` — School Dashboard web frontend (Student Portal `/student/*`, Teacher Portal `/teacher/*`, Auth `/login`).
- `android/` — Offline-first Android mobile & tablet application (`app-debug.apk`).
- `docs/api/openapi.yaml` — REST API specification.

## Database Setup (PostgreSQL 16 + Prisma)

1. Copy `.env.example` to `backend/.env` (never commit real secrets) and set `DATABASE_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`.
2. Start PostgreSQL 16 (either via `docker compose up -d` or a local PostgreSQL 16 installation):
   ```powershell
   docker compose up -d postgres
   ```
3. Push the Prisma schema and seed the Classes 5–10 curriculum, badges, daily challenge, and demo accounts:
   ```powershell
   pnpm --filter @clearnquest/backend prisma:generate
   pnpm --filter @clearnquest/backend db:push
   pnpm --filter @clearnquest/backend db:seed
   ```
   > **Note**: When PostgreSQL is unreachable during local UI evaluation, `backend/src/server.ts` logs a warning and falls back to `InMemoryAppRepository` seeded with the same curriculum and demo accounts while `/api/v1/health` honestly reports `database: "disconnected"`.

## Running Backend & Web School Dashboard

1. Install & build shared contracts (if not already built):
   ```powershell
   pnpm --filter @clearnquest/shared-contracts build
   ```
2. Start the Backend API (`http://localhost:4000`):
   ```powershell
   pnpm --filter @clearnquest/backend dev
   ```
3. Start the Web School Dashboard (`http://localhost:5173`):
   ```powershell
   pnpm --filter @clearnquest/web dev
   ```
4. Demo logins available on `/login` (or register new Student/Teacher accounts):
   - Student (Class 6): `aarav` / `student123`
   - Student (Class 5): `maya` / `student123`
   - Teacher: `sharma` / `teacher123`

## Android Home Dashboard (Offline-First APK)

- **Debug APK Location**: `android/app/build/outputs/apk/debug/app-debug.apk`
- **Offline Curriculum Asset**: `android/app/src/main/assets/curriculum_bundle.json`
- Opens and runs completely offline (lessons, quizzes, puzzles, debug quests, code arrangement, C coding playground, XP, coins, badges, and local SQLite sync outbox).
- When connected to the backend (default emulator URL `http://10.0.2.2:4000/api/v1`, configurable in the **Sync** tab), pending events sync automatically via `POST /api/v1/sync/push` with UUID `clientEventId` deduplication.

## Running Tests

```powershell
pnpm -r typecheck
pnpm -r build
pnpm -r test
```
For Android unit tests and APK build:
```powershell
gradle -p android testDebugUnitTest assembleDebug
```
