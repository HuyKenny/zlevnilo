// [[target|anchor]] links in the /rady/ articles (src/data/rady.ts). A facet target that is not indexable today renders
// as plain text, so an article never sends crawlers to a noindex page; an unknown article slug fails the build.
import { facetIndexable } from '@/lib/facets';
import { radaBySlug } from '@/data/rady';

const FACETS = { kategorie: 'kategorie', znacka: 'znacka', obchod: 'obchod' } as const;

export function radyHtml(html: string): string {
  return html.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (_, target: string, anchor: string) => {
    const m = /^(kategorie|znacka|obchod|rady):(.+)$/.exec(target);
    if (!m) {
      if (!target.startsWith('/')) throw new Error(`rady: unsupported link target ${target}`);
      return `<a href="${target}">${anchor}</a>`;
    }
    const [, kind, slug] = m as unknown as [string, keyof typeof FACETS | 'rady', string];
    if (kind === 'rady') {
      if (!radaBySlug(slug)) throw new Error(`rady: unknown article ${slug}`);
      return `<a href="/rady/${slug}/">${anchor}</a>`;
    }
    return facetIndexable(kind, slug) ? `<a href="/${FACETS[kind]}/${slug}/">${anchor}</a>` : anchor;
  });
}
