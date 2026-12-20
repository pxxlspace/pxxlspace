// Keeps docs.pxxl.app's index consistent: every nav entry and redirect resolves,
// every internal link and image in a page resolves, and every page is reachable
// from the nav (or listed in HIDDEN with a reason). Run: npm run test:docs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DOCS = fileURLToPath(new URL("../docs/", import.meta.url));
const config = JSON.parse(readFileSync(join(DOCS, "docs.json"), "utf8"));

// Pages that exist on purpose without a nav entry.
export const HIDDEN = new Map([
  ["index", "Mintlify home; the nav starts at introduction"],
  ["changelog", "pointer to pxxl.app/changelog, linked from the navbar"],
]);

// Folders that hold source material, not published pages.
const SKIP_DIRS = new Set(["sources", "node_modules", "images", "logo", "fonts", "snippets"]);

function walkPages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walkPages(full, out);
    } else if (name.endsWith(".mdx") || name.endsWith(".md")) {
      if (["AGENTS.md", "README.md", "LICENSE"].includes(name) && dir === DOCS.replace(/\/$/, "")) continue;
      out.push(relative(DOCS, full).split(sep).join("/").replace(/\.mdx?$/, ""));
    }
  }
  return out;
}

const pageList = walkPages(DOCS).filter((p) => !["AGENTS", "README"].includes(p));
const pages = new Set(pageList.map((p) => "/" + p));
pages.add("/");

const redirects = (config.redirects ?? []).map((r) => [r.source, r.destination]);

function pattern(source) {
  const escaped = source.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("^" + escaped.replace(/:slug\*/g, ".*").replace(/:[a-z]+/g, "[^/]+") + "$");
}

// Mintlify serves these itself.
const GENERATED = new Set(["/llms.txt", "/llms-full.txt", "/sitemap.xml", "/changelog"]);

export function resolves(raw, depth = 0) {
  const path = (raw.split("#")[0].split("?")[0].replace(/\/$/, "")) || "/";
  if (pages.has(path) || GENERATED.has(path)) return true;
  if (/^\/(images|logo|fonts)\//.test(path) || /\.(png|jpe?g|gif|svg|webp|mp4|ico)$/i.test(path)) {
    return existsSync(join(DOCS, decodeURIComponent(path)));
  }
  if (depth > 5) return false;
  for (const [source, destination] of redirects) {
    if (pattern(source).test(path)) {
      return /^https?:\/\//.test(destination) || resolves(destination, depth + 1);
    }
  }
  return false;
}

function navPages(node, out = []) {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => navPages(n, out));
  else if (node && typeof node === "object") {
    for (const key of ["tabs", "groups", "pages", "anchors", "dropdowns", "versions", "languages"]) {
      if (node[key]) navPages(node[key], out);
    }
  }
  return out;
}

const nav = navPages(config.navigation);

test("every nav entry is a page", () => {
  const missing = nav.filter((p) => !pages.has("/" + p));
  assert.deepEqual(missing, []);
});

test("no page is listed twice in the nav", () => {
  const seen = new Set();
  const dupes = nav.filter((p) => (seen.has(p) ? true : (seen.add(p), false)));
  assert.deepEqual(dupes, []);
});

test("every page is in the nav or listed as hidden", () => {
  const inNav = new Set(nav);
  const orphans = pageList.filter((p) => !inNav.has(p) && !HIDDEN.has(p));
  assert.deepEqual(orphans, []);
});

test("every redirect lands on a page", () => {
  const bad = redirects.filter(([, d]) => !/^https?:\/\//.test(d) && !resolves(d)).map(([s, d]) => `${s} -> ${d}`);
  assert.deepEqual(bad, []);
});

test("no redirect hides a real page", () => {
  const shadowed = redirects.filter(([s]) => pages.has(s.replace(/\/$/, ""))).map(([s]) => s);
  assert.deepEqual(shadowed, []);
});

const LINK = /\]\((\/[^)\s]*)\)|href="(\/[^"]*)"|src="(\/[^"]*)"|\]\(https:\/\/docs\.pxxl\.app(\/[^)\s]*)\)|href="https:\/\/docs\.pxxl\.app(\/[^"]*)"/g;

test("every internal link and image resolves", () => {
  const bad = [];
  for (const page of pageList) {
    const file = existsSync(join(DOCS, page + ".mdx")) ? page + ".mdx" : page + ".md";
    const text = readFileSync(join(DOCS, file), "utf8");
    for (const match of text.matchAll(LINK)) {
      const url = match.slice(1).find(Boolean);
      if (!resolves(url)) bad.push(`${file}: ${url}`);
    }
  }
  assert.deepEqual(bad, []);
});

// Paths the dashboard, the website sitemap and old search results still use.
export const LEGACY_PATHS = [
  "/getting-started", "/deployment", "/dashboard-guide", "/dashboard", "/dashboard/getting-started",
  "/dashboard/projects", "/dashboard/integrations", "/dashboard/api-integrations", "/dashboard/account-billing",
  "/dashboard/platform-sections", "/domains", "/quick-fixes", "/quick-fixes/domain-proxy-ssl-settings",
  "/quick-fixes/force-https-www", "/quick-fixes/websocket-support", "/quick-fixes/proxy-waf-rate-limits",
  "/quick-fixes/proxy-access-rules", "/quick-fixes/proxy-headers-maintenance", "/quick-fixes/proxy-upstream-protection",
  "/quick-fixes/ssl-certificate", "/quick-fixes/dns-records", "/quick-fixes/connect-domain",
  "/quick-fixes/after-buying-domain", "/quick-fixes/domain-security", "/quick-fixes/domain-404",
  "/quick-fixes/domain-503", "/quick-fixes/project-port", "/quick-fixes/static-route-404",
  "/quick-fixes/artifact-expired", "/quick-fixes/database-not-visible", "/quick-fixes/oauth-callback",
  "/quick-fixes/oauth-bad-verification-code", "/databases-cron", "/pxxl-toml", "/cdn-proxy", "/frameworks",
  "/github-previews", "/domain-reselling", "/reseller-storefront", "/api", "/deploy/multiple-services",
];

test("old paths still land on a page", () => {
  assert.deepEqual(LEGACY_PATHS.filter((p) => !resolves(p)), []);
});
