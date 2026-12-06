# ROVER X

ROVER X is a browser-based interschool STEM robotics arena. Single Player and Guided Demo run in the browser without a competition server.

## Local development

Use Node.js 22.12 or newer. The repository's `.node-version` pins the hosting runtime.

```sh
npm ci
npm ci --prefix server
npm run dev:all
```

Open `http://localhost:5173`. The backend listens on port 3001 by default. To change the defaults, copy the root example to `.env.local` and the server example to `server/.env`, then set the matching URL, port, and allowed origins. Restart the combined command after backend changes. Run `npm run dev` for the frontend alone.

Choose **Single Player** to drive or start **Guided Demo**. Drive with **WASD**, arrow keys, or the touch controls. Use **E** at a checkpoint and **C** to change camera views.

Run the production commands separately from the repository root:

```sh
npm run build --prefix server
npm start --prefix server
npm run build
npm run preview
```

The frontend build writes `dist/`. The backend build writes `server/dist/`. When starting the backend separately, set any required environment variables in your shell.

## Prepare the GitHub repository

Create an empty GitHub repository and push the project, including both lockfiles, `render.yaml`, and `.node-version`. If you already have a Git repository, use its existing history and remote. For a new repository:

```sh
git init -b main
git add .
git commit -m "Prepare ROVER X for hosting"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

Commit the example environment files only. Configure real values through your shell or the hosting dashboards.

## Render Free backend

1. In Render, select **New → Blueprint** and connect the GitHub repository and production branch. Use the root `render.yaml`. It defines one Free Node web service, builds the server with its TypeScript dependencies, and checks `/health`.
2. When prompted for `CORS_ORIGINS`, enter the intended Pages origin, such as `https://rover-x.pages.dev`. Add other trusted frontend origins as a comma-separated list. Include the scheme and exclude paths and wildcards. If your Pages project gets a different hostname, update this setting in Render and apply the change before testing.
3. Keep the Blueprint's `NODE_ENV=production`. Render supplies `PORT` automatically and the app binds it on `0.0.0.0`. No database or secret values are required.
4. Copy the assigned HTTPS backend URL and open its `/health` path. It should return `{"ok":true}`.

Render Free can take about a minute to wake after an idle period. Rooms, reconnect sessions, and round results live in memory and are lost on a restart or spin-down. [Render Free limitations](https://render.com/docs/free) · [Render Blueprint configuration](https://render.com/docs/blueprint-spec)

## Cloudflare Pages frontend

1. In **Workers & Pages**, create a **Pages** project using Git integration. Pick the same GitHub repository and production branch.
2. Use the repository root, build command `npm run build`, and output directory `dist`.
3. Set the production build variable `VITE_SERVER_URL` to the Render HTTPS origin, for example `https://rover-x-server.onrender.com`. Omit paths and credentials. Rebuild the frontend after changing this value.
4. Deploy and verify the assigned Pages origin matches `CORS_ORIGINS` in Render. If you test on a preview or custom domain, add that exact origin too.

Pages serves the SPA entry for `/spectate?room=CODE` on a direct visit or refresh. Keep the output free of a top-level `404.html` so the automatic fallback stays enabled. Vite emits assets under `/assets/`. [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Pages SPA serving](https://developers.cloudflare.com/pages/configuration/serving-pages/)

## Verify the deployed setup

1. Open the Pages URL and create a room. From a second browser or private window, join using its room code, mark both teams ready, start, and verify that driving updates appear in both windows.
2. From the host dashboard, copy the spectator link. Open it in a third window, refresh it, and check the rankings and live arena. The spectator should not appear in the team count.
3. If the server is asleep, try a multiplayer connection. The app retries while it wakes and offers **Retry connection** and **Single Player** if it cannot connect. With the backend unreachable, verify **Single Player** and **Guided Demo** still work.
