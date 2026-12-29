import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import sharp from "sharp";
import { renderBlocks } from "../scripts/render.mjs";
import { runSnapshot } from "../scripts/snapshot.mjs";

const rich = (plain_text, extra = {}) => [{ plain_text, annotations: {}, ...extra }];
const block = (type, text, extra = {}) => ({ id: type, type, [type]: { rich_text: rich(text) }, ...extra });
const page = (slug, { title = slug, date = "2025-01-01" } = {}) => ({
  id: slug,
  url: `https://notion.test/${slug}`,
  properties: {
    Name: { title: rich(title) },
    Slug: { rich_text: rich(slug) },
    Date: { date: date && { start: date } },
    Summary: { rich_text: [] }
  }
});
const fakeNotion = (pages, blocks) => ({
  databases: {
    query: async ({ filter }) => {
      assert.deepEqual(filter, { property: "Publish", checkbox: { equals: true } });
      return { results: pages, has_more: false };
    }
  },
  blocks: { children: { list: async ({ block_id }) => ({ results: blocks[block_id] ?? [], has_more: false }) } }
});

let root;
const realFetch = globalThis.fetch;
const run = (pages, blocks) => runSnapshot({ notion: fakeNotion(pages, blocks), databaseId: "db", root });
const readData = () => fs.readFile(path.join(root, "data/writings.json"), "utf8");

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "writings-"));
  const png = await sharp({ create: { width: 1000, height: 500, channels: 3, background: "red" } }).png().toBuffer();
  globalThis.fetch = async () => new Response(png);
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  await fs.rm(root, { recursive: true, force: true });
});

const image = { id: "img", type: "image", image: { type: "file", file: { url: "https://x.test/a.png" }, caption: rich("Halo [2018]") } };

test("renders nested lists, skips spacers and escapes text", () => {
  const html = renderBlocks([
    block("paragraph", ""),
    block("paragraph", "\na < b\nc\n"),
    block("bulleted_list_item", "one", { children: [block("numbered_list_item", "two")] }),
    block("heading_1", "Next")
  ]);
  assert.equal(html, "<p>a &lt; b<br />c</p><ul><li>one<ol><li>two</li></ol></li></ul><h2>Next</h2>");
});

test("keeps public links but not Notion or script links", () => {
  const link = (href) => renderBlocks([{ type: "paragraph", paragraph: { rich_text: rich("x", { href }) } }]);
  assert.match(link("https://example.com/"), /<a href="https:\/\/example.com\/">/);
  for (const href of ["https://app.notion.com/p/1", "https://www.notion.so/1", "/abc", "javascript:alert(1)"]) {
    assert.equal(link(href), "<p>x</p>");
  }
});

test("writes articles newest first, repeatably, and cleans up removed ones", async () => {
  const pages = [page("old", { date: "2024-01-01" }), page("new")];
  const blocks = { old: [block("paragraph", "Old")], new: [block("paragraph", "New"), image] };
  assert.deepEqual(await run(pages, blocks), { total: 2, added: ["new", "old"], changed: [], removed: [] });
  const first = await readData();
  assert.deepEqual(JSON.parse(first).writings.map(({ slug }) => slug), ["new", "old"]);
  assert.match(first, /<figcaption>Halo \[2018\]<\/figcaption>/);
  assert.equal((await fs.readdir(path.join(root, "public/writings-media/new"))).length, 3);

  assert.deepEqual(await run(pages, blocks), { total: 2, added: [], changed: [], removed: [] });
  assert.equal(await readData(), first);

  assert.deepEqual((await run([pages[0]], blocks)).removed, ["new"]);
  assert.deepEqual(await fs.readdir(path.join(root, "public/writings-media")), []);
});

test("a failed run leaves the existing snapshot alone", async () => {
  const ok = { a: [block("paragraph", "A"), image] };
  await run([page("a")], ok);
  const before = await readData();
  await assert.rejects(run([], {}), /No published articles/);
  await assert.rejects(run([page("a"), page("a")], ok), /share the slug/);
  await assert.rejects(run([page("Bad Slug")], {}), /needs a Slug/);
  await assert.rejects(run([page("a", { date: null })], ok), /no Date/);
  await assert.rejects(run([page("a")], { a: [{ id: "t", type: "table", table: {} }] }), /Unsupported.*table/);
  globalThis.fetch = async () => new Response("", { status: 403 });
  await assert.rejects(run([page("a")], ok), /download failed/);
  assert.equal(await readData(), before);
  assert.equal((await fs.readdir(path.join(root, "public/writings-media/a"))).length, 3);
});
