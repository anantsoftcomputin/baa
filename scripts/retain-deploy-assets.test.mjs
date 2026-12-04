import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, access, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { assetPaths, retainAssets } from "./retain-deploy-assets.mjs";

test("retention accepts static runtime assets and rejects path traversal", () => {
  assert.deepEqual(assetPaths({ entrypoints: [], files: { main: "/static/js/main.old.js", map: "/static/js/main.old.js.map", html: "/index.html" } }), ["/static/js/main.old.js"]);
  assert.throws(() => assetPaths({ entrypoints: [], files: { main: "/static/../../outside.js" } }), /Unsafe/);
});

test("retains old lazy chunks from the published release and its predecessor", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "baa-assets-"));
  const original = global.fetch;
  const manifest = version => ({ entrypoints: [`static/js/main.${version}.js`], files: { main: `/static/js/main.${version}.js`, chunk: `/static/js/${version}.chunk.js` } });
  try {
    await writeFile(path.join(directory, "asset-manifest.json"), JSON.stringify(manifest("new")));
    global.fetch = async input => {
      const url = new URL(input);
      if (url.pathname === "/asset-manifest.json") return Response.json(manifest("current"));
      if (url.pathname === "/asset-history.json") return Response.json({ versions: [manifest("older"), manifest("oldest")] });
      return new Response(`/* ${url.pathname} */`, { headers: { "Content-Type": "application/javascript" } });
    };
    await retainAssets({ source: "https://example.test", buildDirectory: directory });
    await access(path.join(directory, "static/js/current.chunk.js"));
    await access(path.join(directory, "static/js/older.chunk.js"));
    await assert.rejects(access(path.join(directory, "static/js/oldest.chunk.js")));
    const history = JSON.parse(await readFile(path.join(directory, "asset-history.json"), "utf8"));
    assert.equal(history.versions.length, 2);
  } finally { global.fetch = original; await rm(directory, { recursive: true, force: true }); }
});

test("refuses HTML fallback responses masquerading as JavaScript", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "baa-assets-"));
  const original = global.fetch;
  try {
    await writeFile(path.join(directory, "asset-manifest.json"), JSON.stringify({ entrypoints: ["new.js"], files: {} }));
    global.fetch = async input => {
      const url = new URL(input);
      if (url.pathname === "/asset-manifest.json") return Response.json({ entrypoints: ["old.js"], files: { main: "/static/js/old.js" } });
      return new Response("<html>SPA</html>", { headers: { "Content-Type": "text/html" } });
    };
    await assert.rejects(retainAssets({ source: "https://example.test", buildDirectory: directory }), /Invalid retained asset/);
  } finally { global.fetch = original; await rm(directory, { recursive: true, force: true }); }
});
