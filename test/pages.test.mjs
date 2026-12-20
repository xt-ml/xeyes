import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

test("site config targets the GitHub Pages xeyes kiosk", () => {
  const config = JSON.parse(
    readFileSync(resolve(ROOT, "shadow-claw.config.json"), "utf8"),
  );

  assert.equal(config.branding.siteUrl, "https://xt-ml.github.io/xeyes/");
  assert.equal(config.pwa.id, "/xeyes/");
  assert.equal(config.pwa.scope, "/xeyes/");
  assert.equal(config.pwa.startUrl, "/xeyes/");
  assert.equal(config.webvm.network.provision.netMode, "packages");
  assert.equal(
    config.webvm.network.provision.alpineCacheMirror,
    "https://xt-ml.github.io/xeyes-assets",
  );
  assert.equal(config.webvm.network.runtime.netMode, "off");
  assert.equal(config.webvm.kiosk.exposeWebMcp, true);
  assert.equal(config.theme.stylesheet, "pages/main/theme.css");
});

test("recipe pins the Alpine aarch64 release and package versions", () => {
  const recipe = JSON.parse(
    readFileSync(
      resolve(ROOT, ".well-known/recipes/xeyes.recipe.json"),
      "utf8",
    ),
  );

  assert.equal(recipe.target.distroVersion, "v3.25");
  assert.deepEqual(recipe.target.arch, ["aarch64"]);
  assert.ok(recipe.packages.apk.length > 0);
  assert.ok(recipe.packages.apk.every((pkg) => pkg.includes("=")));
});

test("kiosk shell and X11 surfaces always use the monochrome dark theme", () => {
  const theme = readFileSync(resolve(ROOT, "pages/main/theme.css"), "utf8");

  assert.match(theme, /color-scheme: dark/);
  assert.match(theme, /:root\.light-mode/);
  assert.match(theme, /:root\.dark-mode/);
  assert.match(theme, /shadow-claw\.light-mode/);
  assert.match(theme, /shadow-claw\.dark-mode/);
  assert.match(theme, /--shadow-claw-accent-color: #a3a3a3/);
  assert.match(theme, /--shadow-claw-bg-primary: #000000/);
  assert.match(theme, /--shadow-claw-bg-secondary: #0a0a0a/);
  assert.match(theme, /--shadow-claw-link: #d4d4d4/);
  assert.match(theme, /--shadow-claw-surface-tint: #737373/);
  assert.match(theme, /--shadow-claw-x11-background: #000000/);
  assert.match(theme, /shadow-claw:not\(:defined\)/);
  assert.doesNotMatch(theme, /--shadow-claw-bg-primary: #f5f5f5/);
  assert.doesNotMatch(theme, /color-scheme: light/);
  assert.doesNotMatch(theme, /#(?:0f172a|1e293b|334155|3b82f6|6b9eff|94a3b8)/i);
});

test("VM and X11 tools are enabled initially", () => {
  const config = JSON.parse(
    readFileSync(resolve(ROOT, "shadow-claw.config.json"), "utf8"),
  );
  const expected = [
    "vm_status",
    "x11_list_windows",
    "x11_wait_for_window",
    "x11_screenshot",
    "x11_interact",
  ];

  assert.deepEqual(config.enabledTools, expected);
});

test("fallback page links to in-place kiosk re-entry", () => {
  const page = readFileSync(resolve(ROOT, "pages/main/index.html"), "utf8");
  assert.match(
    page,
    /<a\b(?=[^>]*\bhref\s*=\s*"\/xeyes\/\?kiosk=1")(?=[^>]*\btarget\s*=\s*"_top")[^>]*>\s*the kiosk\s*<\/a\s*>/,
  );
});

test("manifest contains xeyes metadata and raster icons", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(ROOT, "pages/resources/manifest.json"), "utf8"),
  );

  assert.equal(manifest.id, "/xeyes/");
  assert.equal(manifest.scope, "/xeyes/");
  assert.equal(manifest.start_url, "/xeyes/");
  assert.equal(manifest.theme_color, "#000000");
  assert.equal(manifest.background_color, "#000000");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "180x180"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
});

test("xeyes uses custom eye artwork for all published icons", () => {
  const iconsDir = resolve(ROOT, "pages/resources/assets/icons");
  const names = [
    "favicon.svg",
    "favicon.ico",
    "apple-touch-icon.png",
    "48.png",
    "72.png",
    "96.png",
    "128.png",
    "152.png",
    "167.png",
    "180.png",
    "192.png",
    "512.png",
    "1024.png",
  ];

  const svg = readFileSync(resolve(iconsDir, "favicon.svg"), "utf8");
  assert.match(svg, /ellipse/);
  assert.match(svg, /#f8fafc/);
  assert.ok(!svg.includes("#3b82f6"), "template cube artwork must be removed");

  const hashes = new Set();
  for (const name of names) {
    const bytes = readFileSync(resolve(iconsDir, name));
    hashes.add(createHash("sha256").update(bytes).digest("hex"));
  }
  assert.ok(hashes.size >= 8, "raster icons should reflect their dimensions");
});

test("template-only content and demo assets are removed", () => {
  const mainEntries = readdirSync(resolve(ROOT, "pages/main"));
  assert.deepEqual(mainEntries.sort(), ["index.html", "theme.css"]);
  assert.deepEqual(
    readdirSync(resolve(ROOT, "pages/resources/assets/screenshots")),
    ["xeyes-screenshot.png"],
  );
});
