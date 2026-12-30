import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

export type ArticleFrontmatter = {
  title: string;
  seoTitle?: string;
  description: string;
  slug?: string;

  publishedAt: string | Date;
  updatedAt: string | Date;
  author: string;
  category: string;
  branch?: 'strizkov' | 'kladno' | 'statenice';
  perex: string;
  sourceUrl: string;
  relatedCourses: string[];
  reviewStatus: 'imported' | 'approved' | 'pending';
  readingTime?: number;
  image?: string;
  imageAlt?: string;
};

type ArticleModule = {
  frontmatter: ArticleFrontmatter;
  Content?: AstroComponentFactory;
  default: AstroComponentFactory;
};

export type ArticleEntry = {
  id: string;
  data: Omit<ArticleFrontmatter, 'publishedAt' | 'updatedAt'> & {
    canonical: string;
    publishedAt: Date;
    updatedAt: Date;
  };
  Content: AstroComponentFactory;
};

const modules = import.meta.glob<ArticleModule>('../content/articles/*.{md,astro}', { eager: true });

function idFromPath(path: string) {
  return path.split('/').pop()?.replace(/\.(md|astro)$/, '') ?? path;
}

export function getArticles() {
  return Object.entries(modules)
    .map(([path, module]) => {
      const frontmatter = module.frontmatter;
      return {
        id: frontmatter.slug || idFromPath(path),
        data: {
          ...frontmatter,
          canonical: new URL('/blog/' + (frontmatter.slug || idFromPath(path)), 'https://www.autoskolabubu.cz').href,
          publishedAt: new Date(frontmatter.publishedAt),
          updatedAt: new Date(frontmatter.updatedAt),
        },
        Content: module.Content ?? module.default,
      } satisfies ArticleEntry;
    })
    .sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

export function getArticle(slug: string) {
  return getArticles().find((article) => article.id === slug) ?? null;
}
