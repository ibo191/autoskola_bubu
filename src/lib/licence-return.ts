import { money } from './format';
import { licenceReturnPrice } from './catalog/rates';

export const licenceReturnDocuments = [
  'Výpis z evidenční karty řidiče, abychom mohli ověřit, že již netrvá zákaz řízení.',
  'Platný zdravotní posudek.',
  'Dopravně psychologické vyšetření, pokud je ve vašem případě vyžadováno.',
  'Případně rozhodnutí nebo jiný dokument potvrzující ukončení zákazu řízení.',
] as const;
export const licenceReturnFeeDescription =
  `Částka ${money(licenceReturnPrice)} je pouze administrativní poplatek za zpracování a přijetí žádosti a zařazení do pořadníku zkouškového seznamu. Kondiční jízdy nejsou v této ceně zahrnuty.`;
export const licenceReturnDrivingConditions =
  'Vyhrazujeme si právo požadovat kondiční jízdy. Jejich potřebný počet určuje autoškola podle připravenosti žadatele. Tyto jízdy se hradí samostatně.';
