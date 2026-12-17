export const adminSections = [
  {
    id: 'overview',
    label: 'Přehled',
    group: '',
    icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  },
  {
    id: 'orders',
    label: 'Objednávky',
    group: 'Provoz',
    icon: 'M8 5H4v16h16V5h-4 M8 3h8v4H8z M8 12h8 M8 16h6',
  },
  {
    id: 'calendar',
    label: 'Kalendář zápisů',
    group: '',
    icon: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  },
  {
    id: 'schedule',
    label: 'Správa termínů',
    group: '',
    icon: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2',
  },
  {
    id: 'vouchers',
    label: 'Vánoční poukazy',
    group: 'Obchod',
    icon: 'M4 12v9h16v-9 M2 7h20v5H2z M12 7v14 M12 7C1 7 7-4 12 7C17-4 23 7 12 7',
  },
  {
    id: 'groups',
    label: 'Školní skupiny',
    group: '',
    icon: 'M2 9l10-6 10 6-10 5z M6 12v5q6 5 12 0v-5 M22 9v8',
  },
  {
    id: 'moto',
    label: 'Zájemci o motorky',
    group: '',
    icon: 'M15 21v-2a6 5 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4q6 3 0 6 M18 14q4 1 4 6',
  },
  {
    id: 'campaigns',
    label: 'Kampaně',
    group: 'Marketing',
    icon: 'M3 9h5l12-5v16L8 15H3z M8 9v6l2 6H6l-2-6',
  },
  {
    id: 'survey',
    label: 'Dotazníky',
    group: '',
    icon: 'M4 3h16v18H4z M8 8l1 1 2-2 M14 8h3 M8 13h8 M8 17h6',
  },
  {
    id: 'stats',
    label: 'Statistiky a tržby',
    group: 'Analytika',
    icon: 'M3 3v18h18 M8 16v-4 M13 16V5 M18 16V9',
  },
  { id: 'sources', label: 'Zdroje objednávek', group: '', icon: 'M3 19l7-7 4 4 7-10 M14 6h7v7' },
] as const;
export type AdminView = (typeof adminSections)[number]['id'];
// Keep bookmarks and redirects issued before the sidebar was introduced.
export function adminView(params: URLSearchParams): AdminView {
  const explicit = adminSections.find((item) => item.id === params.get('view'));
  if (explicit) return explicit.id;
  if (params.get('christmasVouchers') === '1') return 'vouchers';
  if (params.get('schoolGroups') === '1') return 'groups';
  if (['scheduleResult', 'reportResult', 'scheduleBranch'].some((key) => params.has(key)))
    return 'schedule';
  if (['appointmentDate', 'appointmentMonth', 'appointmentBranch'].some((key) => params.has(key)))
    return 'calendar';
  if (
    ['q', 'status', 'from', 'to', 'course', 'branch', 'period', 'actionResult'].some((key) =>
      params.has(key),
    )
  )
    return 'orders';
  return 'overview';
}
