// Version 1 stores option indices. Keep each option order stable when editing copy.
export const locations = ['Praha 8 – Střížkov', 'Kladno', 'Statenice'];
export type Question = { id: string; title: string; options: string[]; max?: number };
export const questions: Question[] = [
  { id: 'branch', title: 'Na které pobočce se zapisuješ?', options: locations },
  {
    id: 'first',
    title: 'Kde ses o BuBu dozvěděl/a poprvé?',
    options: [
      'Od kamarádů nebo spolužáků',
      'Od rodiny',
      'Vyhledávání na Googlu',
      'Google Mapy',
      'Instagram',
      'TikTok',
      'Facebook',
      'Auto BuBu na ulici',
      'Plakát nebo billboard',
      'Ve škole',
      'Už si nevzpomínám',
      'Jinde',
    ],
  },
  {
    id: 'research',
    title: 'Kde sis o nás hledal/a informace?',
    max: 10,
    options: [
      'Web BuBu',
      'Google recenze',
      'Sociální sítě',
      'Kamarádi a spolužáci',
      'Rodina',
      'Telefon nebo e-mail',
      'Osobní návštěva',
      'ChatGPT nebo jiná AI',
      'Jinde',
      'Další informace jsem nehledal/a',
    ],
  },
  {
    id: 'decisive',
    title: 'Co tě nejvíc přesvědčilo pro BuBu?',
    options: [
      'Doporučení kamarádů',
      'Doporučení rodiny',
      'Recenze',
      'Web BuBu',
      'Sociální sítě',
      'Reklama',
      'Komunikace s autoškolou',
      'Vlastní zkušenost',
      'Něco jiného',
    ],
  },
  {
    id: 'alternatives',
    title: 'Kolik dalších autoškol jsi zvažoval/a?',
    options: ['Žádnou', 'Jednu', 'Dvě', 'Tři a více', 'Výběr řešil někdo jiný'],
  },
  {
    id: 'reasons',
    title: 'Co pro tebe bylo při výběru nejdůležitější?',
    max: 3,
    options: [
      'Cena',
      'Možnost splátek',
      'Dobré recenze',
      'Doporučení známých',
      'Dostupnost pobočky',
      'Termín zahájení',
      'Rychlost kurzu',
      'Plánování jízd',
      'Přístup instruktorů',
      'Vozidla',
      'Rozhodnutí rodičů',
      'Něco jiného',
    ],
  },
  {
    id: 'hesitation',
    title: 'Kvůli čemu jsi nejvíc váhal/a?',
    options: [
      'Neváhal/a jsem',
      'Cena',
      'Začátek nebo délka kurzu',
      'Dostupnost jízd',
      'Lokalita',
      'Málo informací',
      'Recenze',
      'Nabídka jiné autoškoly',
      'Něco jiného',
    ],
  },
  {
    id: 'payer',
    title: 'Kdo ti bude platit kurz?',
    options: [
      'Já',
      'Rodiče',
      'Společně s rodiči',
      'Jiný člen rodiny',
      'Zaměstnavatel',
      'Někdo jiný',
      'Nechci uvést',
    ],
  },
  {
    id: 'parents',
    title: 'Jak se rodiče zapojili do výběru?',
    options: [
      'Nezapojili se',
      'Poradili mi',
      'Rozhodli jsme společně',
      'Rozhodli rodiče',
      'Netýká se mě',
    ],
  },
  {
    id: 'parentReasons',
    title: 'Co bylo pro rodiče nejdůležitější?',
    max: 2,
    options: [
      'Bezpečnost',
      'Pověst a recenze',
      'Cena',
      'Možnost splátek',
      'Kvalita výuky',
      'Přístup instruktorů',
      'Dostupnost',
      'Úspěšnost u zkoušek',
      'Nevím',
    ],
  },
  {
    id: 'missing',
    title: 'O čem ti při rozhodování nejvíc chyběly informace?',
    options: [
      'Nic mi nechybělo',
      'Cena a možné doplatky',
      'Možnosti platby',
      'Délka a průběh kurzu',
      'Plánování jízd',
      'Dokumenty a lékařský posudek',
      'Kdy a kam přijít k zápisu',
      'Něco jiného',
    ],
  },
  {
    id: 'needed',
    title: 'Které informace jsi před rozhodnutím potřeboval/a nejvíc?',
    max: 3,
    options: [
      'Celková cena včetně doplatků',
      'Splátky a způsob platby',
      'Kdy můžu začít',
      'Jak dlouho kurz trvá',
      'Kdy a kde probíhají jízdy',
      'Jak probíhá teorie',
      'Kdo mě bude učit',
      'Jaká auta se používají',
      'Úspěšnost u zkoušek',
      'Co potřebuji k zápisu',
      'Něco jiného',
    ],
  },
  {
    id: 'decision',
    title: 'Kdo měl při výběru autoškoly poslední slovo?',
    options: [
      'Já',
      'Rodiče',
      'Rozhodli jsme se společně s rodiči',
      'Jiný člen rodiny',
      'Zaměstnavatel',
      'Někdo jiný',
      'Nechci uvést',
    ],
  },
  {
    id: 'age',
    title: 'Kolik ti je let?',
    options: ['16 a méně', '17', '18', '19–20', '21–25', '26–30', '31 a více', 'Nechci uvést'],
  },
  {
    id: 'duration',
    title: 'Jak dlouho ti trval výběr autoškoly?',
    options: [
      'Méně než den',
      '1–3 dny',
      '4–7 dní',
      '1–2 týdny',
      '3–4 týdny',
      '1–3 měsíce',
      'Více než 3 měsíce',
      'Nevím',
    ],
  },
];
export type Answers = Record<string, number[]>;
export function activeQuestions(answers: Answers) {
  return questions.filter(
    (q) => q.id !== 'parentReasons' || [1, 2, 3].includes(answers.parents?.[0] ?? -1),
  );
}
export function exclusive(q: Question) {
  return q.id === 'research' || q.id === 'parentReasons' ? q.options.length - 1 : -1;
}
export function validAnswers(answers: Answers) {
  const active = activeQuestions(answers);
  return (
    Object.keys(answers).length === active.length &&
    active.every((q) => {
      const values = answers[q.id];
      return (
        Array.isArray(values) &&
        values.length > 0 &&
        values.length <= (q.max ?? 1) &&
        new Set(values).size === values.length &&
        values.every((i) => Number.isInteger(i) && i >= 0 && i < q.options.length) &&
        (values.length === 1 || !values.includes(exclusive(q)))
      );
    })
  );
}
