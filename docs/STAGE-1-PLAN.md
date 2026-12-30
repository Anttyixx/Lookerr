# Stage 1 plan: Foundation

**Status:** proposed, waiting for the owner's approval. No code until then.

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

## What is confirmed about the services

| Service | Confirmed | Still to check before writing its connector |
|---|---|---|
| qBittorrent | From its wiki: username and password sign-in on all versions, API key from 5.2.0. Sign-in answers differ before and after 5.2.0. Too many failures bans the address | Exact version endpoint path |
| Plex | From forum posts and community notes only: sign-in through a PIN and a Plex page, a newer token type that expires, and a server list with an "owned" marker | All of it against Plex's own documentation, then a real account |
| Seerr | Nothing | How to test a connection, and how to credit a request to the signed-in user |
| Sonarr, Radarr, Lidarr | Nothing | How to test a connection |

The documentation sites for Plex, Seerr, Sonarr, Radarr and Lidarr were blocked by the network settings of the cloud session that wrote this plan. They need to be allowed, or the pages supplied, before steps 4 and 5.

## Still needed from the owner

1. What the server runs on, and the version of each app
2. Whether Lidarr is set up and working
3. How the internet connection will reach it: an existing reverse proxy or tunnel, or nothing yet
