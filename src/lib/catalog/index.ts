import { money } from '../format';
import { courseRates, drivingBlockPrice, licenceReturnPrice } from './rates';
export { money, drivingBlockPrice, licenceReturnPrice };
import { z } from 'zod';

export const branchId = z.enum(['strizkov', 'kladno', 'statenice']);
export type BranchId = z.infer<typeof branchId>;
const branchSchema = z.object({
  id: branchId,
  name: z.string().min(1),
  locality: z.string().min(1),
  address: z.string().min(1),
  phone: z.string().regex(/^\+420\d{9}$/),
  email: z.email(),
  hours: z.string().nullable(),
  bPrice: z.number().int().positive(),
});
export const branches = z.array(branchSchema).parse([
  {
    id: 'strizkov',
    name: 'Střížkov',
    locality: 'Praha 8',
    address: 'U Kapliček 34, Praha 8 – Střížkov',
    phone: '+420725717755',
    email: 'info@autoskolabubu.cz',
    hours: 'Pondělí a čtvrtek 15:00–18:00',
    bPrice: 25900,
  },
  {
    id: 'kladno',
    name: 'Kladno',
    locality: 'Kladno',
    address: 'Kladno · místo výuky podle potvrzeného termínu',
    phone: '+420725857884',
    email: 'info@autoskolabubu.cz',
    hours: null,
    bPrice: 20000,
  },
  {
    id: 'statenice',
    name: 'Statenice',
    locality: 'Praha-západ',
    address: 'Statenická 23, Statenice',
    phone: '+420725703171',
    email: 'info@autoskolabubu.cz',
    hours: 'Středa 15:45–18:30',
    bPrice: 25900,
  },
]);
export type Branch = (typeof branches)[number];
export const getBranch = (id: BranchId) => branches.find((b) => b.id === id)!;
export const courseId = z.enum([
  'b',
  'b-automat',
  'l17',
  'am',
  'a1',
  'a2',
  'a',
  'b96',
  'be',
  'kondicni',
  'vraceni',
]);
export type CourseId = z.infer<typeof courseId>;
const courseSchema = z.object({
  id: courseId,
  slug: z.string(),
  name: z.string(),
  category: z.enum(['auto', 'moto', 'prives']),
  description: z.string(),
  label: z.string(),
});
export const courses = z.array(courseSchema).parse([
  {
    id: 'b',
    slug: 'ridicak-skupina-b',
    name: 'Řidičák na auto',
    category: 'auto',
    label: 'Skupina B',
    description: 'Teorie, jízdy a příprava ke zkoušce. Od prvního rozjezdu po samostatnou jízdu.',
  },
  {
    id: 'b-automat',
    slug: 'ridicak-skupina-b-automat',
    name: 'Řidičák na automat',
    category: 'auto',
    label: 'B · automat',
    description: 'Soustřeďte se na provoz. Řazení nechte na autě. Na naší pobočce Střížkov.',
  },
  {
    id: 'l17',
    slug: 'l17',
    name: 'Za volant už v 17',
    category: 'auto',
    label: 'B · L17',
    description: 'Kurz skupiny B v režimu L17. Po získání řidičáku jezdíte do 18 let s mentorem.',
  },
  {
    id: 'am',
    slug: 'ridicak-skupina-am',
    name: 'První kilometry na motorce',
    category: 'moto',
    label: 'Skupina AM',
    description: 'Od ovládání motorky k jízdě v provozu. Výcvik na pobočce Střížkov.',
  },
  {
    id: 'a1',
    slug: 'ridicak-skupina-a1',
    name: 'Řidičák na lehkou motorku',
    category: 'moto',
    label: 'Skupina A1',
    description: 'Základy techniky, ovládání a bezpečné jízdy. Výcvik na Střížkově.',
  },
  {
    id: 'a2',
    slug: 'ridicak-skupina-a2',
    name: 'Další krok na dvou kolech',
    category: 'moto',
    label: 'Skupina A2',
    description: 'Vybereme výcvik podle vašeho současného oprávnění a zkušeností.',
  },
  {
    id: 'a',
    slug: 'ridicak-skupina-a',
    name: 'Řidičák na velkou motorku',
    category: 'moto',
    label: 'Skupina A',
    description: 'Nový kurz nebo rozšíření. Správnou cestu určí vaše dosavadní oprávnění.',
  },
  {
    id: 'b96',
    slug: 'b96',
    name: 'Více prostoru pro vaše plány',
    category: 'prives',
    label: 'Rozšíření B96',
    description: 'Rozšíření oprávnění pro jízdní soupravu. V ceně jsou 4 hodiny výcviku.',
  },
  {
    id: 'be',
    slug: 'be',
    name: 'Auto a přívěs',
    category: 'prives',
    label: 'Skupina B+E',
    description: 'Příprava na řízení soupravy s přívěsem. Výcvik na pobočce Střížkov.',
  },
  {
    id: 'kondicni',
    slug: 'kondicni-jizdy',
    name: 'Zpátky za volant s jistotou',
    category: 'auto',
    label: 'Kondiční jízdy',
    description:
      `Pro držitele řidičského průkazu skupiny B. Manuál na všech pobočkách, automat na Střížkově. Jeden blok trvá 90 minut a stojí ${money(drivingBlockPrice)}.`,
  },
  {
    id: 'vraceni',
    slug: 'vraceni-ridicskeho-opravneni',
    name: 'Přezkoušení pro vrácení řidičského oprávnění',
    category: 'auto',
    label: 'Vrácení řidičského oprávnění',
    description:
      `Vrácení řidičského oprávnění na Střížkově, v Kladně i ve Statenicích. Administrativní poplatek ${money(licenceReturnPrice)}, potřebný počet kondičních jízd určuje autoškola.`,
  },
]);
export type Course = (typeof courses)[number];
export const getCourse = (id: CourseId) => courses.find((c) => c.id === id)!;
export const motoEnrollmentPaused = true;
export const motoEnrollmentPausedMessage =
  'Řádné objednávky motocyklových kurzů otevřeme později. Předběžný zájem o sezonu 2027 můžete projevit na /motorky.';
export const priceSource = {
  url: 'https://www.autoskolabubu.cz/cenik',
  checkedAt: '2026-12-30',
  version: 'live-2026-08-28',
};
export const prices = z
  .object({
    motoBasic: z.number().int(),
    motoConfidence: z.number().int(),
    supplement: z.number().int(),
    b96: z.number().int(),
    be: z.number().int(),
  })
  .parse(courseRates);
export const fees = {
  schoolOrganization: 1000,
  authorityFirstExam: 700,
} as const;
export const examFeeRows = [
  {
    label: 'Zkouška v celém rozsahu',
    school: fees.schoolOrganization,
    authority: fees.authorityFirstExam,
  },
  { label: 'Opakovaný test z předpisů', school: 400, authority: 100 },
  { label: 'Opakovaná zkouška z ovládání a údržby vozidla', school: 400, authority: 200 },
  { label: 'Opakovaná praktická jízda', school: 800, authority: 400 },
] as const;
export function availableAt(course: Course, branch: BranchId) {
  return branch === 'strizkov' || (course.category === 'auto' && course.id !== 'b-automat');
}
export function carVariants(course: Course, branch: BranchId) {
  if (!availableAt(course, branch)) return [];
  const variants = [];
  if (course.id !== 'b-automat') variants.push('manuál');
  if (course.id !== 'b' && branch === 'strizkov') variants.push('automat');
  return variants;
}

export function displayPrice(course: Course, branch: BranchId): number {
  if (!availableAt(course, branch)) throw new Error('Unavailable combination');
  if (course.id === 'kondicni') return drivingBlockPrice;
  if (course.id === 'vraceni') return licenceReturnPrice;
  if (course.category === 'auto') return getBranch(branch).bPrice;
  if (course.id === 'a1') return prices.motoConfidence;
  return course.id === 'b96' ? prices.b96 : course.id === 'be' ? prices.be : prices.motoBasic;
}
