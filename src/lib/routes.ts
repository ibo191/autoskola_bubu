import { branches, courses } from './catalog';
export const publicRoutes = [
  '/',
  '/cenik',
  '/jak-probiha-vyuka',
  '/kontakt',
  '/o-nas',
  '/blog',
  '/kurzy',
  '/motorky',
  '/zimni-kurzy-praha-8',
  ...branches.map((b) => `/${b.id}`),
  ...courses.map((c) => `/kurzy/${c.slug}`),
];
