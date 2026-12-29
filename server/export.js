// Writes a static copy of the site to site/, for hosts without Node (GitHub Pages).
//   npm run export                     site at the root of a domain (<user>.github.io)
//   npm run export -- /LaurenPortfolio site under a sub-path (<user>.github.io/LaurenPortfolio)
//
// Runs the real server and saves its responses, so both versions stay the same.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "site");
const CLIENT_DIR = path.join(__dirname, "..", "client", "dist", "wwwroot");
const PORT = process.env.EXPORT_PORT || 3999;
const ORIGIN = `http://localhost:${PORT}`;
const trimmed = (process.argv[2] || "").replace(/^\/+|\/+$/g, "");
const BASE = trimmed ? `/${trimmed}/` : "/";

async function get(url) {
  const res = await fetch(ORIGIN + url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function save(rel, data) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

const assets = new Set();

// Collects every /img/ and /media/ address and points it at BASE.
function rebase(value) {
  if (Array.isArray(value)) return value.map(rebase);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rebase(v)]));
  }
  if (typeof value === "string" && /^\/(img|media)\//.test(value)) {
    assets.add(value);
    return BASE + value.slice(1);
  }
  return value;
}

async function saveApi(url) {
  const data = JSON.parse(await get(url));
  save(url, JSON.stringify(rebase(data)));
  return data;
}

async function exportSite() {
  fs.rmSync(OUT, { recursive: true, force: true });
  // GitHub Pages compresses files itself, so skip the .br/.gz copies.
  fs.cpSync(CLIENT_DIR, OUT, { recursive: true, filter: (f) => !/\.(br|gz)$/.test(f) });

  const nav = await saveApi("/api/nav.json");
  await saveApi("/api/home.json");
  const slugs = nav.tabs.map((t) => t.slug).filter(Boolean);
  for (const slug of slugs) await saveApi(`/api/tabs/${slug}.json`);

  for (const url of assets) save(decodeURIComponent(url), await get(url));

  const html = fs.readFileSync(path.join(CLIENT_DIR, "index.html"), "utf8");
  if (!html.includes('<base href="/" />')) throw new Error("No <base href> found in index.html");
  const page = html.replace('<base href="/" />', `<base href="${BASE}" />`);
  // <slug>.html answers at /<slug>; 404.html answers everything else.
  for (const name of ["index", "404", ...slugs]) save(`${name}.html`, page);
  save(".nojekyll", ""); // otherwise GitHub hides the _framework folder

  console.log(`Exported ${slugs.length + 1} pages and ${assets.size} media files to site/ (base ${BASE})`);
}

const server = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  env: { ...process.env, PORT },
  stdio: ["ignore", "pipe", "inherit"],
});

const ready = new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("running at") && resolve());
  server.on("exit", () => reject(new Error(`Server stopped; is port ${PORT} in use?`)));
});

ready
  .then(exportSite)
  .catch((err) => {
    console.error(`Export failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
