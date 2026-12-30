# Feature parity list

79 features found across Seerr, Sonarr, Radarr, Lidarr, Prowlarr, Bazarr, Tautulli, qBittorrent and Plex, sorted by whether Lookerr should take them over.

**These are suggestions.** The owner had not marked any final decisions when this file was made, so confirm the list before building. The main features were checked against the apps' documentation, and some rows come from general knowledge.

"Mockup" says whether the design already shows it: Yes, Partly or No.

## Move to Lookerr (44)

### Browse and request

| Feature | What it means | From | Mockup |
|---|---|---|---|
| Browse trending and popular titles | Poster grid for movies, TV and music | Seerr | Yes |
| Search movies, TV and music together | One search box with live results | Seerr, Lidarr | Yes |
| Filter by genre, year and studio | Narrow the grid beyond movie, TV or music | Seerr | Partly |
| Title page | Overview, cast, ratings, trailer and status | Seerr | Partly |
| Similar and recommended titles | More to browse from a title page | Seerr | No |
| Request a movie | One tap from the title page | Seerr | Yes |
| Request a show or chosen seasons | Pick seasons before sending | Seerr | Yes |
| Request an album or artist | Lookerr keeps the request, then sends it to Lidarr once approved | Lidarr | Partly |
| See if a title is already requested or available | Status icon on every poster and result | Seerr | Yes |

### Requests

| Feature | What it means | From | Mockup |
|---|---|---|---|
| See everyone's requests | List with status, person and date, plus filters | Seerr | Partly |
| Approve or deny requests | Admins only | Seerr | Yes |
| Change quality, folder or seasons while approving | Adjust a request instead of denying it | Seerr | No |
| Auto-approve trusted people | Skips the approval step for chosen users | Seerr | No |
| Request limits per person | Cap requests over a set number of days | Seerr | No |
| Edit or cancel your own request | While it is still pending | Seerr | No |
| Report a problem with a title | Bad video, audio or subtitles, tracked until fixed | Seerr | Partly |
| Notifications | New request, approved, ready to watch, failed | Seerr | No |

### Downloads

| Feature | What it means | From | Mockup |
|---|---|---|---|
| Live download queue | Progress, speed and time left across all apps | Sonarr, Radarr, Lidarr, qBittorrent | Yes |
| What downloads next | Waiting items in the download client's order | qBittorrent | Yes |
| Pause and resume downloads | One item or everything | qBittorrent | No |
| Change download order | Move an item up or to the top | qBittorrent | No |
| Remove a download | With or without its files | Sonarr, Radarr, Lidarr, qBittorrent | Partly |
| Download history | What was grabbed, imported, upgraded, failed or deleted | Sonarr, Radarr, Lidarr | No |

### Fix problems

| Feature | What it means | From | Mockup |
|---|---|---|---|
| See why something is stuck | The actual error text and which app reported it | Sonarr, Radarr, Lidarr, qBittorrent | Yes |
| Retry a failed download | One tap from the problem | Sonarr, Radarr, Lidarr | Yes |
| Search again automatically | For a movie, episode, season or album | Sonarr, Radarr, Lidarr | Yes |
| **Pick a different release yourself** | See every release found with size, quality and seeders, then choose | Sonarr, Radarr, Lidarr | No |
| **Block a bad release and search again** | Marks it failed so it is not grabbed twice | Sonarr, Radarr, Lidarr | No |
| View and clear the blocklist | Undo a block made by mistake | Sonarr, Radarr, Lidarr | No |
| **Match files by hand (manual import)** | For downloads that finished but could not be matched to a title | Sonarr, Radarr, Lidarr | No |
| Replace a bad copy | Delete the file, block it and fetch another in one step | Sonarr, Radarr, Lidarr | No |
| Rescan a title's files | When files changed on disk or details are out of date | Sonarr, Radarr, Lidarr | No |
| Missing items list | Everything wanted but not downloaded, with search | Sonarr, Radarr, Lidarr | No |
| Health warnings in one place | App offline, indexer down, disk full, download client unreachable | All apps | No |

The three in bold matter most: without them, fixing a stuck download still means opening another app.

### Library and server

| Feature | What it means | From | Mockup |
|---|---|---|---|
| Browse your library | What is on the server, with quality, size and file details | Sonarr, Radarr, Lidarr, Plex | No |
| See missing episodes by season | For example, 8 of 10 episodes | Sonarr | No |
| Turn monitoring on or off | Choose which titles, seasons or episodes keep being searched for | Sonarr, Radarr, Lidarr | No |
| Change quality for one title | Pick from the profiles that already exist | Sonarr, Radarr, Lidarr | No |
| Delete a title | With or without its files, and with a confirmation | Sonarr, Radarr, Lidarr | No |
| Storage space | Free space on each drive | Sonarr, Radarr, Lidarr | Partly |
| Calendar of upcoming releases | Episodes, movies and albums together | Sonarr, Radarr, Lidarr | No |
| Recently added | What just landed on the server | Plex | No |

### People

| Feature | What it means | From | Mockup |
|---|---|---|---|
| Plex sign-in | No new accounts to make | Seerr, Plex | No |
| Roles and permissions | What admins and users can each do | Seerr | Partly |

## Maybe (17)

| Feature | What it means | From | Area |
|---|---|---|---|
| Upgrade items below your quality target | List them and search for better copies | Sonarr, Radarr, Lidarr | Fix problems |
| Read app logs | Helps with rare problems the error text does not explain | All apps | Fix problems |
| Indexer status and statistics | Which sources work and how often they fail | Prowlarr | Fix problems |
| Find missing subtitles | See gaps, search and choose. Only useful with Bazarr | Bazarr | Library and server |
| More than one Sonarr or Radarr | Matters if other people install Lookerr with split setups | Sonarr, Radarr | Library and server |
| Edit many titles at once | Change quality, folder or monitoring in bulk | Sonarr, Radarr, Lidarr | Library and server |
| Rename files to match your format | Usually automatic on import | Sonarr, Radarr, Lidarr | Library and server |
| Trigger a Plex library scan | When a finished item is not showing in Plex | Plex | Library and server |
| Request whole movie collections | Every film in a series at once | Radarr, Seerr | Browse and request |
| Watchlist and automatic requests from Plex | Adding to a Plex watchlist can create the request | Seerr, Plex | Browse and request |
| Hide titles from browsing | Titles nobody should request | Seerr | Browse and request |
| Separate 4K requests | Only useful if 4K copies are kept separately | Seerr | Browse and request |
| Speed limits | Slow downloads while people are streaming | qBittorrent | Downloads |
| Add a torrent by link or file | For something search could not find | qBittorrent | Downloads |
| Search indexers directly | Raw search not tied to a title | Prowlarr | Downloads |
| Who is watching now | Current streams, with an option to stop one | Tautulli, Plex | People |
| Watch history and statistics | What gets watched and by whom | Tautulli | People |

## Leave in the original apps (18)

| Feature | Why | Lives in |
|---|---|---|
| Add or edit indexers | Set once, then rarely touched | Prowlarr |
| Sync indexers to the other apps | Runs on its own once set up | Prowlarr |
| Connect download clients to each app | Lookerr has its own connection page for itself | Sonarr, Radarr, Lidarr |
| Download client settings | Ports, seeding rules, VPN | qBittorrent |
| Create quality profiles | Lookerr lets people choose one, not build one | Sonarr, Radarr, Lidarr |
| Custom formats and release scoring | Complex and rarely changed | Sonarr, Radarr, Lidarr |
| Music release types | Which kinds count, such as albums, EPs and singles | Lidarr |
| Delay and release rules | How long to wait and which words to avoid | Sonarr, Radarr, Lidarr |
| Naming and folder rules | A mistake here can rename a whole library | Sonarr, Radarr, Lidarr |
| Import an existing library | Done once per app | Sonarr, Radarr, Lidarr |
| Automatic import lists | Adds titles from outside lists | Sonarr, Radarr, Lidarr |
| Tags and request routing rules | Advanced sorting behind the scenes | Seerr, Sonarr, Radarr, Lidarr |
| Subtitle languages and providers | Set once | Bazarr |
| Backups and restore | Safer done inside each app | All apps |
| App updates and restarts | Usually handled by Docker | All apps |
| Scheduled background jobs | Run on their own | All apps |
| Security, API keys and proxies | Too risky to expose in a shared app | All apps |
| Newsletters and custom scripts | Niche extras | Tautulli, Sonarr, Radarr, Lidarr |
