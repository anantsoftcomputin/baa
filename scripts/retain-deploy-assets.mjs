/** Keep two preceding releases' static assets for tabs still running old bundles.
 * Run after the production build. All source URLs are public; no tokens are used.
 * --previous-source bootstraps a release whose predecessor did not retain assets.
 */
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

export function assetPaths(manifest) {
  if (!Array.isArray(manifest?.entrypoints) || !manifest?.files) throw new Error("Invalid asset manifest");
  return [...new Set(Object.values(manifest.files))].filter(file => {
    if (typeof file !== "string" || !file.startsWith("/static/") || file.endsWith(".map")) return false;
    const normalized = path.posix.normalize(file);
    if (normalized !== file || file.includes("\\") || file.includes("%") || file.includes("?") || file.includes("#")) throw new Error(`Unsafe asset path: ${file}`);
    return true;
  });
}

async function readRemoteJson(url, optional = false) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30000) });
  if (optional && (response.status === 404 || response.headers.get("content-type")?.includes("text/html"))) return null;
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw new Error(`Cannot read deployment manifest: ${url} (${response.status})`);
  return response.json();
}

export async function retainAssets({ source = "https://bhavansalumniassociation.org", previous = [], buildDirectory = "build" } = {}) {
  const output = path.resolve(buildDirectory);
  const current = JSON.parse(await readFile(path.join(output, "asset-manifest.json"), "utf8"));
  const candidates = [];
  for (const base of [source, ...previous]) {
    const origin = new URL(base);
    if (origin.protocol !== "https:") throw new Error("Asset sources must use HTTPS");
    const manifest = await readRemoteJson(new URL("/asset-manifest.json", origin));
    candidates.push({ manifest, origin });
    const history = await readRemoteJson(new URL("/asset-history.json", origin), true);
    if (history) {
      if (!Array.isArray(history.versions)) throw new Error("Invalid asset history");
      history.versions.forEach(manifest => candidates.push({ manifest, origin }));
    }
  }
  const seen = new Set([current.entrypoints.join("|")]);
  const retained = [];
  for (const candidate of candidates) {
    assetPaths(candidate.manifest);
    const key = candidate.manifest.entrypoints.join("|");
    if (seen.has(key)) continue;
    seen.add(key); retained.push(candidate);
    if (retained.length === 2) break;
  }
  const assets = new Map();
  retained.forEach(({ manifest, origin }) => assetPaths(manifest).forEach(file => assets.set(file, origin)));
  let copied = 0;
  const queue = [...assets.entries()];
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      const [file, origin] = queue.shift();
      const destination = path.join(output, file.slice(1));
      try { await access(destination); continue; } catch { /* Copy missing files only. */ }
      const response = await fetch(new URL(file, origin), { cache: "no-store", signal: AbortSignal.timeout(30000) });
      const type = response.headers.get("content-type") || "";
      if (!response.ok || type.includes("text/html") || (file.endsWith(".js") && !/javascript|ecmascript/i.test(type)) || (file.endsWith(".css") && !type.includes("text/css"))) throw new Error(`Invalid retained asset: ${file} (${response.status}, ${type})`);
      const data = Buffer.from(await response.arrayBuffer());
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, data); copied += 1;
    }
  }));
  await writeFile(path.join(output, "asset-history.json"), JSON.stringify({ versions: retained.map(({ manifest }) => ({ ...manifest, files: Object.fromEntries(Object.entries(manifest.files).filter(([, file]) => assetPaths(manifest).includes(file))) })) }, null, 2));
  console.log(`Retained ${copied} static assets from ${retained.length} preceding releases.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { source: { type: "string" }, "previous-source": { type: "string", multiple: true } } });
  await retainAssets({ source: values.source, previous: values["previous-source"] || [] });
}
