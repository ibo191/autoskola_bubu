type Environment = Record<string, string | undefined>;

export function productionSite(env: Environment) {
  return env.VERCEL === '1' ? env.VERCEL_ENV === 'production' : env.APP_ENV === 'production';
}

export function robotsText(env: Environment) {
  return productionSite(env)
    ? 'User-agent: *\nAllow: /\nSitemap: https://www.autoskolabubu.cz/sitemap-index.xml\n'
    : 'User-agent: *\nDisallow: /\n';
}

export function robotsMeta(env: Environment, noindex = false) {
  return !noindex && productionSite(env) ? 'index, follow' : 'noindex, nofollow';
}
