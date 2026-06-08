# Repository Guidelines

## Project Structure & Module Organization

- `frontend/` contains the React 19 and Vite client.
  - `frontend/src/App.jsx` holds application state, navigation, forms, charts, and reports.
  - `frontend/src/index.css` defines global styles and theme variables.
  - `frontend/public/` and `frontend/src/assets/` contain static assets.
- `backend/` contains the Express API and SQLite persistence layer.
  - `backend/server.js` defines authentication, task CRUD, analytics, uploads, and Excel export routes.
  - `backend/database.js` defines the schema and seed data.
  - `backend/uploads/` stores task attachments; `backend/tasks.db` is runtime data.
- No automated test suite exists. Add tests beside the relevant module or under a new `tests/` directory.

## Build, Test, and Development Commands

Run commands from the repository root:

- `npm run install-all`: install backend and frontend dependencies.
- `npm run backend`: start the API at `http://localhost:5000`.
- `npm run frontend`: start the Vite development server at `http://localhost:5173`.
- `npm run build --prefix frontend`: create the production frontend bundle.
- `npm run lint --prefix frontend`: run ESLint across frontend JavaScript and JSX.

There is no configured `npm test` command. Run the frontend build and lint checks before submitting changes.

## Coding Style & Naming Conventions

Use two-space indentation and semicolons in backend CommonJS files. Follow the existing frontend style: ES modules, functional React components, hooks, and camelCase identifiers. Use PascalCase for components, camelCase for functions and state, and uppercase snake case for constants such as `API_BASE`.

Keep API routes under `/api/`. Preserve the current database snake_case fields and translate them to camelCase at frontend/API boundaries. Avoid adding unrelated refactors to the large `App.jsx` or `server.js` files.

## Testing Guidelines

For backend changes, verify authentication, role restrictions, validation failures, and SQLite writes. For frontend changes, check login, filtering, task entry/editing, responsive layout, and both themes. Name future tests `*.test.js` or `*.test.jsx`.

## Commit & Pull Request Guidelines

Git history is unavailable in this workspace, so no repository-specific commit convention can be inferred. Use short imperative commits, for example: `Fix authenticated Excel export`.

Pull requests should include a concise summary, verification commands, related issue links, and screenshots for visible UI changes. Mention schema or API contract changes explicitly.

## Security & Data Safety

Do not commit real uploaded documents, credentials, tokens, or production databases. Move secrets such as `JWT_SECRET` to environment variables. Be aware that `initDB()` currently drops and reseeds all tables whenever the backend starts; protect persistent data before changing or running initialization behavior.
