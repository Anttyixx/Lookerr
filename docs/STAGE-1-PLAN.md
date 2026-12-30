# Stage 1 plan: Foundation

**Status:** approved 2026-12-30. The step 1 designs are approved. Steps 2 to 6 are built and tested against simulated services only. Before relying on them, the owner needs to try Plex sign-in with a real account and Test with real apps. The search bar is left out until stage 3, when there is something to search. Next is step 7.

**Done means:** a new person can start one Docker container, claim it, sign in with Plex, connect and test each service, and land in an app shell that matches the mockup. Discover, Requests, Queue and Problems show empty states; their data comes in later stages.

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Reach | Used at home and over the internet | Owner's decision, 2026-12-30 |
| Layout | One repo: `apps/web`, `apps/server`, `packages/shared` | Front and back end share one set of types |
| Front end | React with Vite, plain CSS with shared tokens | The mockup's motion needs direct control |
| Back end | Node with Fastify | Small, typed, built-in request validation |
| Data | SQLite with migrations | Set by the spec |
| Tests | Vitest, plus Playwright at desktop width and 390 px | Set by the working rules. Services are mocked |
| Fonts | Outfit and Manrope bundled with the app | No call to Google from users' browsers, and it works offline |

## Protection for internet use

- **Claiming a new install.** First start prints a one-time setup code in the container log. Setup can't begin without it, so a stranger who finds the address can't take over.
- **Who gets in.** Only Plex accounts with access to the chosen server. The server's owner becomes the first admin. Access is checked again regularly, so removing someone in Plex also removes them here.
- **Plex is down.** People already signed in stay signed in for a limited time. New sign-ins fail with a clear message.
- **Sessions.** Random ID in an HTTP-only, same-site cookie, marked secure over HTTPS. Only a hash is stored. Sign out ends it on the server.
- **Requests.** Role checked on the server for every route, origin checked on every change, and limits on sign-in and setup attempts.
- **Secrets.** Encrypted at rest and never returned to the browser: a saved key shows only as "saved". Logs strip keys, tokens and passwords. The encryption key comes from an environment variable, or is created in the data folder. Losing it means entering credentials again.
- **HTTPS.** Lookerr sits behind a reverse proxy or tunnel that provides it. The sample setup documents this, and the app warns an admin when it is reached over the internet without it.
- **Only Lookerr is exposed.** Seerr, Sonarr, Radarr, Lidarr and qBittorrent can stay private to the home network.

## Steps

1. **Design the missing screens.** Setup, sign-in, "no access", and service connections in Settings, at desktop and phone size. Also the Failed status color and icon. *Owner approves before step 5.*
2. **Skeleton.** Repo layout, linting, tests, automatic checks on GitHub, and a health endpoint.
3. **Storage and security base.** Database, migrations, encryption, sessions, role checks, log stripping, rate limits.
4. **Plex sign-in.** Setup code, sign-in, choosing the server, first admin, access re-check.
5. **Setup and connections.** Address and credentials for each service, each with a Test button. Every service except Plex can be skipped. Errors say what is wrong: can't reach it, wrong key, wrong app at that address, or version too old.
6. **App shell.** Tokens from `DESIGN.md`, sidebar and phone bar, top bar, mist, edge gradients, menu highlight, empty pages, reduced motion. Features of unconnected services are hidden.
7. **Packaging.** One Docker image, sample `docker-compose.yml`, install guide.

Steps 2 to 4 can go ahead while the step 1 designs are being reviewed.

## Checks before calling it done

- A wrong setup code, a Plex account without access, and a user calling an admin route are all refused by the server.
- No credential appears in any response to the browser or in any log line, checked by a test that searches for them.
- One service being offline leaves everything else working.
- Compared side by side with the mockup at desktop width and 390 px, in Chrome and WebKit. The owner checks once on a real iPhone.

## What the service documentation says

Checked 2026-12-30 against current documentation and published API files, not a live server. Check again against the owner's installed versions.

| Service | Test button calls | Notes |
|---|---|---|
| Plex | `GET /identity` for reachability, then the account's server list | See Plex sign-in below |
| Seerr | `GET /api/v1/auth/me` with `X-Api-Key` | `/status` needs no key, so it can't prove the key works |
| Sonarr, Radarr | `GET /api/v3/system/status` with `X-Api-Key` | The reply has an app name, which catches a wrong address |
| Lidarr | `GET /api/v1/system/status` with `X-Api-Key` | Same |
| qBittorrent | Sign in, then the app version | API key from 5.2.0, username and password on all versions. Success replies differ before and after 5.2.0. Too many failed sign-ins bans the address, so Test must never retry by itself |

**Plex sign-in.** Lookerr creates a PIN, sends the person to Plex's page, and gets a token when they return. Plex recommends its newer tokens, which last 7 days and are renewed with a signing key, but its guide doesn't say how one install holds keys for many users. Lookerr therefore uses the older long-lived token, which Plex still documents, stored encrypted. Moving to the newer kind only touches `plex.ts` and `users.ts`. Still to prove with a real account: that the server list marks the owner. Plex's guide describes the list but not that marker.

**Crediting requests in Seerr** (used in stage 3). Send the person's Seerr user ID in the `X-API-User` header with each request. Seerr's code supports this, but its documentation doesn't mention it. Don't use the `userId` field with the admin key instead: Seerr then applies the admin's own permissions and approves the request at once, skipping approval. Test this against a real Seerr before relying on it. Each person also needs a Seerr account with permission to request, so stage 1 should store their Plex ID to match them.

## Still needed from the owner

1. What the server runs on, and the version of each app
2. Whether Lidarr is set up and working
3. How the internet connection will reach it: an existing reverse proxy or tunnel, or nothing yet
