# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Keep React routes responsible for rendering only; use `src/api/client.ts` for URL construction and shared JSON/error handling. Each route will show loading, empty, success, and accessible error states.
- Logic tier decision: Implement Express handlers and a small service layer under `src` behind `/api/*` routes. Validate payloads and IDs, avoid cast errors, and return deliberate 4xx responses for invalid input.
- Data tier decision: Define Mongoose schemas that encode required fields and relationships. Seed representative users, teams, activities, and workouts through stable keys and idempotent upserts.
- Activity tracking approach: Accept `userId`, `teamId`, `type`, and `minutes`; verify that both referenced records exist and that the IDs are valid. Store the submitted references and computed `points`, and set `occurredAt`.
- Team management approach: Require a non-empty team name and preserve the submitted mascot and member IDs. Reject missing names with `400` and expose created teams through the list endpoint.
- Leaderboard approach: Aggregate `Activity.points` by team, sort totals descending, return `teamName`, `totalPoints`, and a 1-based rank, and break ties deterministically by team name.
- Workout suggestions approach: Resolve the user by seeded email and inspect recent activities. Match the first suggestion to the user's fitness goal or recent activity pattern, explain the match in `reason`, and return `404` for an unknown email.

## Test plan

Record the commands you run and what each failure means.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Baseline: 4 of 5 failing. Missing Mongoose validation for required user, team, activity, and workout fields means the data tier has not yet established its invariants.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Baseline: 4 of 4 failing. Activity and team validation currently return `501` instead of deliberate `400`; leaderboard returns no ranked entries; workout suggestions do not match the user's activity pattern.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Baseline: 15 of 15 failing. Routes remain at placeholder content and lack loading, empty, success, error, and seeded-user workout behavior.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Verify after the API implementation compiles without TypeScript errors.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Verify after presentation changes compile and produce a Vite production bundle.
