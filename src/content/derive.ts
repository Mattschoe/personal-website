// Pure, dependency-free helpers shared by the build-time parser (`parse.ts`) and
// the client-safe query layer (`index.ts`). Nothing here imports gray-matter or
// touches the filesystem, so it's safe in both the Node build and the browser.

import type {
  Ingredient,
  IngredientEntry,
  IngredientGroup,
  RecipeFrontmatter,
} from './schema';

const WORDS_PER_MINUTE = 200;

/**
 * Normalise the recipe `ingredients` front-matter union into a flat list (for
 * JSON-LD/feeds) plus headed groups (for rendering). A flat list becomes a
 * single unheaded group; a grouped list is carried through. Recipe slugs are
 * replaced in place by `unfold(slug)`, so sub-recipes read as plain ingredients.
 */
export function normalizeIngredients(
  input: RecipeFrontmatter['ingredients'],
  unfold: (slug: string) => Ingredient[],
): { flat: Ingredient[]; groups: IngredientGroup[] } {
  const expand = (entries: IngredientEntry[]) =>
    entries.flatMap((e) => (typeof e === 'string' ? unfold(e) : [e]));
  const first = input[0];
  const grouped = typeof first === 'object' && 'items' in first;
  const groups: IngredientGroup[] = grouped
    ? (input as { heading: string; items: IngredientEntry[] }[]).map((g) => ({
        heading: g.heading,
        items: expand(g.items),
      }))
    : [{ items: expand(input as IngredientEntry[]) }];
  return { flat: groups.flatMap((g) => g.items), groups };
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Format a `YYYY-MM-DD` date string as `Mon D` (e.g. `May 28`) or, with
 * `withYear`, `Mon D, YYYY` (e.g. `Jun 1, 2026`).
 *
 * Parses by splitting on `-` rather than `new Date(string)` on purpose: the
 * Date constructor treats a bare ISO date as UTC midnight, which renders as the
 * previous day in negative-offset timezones (the classic off-by-one). Splitting
 * is timezone-agnostic, so the build (Node) and hydration (browser) always
 * produce the identical string — no SSR/client mismatch.
 */
export function formatDate(
  iso: string,
  opts: { withYear?: boolean } = {},
): string {
  const [year, month, day] = iso.split('-').map(Number);
  const label = `${MONTHS[month - 1]} ${day}`;
  return opts.withYear ? `${label}, ${year}` : label;
}

/** `/content/blog/my-post.md` → `my-post` */
export function slugFromPath(path: string): string {
  return path.split('/').pop()!.replace(/\.md$/, '');
}

/** Auto reading time from the body: "N min read", at least 1. */
export function readingTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  return `${minutes} min read`;
}

/**
 * Fallback excerpt: the first real paragraph of the body, lightly de-marked.
 * Used only when front-matter omits `excerpt` so authoring stays trivial.
 * Strips images, unwraps `[text](url)` links to their text, then drops the
 * remaining inline markers so the excerpt reads as plain prose.
 */
export function excerptFromBody(body: string): string {
  const para = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p.length > 0 && !p.startsWith('#'));
  if (!para) return '';
  return para
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images → gone
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links → their text
    .replace(/\s+/g, ' ')
    .replace(/[*_`>#]/g, '')
    .trim();
}

/**
 * Local image URLs referenced by Markdown `![alt](url "title")` syntax in a
 * body. Returns absolute `/...` paths only — http(s):// and data: URIs are a
 * remote/embedded concern and aren't checked against `public/`. Strips an
 * optional `"title"`/`'title'` and the `<...>` URL wrapper. Used by the
 * content-image existence test to assert every inline image ships a real file.
 */
export function imageRefsFromBody(body: string): string[] {
  const refs: string[] = [];
  // ![alt](url) with an optional title and optional <>-wrapped url.
  const re = /!\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    let url = match[1].trim();
    if (url.startsWith('<') && url.endsWith('>')) url = url.slice(1, -1).trim();
    if (url.startsWith('/')) refs.push(url);
  }
  return refs;
}

/**
 * Truncate prose to a maximum length for card display, cutting on a word
 * boundary and appending an ellipsis. Shorter strings are returned untouched.
 * Used only for the fixed-size index/home cards; the full excerpt is kept in
 * the data layer for SEO descriptions.
 */
export function truncate(text: string, max = 160): string {
  if (text.length <= max) return text;
  const clipped = text.slice(0, max);
  // Back off to the last word boundary unless the cut already landed cleanly
  // at the start of the next word (the char past the cut is whitespace).
  const lastSpace = clipped.lastIndexOf(' ');
  const head = /\s/.test(text[max]) || lastSpace <= 0 ? clipped : clipped.slice(0, lastSpace);
  return `${head.trimEnd().replace(/[.,;:!?-]+$/, '')}…`;
}

/**
 * Newest-first comparator. Ties on `date` are broken by a stable secondary key
 * (ascending) so the merged/sorted output is deterministic regardless of the
 * order the files happen to be read in.
 */
export function byDateDesc<T extends { date: string }>(
  secondaryKey: (item: T) => string,
): (a: T, b: T) => number {
  return (a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const ka = secondaryKey(a);
    const kb = secondaryKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  };
}
