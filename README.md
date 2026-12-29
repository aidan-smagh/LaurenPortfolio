# LaurenPortfolio

Sports media portfolio. The frontend is **C# / Blazor WebAssembly** (`client/`) and the backend is **Express** (`server/`), which serves the tab routes, the content API and the media files.

## Run it

Needs Node 18+ and the .NET 7 SDK.

```bash
cd server
npm install
npm run dev      # builds the C# frontend, then starts http://localhost:3000
```

After the first build, `npm start` runs the server without rebuilding. Rebuild (`npm run build`) after changing anything in `client/`.

## Static export (GitHub Pages)

```bash
cd server
npm run export                      # for <user>.github.io
npm run export -- /repo-name        # for <user>.github.io/repo-name
```

This builds the frontend and writes the whole site to `site/` (not committed here). Publish the contents of that folder. Run it again after any change to content, media or code.

## Tabs (routes)

| Route         | Page                                         |
| ------------- | -------------------------------------------- |
| `/`           | Home: About Me, Equipment & Apps             |
| `/braves`     | Staunton Braves: Photography, Social Content |
| `/jmu-hockey` | JMU Hockey: Photography, Videography, Social |
| `/dc-united`  | DC United: coming soon                       |

Text for every page (bio, equipment, apps, role and summary per tab, accent colors) lives in **`server/content.json`**. Edits show up on refresh, with no rebuild needed.

## Adding photos and videos

Drop files into the matching folder. They appear automatically, sorted by filename, so prefix them `01-`, `02-` … to control order:

```
server/media/home/about/             ← one photo, shown beside About Me
server/media/braves/photography/
server/media/braves/bugaloo/         ← Bugaloo Ball picture (its text is "text" in content.json)
server/media/braves/social/          ← shown inside phone frames
server/media/jmu-hockey/photography/
server/media/jmu-hockey/videography/ ← .mp4 / .mov / .webm
server/media/jmu-hockey/social/
```

Images: jpg, png, webp, gif, avif, heic. Drop in full-size originals: the server makes a resized WebP copy of each photo (max 1000px, ~50 KB) in `server/.cache/` and serves that instead, so pages load fast. Copies are made at startup and whenever a new or replaced photo is first requested; deleting `.cache/` is safe. Videos: mp4, webm, mov, m4v. The filename (minus the number prefix) is used as the alt text, e.g. `03-game-winning-goal.jpg`.

To launch DC United later, set `"comingSoon": false` in `content.json`, give it `sections` like the other tabs, and create its media folders.
