import { z } from 'zod';

// Zod schemas for the three content streams (fields documented in
// content/README.md). These validate the raw front-matter of each Markdown
// file. They are `strictObject` — any unknown key
// (e.g. a typo'd field) hard-fails the build with a clear message, which keeps
// the "drop a file → it just works" workflow honest.
//
// Fields the loader derives (slug, excerpt, readingTime, body) are optional or
// absent here; the loader guarantees them on the final item types below.

// YAML auto-parses an unquoted `2024-07-04` into a JS Date, so accept either and
// normalise to a `YYYY-MM-DD` string. Authors shouldn't have to remember to quote.
const isoDate = z.preprocess(
  (val) => (val instanceof Date ? val.toISOString().slice(0, 10) : val),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be an ISO date (YYYY-MM-DD)'),
);

// A text field that may arrive as a YAML number (e.g. `year: 2025`,
// `amount: 1`). Coerce to a non-empty string; a missing field still fails the
// union, so required-field checks keep working.
const text = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .pipe(z.string().min(1));

// Shared front-matter every stream carries.
const base = {
  title: z.string().min(1),
  date: isoDate,
  slug: z.string().min(1).optional(),
  // Author-controlled blurb shown verbatim on the Home cards only — purely
  // opt-in: a card shows a caption iff the author wrote one, otherwise it shows
  // no blurb (the excerpt is never pulled in here). The index pages and
  // SEO/feeds always use the full `excerpt`/`summary`. Optional, and an empty or
  // whitespace-only value is normalised to "no caption".
  caption: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),
  // Image path (absolute `/images/...` URL under `public/`) + its alt text.
  // Both optional: when `hero` is unset the UI shows a toned `.ph` placeholder.
  // Trimmed before the min-length check so a stray trailing space can't produce
  // a broken `<img src>` that 404s in production (see content-images.test.ts),
  // while an empty/whitespace-only value still fails — that's a mistake, not
  // "no image".
  hero: z.string().trim().min(1).optional(),
  heroAlt: z.string().trim().min(1).optional(),
  // Marks seed/sample content so it's easy to find and delete. Allowed on every
  // stream so the strict schemas don't reject our development fixtures.
  sample: z.boolean().optional(),
};

// A single ingredient. `amount` may arrive as a YAML number (e.g. `amount: 1`).
const ingredient = z.strictObject({ amount: text, item: z.string().min(1) });

// An ingredient line, or a bare recipe slug that unfolds into that recipe's ingredients (see parse.ts).
const ingredientEntry = z.union([ingredient, z.string().min(1)]);

// A headed group of ingredients (e.g. "Marinade", "Sauce").
const ingredientGroup = z.strictObject({
  heading: z.string().min(1),
  items: z.array(ingredientEntry).min(1),
});

export const recipeFrontmatter = z.strictObject({
  ...base,
  excerpt: z.string().min(1).optional(),
  categories: z.array(z.string().min(1)).min(1),
  // Cuisine of origin (e.g. "Mexican", "Danish"). Optional, SEO-only: emitted as
  // schema.org `recipeCuisine` when present, never rendered in the UI.
  cuisine: z.string().min(1).optional(),
  time: z.string().min(1),
  yield: z.string().min(1),
  // Label shown before `yield` in the stat strip (e.g. "Serves" for a dinner
  // vs. "Makes" for a count of items). Optional; the UI falls back to "Makes".
  yieldLabel: z.string().min(1).optional(),
  // Either a flat list of ingredients (the common case) or a list of headed
  // groups. The parser normalises both into `ingredientGroups` on the loaded
  // Recipe while keeping a flattened `ingredients` for JSON-LD/feeds. The two
  // array variants are unambiguous: a flat item has `amount`/`item`, a group
  // has `heading`/`items`, and strict objects reject the other's keys.
  // Either form may contain recipe slugs, which the parser unfolds in place.
  ingredients: z.union([
    z.array(ingredientEntry).min(1),
    z.array(ingredientGroup).min(1),
  ]),
  steps: z.array(z.string().min(1)).min(1),
  note: z.string().min(1).optional(),
  // Slugs of other recipes this one pairs with. Validated at parse time:
  // every slug must resolve to a real recipe (see parse.ts).
  pairsWith: z.array(z.string().min(1)).min(1).optional(),
});

export const projectFrontmatter = z.strictObject({
  ...base,
  summary: z.string().min(1),
  year: text,
  stack: z.array(z.string().min(1)).min(1),
  metrics: z.string().min(1).optional(),
  links: z
    .strictObject({
      repo: z.string().min(1).optional(),
      demo: z.string().min(1).optional(),
      docs: z.string().min(1).optional(),
    })
    .optional(),
});

export const postFrontmatter = z.strictObject({
  ...base,
  excerpt: z.string().min(1).optional(),
});

export type RecipeFrontmatter = z.infer<typeof recipeFrontmatter>;
export type ProjectFrontmatter = z.infer<typeof projectFrontmatter>;
export type PostFrontmatter = z.infer<typeof postFrontmatter>;

// A single ingredient and a (possibly headed) group, in their loaded shape.
// `heading` is optional here because a flat list normalises to one unheaded
// group. The raw front-matter union lives on `RecipeFrontmatter['ingredients']`.
export type Ingredient = z.infer<typeof ingredient>;
export type IngredientEntry = z.infer<typeof ingredientEntry>;
export interface IngredientGroup {
  heading?: string;
  items: Ingredient[];
}

// Final, loaded item types: front-matter + the loader's derived fields. `slug`,
// `excerpt` and `body` are always present after loading; posts also get an
// auto-derived `readingTime`.
export type Recipe = Omit<RecipeFrontmatter, 'ingredients'> & {
  slug: string;
  excerpt: string;
  body: string;
  // Flattened ingredient list (across all groups) — used by JSON-LD and feeds.
  ingredients: Ingredient[];
  // Normalised groups for rendering. Always set by the parser; optional so
  // hand-written fixtures/mocks may omit it and fall back to a flat list.
  ingredientGroups?: IngredientGroup[];
};

export type Project = ProjectFrontmatter & {
  slug: string;
  body: string;
};

export type Post = PostFrontmatter & {
  slug: string;
  excerpt: string;
  readingTime: string;
  body: string;
};

// One item from any stream, normalised for the Home "Latest" feed.
export type FeedType = 'recipe' | 'project' | 'essay';
export type FeedTone = 'grenadine' | 'sage' | 'beeswax';

export interface FeedItem {
  type: FeedType;
  title: string;
  date: string;
  excerpt: string;
  // Author-controlled card blurb, carried through from the source item. When
  // present the Home cards show it verbatim; when absent they show no blurb.
  caption?: string;
  href: string;
  tone: FeedTone;
  // Carried through from the source item so Home's featured + feed cards can
  // show a real image; absent → the card keeps its toned placeholder.
  hero?: string;
  heroAlt?: string;
}
