type SurveyDetail = { option_key: string; note: string; n: number };

function schoolKey(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^auto\s*skola\s+/, '')
    .replace(/[\s.]+/g, '');
}

export function competitorRanking(details: SurveyDetail[]) {
  const schools = new Map<string, { name: string; count: number }>();
  let respondents = 0;
  for (const { option_key, note, n } of details) {
    if (!/^alternatives_[123]$/.test(option_key)) continue;
    // The report combines identical answers. Count each name once per answer, weighted by n.
    const seen = new Set<string>();
    const names = note
      .replace(/,?\s+\bs\s*\.\s*r\s*\.\s*o\.?\s*(?=[,;|/]|$)/gi, '')
      .split(/[,;|\/\r\n]+|\s+(?:a|nebo|\+)\s+/);
    for (const part of names) {
      const name = part
        .trim()
        .replace(/^\d+[.)]\s+/, '')
        .replace(/\s+/g, ' ')
        .replace(/[.]+$/, '');
      const key = schoolKey(name);
      if (
        !/[a-z0-9]/.test(key) ||
        [
          'nevim',
          'nepamatujisi',
          'nepamatujuse',
          'nepamatuju',
          'nepamatuji',
          'zadna',
          'zadnou',
          'autoskola',
          'bubu',
        ].includes(key) ||
        seen.has(key)
      )
        continue;
      seen.add(key);
      const entry = schools.get(key) ?? { name, count: 0 };
      entry.count += n;
      schools.set(key, entry);
    }
    if (seen.size) respondents += n;
  }
  const sorted = [...schools.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'cs'),
  );
  let rank = 0;
  const rows = sorted.map(({ name, count }, i) => {
    if (sorted[i - 1]?.count !== count) rank = i + 1;
    return { name, count, rank, percent: Math.round((100 * count) / respondents) };
  });
  return { respondents, rows };
}
