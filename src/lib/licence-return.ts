import { money } from './format';
import { licenceReturnPrice } from './catalog/rates';

export const licenceReturnDocuments = [
  'Výpis z evidenční karty řidiče, abychom mohli ověřit, že již netrvá zákaz řízení.',
  'Platný zdravotní posudek.',
  'Dopravně psychologické vyšetření, pokud je ve vašem případě vyžadováno.',
  'Případně rozhodnutí nebo jiný dokument potvrzující ukončení zákazu řízení.',
] as const;
export const licenceReturnFeeDescription =
  `Cena ${money(licenceReturnPrice)} zahrnuje zpracování žádosti, zařazení do pořadníku zkoušek a 4 hodiny jízd před zkouškou.`;
export const licenceReturnDrivingConditions =
  'Bez těchto jízd nelze službu objednat. Platíte zvlášť pouze za jízdy nad rámec těchto 4 hodin.';
