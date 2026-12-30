# Lookerr spec

## Goal

Cover everyday browsing, requesting, queue management and problem fixing for a Plex media stack in one app. The original apps should only be needed for rare setup work.

Scope is in `FEATURES.md`: the 44 "Move" features are the target, the 17 "Maybe" features need a decision, and the 18 "Leave" features stay in the original apps.

## Services

| Job | Service |
|---|---|
| Movie and TV discovery, requests, approvals | Seerr |
| Movies | Radarr |
| TV | Sonarr |
| Music | Lidarr |
| Downloads | qBittorrent first, then SABnzbd, Transmission, Deluge and NZBGet |
| Sign-in and library | Plex |
| Optional, not decided | Bazarr, Tautulli, Prowlarr |

- Each service is optional. Hide the features of any service that isn't connected.
- All download clients sit behind one adapter interface, so adding a client doesn't touch the interface code.

## Roles

| Can do | User | Admin |
|---|---|---|
| Search, browse and request | Yes | Yes |
| See everyone's requests and their status | Yes | Yes |
| Edit or cancel their own pending request | Yes | Yes |
| Report a problem with a title | Yes | Yes |
| Approve or deny | No | Yes |
| Queue and Problems | No | Yes |
| Library changes, monitoring, deleting | No | Yes |

The mockup's Admin and User switch in Settings is for previewing only. In the real app the role comes from the signed-in account.

## Screens

1. **Discover.** Poster grid with All, Movie, TV and Music filters. Every poster shows its status, and nothing already requested can be requested twice. TV tracks status per season.
2. **Search.** A bar that opens into a panel of live results across movies, TV and music.
3. **Title page.** Opens from the poster. Backdrop, status, actions, overview, seasons or tracks, credits, tags and a facts panel.
4. **Requests.** Everyone's requests with person, date and status. Admins get Approve and Deny.
5. **Queue** (admin). Active downloads with progress, speed and time left, then waiting items in the download client's order.
6. **Problems** (admin). Failed, stalled or import-blocked items with the real error text and the actions to fix them.
7. **Settings.** Service connections, users and roles.

**Not designed yet:** first-run setup, sign-in, library browser, calendar, download history, picking a release by hand, manual import, the blocklist and the missing items list. Design these in the same style as the existing screens and show them for approval before building.

## Status values

Not requested, Pending, Approved, Downloading, Partially available, Available, Declined, Failed. The mockup has no Failed status yet; it needs a color and icon that can't be confused with Declined.

## Music requests

Seerr doesn't handle music here, so Lookerr stores music requests itself. Nothing is sent to Lidarr until an admin approves. Music and video requests appear in one list.

## Architecture

- TypeScript throughout: React front end, Node back end, SQLite
- The back end makes every service call. Credentials are encrypted at rest and never sent to the browser.
- Plex sign-in. Only accounts with access to the configured Plex server may log in. The server owner is the first admin.
- First-run setup page: address and credentials for each service, with a Test button for each
- The queue updates without a page refresh
- Ships as one Docker image with a sample docker-compose file
- Works well on phones

## Build order

1. **Foundation.** Project skeleton, setup page, connection tests, Plex sign-in, roles, and the app shell from the mockup
2. **Read-only queue.** qBittorrent, Sonarr, Radarr and Lidarr. This proves the connections before anything can change data
3. **Discover, search and requests** for movies and TV
4. **Approvals,** including changing quality, folder or seasons, auto-approve and limits
5. **Fixing problems.** Error text, retry, search again, pick a release, block a release, manual import, rescan, missing items, health warnings
6. **Queue controls.** Pause, resume, reorder, remove, and download history
7. **Music requests** through Lidarr
8. **Library and server.** Library browser, monitoring, quality changes, deleting, storage, calendar, recently added
9. **Problem reports and notifications**
10. **Other download clients,** then any "Maybe" features that were approved

## Check early

- Requests sent through Seerr must be credited to the signed-in user, not to the admin whose API key is used.
- Match items across services with their shared IDs, never by title.
- The queue in Sonarr, Radarr and Lidarr and the queue in the download client describe the same items. Show each once.

## Open questions for the owner

1. Which "Maybe" features should be included, and should any "Move" features be dropped?
2. Is Bazarr in the stack for subtitles? Is Tautulli in use?
3. Is Lidarr already set up and working?
4. What does the server run on (Docker on Linux, Unraid, Windows or something else), and which versions of each app?
5. ~~Will people use Lookerr only at home, or over the internet?~~ **Answered 2026-12-30: over the internet too.** See `STAGE-1-PLAN.md` for the protection this needs.
6. Should every user see who requested what, or only the status?
