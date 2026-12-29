const express = require("express");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const PORT = process.env.PORT || 3000;
const CONTENT_FILE = path.join(__dirname, "content.json");
const MEDIA_DIR = path.join(__dirname, "media");
// Resized WebP copies of the photos in media/ (safe to delete; rebuilt on demand).
const CACHE_DIR = path.join(__dirname, ".cache", "img");
// Output of `dotnet publish` for the Blazor frontend (see package.json "build").
const CLIENT_DIR = path.join(__dirname, "..", "client", "dist", "wwwroot");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".heic"]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".m4v"]);

// Longest edge of the web copies. Grid tiles show at ~300-400px, so this stays
// sharp on high-DPI screens while being a fraction of a phone photo's size.
const WEB_MAX_EDGE = 1000;
const WEB_QUALITY = 78;

// Re-read on every request so edits to content.json show up without a restart.
function loadContent() {
  return JSON.parse(fs.readFileSync(CONTENT_FILE, "utf8"));
}

// Filenames straight off a phone (IMG_1234, UUIDs) make poor alt text.
function altFromFilename(base, fallback) {
  const cleaned = base.replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ").trim();
  const looksGenerated = /^(img|dsc|pxl|image)?\s*[\dA-F ]+$/i.test(cleaned) || /[0-9A-F]{8}\s?[0-9A-F]{4}/i.test(cleaned);
  return cleaned && !looksGenerated ? cleaned : fallback;
}

// Everything in media/<tab>/<section>/, sorted by filename, so order is
// controlled by naming files 01-..., 02-..., etc.
function listMedia(tab, section) {
  const dir = path.join(MEDIA_DIR, tab.slug, section.id);
  if (!fs.existsSync(dir)) return [];
  const fallbackAlt = `${tab.title} ${section.label.toLowerCase()}`;
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith("."))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((file) => {
      const ext = path.extname(file).toLowerCase();
      const type = IMAGE_EXT.has(ext) ? "image" : VIDEO_EXT.has(ext) ? "video" : null;
      if (!type) return null;
      const rel = [tab.slug, section.id, file].map(encodeURIComponent).join("/");
      // Photos go through /img (resized WebP); GIFs keep their animation, videos stream as-is.
      const optimise = type === "image" && ext !== ".gif";
      return {
        type,
        url: optimise ? `/img/${rel}` : `/media/${rel}`,
        alt: altFromFilename(path.basename(file, ext), fallbackAlt),
      };
    })
    .filter(Boolean);
}

// ---- Image optimisation ----------------------------------------------------

const inFlight = new Map();

// Returns the path of a resized WebP copy of media/<relPath>, making it if needed.
// The cache key includes the original's mtime, so replacing a photo refreshes it.
async function webCopy(relPath) {
  const src = path.join(MEDIA_DIR, relPath);
  const stat = await fs.promises.stat(src);
  const out = path.join(CACHE_DIR, `${relPath}.${Math.round(stat.mtimeMs)}.webp`);
  if (fs.existsSync(out)) return out;
  if (inFlight.has(out)) return inFlight.get(out);

  const job = (async () => {
    await fs.promises.mkdir(path.dirname(out), { recursive: true });
    const tmp = `${out}.tmp`;
    await sharp(src)
      .rotate() // apply the phone's EXIF orientation
      .resize(WEB_MAX_EDGE, WEB_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: WEB_QUALITY })
      .toFile(tmp);
    await fs.promises.rename(tmp, out);
    return out;
  })().finally(() => inFlight.delete(out));

  inFlight.set(out, job);
  return job;
}

// Make web copies of every photo at startup, a few at a time, so the first
// visitor doesn't wait for them.
async function warmCache() {
  const jobs = [];
  for (const tab of loadContent().tabs) {
    for (const section of tab.sections) {
      const dir = path.join(MEDIA_DIR, tab.slug, section.id);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir)) {
        const ext = path.extname(file).toLowerCase();
        if (IMAGE_EXT.has(ext) && ext !== ".gif") jobs.push(path.join(tab.slug, section.id, file));
      }
    }
  }
  const started = Date.now();
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(jobs.slice(i, i + 4).map((j) => webCopy(j).catch((e) => console.warn(`Could not resize ${j}: ${e.message}`))));
  }
  if (jobs.length) console.log(`Web copies ready for ${jobs.length} photos (${Date.now() - started} ms)`);
}

// ---- TikTok links ----------------------------------------------------------

// Short share links (tiktok.com/t/...) redirect to the full video URL, which
// holds the video id the embedded player needs. Resolved ids are saved so each
// link is only looked up once.
const TIKTOK_CACHE_FILE = path.join(__dirname, ".cache", "tiktok.json");
let tiktokIds = {};
try {
  tiktokIds = JSON.parse(fs.readFileSync(TIKTOK_CACHE_FILE, "utf8"));
} catch {}

const TIKTOK_ID = /tiktok\.com\/@[^/]+\/(?:video|photo)\/(\d+)/;

async function resolveTikTok(link) {
  const direct = link.match(TIKTOK_ID);
  if (direct) return direct[1];
  if (tiktokIds[link]) return tiktokIds[link];
  try {
    const res = await fetch(link, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(8000),
    });
    const id = (res.url.match(TIKTOK_ID) || [])[1];
    if (!id) return null;
    tiktokIds[link] = id;
    fs.mkdirSync(path.dirname(TIKTOK_CACHE_FILE), { recursive: true });
    fs.writeFileSync(TIKTOK_CACHE_FILE, JSON.stringify(tiktokIds, null, 2));
    return id;
  } catch (err) {
    console.warn(`Could not resolve TikTok link ${link}: ${err.message}`);
    return null;
  }
}

// Instagram post/reel links carry their shortcode in the URL, no lookup needed.
const INSTAGRAM_CODE = /instagram\.com\/(?:[^/]+\/)?(reel|reels|p|tv)\/([\w-]+)/;

// Turns a section's "links" list (TikTok and Instagram) into media items. A
// link that can't be resolved still shows up, as a plain "Watch on ..." tile.
async function linkItems(tab, section) {
  const links = section.links || [];
  return Promise.all(
    links.map(async (link) => {
      const ig = link.match(INSTAGRAM_CODE);
      if (ig) {
        const kind = ig[1] === "p" ? "p" : "reel";
        return { type: "instagram", url: link, videoId: `${kind}/${ig[2]}`, alt: `${tab.title} Instagram` };
      }
      if (/tiktok\.com/.test(link)) {
        return { type: "tiktok", url: link, videoId: await resolveTikTok(link), alt: `${tab.title} TikTok` };
      }
      console.warn(`Unsupported link in ${tab.slug}/${section.id}: ${link}`);
      return { type: "link", url: link, videoId: null, alt: `${tab.title} post` };
    })
  );
}

const app = express();

// ---- API ------------------------------------------------------------------

app.get("/api/nav.json", (req, res) => {
  const { home, tabs } = loadContent();
  res.json({
    name: home.name,
    tabs: [{ slug: "", label: "Home" }, ...tabs.map((t) => ({ slug: t.slug, label: t.label }))],
  });
});

app.get("/api/home.json", (req, res) => {
  const { home } = loadContent();
  // The first photo in media/home/about/ shows beside the About Me text.
  const photo = listMedia({ slug: "home", title: home.name }, { id: "about", label: "About" }).find(
    (m) => m.type === "image"
  );
  res.json({ ...home, aboutPhoto: photo?.url ?? null });
});

app.get("/api/tabs/:slug.json", async (req, res) => {
  const tab = loadContent().tabs.find((t) => t.slug === req.params.slug);
  if (!tab) return res.status(404).json({ error: "Not found" });
  const sections = await Promise.all(
    tab.sections.map(async ({ links, ...s }) => ({
      ...s,
      // TikTok links first (in the order listed), then files from the folder.
      items: [...(await linkItems(tab, { ...s, links })), ...listMedia(tab, s)],
    }))
  );
  res.json({ ...tab, sections });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

// ---- Media + frontend -----------------------------------------------------

// Resized WebP version of a photo in media/.
app.get("/img/:slug/:section/:file", async (req, res, next) => {
  const relPath = path.join(req.params.slug, req.params.section, req.params.file);
  const src = path.resolve(MEDIA_DIR, relPath);
  if (!src.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(src)) return next();
  try {
    const file = await webCopy(relPath);
    res.set("Cache-Control", "public, max-age=604800");
    res.type("image/webp").sendFile(file);
  } catch (err) {
    console.warn(`Serving original for ${relPath}: ${err.message}`);
    res.sendFile(src);
  }
});

app.use("/media", express.static(MEDIA_DIR, { maxAge: "1h" }));
app.use(express.static(CLIENT_DIR, { index: false }));

// Page routes: one per tab. Each one serves the Blazor app, which renders
// that tab. Unknown paths get a real 404 instead of the app.
function sendApp(res, status = 200) {
  const index = path.join(CLIENT_DIR, "index.html");
  if (!fs.existsSync(index)) {
    return res
      .status(500)
      .send("Frontend not built yet. Run <code>npm run build</code> in the server folder.");
  }
  res.status(status).sendFile(index);
}

app.get("/", (req, res) => sendApp(res));

app.get("/:slug", (req, res, next) => {
  const known = loadContent().tabs.some((t) => t.slug === req.params.slug);
  if (!known) return next();
  sendApp(res);
});

app.use((req, res) => sendApp(res, 404));

app.listen(PORT, () => {
  console.log(`Portfolio running at http://localhost:${PORT}`);
  warmCache().catch((e) => console.warn(`Cache warm-up failed: ${e.message}`));
});
