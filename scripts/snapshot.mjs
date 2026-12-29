// Copies published articles from Notion into data/writings.json and
// public/writings-media/. Both are committed, so the site never needs Notion.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@notionhq/client";
import dotenv from "dotenv";
import sharp from "sharp";
import { plainText, renderBlocks } from "./render.mjs";

const WIDTHS = [800, 1600];
const MIN_REQUEST_GAP_MS = 350; // Notion allows about three requests a second.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let lastRequestAt = 0;
const request = async (task, attempt = 0) => {
  await sleep(Math.max(0, lastRequestAt + MIN_REQUEST_GAP_MS - Date.now()));
  lastRequestAt = Date.now();
  try {
    return await task();
  } catch (error) {
    if (error?.status !== 429 || attempt >= 5) throw error;
    await sleep(Math.min(1000 * 2 ** attempt, 10000));
    return request(task, attempt + 1);
  }
};

const fetchAllPages = async (query) => {
  const results = [];
  let cursor;
  do {
    const response = await request(() => query(cursor));
    results.push(...response.results);
    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);
  return results;
};

const fetchBlocks = async (notion, blockId) => {
  const blocks = await fetchAllPages((cursor) =>
    notion.blocks.children.list({ block_id: blockId, start_cursor: cursor, page_size: 100 })
  );
  for (const block of blocks) {
    if (block.has_children) block.children = await fetchBlocks(notion, block.id);
  }
  return blocks;
};

const imageBlocks = (blocks = []) =>
  blocks.flatMap((block) => [
    ...(block.type === "image" ? [block] : []),
    ...imageBlocks(block.children)
  ]);

// Files are named by content, so a replaced image always gets a new URL.
const saveImage = async (block, slug, mediaDir) => {
  const { type } = block.image;
  const response = await fetch(block.image[type].url);
  if (!response.ok) throw new Error(`Image download failed (HTTP ${response.status})`);
  const original = Buffer.from(await response.arrayBuffer());
  const name = createHash("sha256").update(original).digest("hex").slice(0, 12);
  const dir = path.join(mediaDir, slug);
  const url = (file) => `/writings-media/${slug}/${file}`;
  await fs.mkdir(dir, { recursive: true });

  // sharp drops EXIF and other metadata unless asked to keep it.
  const resized = (width) =>
    sharp(original).autoOrient().resize({ width, withoutEnlargement: true });
  const webp = [];
  for (const target of WIDTHS) {
    const { data, info } = await resized(target).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    if (webp.some(({ width }) => width === info.width)) continue;
    const file = `${name}-${info.width}.webp`;
    await fs.writeFile(path.join(dir, file), data);
    webp.push({ url: url(file), width: info.width });
  }
  const { data, info } = await resized(WIDTHS.at(-1))
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  await fs.writeFile(path.join(dir, `${name}.jpg`), data);
  return { webp, jpeg: url(`${name}.jpg`), width: info.width, height: info.height };
};

const describe = (summary, blocks) => {
  const opening = blocks
    .filter(({ type }) => type === "paragraph")
    .map(({ paragraph }) => plainText(paragraph.rich_text).replace(/\s+/g, " ").trim())
    .find(Boolean);
  const text = summary || opening || "";
  return text.length <= 160 ? text : `${text.slice(0, 159).replace(/\s+\S*$/, "")}…`;
};

const readProperties = (page) => {
  const { Name, Slug, Date: date, Summary } = page.properties;
  const title = plainText(Name?.title).trim();
  const slug = plainText(Slug?.rich_text).trim();
  if (!title) throw new Error(`A published article has no title: ${page.url}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`"${title}" needs a Slug of lowercase words joined by hyphens (found "${slug}")`);
  }
  if (!date?.date?.start) throw new Error(`"${title}" has no Date`);
  return { title, slug, date: date.date.start.slice(0, 10), summary: plainText(Summary?.rich_text).trim() };
};

const readExisting = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")).writings;
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
};

export const runSnapshot = async ({ notion, databaseId, root }) => {
  const dataFile = path.join(root, "data", "writings.json");
  const mediaDir = path.join(root, "public", "writings-media");
  const tmp = path.join(root, ".snapshot-tmp");
  const tmpMedia = path.join(tmp, "media");
  await fs.rm(tmp, { recursive: true, force: true });
  await fs.mkdir(tmpMedia, { recursive: true });

  try {
    const pages = await fetchAllPages((cursor) =>
      notion.databases.query({
        database_id: databaseId,
        filter: { property: "Publish", checkbox: { equals: true } },
        start_cursor: cursor,
        page_size: 100
      })
    );
    if (!pages.length) throw new Error("No published articles found");

    // Check every row before downloading anything.
    const entries = pages.map((page) => ({ page, ...readProperties(page) }));
    const slugs = new Set();
    for (const { slug } of entries) {
      if (slugs.has(slug)) throw new Error(`Two published articles share the slug "${slug}"`);
      slugs.add(slug);
    }

    const writings = [];
    for (const { page, title, slug, date, summary } of entries) {
      try {
        const blocks = await fetchBlocks(notion, page.id);
        const media = new Map();
        for (const block of imageBlocks(blocks)) {
          media.set(block.id, await saveImage(block, slug, tmpMedia));
        }
        const html = renderBlocks(blocks, media);
        if (!html) throw new Error("The article is empty");
        const image = media.values().next().value?.jpeg ?? null;
        writings.push({ slug, title, date, summary, description: describe(summary, blocks), image, html });
      } catch (error) {
        throw new Error(`"${title}": ${error.message}`, { cause: error });
      }
    }
    writings.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

    const before = new Map((await readExisting(dataFile)).map((item) => [item.slug, JSON.stringify(item)]));
    const changes = {
      added: writings.filter(({ slug }) => !before.has(slug)).map(({ slug }) => slug),
      changed: writings
        .filter((item) => before.has(item.slug) && before.get(item.slug) !== JSON.stringify(item))
        .map(({ slug }) => slug),
      removed: [...before.keys()].filter((slug) => !slugs.has(slug))
    };

    // Everything succeeded: swap in the new files.
    const tmpData = path.join(tmp, "writings.json");
    await fs.writeFile(tmpData, `${JSON.stringify({ writings }, null, 2)}\n`);
    await fs.mkdir(path.dirname(dataFile), { recursive: true });
    await fs.mkdir(path.dirname(mediaDir), { recursive: true });
    await fs.rm(mediaDir, { recursive: true, force: true });
    await fs.rename(tmpMedia, mediaDir);
    await fs.rename(tmpData, dataFile);
    return { total: writings.length, ...changes };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
};

const main = async () => {
  dotenv.config({ path: [".env.local", ".env"], quiet: true });
  const { NOTION_TOKEN, NOTION_WRITINGS_DATABASE_ID } = process.env;
  if (!NOTION_TOKEN) throw new Error("NOTION_TOKEN is missing. Add it to .env.local (see README.md)");
  if (!NOTION_WRITINGS_DATABASE_ID) throw new Error("NOTION_WRITINGS_DATABASE_ID is missing from .env");
  const { total, ...changes } = await runSnapshot({
    notion: new Client({ auth: NOTION_TOKEN }),
    databaseId: NOTION_WRITINGS_DATABASE_ID,
    root: process.cwd()
  });
  console.log(`Snapshot complete: ${total} published`);
  for (const [label, slugs] of Object.entries(changes)) {
    console.log(`  ${label}: ${slugs.join(", ") || "none"}`);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Snapshot failed, nothing was changed: ${error.message}`);
    process.exitCode = 1;
  });
}
