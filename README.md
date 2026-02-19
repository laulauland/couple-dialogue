# Couple Dialogue

A flat Astro website for [coupledialogue.com](https://coupledialogue.com/), managed with Bun.

All site copy lives in Astro content collections under `src/content`, and the content images used by the site live in `public/content-images`.

## Commands

```bash
bun install
bun run dev
bun run build
bun run preview
bun run lint
bun run lint:fix
bun run format
bun run format:check
bun run export:content
```

`bun run export:content` re-exports content from Sanity's export API and refreshes the locally vendored content images.

Formatting is handled by `oxfmt` for the file types it currently supports. Astro component files remain unchanged for now because upstream `oxfmt` does not yet format `.astro` files.
