# ysocial web

> *The main ysocial web client: a React single-page app served by Caddy.*

This is the browser client for ysocial, built with React 19, Vite and TypeScript. It talks to the [API](https://github.com/ysocialoss/api) through `/api` and `/auth`, and uses the shared Kotlin Multiplatform core ([`@ysocialoss/shared`](https://git.ysocial.cc/shared)) for API contracts, API calls and authentication.

Full documentation lives at [docs.ysocial.cc](https://docs.ysocial.cc).


## Highlights

- Single-page app that works on direct visits to `/@handle` and nested routes
- Production image runs Caddy as a non-root user with a read-only root filesystem and no capabilities
- Hashed assets are cached forever, everything else is `no-cache`
- `GET /healthz` for container and Kubernetes probes, without touching the API
- Can be developed against a local checkout of `shared` with live rebuilds


## Overview

In production Caddy serves the built files from `dist` and forwards `/api`, `/auth` and their subpaths to the API without stripping the prefix. API errors stay API responses. All other requests serve existing files from `dist` or fall back to `index.html` (Caddy's [SPA pattern](https://caddyserver.com/docs/caddyfile/patterns#single-page-apps-spas)).

Errors from the API are shown with a trace code such as `YS-2004`. See the [error code reference](https://docs.ysocial.cc/reference/error-codes).


## Usage

```sh
pnpm install
pnpm dev
```

The dev server runs on port 3000 and proxies `/api` and `/auth` to the API on port 3100 (override with `API_URL`). Other scripts:

| Script | What it does |
| --- | --- |
| `pnpm build` | Type-check and build the app and the push service worker |
| `pnpm preview` | Serve the production build locally |
| `pnpm test` | Run the Playwright tests |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Type-check with `tsc` |
| `pnpm format` | Format with Prettier |


## Installation

### Access to `@ysocialoss/shared`

`@ysocialoss/shared` is hosted on the GitHub npm registry. Add it as a package source for pnpm before the first install:

```sh
pnpm login --scope=@ysocialoss --registry=https://npm.pkg.github.com
```

| Prompt | What to enter |
| --- | --- |
| Username | Your GitHub username |
| Password | A classic GitHub token with `read:packages` ([create one](https://github.com/settings/tokens/new?description=ysocial-pnpm&scopes=read:packages)) |
| Public email address | The email address you commit with |

### Developing against a local `shared` checkout

To work on the Kotlin Multiplatform library and the web app at the same time, link your local checkout. Set `SHARED_LOCAL_DIR` to the location of your cloned shared repository first.

```sh
pnpm shared:local     # link the local shared repo's JS build into node_modules
pnpm shared:watch     # the same, plus rebuild it whenever Kotlin sources change
pnpm shared:release   # go back to the published version
```

### Docker

From the parent directory:

```sh
docker build -t ysocial-web ./web
docker run -d --name web --network ysocial -p 3000:8080 ysocial-web
```

The image builds the frontend and serves it with Caddy on port 8080 as uid 1001. It proxies `/api` and `/auth` to `api:3100`, so put both containers on the same Docker network and give the API container the name or alias `api`. Override `API_UPSTREAM` for another address. The image is meant to run with `--read-only --tmpfs /tmp --cap-drop ALL`.

### Caddy without Docker

```sh
pnpm install --frozen-lockfile
pnpm build
caddy run --config Caddyfile --adapter caddyfile
```

The Caddyfile defaults to plain HTTP on `:8080` with automatic HTTPS off, which is what the container and Kubernetes use (TLS terminates at the ingress). For a standalone host that serves HTTPS itself, set `AUTO_HTTPS=on` and `SITE_ADDRESS` to a domain, point DNS at the host, and open ports 80 and 443. Run Caddy under your service manager and keep its certificate data.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SITE_ADDRESS` | `:8080` | Listen address, or a public domain when `AUTO_HTTPS=on` |
| `AUTO_HTTPS` | `off` | `on` for Caddy-managed certificates on a standalone host |
| `API_UPSTREAM` | `127.0.0.1:3100` | API address reachable from Caddy (`api:3100` in the image) |
| `WEB_ROOT` | `dist` | Build directory. Use an absolute path when Caddy runs from another directory |

Set the API's `APP_ORIGIN` to the public web origin, such as `https://ysocial.cc`, and keep the API port private.

### Checking a deployment

- `/@handle` returns the app HTML
- A built asset returns its file content
- `/auth/me` returns the API response
- An unknown `/api/...` path returns the API's error, not app HTML


## Contributing

Open an issue or a pull request. CI runs on every push and pull request, so run `pnpm lint`, `pnpm typecheck` and `pnpm build` before you push.


## Further reading

- [Local development](https://docs.ysocial.cc/getting-started/local-development)
- [Deployment](https://docs.ysocial.cc/operations/deployment)
- [Error codes](https://docs.ysocial.cc/reference/error-codes)
