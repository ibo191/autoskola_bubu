import type { ImageMetadata } from 'astro';
import { getBranch, prices, money } from './catalog';

export const motoLanding = {
  path: '/motorky',
  season: 2027,
  title: 'Autoškola na motorku Praha – AM, A1, A2, A | BuBu',
  description:
    'Autoškola na motorku v Praze 8 – Střížkov. Řidičák AM, A1, A2 a A, výcvik na vlastních motocyklech. Porovnej kurzy a projev nezávazný zájem o sezonu 2027.',
  prices: {
    year: 2027,
    confirmedForSeason: true,
    basic: prices.motoBasic,
    confidence: prices.motoConfidence,
  },
  factsCheckedAt: '2026-12-04',
  branch: getBranch('strizkov'),
};
export const motoPriceLabel = motoLanding.prices.confirmedForSeason
  ? `Cena pro sezonu ${motoLanding.season}`
  : `Orientační cena podle ceníku ${motoLanding.prices.year}`;
export const motoPriceStatus = motoLanding.prices.confirmedForSeason
  ? `Ceny pro sezonu ${motoLanding.season} jsou potvrzené.`
  : `Ceny pro sezonu ${motoLanding.season} zatím nejsou potvrzené.`;
export const motoPriceNote = `${motoPriceLabel}. ${motoPriceStatus}`;

export type MotoPhoto = { image: ImageMetadata; alt: string };
type Motorcycle = {
  name: string;
  group: 'A1' | 'A2' | 'A';
  description: string;
  photo?: MotoPhoto;
};
// Confirmed by the operator on 4 December 2026. Exact Honda model and photos await confirmation.
export const motoFleet: Motorcycle[] = [
  {
    name: 'Honda 125',
    group: 'A1',
    description:
      'Lehká stopětadvacítka pro první zkušenosti s motorkou. Procvičíš práci se spojkou, plynem a brzdami, rozjezdy, rovnováhu i pomalé manévrování.',
  },
  {
    name: 'Kawasaki Z300',
    group: 'A2',
    description:
      'Motocykl pro výcvik skupiny A2. Naučíš se přesně ovládat motorku při pomalé jízdě, zatáčení, brzdění i v běžném silničním provozu.',
  },
  {
    name: 'Kawasaki Z650',
    group: 'A',
    description:
      'Na silnějším motocyklu budeš trénovat ovládání stroje, plynulost jízdy, bezpečné brzdění a dovednosti potřebné pro velkou motorku.',
  },
  {
    name: 'Suzuki Bandit',
    group: 'A',
    description:
      'Výcvikový motocykl pro skupinu A, na kterém rozvíjíš práci s výkonem, ovládání motorky a jistotu v silničním provozu.',
  },
];
export const motoTrainingPhotos: MotoPhoto[] = [];
export const motoInstructorPhotos: MotoPhoto[] = [];

export const motoGroups = [
  {
    id: 'am',
    name: 'AM',
    age: 'Od 15 let',
    description:
      'Mopedy a lehká vozidla s konstrukční rychlostí do 45 km/h v zákonem vymezených kategoriích.',
    slug: 'ridicak-skupina-am',
  },
  {
    id: 'a1',
    name: 'A1',
    age: 'Od 16 let',
    description:
      'Lehké motocykly do 125 cm³, 11 kW a s poměrem výkonu k hmotnosti nejvýše 0,1 kW/kg.',
    slug: 'ridicak-skupina-a1',
  },
  {
    id: 'a2',
    name: 'A2',
    age: 'Od 18 let',
    description:
      'Motocykly do 35 kW a 0,2 kW/kg, které nebyly upraveny z motocyklu s více než dvojnásobným výkonem.',
    slug: 'ridicak-skupina-a2',
  },
  {
    id: 'a',
    name: 'A',
    age: 'Obvykle od 24 let',
    description:
      'Motocykly bez výkonového omezení. Od 20 let při alespoň dvouletém držení skupiny A2.',
    slug: 'ridicak-skupina-a',
  },
] as const;

export const motoTrainingSteps = [
  {
    title: 'Teorie',
    description:
      'Pravidla provozu, přednosti, značky a bezpečné chování na silnici. Zvláštní pozornost věnujeme viditelnosti motorkáře, bezpečným odstupům a předvídání chyb ostatních.',
  },
  {
    title: 'První jízdy na cvičišti',
    description:
      'Od základů: rozjíždění, zastavení, práce se spojkou, plynem a brzdami. Postupně získáš rovnováhu a cit pro pomalé manévrování.',
  },
  {
    title: 'Zkouškové manévry',
    description:
      'Slalom, osmičky, pomalá jízda, otáčení, vyhýbání a brzdění. Vysvětlíme ti, jak úkony provádět a proč jsou důležité i v běžném provozu.',
  },
  {
    title: 'Silniční provoz',
    description:
      'Jízdní pruhy, křižovatky, odbočování, odstupy a reakce na ostatní. Cílem je klidná, bezpečná a předvídavá jízda.',
  },
  {
    title: 'Závěrečná příprava',
    description:
      'Upevníme dovednosti a vrátíme se k tomu, co ještě potřebuješ procvičit. Termíny zkoušek přiděluje příslušný úřad, konkrétní datum proto předem negarantujeme.',
  },
];

export const motoReasons = [
  [
    'Učíme bez zbytečného stresu',
    'Nikdo se nerodí jako hotový řidič. Vysvětlujeme věci trpělivě, bez křiku a bez zbytečného tlaku.',
  ],
  [
    'Zkušenosti z výcviku skupiny B',
    'Jasný systém, srozumitelnou komunikaci a individuální přístup používáme při výuce auta i motorky.',
  ],
  [
    'Víš, co se učíš a proč',
    'Nestačí zvládnout úkon u zkoušky. Důležité je rozumět jeho použití v reálném provozu.',
  ],
  [
    'Vlastní motocykly',
    'Honda, Kawasaki a Suzuki. Skutečné výcvikové stroje pro různé skupiny motocyklových oprávnění.',
  ],
  [
    'Jasná komunikace',
    'Vysvětlíme ti postup přijetí, organizaci výcviku, potřebné dokumenty i následující kroky.',
  ],
] as const;

export const motoSources = [
  {
    name: 'Zákon č. 361/2000 Sb. – skupiny, věk a rovnocennost oprávnění (§ 80a, § 81, § 83)',
    url: 'https://e-sbirka.gov.cz/sb/2000/361',
  },
  {
    name: 'Zákon č. 247/2000 Sb. – přijetí, výcvik a doplňovací zkouška (§ 13, § 45b)',
    url: 'https://e-sbirka.gov.cz/sb/2000/247',
  },
  {
    name: 'Vyhláška č. 167/2002 Sb. – průběh praktické zkoušky a ochranná výstroj (§ 19)',
    url: 'https://e-sbirka.gov.cz/sb/2002/167',
  },
];

export const motoFaqs = [
  [
    'Kdy začíná přihlašování do moto kurzů 2027?',
    'Předběžný zájem je otevřený. Termín zahájení závazného přihlašování zatím není stanovený.',
  ],
  [
    'Kolik stojí řidičák na motorku v Praze?',
    `Podle ceníku BuBu ${motoLanding.prices.year} stojí Moto Rozšíření s 13 vyučovacími hodinami jízd ${money(motoLanding.prices.basic)} a Moto Začínáme s 20 hodinami ${money(motoLanding.prices.confidence)}. ${motoPriceStatus} Poplatky za závěrečné zkoušky se hradí zvlášť.`,
  ],
  [
    'Je předběžný zájem závazný?',
    'Ne. Vyplněním formuláře nevzniká objednávka, smlouva ani povinnost platit. Místo v kurzu tím není rezervované.',
  ],
  [
    'Kdy se dozvím další informace?',
    'Jakmile budou potvrzené podmínky přihlašování, ozveme se ti na kontakt uvedený ve formuláři.',
  ],
  [
    'Od kolika let můžu řídit motorku?',
    'AM od 15 let, A1 od 16 let, A2 od 18 let a A zpravidla od 24 let. Skupinu A lze získat od 20 let při alespoň dvouletém držení A2.',
  ],
  [
    'Jaký je rozdíl mezi A1, A2 a A?',
    'A1 zahrnuje lehké motocykly do 125 cm³ a 11 kW, A2 motocykly do 35 kW při splnění dalších zákonných limitů a A motocykly bez výkonového omezení. Liší se také minimální věk. Podrobné limity najdeš v porovnání skupin výše.',
  ],
  [
    'Můžu začít, když jsem nikdy na motorce nejel?',
    'Ano. Začínáme od základního ovládání. Pro první výcvik bez dosavadního řidičského oprávnění nabízí BuBu variantu Moto Začínáme s větším prostorem na procvičování.',
  ],
  [
    'Jaký je rozdíl mezi Moto Rozšíření a Moto Začínáme?',
    'Moto Rozšíření zahrnuje 13 vyučovacích hodin praktických jízd. Moto Začínáme nabízí 20 hodin, tedy sedm hodin navíc na nácvik a opakování. Jedna vyučovací hodina trvá 45 minut. Výběr se řídí také dosavadním oprávněním.',
  ],
  [
    'Na jakých motorkách se učí?',
    'Pro A1 používáme Hondu 125, pro A2 Kawasaki Z300 a pro skupinu A Kawasaki Z650 a Suzuki Bandit. Konkrétní stroj přidělujeme podle skupiny a organizace výcviku. Model pro AM zde zatím neuvádíme.',
  ],
  [
    'Jak dlouho trvá autoškola na motorku?',
    'Záleží na rozsahu kurzu, termínech jízd, počasí a dostupnosti závěrečné zkoušky. Přesný termín dokončení nelze garantovat.',
  ],
  ['Potřebuji vlastní motorku?', 'Ne. Výcvik probíhá na motocyklech autoškoly.'],
  [
    'Potřebuji vlastní výbavu?',
    'Pro jízdy potřebuješ vhodnou ochrannou výstroj: přilbu, rukavice, ochranné oblečení a pevnou obuv. Konkrétní požadavky a případné možnosti zapůjčení s tebou před zahájením potvrdíme; zapůjčení předem neslibujeme.',
  ],
  [
    'Co potřebuji k přijetí do autoškoly na motorku?',
    'Pro závazné přijetí bude potřeba žádost a posudek o zdravotní způsobilosti; musíš splnit také věkové a další zákonné podmínky. U nezletilých do 15 let zákon vyžaduje souhlas zákonného zástupce. Předběžný zájem nyní žádné dokumenty ani platbu nevyžaduje.',
  ],
  [
    'Jak probíhá závěrečná zkouška na motorku?',
    'V běžném kurzu absolvuješ test z pravidel a praktickou zkoušku. Praktická část ověřuje přípravu motocyklu, ovládání a zvláštní jízdní úkony na cvičišti, následně jízdu v provozu. U doplňovací zkoušky se rozsah liší podle typu rozšíření.',
  ],
  [
    'Mohu řídit motorku s řidičákem B?',
    'V České republice skupina B opravňuje také k řízení vozidel A1 s automatickou převodovkou a vozidel AM. Nejde o obecné oprávnění na manuální motorku A1 ani na A2 či A. Pro cestu do zahraničí si ověř místní uznávání tohoto oprávnění.',
  ],
  [
    'Jak probíhá rozšíření z A2 na A?',
    'Při alespoň dvouletém držení A2 můžeš získat A od 20 let. Zákon umožňuje za splnění podmínek doplňovací zkoušku z praktické jízdy. Obdobně lze po alespoň dvou letech A1 rozšířit na A2. Konkrétní postup a přípravu s tebou ověříme.',
  ],
  [
    'Kde v Praze probíhá zápis?',
    'Motocyklové kurzy zajišťuje Autoškola BuBu, U Kapliček 34, Praha 8 – Střížkov. Nyní přijímáme pouze online předběžný zájem; podmínky osobního zápisu oznámíme po potvrzení přihlašování.',
  ],
  [
    'Kdy začínají motocyklové kurzy?',
    'Termíny výuky pro sezonu 2027 upřesníme, jakmile bude harmonogram potvrzený. Praktické jízdy budou záviset také na vhodném počasí.',
  ],
] as const;
