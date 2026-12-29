# elliotwoods.info

Next.js site with a Writings section edited in Notion. A snapshot of the published articles is committed to this repo, so neither the build nor the live site contacts Notion.

## Publish or update an article

1. Edit it in the Notion database **Writings (elliotwoods.info)**. Fill in Slug and Date, then tick Publish.
2. Run `npm run snapshot`.
3. Run `npm run dev` and check http://localhost:3000/writings.
4. Commit `data/writings.json` and `public/writings-media`, then push to `master`. Vercel deploys it.

To take an article down, untick Publish and repeat steps 2 to 4. This repo is public, so the article stays in its git history.

If anything goes wrong during a snapshot, it stops with an explanation and leaves the existing files alone.

## Setup

1. Run `npm install`.
2. Create a Notion integration with read-only access to content and connect it to the Writings database only (database menu → Connections).
3. Create `.env.local` containing `NOTION_TOKEN=<the integration's token>`.

Run the tests with `npm test`.
