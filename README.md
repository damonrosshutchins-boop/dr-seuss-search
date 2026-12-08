# Dr. Seuss Search

> **Current Games Library (November 7, 2026): console titles + WASM.RIP ports.**
> The AI-made Retro Arcade (22 mini-games), Offline Arcade (five games),
> and combined offline hub remain deleted. NES/N64/PS1 homebrew is
> still available alongside a new standalone-in-menu **WASM.RIP Games**
> category with all 43 browser-port entries from the community's
> public games.json snapshot.
> 24 famous commercial Nintendo 64 titles are listed under
> **Famous N64 Classics** with links to Nintendo's official collection;
> these are **not free browser ROMs**. Playing through Nintendo's
> service requires supported Nintendo hardware and a
> Nintendo Switch Online + Expansion Pack membership.
> The separate PC VM feature and its DOS games are unchanged.
> Some older sections below document historical features now retired.
>

A whimsical, fully static web proxy built on [Scramjet](https://github.com/MercuryWorkshop/scramjet) by Mercury Workshop. It runs entirely in your browser and is hosted on GitHub Pages.

**Live site:** https://damonrosshutchins-boop.github.io/dr-seuss-search/

## How it works

- **Scramjet 1.1.0** (the latest stable release) rewrites and sandboxes pages inside a service worker (`sw.js`).
- **bare-mux** routes the worker's traffic to a transport (**libcurl** by default, **epoxy** optional).
- The transport tunnels requests through a **Wisp** WebSocket relay. GitHub Pages can only serve static files, so the site uses the public relay `wss://wisp.mercurywork.shop/` by default. You can change it in **Settings**.

## Features

- Search or enter a URL (Brave by default; Bing, Google, and DuckDuckGo are also available)
- Browser bar with back, forward, reload, home, an editable address bar, and fullscreen
- Quick-link tiles
- Settings: search engine, transport, Wisp server, and an about:blank cloak
- Live Wisp relay health indicator
- **Built-in VM ("The Thing-a-ma-VM")**: a full x86 virtual machine that runs in your browser using [v86](https://github.com/copy/v86) (WebAssembly)
  - Bundled systems: Buildroot Linux, Linux 4 (live CD), KolibriOS, FreeDOS
  - Boot your own `.iso` or `.img` file from your device (ISO = CD, small images = floppy, larger images = hard disk)
  - Memory picker, Ctrl+Alt+Del, mouse lock, pause/resume, restart, power off, screenshot, fullscreen
- **Game Arcade**: a DOSBox gaming VM powered by [js-dos](https://js-dos.com) with Sound Blaster 16 audio and max CPU cycles
  - Bundled: DOOM, Heretic and Quake (shareware episodes), Tyrian 2000 (freeware), Digger
  - Play your own DOS game from a `.jsdos` or `.zip` bundle
- **Better fullscreen** for both VMs: the whole VM goes fullscreen with an auto-hiding floating toolbar, keyboard lock in Chromium browsers (hold Esc to exit) so game keys are not stolen by the browser, and a soft-fullscreen fallback on iPhone/iPad
- **Scaling modes**: Fit (smooth), Pixel (crisp integer scaling) and Stretch
- **Games section** on the home page with links to GeForce NOW and now.gg (these open directly in a new tab, since cloud-gaming streams use WebRTC and cannot run through the proxy)

## Self-hosting a Wisp relay (recommended)

Public relays are shared by many people, so search engines often show captchas. Running your own relay fixes that. For example, use [wisp-server-node](https://github.com/MercuryWorkshop/wisp-server-node) or [wisp-js](https://github.com/MercuryWorkshop/wisp-js) on any VPS, Render, Fly.io, or similar host. Then paste its `wss://.../` address into Settings.

## Run locally

```sh
python3 -m http.server 8080
# open http://localhost:8080
```

## Updating Scramjet

The files in `scram/`, `baremux/`, `libcurl/`, and `epoxy/` are copied from the npm packages `@mercuryworkshop/scramjet@1.1.0`, `@mercuryworkshop/bare-mux@2.1.9`, `@mercuryworkshop/libcurl-transport@1.5.2`, and `@mercuryworkshop/epoxy-transport@2.1.29`.

## VM files

`vm/libv86.js` and `vm/v86.wasm` come from the `v86@0.5.473` npm package (BSD-2-Clause; see `vm/LICENSE-v86`). The BIOS files (SeaBIOS, VGABIOS) are from the v86 repo. The OS images in `vm/images/` are free/open-source images published by the v86 project at copy.sh.

## Arcade files

`vm/jsdos/` is js-dos 8.5.3 (GPL-2.0), wrapped in a function so its globals do not clash with the page. The game bundles in `vm/games/` were built from the official shareware releases of DOOM 1.9, Heretic 1.2 and Quake 1.06 (id Software and Raven allow these to be freely distributed), the Tyrian 2000 freeware release, and the js-dos Digger sample bundle.

## License

AGPL-3.0, the same license as Scramjet. "Dr. Seuss Search" is a fan-made name and is not affiliated with Dr. Seuss Enterprises.



## Choosing a Wisp relay
In Settings, choose a preset Wisp relay or enter a custom secure `wss://` URL.
The selector includes `anura.pro`, `wisp.mercurywork.shop`,
`motor-cycle-part.org`, `mages.io`, `lichology.com`,
`definitelyscience.com`, and `wisp.terbiumon.top`.
Use **Test selected relay** to check a WebSocket Wisp handshake before saving.
Endpoints are candidate addresses provided by the site owner, not guarantees of
availability or compatibility. After saving, the selected relay is remembered in
the browser and applied to the Scramjet transport, including when the default
browsing engine is Seuss Browser. No automatic multi-relay probing occurs.


## Transport choices (existing modules)

Settings now has four choices backed by the two locally installed Wisp
transports, libcurl and Epoxy: libcurl (with its existing Epoxy startup
fallback), Epoxy only, Automatic libcurl-then-Epoxy, and Automatic
Epoxy-then-libcurl. Automatic entries are fallback strategies rather than
new transports. They try one other bundled module only if initialization
fails, never switch Wisp servers, and do not override website restrictions.
The saved preference is not overwritten by fallback. Network availability
and compatibility with external websites are not guaranteed.


## Primary and optional fallback Wisp

The current site already includes BareMux with two supported Wisp transports
(libcurl and Epoxy). Settings now provides a saved **primary Wisp relay**
(the existing `settings.wisp` field) and a separate, optional
**fallback Wisp relay** (`settings.fallbackWisp`, disabled by default).

When a fallback is configured, Scramjet performs a short WebSocket/Wisp
protocol handshake check on the primary before configuring BareMux. If it
fails, the site checks the fallback once and uses it for this session only
when it provides a valid handshake. The configured primary is never
overwritten. If both fail, the site reports the handshake failures.
Without a fallback, previous startup behavior is unchanged. Tests are
on-demand or performed when configuring the browser, not periodic scanning.
The two distinct Settings buttons let you test each address directly.
Transport initialization and successful handshakes are not guarantees a
remote website will load. Site-domain permission checks remain active.

**Service worker limitation:** BareMux is a transport selection API; it
does not replace Scramjet's request-intercepting service worker. The
existing Seuss Browser mode does not use a worker or Wisp, but ordinary
iframe restrictions still apply. This change does not remove Scramjet's
service worker, add a workerless proxy, or circumvent network controls.


## Optional Custom Loader (CORS HTML mode)

**Settings → Browsing engine → Custom Loader** is a separate, opt-in
worker-free HTML viewer. It uses the browser's normal HTTPS `fetch()`
with `mode: "cors"`, omitted credentials/referrers, and rejected
redirects. Only pages that **explicitly permit cross-origin reads** can
load; it does not replace Scramjet or guarantee compatibility.

The loaded HTML is reduced to a safe, readable set of elements. Basic
links and same-origin images/stylesheets receive absolute URLs, while
original scripts, forms, embedded frames, and active content are removed.
A nonce-authorized navigation controller operates inside an opaque-origin,
CSP-restricted iframe; every requested navigation is checked against
Seuss Search's existing website access policy. Internal tabs, browsing
history, reload, and useful failure messages are supported. Requests time out after
15 seconds, and downloaded HTML is capped at 1.5 MB even when the server does
not send a Content-Length header. Responsive image `srcset` and common lazy
image attributes are supported when their URLs stay HTTPS and same-origin.
The viewer also preserves static picture fallbacks, semantic article elements,
same-origin audio/video with user controls, responsive viewport metadata,
safe body/html CSS classes, and relative CSS URLs resolved
against the original HTTPS page rather than the GitHub Pages host (including
permitted same-origin `<base href>` declarations). In-page anchors scroll
without refetching, and a limited number of inline body styles are retained.
A JavaScript-only empty page now displays a clear explanation. Back/Forward
history moves only after a page successfully loads. These are best-effort
HTML-reading improvements, not a replacement for the site's JavaScript engine.

The new mode does not require a service worker and does not use BareMux
or Wisp. Traffic is **not concealed or tunneled**: the browser and
network provider can still observe connections to permitted sites.
The original Scramjet transport and primary/fallback Wisp settings
remain available and unchanged.


## Verified admin-only temporary Wisp relay

Settings includes an optional **Admin Relay Session** area, visible only
after the existing `site_check_admin` permission is confirmed by the
site's server. An admin may enter a trusted `wss://` relay used by the
already-bundled Scramjet/BareMux transport. The choice lives only in page
memory, is not written into saved settings, is rechecked on activation,
and is cleared on site access changes or closing the page.

A failing private relay stops with a clear message rather than silently
switching to a public relay. It does **not** affect the worker-free
CORS Custom Loader, skip any domain moderation, or remove Scramjet's
service worker. Neither this UI nor the Wisp protocol conceals traffic
from the browser, local network, or relay operator; it is not anonymity
or covert browsing technology. Normal account users retain the
existing non-admin Scramjet and Wisp settings.


## Play offline: Games Library

Open **Games → Enable offline access** while connected. This installs/updates
the existing same-origin service worker and caches only two local HTML pages:
\`offline-arcade.html\` and \`offline-pack.html\`. These remain available at
their direct URLs without Wi-Fi after the browser finishes saving them and
while the browser retains its cached site data. The Custom Loader is unchanged.

**Always-offline built-in games (five):** Snake, Merge Tiles, Paddle Rally,
Memory Match, and 15 Puzzle. They have no external assets, and the standalone
\`offline-arcade.html\` can also be downloaded as a single HTML file and opened
locally without any service worker.

The **352-game HTML catalog** does not automatically download 352 large files.
Open \`offline-pack.html\`, select a game, and choose **Save offline** while
online. Each explicitly saved HTML file is kept in IndexedDB on that device.
Select **Saved only** to see which are available. Unavailable storage, quota
limits, network services embedded in some HTML games, and sandbox restrictions
mean individual game compatibility is not guaranteed. Clearing website data
deletes those saved copies; a browser/profile change does not transfer them.

Other remote-hosted games (including Green Eggs and Ham collection, multiplayer
games, cloud games like GeForce NOW/now.gg) still require an internet connection.
No third-party games, videos, or copyrighted external game assets are mirrored
into this GitHub Pages repository. The offline page cache does not proxy traffic
or alter Scramjet routing.


## Retro Arcade & Emulators (no ROMs or setup)

Open **Games → Retro Arcade & Emulators**. Two subcategories:

- **Offline Arcade**: 22 new original, self-contained arcade-style mini-games
  from \`retro-arcade.html\`, plus five games already in \`offline-arcade.html\`.
  Both pages are standalone and use no external assets or services. Use
  **Enable offline access** while online or download the single HTML file.
- **Ready-to-Play Emulators**: js-dos/DOSBox with Digger, Tyrian 2000,
  DOOM shareware, Heretic shareware, and Quake shareware (all already
  bundled in \`vm/games/\`), and the existing FreeDOS and KolibriOS v86 images.
  \`dos-arcade.html\` is a dedicated launcher that does not require a
  manual ROM/BIOS upload, login with a third-party vendor, or game setup.
  The existing VM emulator is also available from the site's VM button.

To run the DOS arcade **without internet**, choose **Prepare DOS games for
offline play** once while online. It caches the first-party DOSBox runtime,
five game bundles, and emulator launcher (roughly 23 MB). Offline support
still depends on the browser retaining its CacheStorage data; browsers may
evict it. Some browser/iframe setups may restrict WebAssembly workers.

The new retro-style games are original implementations of arcade mechanics,
not copies of commercial ROMs or artwork. We do not supply game console ROMs
that would otherwise need to be acquired or configured.


## NES, Nintendo 64 and PlayStation 1 emulator games

NES LJ65 also appears in the Offline Arcade subcategory, bringing its directly
launchable offline games from 27 to **28**.

A **Console Games** subcategory is available under **Games → Retro Arcade &
Emulators**, and the main Games grid also links to a standalone
\`console-emulators.html\` page.

- **NES LJ65**: \`nes-homebrew.html\` is a complete MIT-licensed, single-file
  NES emulator adapted from TrevorS/nes.html with its included LJ65 homebrew
  game by Damian Yerrick. It launches automatically and needs **no internet,
  ROM file or BIOS**; save the HTML file to use independently of site caching.
- **NES 2048**: a free MIT-licensed NES homebrew from the
  Mylittlestories/recalbox-os-web free-games collection, launched with
  EmulatorJS/FCEUmm. Requires first-time online loading of the core and ROM.
- **Nintendo 64**: **Kumi-Daiko Beatoff 64**, a CC0 homebrew game-jam
  cartridge by Team Riistahillo, launched in EmulatorJS/Mupen64Plus Next.
  Requires first-time online loading. Compatibility varies by browser/device.
- **PlayStation 1**: the official [PSoXide browser demo disc](https://bonnie-studios.itch.io/psoxide)
  supplies real homebrew PS1 games and runs without manual BIOS/game uploads,
  **but requires internet** and may refuse iframe embedding. A separate
  open-source PSX test program can be attempted using EmulatorJS/PCSX ReARMed;
  it is a diagnostic, not a complete PS1 game, and BIOS-free compatibility
  is not guaranteed.

The source ROM assets for the last three EmulatorJS demos are requested from a
fixed revision of Mylittlestories/recalbox-os-web; they are *not copied into
this repository*. The official EmulatorJS assets come from its stable CDN.
**Prepare offline console files** explicitly downloads the relevant browser
emulation assets and the pinned sample programs into service-worker CacheStorage.
The current offline cache covers a fixed allowlist of public, licensed files.
It does not proxy arbitrary websites or copy commercial cartridge/disc images.
Offline WASM boot after caching is experimental and may fail if a core requests
an uncached dependency, the upstream server lacks CORS, or the browser clears
site storage. The PSoXide externally hosted demo remains online-only.


## Additional no-setup NES, N64 and PS1 games (November 2026)

The Console Games subcategory and `console-emulators.html` now expose 45
launchable game/demo **entries**: 18 NES, 17 N64 and 10 PS1.
This entry count includes several **minigames within shared cartridges/discs**,
not 45 different downloadable ROM files. All entries avoid user-provided ROM
files and manual BIOS setup. Some use the developer's own browser player.

### NES

Three additional free NES cartridges are preselected for EmulatorJS:
**Nova the Squirrel**, **Alter Ego**, and **Spacegulls**, sourced from the
previously used free-homebrew collection (pinned GitHub revision). Thirteen
other NES games use their authors' original browser-playable itch.io pages,
including **Retropia**, **Stallar**, **MIROH**, **Doppel Effect**, **Anomalisa**,
**SnailNES**, **Slide-o-Snake**, **DWAMBO**, **Jack and the Candy Corn**,
**8-Bit Diner**, **Muncher Runner**, **Droll Ball** and
**Penguin: Sokoban Adventure**. Those pages require Wi-Fi and may not allow
iframe embedding; the launcher includes a direct-author-site fallback.

### Nintendo 64

**N64brew Game Jam 2024** is an official community N64 ROM containing 20
minigames. Fifteen of its minigames appear as searchable catalog entries to
help players find them. They all open the **same** 2024 cartridge, then the
player must select their choice in its menu. The official 1.2.1 release is
linked, *not* copied into this repo. The cartridge was built with Libdragon,
and the browser's Mupen64Plus Next core may not support it. These N64 entries
are marked **experimental**, not guaranteed playable, and are deliberately
excluded from the offline asset-preload routine.

### PlayStation 1

Eight more entries describe games inside the creator-hosted **PSoXide Demo
Disc**: NitroXide, VoXide, both Celeste Classic titles, PSoXide Breakout,
PSoXide Pong, PSoXide Space Invaders and GH-PSX. Selecting an entry opens
the same official browser demo disc; choose the named game from the disc's
carousel. These are not eight separately auto-booted PS1 files. No proprietary
Sony BIOS is supplied. Internet access is required for these games.

**Caching:** "Prepare offline console files" adds only the three newly
preselected NES homebrew cartridges to the existing fixed allowlist. The
NES LJ65 standalone HTML remains the reliably fully offline option. All
other browser-console gameplay depends on upstream availability, browser
support, CORS rules or compatibility with the emulation core.


## DuckDuckGo Custom Loader search and offline retro launch fix

When **Browsing engine → Custom Loader** is selected, entering plain search
terms opens a **DuckDuckGo** search pane instead of the native Seuss Search
(Wikipedia) results. The pane offers the genuine DuckDuckGo results URL and
an optional browser-framed preview. DuckDuckGo can reject embedding; this
change cannot override CORS, CSP or X-Frame-Options. Direct HTTPS URL loading
through Custom Loader still uses the existing limited CORS HTML viewer.
Other browsing modes retain their selected search engines and previous behavior.

First-party offline game files now launch in dedicated internal site tabs
**without going through the external-site iframe/network-policy route**.
The external game browsing path and site rule checks are unchanged. Trusted
first-party game HTML keeps its native origin, which is needed for indexed
storage and offline game asset loading.

The new standalone `offline-games.html` hub links to **28 built-in offline
retro/homebrew games**. To use it with Wi-Fi turned off, visit Games →
**Enable offline access** while connected, then **bookmark
`offline-games.html` directly**. This caches seven trusted first-party
game/menu pages, and the service worker serves them cache-first. Browsers
can evict cached data; downloading the individual standalone arcade HTML
files is more reliable. The full authenticated Seuss Search home page is
not promised to work offline, because login requires online services.


## VM graphics, N64 emulator loader, DuckDuckGo embedding (November 2026)

**v86 graphics:** The v86 adapter owns the canvas visibility, pixel buffer
dimensions and text/graphics mode. VM UI code no longer forces `display:block`
or caps video canvas width/height after screen-set-size or emulator-ready.
This fixes the reported double-scaling and overlapping text/graphics mode
artifacts. The outer VM viewport alone is fitted when the window is resized,
and only when the scale actually changes. VM pixel/fit/stretch controls
remain available. If an individual guest's VGA driver is incompatible, this
CSS-level fix cannot solve that guest-side issue.

**EmulatorJS N64:** The official GPLv3 loader from EmulatorJS/EmulatorJS
(`data/loader.js`) is now included as `emujs-loader.js`. The first script is
served directly from GitHub Pages rather than fetched from the EmulatorJS CDN,
so a blocked loader request no longer triggers the misleading "game
incompatible" message. EmulatorJS's heavier JavaScript/WASM core and the
freely offered homebrew cartridge still come from their original external
hosts; browser support and connectivity are required. In the console player,
an **N64 compatibility graphics** retry launches the alternative documented
parallel-n64 core with legacy core preference on a fresh page. Lifecycle
messages distinguish local loader errors, missing remote runtime, emulator
ready, and a started game. Compatibility is not guaranteed, especially for
Libdragon N64 game-jam cartridges.

The loader uses the upstream EmulatorJS GNU GPL v3 license. A full copy
is included in `EMUJS-GPLv3-LICENSE.txt`, and the upstream source is at
https://github.com/EmulatorJS/EmulatorJS/blob/main/data/loader.js .
The optional console cache now stores the new local loader instead of the
previous external loader script. No new paid services or proprietary ROMs.

**DuckDuckGo Custom Loader:** DuckDuckGo's official results page refuses
embedding through ordinary frames. The previous embedded preview and
"retry in another in-site iframe" button were removed, because they always
show a browser error on clients where framing is prohibited. The native
Custom Loader DuckDuckGo search now presents the real search URL as a direct
link that opens the official search site. It does **not** purport to implement
GUST's separate WebAssembly HTTP-over-Wisp transport or evade browser
embedding rules; the site's existing domain policy check stays in place.


## DOS Arcade startup and graphics repair

The VM DOS Game Arcade and the dedicated dos-arcade.html player now wait for js-dos's documented ci-ready event before announcing that a game is running. The former code reported success immediately after calling Dos(), even if the WASM backend had not started.

Canvas rendering is now the default instead of WebGL. Both interfaces have a compatibility retry that disables the emulator worker for browsers that cannot start it, while the VM also offers a dedicated-player button. Startup timeouts and errors are visible. The player viewport has a minimum size; changing games waits for the previous emulator to stop.

All preloaded game bundles remain unchanged. The offline HTML service-worker cache is now version 3, with v2 and v1 fallbacks, so the revised dedicated page is installed when online. No new ROM files or paid services are needed.

Implementation is verified by simulated DOM, event, and cache checks; actual WebAssembly playback on a user's device still requires a live browser test.


## Super Mario and other externally hosted game launch fixes (November 2026)

The Game Library's Super Mario 64 (SM3DAS 64) tile still points to the
maintainer's actual browser build at
`https://heyitsheart.github.io/sm3das/64/`. Its HTML loads an Emscripten
WebAssembly module from the same host. The generic Seuss Browser previously
sandboxed **every** remote site with an opaque origin. That turns the game's
normal same-origin `.wasm` / saved-data requests into cross-origin requests,
which can break its startup. The site now enables `allow-same-origin`
**only for explicitly selected curated external game URLs** opened from the
Games Library. Ordinary browsing, search results, the Custom Loader, and
other arbitrary websites retain the restrictive sandbox. An external
game still runs on its own cross-origin, not on Seuss Search's origin.

Every remote game tile in both the main Games Library and Green Eggs and Ham
now offers a visible **Play on original website** fallback when a host
rejects embedding or the embedded game requires browser features blocked by
its publisher. The fallback checks the same account and destination policy
**on click** before navigating in the current browser tab; it does not
silently check every linked domain at startup. Existing admin block rules
continue to apply. The Mario Kart PC button was corrected from a track/editing
URL to the current official Mario Kart PC home page.

This code-level change addresses the known opaque-origin WebAssembly failure
class, but it cannot guarantee that every independent third-party game
server works, supplies game assets, supports the user's device, or permits
framing. No commercial ROM files are copied or rehosted.


## November 2026 — More game compatibility fixes

- **Curated browser games:** Back and Forward restore the game-compatible
  iframe origin settings stored with each previously launched history entry.
  Ordinary browsing stays in its more restrictive sandbox.
- **SuperTux:** The Games Library now uses the official browser-game chooser
  instead of depending on one hard-coded release link.
- **N64/PS1 collections:** Choosing a minigame inside a shared N64 cartridge
  or PS1 demo disc retains the selected title in the URL and when retrying
  the N64 graphics core. The player still requires choosing the game from
  the cartridge/disc menu itself.
- **352-game catalog:** The iframe `load` event is no longer presented as
  proof of successful gameplay when it could represent a blocked/error page.
  The status provides an accurate local-copy troubleshooting option.
- The first-party HTML game cache is versioned to **v4**, retaining previous
  v3, v2 and v1 pages as offline fallbacks. This ensures modified game HTML
  can replace older cached copies after deployment.

These are verified code changes, not an assertion that all third-party
games work in real browsers. Independent game hosts and WebAssembly support
can still prevent gameplay. No third-party game assets were copied.


## Removal: AI-made arcade and console-only Games Library

The following standalone homemade mini-game pages were **deleted**:
`retro-arcade.html` (22 original/AI-assisted arcade-style mini-games),
`offline-arcade.html` (five original browser mini-games), and
`offline-games.html` (their combined index). Their obsolete Retro Arcade
and Green Eggs & Ham sections, non-console Games tiles, and former
`retro-ui.js` controller were also removed from the main Games menu.
The separately maintained PC **VM** and DOS games are still available
in the VM section; the unrelated 352-file HTML pack remains in Git history
and its original standalone file, but is no longer advertised as a retro
console collection.

**Playable/experimental console area:** Only games actually built for NES,
Nintendo 64 and PlayStation 1 remain in the console browser. The existing
community-hosted Super Mario 64 port is linked without copying its
copyrighted assets. NES LJ65 remains fully self-contained. Emulated N64
homebrew and PS1 demo-discs may not work in every browser.

**Official N64 classics:** 24 widely recognizable Nintendo 64 titles
(including Mario Kart 64, Super Mario 64, Zelda: Ocarina of Time,
Banjo-Kazooie, Pokémon Stadium and Paper Mario) now appear in a separate
official-access tab. Each opens Nintendo's N64 Classics page, **not** a
playable ROM. Nintendo Switch Online + Expansion Pack on compatible
Nintendo hardware is required for official gameplay. Source:
https://www.nintendo.com/us/store/products/nintendo-64-nintendo-classics-switch/

The first-party worker now only caches the remaining console pages and
the standalone PC DOS player, and removes the three retired homemade
pages from older browser cache versions when it activates.


## WASM.RIP Games category (November 7, 2026)

The main **Games** dialog now contains a dedicated **WASM.RIP Games**
category, distinct from the existing NES/N64/PS1 console categories.
It includes **all 43 unique game URLs** from the wasm.rip community's public
`games.json` source, including **17 featured** entries (not just the
homepage's default Featured filter). This is a dated snapshot of:
https://github.com/wasmdotrip/wasm.rip/blob/main/games.json

- The category has a search by title/porter and All/Featured filter.
- Clicking a card uses the existing Seuss Browser site-tab launcher,
  explicitly applying the account and destination-policy checks before
  loading a third-party game. No blanket third-party proxy or policy
  exception was added.
- Every game card also offers **Play on original website** as a fallback,
  guarded by the same account/site policy check before navigation.
- 41 entries use URL paths under `https://wasm.rip/`; the source list's
  two externally hosted entries, Kerbal Space Program and Horsey Game,
  keep their original provider URLs.
- The site **only links to the remote ports**. No game files, executable
  payloads, third-party scripts, or proprietary artwork were copied into
  this repository. Rights to third-party commercial game ports were not
  independently verified.
- The original AI-made offline mini-games remain deleted. The PC VM and
  genuine NES/N64/PS1 programs are unchanged.
- A game may fail when its provider rejects framing, needs additional
  browser features, downloads large assets, changes its link, or requires
  online services; the presence of a catalog tile is not a live gameplay
  guarantee. The source catalog may also be updated after this snapshot.

No paid service or account migration is needed.


## WASM.RIP proxy launch reliability update

**All 43 WASM.RIP cards now default to the existing Scramjet rewriting
proxy**, rather than the ordinary Seuss Browser native external iframe.
The initial game URL is still checked by the site's account/site policy
before a Scramjet frame starts, and subsequent proxy navigations retain
the existing policy checks. This fix uses the site's **existing Wisp
transport**, not a new tunnel, relay or service.

- Game frames request ordinary game capabilities (fullscreen, autoplay,
  gamepad); existing Scramjet sandbox/rewriting is otherwise unchanged.
- Cards offer a **Try direct embed (no proxy)** fallback, plus the original
  site's link. A separate small toolbar on proxied game tabs also offers
  Retry proxy, Try direct embed and Original game website.
- All fallback navigations retain the same account and site-policy checks.
- Upstream verified: the source `wasmdotrip/wasm.rip` Git tree contains
  all 41 local `games.json` entrypoint HTML files; the other two game
  entries link to external providers. Paths are not a guarantee of working
  game assets or runtime playability.
- The proxy cannot guarantee all 43 games: external server outages, very
  large WebAssembly assets, WebSockets/WebRTC, cross-origin isolation,
  third-party APIs or unusual browser engines may still fail. The website
  doesn't fetch or rehost third-party game files and no unlicensed game
  assets were added. Live browser play still needs to be tested.

## Seuss Talk screen sharing (December 2026)

A Seuss Talk video call can now share a screen. Calls already negotiate one video
slot per participant, so **Share screen** swaps the display capture into that slot
with `replaceTrack` and **Stop sharing** clears it. Neither needs a new offer/answer
exchange, and starting a share turns the camera off, so the two are never live at the
same time and nothing keeps capturing behind a share.

- The share ends by itself on the browser's own "Stop sharing" bar, on the room
  owner muting the participant, on leaving the call, and on switching away from the
  Seuss Talk tab.
- Participants see the screen letterboxed (`object-fit: contain`) and labelled
  "· screen"; a participant who joins mid-share is told over the existing voice
  channel, so the tile is not mistaken for a camera.
- Screen sharing is opt-in, video only, and leaves the microphone track untouched.
  It needs HTTPS (or localhost) and a browser that implements `getDisplayMedia`.

Verified locally by syntax, DOM wiring and the join-first guard; a real
two-participant share still needs a live session with two accounts and a display
to capture.
