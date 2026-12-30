# Lookerr design guide

The look is Seerr's layout with Apple-style shapes and motion, on a dark violet and blue theme. `mockup/lookerr-mockup.html` is the reference. Where this file and the mockup disagree, follow the mockup.

## Colors

| Token | Value | Used for |
|---|---|---|
| Background | `#0f1220` | Page, and the solid end of every edge gradient |
| Panel | `#171b2e` | Sidebar, rows, search bar, cards |
| Line | `#2a3050` | Borders |
| Text | `#eef0fa` | Main text |
| Muted text | `#9aa1c0` | Secondary text |
| Accent | `#7c6cff` | Buttons, selected filter |
| Menu highlight | `#6a58f0` to `#8a5cf0` | Selected menu item |
| Logo | `#a678ff` to `#4cc3ff` | Logo bars |

### Status

| Status | Color | Icon |
|---|---|---|
| Pending | `#facc15` yellow | Clock |
| Approved | `#5cc8ff` blue | Thumbs up |
| Downloading | `#c792ff` purple | Down arrow |
| Partial | `#34d977` green outline on dark | Half-filled circle |
| Available | `#34d977` green | Check |
| Declined | `#f87171` red | X |
| Failed | `#ff8a3d` orange | Exclamation mark |

Menu counts use the same colors: Requests yellow, Queue purple, Problems red.

## Type

- Headings, titles and the logo name: **Outfit** 600 to 700
- Everything else: **Manrope** 400 to 800, 14 px base
- The search field must be at least 16 px on phones, or iPhones zoom the page when it is tapped

## Layout

| | Desktop | Phone (760 px and under) |
|---|---|---|
| Menu | Floating sidebar, 216 px wide, 16 px from the edges, 22 px corners, 8 px padding | Floating pill bar at the bottom, 10 px side margins |
| Settings | Pinned to the bottom of the sidebar | Last item in the bar |
| Top bar | Logo and name match the sidebar's width; search matches the content's width | Logo and name, then search |
| Poster grid | As many columns as fit at 165 px or wider, 16 px gaps | Two columns, 12 px gaps, at 480 px and under |

The logo and search stay pinned at the top. The scrolling page runs underneath them.

## Components

**Poster card**
- 2:3 artwork, or square on the Music filter, with 14 px corners. No text below the card.
- Media type in a grey chip at the top left; status as an icon only in a round chip at the top right. Both are 20 px tall.
- Title at the bottom left over a soft dark gradient, wrapping onto more lines if long.
- On hover, the title slides up to show the year, genre and length. No summary.
- With a mouse, the card lifts, tilts slightly toward the pointer and catches a soft light.

**Status chips** elsewhere (rows, title pages, search results) show the icon and the word.

**Search**
- At rest it is a 45 px bar (44 px on phones).
- When selected it grows to 56 px (54 px on phones) and fills the width of the screen, covering the logo.
- Typing opens it downward. Its height follows the results, up to the space available, then the list scrolls inside.
- A blurred gradient sits behind it and follows its lower edge.
- On phones the bottom menu slides away while search is open.
- Close with a tap outside or Escape. The X clears the text first, then closes. Arrow keys and Enter work on desktop.

**Title page**
- One fixed color backdrop. Only the content scrolls, above the backdrop and below the top gradient.
- Poster, status, title, year, rating and length, then actions. Below: overview, seasons or tracks, credits and tags, with a facts panel beside them on desktop and under them on phones.

**Background mist.** Three soft violet and blue layers drift slowly behind the main pages, each taking 32 to 41 seconds per sweep. Each is a 128 px image drawn once and stretched, then only moved. It pauses while search or a title page is open.

## Motion

| Animation | Time | Feel |
|---|---|---|
| Card to title page | 640 ms open, 520 ms close | `cubic-bezier(.42,.12,.12,1)` |
| Search open and close | 520 ms | `cubic-bezier(.32,.12,.08,1)` |
| Menu highlight between nearby items | 550 ms | Spring, overshooting 4 px at most |
| Menu highlight to or from Settings, desktop | About 350 ms | Shrinks away, then pops in at the new spot. No long slide |
| Filter change | 500 ms | Cards slide to new spots, others fade |
| Button press | 450 ms release | Shrinks slightly, springs back |

Principles that came out of testing:

- **Nothing replays.** Elements animate in only when the page changes, never because something else was tapped. A menu count pops only when its number changes.
- **Cap overshoot by distance in pixels, not percent.** Otherwise long moves fly out of their container.
- **Everything on one move shares one curve and length.** Mismatched timings looked uneven.
- **Animations can be interrupted.** Closing halfway through an opening reverses from that point.

### Card to title page

- The poster itself travels from the card to the page and back.
- Its first and last frames must match the card exactly: size, corner radius, title, chips and shadow. Any difference shows as a snap.
- It travels under the menu, top bar and search, never over them.
- The page color fades in with a soft glow that has no visible edge.
- Text and buttons fade in after the poster, one group after another. They can't be tapped until the opening finishes; the close button works right away.
- While closing, scrolling belongs to the main page straight away, and the poster follows so it still lands in place.
- If the card is off screen when closing, fade out instead of flying.

### Edge gradients

- Content fades out at the top and bottom of the screen instead of being cut off.
- The top gradient is always present. It grows gradually over the first 280 px of scrolling and shrinks on the way back.
- The very top row of the screen must be exactly the page background color on every frame, including during animations. Anything else shows as a hard line against the browser's or phone's own bar.
- The main page and title pages share the same gradient, so nothing is swapped when a title opens.

### Scrolling

Use the browser's own scrolling, including its elastic bounce at the ends. No scroll scripts.

## Performance notes

- Large blurs are expensive and can fail to draw on high-resolution screens. Blur only a short strip (260 px in the mockup), at a fixed size, and move it rather than resizing it.
- Fading a blur over sharp content shows a doubled image. Step from a light blur to a heavy one.
- Only animate what is on screen.
- With reduced motion turned on, everything appears without animation.
