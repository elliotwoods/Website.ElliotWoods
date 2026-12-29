// Notion blocks -> HTML. Adapted from kac-website/scripts/notion/render.js.

const escapeHtml = (value) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const plainText = (richText = []) => richText.map((item) => item.plain_text || "").join("");

// Links into the Notion workspace are private, so they are published as plain text.
const isPublicHref = (href) => {
  try {
    const { protocol, hostname } = new URL(href);
    if (protocol === "mailto:") return true;
    return /^https?:$/.test(protocol) && !/(^|\.)notion\.(so|com)$/.test(hostname);
  } catch {
    return false;
  }
};

const renderRichText = (richText = []) =>
  richText
    .map((item) => {
      let text = escapeHtml(item.plain_text || "").replace(/\r?\n/g, "<br />");
      const { code, bold, italic, strikethrough, underline } = item.annotations || {};
      if (code) text = `<code>${text}</code>`;
      if (bold) text = `<strong>${text}</strong>`;
      if (italic) text = `<em>${text}</em>`;
      if (strikethrough) text = `<s>${text}</s>`;
      if (underline) text = `<u>${text}</u>`;
      if (item.href && isPublicHref(item.href)) {
        text = `<a href="${escapeHtml(item.href)}">${text}</a>`;
      }
      return text;
    })
    .join("")
    // Stray line breaks at either end of a block only add uneven gaps.
    .replace(/^(?:\s|<br \/>)+|(?:\s|<br \/>)+$/g, "");

const renderImage = (block, media) => {
  const image = media.get(block.id);
  if (!image) throw new Error(`Image ${block.id} was not downloaded`);
  const caption = renderRichText(block.image.caption);
  const alt = escapeHtml(plainText(block.image.caption).trim());
  const srcset = image.webp.map(({ url, width }) => `${url} ${width}w`).join(", ");
  return (
    `<figure><picture><source type="image/webp" srcset="${srcset}" sizes="(min-width: 700px) 652px, 100vw" />` +
    `<img src="${image.jpeg}" alt="${alt}" width="${image.width}" height="${image.height}" loading="lazy" /></picture>` +
    `${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`
  );
};

const renderBlock = (block, media) => {
  const { type } = block;
  const value = block[type];
  const text = () => renderRichText(value.rich_text);
  const children = () => renderBlocks(block.children, media);

  switch (type) {
    case "paragraph": {
      const content = text();
      return (content ? `<p>${content}</p>` : "") + children();
    }
    // The article title is the page's h1, so headings move down one level.
    case "heading_1":
      return `<h2>${text()}</h2>${children()}`;
    case "heading_2":
      return `<h3>${text()}</h3>${children()}`;
    case "heading_3":
      return `<h4>${text()}</h4>${children()}`;
    case "bulleted_list_item":
    case "numbered_list_item":
      return `<li>${text()}${children()}</li>`;
    case "quote":
      return `<blockquote>${text()}${children()}</blockquote>`;
    case "code":
      return `<pre><code>${escapeHtml(plainText(value.rich_text))}</code></pre>`;
    case "divider":
      return "<hr />";
    case "image":
      return renderImage(block, media);
    case "embed":
      return `<iframe src="${escapeHtml(value.url)}" loading="lazy" allowfullscreen></iframe>`;
    case "column_list":
      return `<div class="columns">${children()}</div>`;
    case "column":
      return `<div class="column">${children()}</div>`;
    default:
      throw new Error(`Unsupported Notion block type "${type}"`);
  }
};

const listTags = { bulleted_list_item: "ul", numbered_list_item: "ol" };

export const renderBlocks = (blocks = [], media = new Map()) => {
  let html = "";
  let list = null;
  for (const block of blocks) {
    const tag = listTags[block.type] || null;
    if (tag !== list) {
      if (list) html += `</${list}>`;
      if (tag) html += `<${tag}>`;
      list = tag;
    }
    html += renderBlock(block, media);
  }
  return list ? `${html}</${list}>` : html;
};
