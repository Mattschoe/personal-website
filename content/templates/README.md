# Adding content

Every page on the site is generated from the Markdown files in this folder. To publish, **drop a
`.md` file into the right stream folder, commit, and push to `main`** — the next deploy prerenders it
into a real, crawlable page. No code changes, no route edits, no index to update.

```
content/
  recipes/*.md     one file per recipe
  projects/*.md    one file per project / case study
  blog/*.md        one file per post
```

## Images

Images live under **`public/images/...`** and are referenced from front-matter by their absolute URL
path. To add one:

1. Drop the raw photo (`.jpg/.jpeg/.png`) into `public/images/<stream>/` (e.g. `public/images/recipes/`).
2. Run **`npm run images`** — it writes an optimized sibling `.webp` (resized to max **1600px** wide,
   WebP **quality 80**) next to it. Re-running only converts new photos; existing `.webp` files are never
   touched. To regenerate one, delete its `.webp` and re-run.
3. Set `hero:` (or an inline `![...](...)`) to the **`.webp`** path — no code change needed.

Only the optimized `.webp` is committed: the raw `.jpg/.jpeg/.png` files under `public/images/` are
**gitignored**, so the repo stays lean. (CI guards this — `content-images.test.ts` fails the build if
a referenced `.webp` is missing.)

```yaml
hero: /images/recipes/charred-corn-salad.webp
heroAlt: A platter of blistered sweetcorn with herbs and lime   # optional
```

- **`hero`** is the image; when omitted the page shows a tasteful toned placeholder, so it's always
  safe to leave it off until you have a photo.
- **`heroAlt`** is the alt text; if omitted it falls back to the item's `title`. Use `''`-style intent
  only for purely decorative imagery (the portraits on Home use empty alt).
- Use the labelled aspect ratios from the design (portrait square/3:4, recipe 4:3/square, project
  16:8, post lead 16:8) — the box is fixed, so an off-ratio image is cropped to `cover`.

### Inline images (mid-text)

Inside a **blog post or project body** you can drop pictures between paragraphs with plain Markdown
image syntax. They render full reading-column width, centered. Put the raw files under
`public/images/blog/` or `public/images/projects/`, run `npm run images`, and reference the optimized
`.webp` by absolute path:

```markdown
Some prose leading into the photo.

![A platter of blistered sweetcorn with herbs and lime](/images/blog/charred-corn.webp "Charred corn, straight off the grill")

More prose after it.
```

- The **alt text** (the `[...]` part) describes the image for screen readers — write a real one. Use
  empty alt (`![](...)`) only for purely decorative pictures.
- The **caption is optional**: the quoted text after the path becomes a styled caption under the
  image. Omit it for no caption:

  ```markdown
  ![A platter of blistered sweetcorn](/images/blog/charred-corn.webp)
  ```

Each file is YAML front-matter (between `---` lines) followed by a Markdown **body**. Front-matter is
validated at build time: an unknown or malformed field **fails the build** with a message naming the
file, so typos can't slip through silently.

## Conventions for every stream

- **`slug`** is optional — it defaults to the filename (`weeknight-tomato-soup.md` → `/recipes/weeknight-tomato-soup`). Set it explicitly only to override.
- **`date`** must be `YYYY-MM-DD`. Streams sort newest-first, and the Home "Latest" feed merges all three by date.
- **`hero`** / **`heroAlt`** (optional) point at an image under `public/images/` — see **Images** above.
- **`caption`** (optional) is the exact blurb shown on the **Home** "Latest" cards — purely opt-in. Set it and the card shows it verbatim (no truncation), so you control the card line. Omit it (or leave it empty) and the card shows **no blurb** — the excerpt is never pulled in here. The index pages (Recipes/Projects/Blog), SEO descriptions, and feeds always use the full `excerpt`/`summary` (the index cards truncate it; SEO/feeds use it whole) — never `caption`.
- **`sample: true`** marks development seed content. Delete those files when real content lands.

## Recipes (`content/recipes/`)

| Field | Required | Notes |
|---|---|---|
| `title` | yes | |
| `date` | yes | `YYYY-MM-DD` |
| `categories` | yes | list of strings; e.g. `Baking`, `Vegetarian` |
| `cuisine` | no | cuisine of origin, e.g. `Mexican`, `Danish`; SEO-only (schema.org `recipeCuisine`), not shown in the UI |
| `time` | yes | e.g. `35 min` |
| `yield` | yes | e.g. `Serves 4` |
| `yieldLabel` | no | label shown before `yield`; defaults to `Makes`. Set `Serves` for dinners |
| `ingredients` | yes | list of `{ amount, item }` and/or recipe slugs, or a list of headed groups (see below) |
| `steps` | yes | list of strings (the method) |
| `excerpt` | no | one-line summary; derived from the body if omitted |
| `note` | no | a closing tip/callout |
| `pairsWith` | no | list of other recipe slugs to surface under "Goes well with" |
| `slug`, `hero`, `heroAlt`, `sample` | no | see conventions above |

The body is the recipe's intro prose.

`categories` takes a list — use one or more:

```yaml
categories:
  - Baking
  - Vegetarian
```

`pairsWith` lists the **slugs** of other recipes (a recipe's slug is its
filename without `.md`, unless overridden by a `slug` field). Each must resolve
to a real recipe — a typo or a recipe pairing with itself fails the build:

```yaml
pairsWith:
  - charred-corn-salad
  - weeknight-tomato-soup
```

`ingredients` can be a flat list:

```yaml
ingredients:
  - amount: 600 g
    item: chicken thigh
  - amount: 100 g
    item: soy sauce
```

…or split into headed groups (e.g. a marinade and the skewers). Use one form or
the other — don't mix flat items and groups in the same list:

```yaml
ingredients:
  - heading: Marinade
    items:
      - amount: 100 g
        item: soy sauce
  - heading: Skewers
    items:
      - amount: 600 g
        item: chicken thigh
```

To use another recipe as a component, write its **slug** as an entry. It unfolds into that
recipe's full ingredient list in place (no link), so editing the sub-recipe updates every recipe
that uses it on the next build. Slugs work in a flat list and inside groups, can sit beside normal
items, and can nest. An unknown slug or a cycle fails the build:

```yaml
ingredients:
  - heading: Marinade
    items:
      - teriyaki-sauce
      - amount: 1 tsp
        item: sesame oil
```

## Projects (`content/projects/`)

| Field | Required | Notes |
|---|---|---|
| `title` | yes | |
| `date` | yes | `YYYY-MM-DD` |
| `summary` | yes | one-line description (used on cards and the feed) |
| `year` | yes | e.g. `2023 — present` |
| `stack` | yes | list of strings (tech chips) |
| `metrics` | no | e.g. `2.1k stars · 40k installs` |
| `links` | no | object with optional `repo`, `demo`, `docs` URLs |
| `slug`, `hero`, `heroAlt`, `sample` | no | see conventions above |

The body is the case-study article.

## Blog (`content/blog/`)

| Field | Required | Notes |
|---|---|---|
| `title` | yes | |
| `date` | yes | `YYYY-MM-DD` |
| `excerpt` | no | one-line summary; derived from the body if omitted |
| `slug`, `hero`, `heroAlt`, `sample` | no | see conventions above |

Reading time is **computed automatically** from the body — don't set it. The body is the post
article.