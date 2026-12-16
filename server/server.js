const express = require("express");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const CONTENT_FILE = path.join(__dirname, "content.json");
const MEDIA_DIR = path.join(__dirname, "media");
// Output of `dotnet publish` for the Blazor frontend (see package.json "build").
const CLIENT_DIR = path.join(__dirname, "..", "client", "dist", "wwwroot");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".m4v"]);

// Re-read on every request so edits to content.json show up without a restart.
function loadContent() {
  return JSON.parse(fs.readFileSync(CONTENT_FILE, "utf8"));
}

// Everything in media/<tab>/<section>/, sorted by filename, so order is
// controlled by naming files 01-..., 02-..., etc.
function listMedia(slug, sectionId) {
  const dir = path.join(MEDIA_DIR, slug, sectionId);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith("."))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((file) => {
      const ext = path.extname(file).toLowerCase();
      const type = IMAGE_EXT.has(ext) ? "image" : VIDEO_EXT.has(ext) ? "video" : null;
      if (!type) return null;
      return {
        type,
        url: `/media/${encodeURIComponent(slug)}/${encodeURIComponent(sectionId)}/${encodeURIComponent(file)}`,
        alt: path.basename(file, ext).replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " "),
      };
    })
    .filter(Boolean);
}

const app = express();

// ---- API ------------------------------------------------------------------

app.get("/api/nav", (req, res) => {
  const { home, tabs } = loadContent();
  res.json({
    name: home.name,
    tabs: [{ slug: "", label: "Home" }, ...tabs.map((t) => ({ slug: t.slug, label: t.label }))],
  });
});

app.get("/api/home", (req, res) => {
  res.json(loadContent().home);
});

app.get("/api/tabs/:slug", (req, res) => {
  const tab = loadContent().tabs.find((t) => t.slug === req.params.slug);
  if (!tab) return res.status(404).json({ error: "Not found" });
  res.json({
    ...tab,
    sections: tab.sections.map((s) => ({ ...s, items: listMedia(tab.slug, s.id) })),
  });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

// ---- Media + frontend -----------------------------------------------------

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
});
