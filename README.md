# Lookerr

One web app for the everyday side of a Plex media stack. Browse, request, approve, watch downloads and fix problems for movies, TV and music without opening Seerr, Sonarr, Radarr, Lidarr or the download client.

**Status:** stage 1 of 10 is being built. Setup, Plex sign-in, the menu and Settings are built but only tested against simulated services. The other pages are empty until later stages.

## The problem

A typical stack uses a separate web page for each job: one to request, one for movies, one for TV, one for music, one for downloads. Checking or fixing anything means jumping between them. Lookerr replaces those front ends for daily use. The original apps keep running in the background and do the actual work.

## Who it's for

- **Users** browse, request, and see the status of every request.
- **Admins** also approve requests, manage the queue and fix problems.
- **Other people with their own servers.** Lookerr must install against any similar setup, so nothing about one server may be hardcoded.

## How it works

```
Browser  ->  Lookerr back end  ->  Seerr        movie and TV discovery, requests, approvals
                               ->  Radarr       movies
                               ->  Sonarr       TV
                               ->  Lidarr       music
                               ->  qBittorrent  downloads (other clients later)
                               ->  Plex         sign-in, library
```

The browser only ever talks to the Lookerr back end. API keys and passwords stay on the server.

## What's in this repository

| File | What it is |
|---|---|
| `docs/SPEC.md` | What to build, the architecture and the build order |
| `docs/STAGE-1-PLAN.md` | Approved plan for the first build stage |
| `docs/FEATURES.md` | All 79 features found across the stack, sorted into move, maybe and leave |
| `docs/DESIGN.md` | Colors, sizes, animations and behavior the real app should match |
| `docs/WORKING-RULES.md` | Rules for Claude Code to follow while building |
| `CLAUDE.md` | Loads the working rules into every Claude Code session |
| `mockup/lookerr-mockup.html` | The full mockup code in one file. Open it in a browser |
| `mockup/stage-1-screens.html` | Approved setup, sign-in and settings screens |
| `mockup/screenshots/` | Every screen at desktop and phone size |

The mockup uses made-up titles and data and isn't connected to anything. The original screenshots were taken without internet access, so they show a fallback font. The real fonts are Outfit and Manrope, which load when you open the mockup online.

## Getting started with Claude Code

Open Claude Code in this repository. `CLAUDE.md` loads the working rules automatically. Ask it to continue with the plan in `docs/STAGE-1-PLAN.md`.

## Running it for development

Needs Node 22.18 or newer.

```bash
npm install
npm run build
npm start
```

Then open http://localhost:5056. The setup code is printed where you ran `npm start`. Run all checks with `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e`.

| Setting | What it does | Default |
|---|---|---|
| `DATA_DIR` | Where the database and encryption key are kept | `data` |
| `PORT`, `HOST` | Where the server listens | `5056`, all addresses |
| `PUBLIC_URL` | The address people open, such as `https://lookerr.example.com` | Not set |
| `TRUST_PROXY` | Number of reverse proxies in front, or their addresses | None trusted |
| `SECRET_KEY` | Encryption key of at least 32 random characters | Created in `DATA_DIR` |

## Links

- [Live mockup](https://claude.ai/artifact/VYPJFNUvjN1FGM11AFrAWj)
- [Feature list as a sheet](https://claude.ai/artifact/RCpMbVvrAxqSZq9Dp7oQsP) (private to its owner unless shared)

Similar projects worth a look before building: [Prismarr](https://github.com/shoshuo/prismarr), a single interface over the same apps, and SeerrNG, a Seerr fork that adds music.
