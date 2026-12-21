# Napojenie Supabase databázy

Objednávky, termíny zápisu, zmeny termínu a interná správa používajú serverový Supabase adaptér. Klient nikdy nedostáva service role key ani priamy prístup do tabuliek.

## 1. Vytvor Supabase projekt

V Supabase vytvor nový projekt a ulož si:

- Project URL: `https://...supabase.co`
- Service role key: iba server, nikdy nie do prehliadača
- Postgres connection string: ideálne pooler/transaction connection string pre migrácie

## 2. Aplikuj migrácie

Lokálne v bezpečnom termináli nastav connection string a spusti:

```bash
SUPABASE_DB_URL="postgresql://..." npm run db:migrate
```

Na Windows PowerShell:

```powershell
$env:SUPABASE_DB_URL="postgresql://..."
npm run db:migrate
Remove-Item Env:SUPABASE_DB_URL
```

Runner vykoná iba migrácie, ktoré ešte nie sú zapísané v `bubu_private.schema_migrations`. Ak sa už vykonaná migrácia zmení, zastaví sa na checksum chybe.

## 3. Nastav Vercel env premenné

Na Verceli nastav minimálne:

```env
APP_ENV=preview
APP_ORIGIN=https://tvoja-vercel-url.vercel.app
SUPABASE_URL=https://tvoj-projekt.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
RATE_LIMIT_SECRET=nahodny-dlhy-secret-min-32-znakov
RECAPTCHA_ADAPTER=local
EMAIL_ADAPTER=local
ANALYTICS_ADAPTER=noop
```

Pre kontaktný formulár ešte:

```env
CONTACT_WEBHOOK_URL=https://...
GENERAL_CONTACT_EMAIL=info@autoskolabubu.cz
```

## 4. Čo má po napojení fungovať

- `/api/slots` číta dostupné 20-minútové sloty zo Supabase a podľa potreby ich dogeneruje z otváracích hodín.
- `/api/orders` uloží objednávku, doplnky, súhlasy a rezervovaný termín zápisu.
- `/dekujeme?kod=BUBU-...` zobrazí zhrnutie objednávky a termínu.
- `/spravovat-termin?kod=BUBU-...` umožní zmeniť alebo zrušiť termín.
- `/sprava` presmeruje neprihláseného používateľa na `/sprava/prihlaseni`.
- Prihlásenie overuje e-mail a heslo cez Supabase Auth. Prístup vyžaduje aj aktívny záznam v `bubu_private.admin_users`.

## Supabase Auth a chránené trasy

Existujúci projekt: `autoskola_bubu` (`dsbpmbbxbnubtaabbzcn`). V nasadení nastav
`SUPABASE_URL=https://dsbpmbbxbnubtaabbzcn.supabase.co`, `BUBU_AUTH_PUBLISHABLE_KEY`
a existujúci serverový `SUPABASE_SERVICE_ROLE_KEY`. Publishable key nájdeš v Supabase
Dashboard → Settings → API Keys. Kľúč musí patriť k rovnakému projektu ako SUPABASE_URL.
Prihlasovanie uprednostňuje BUBU_AUTH_PUBLISHABLE_KEY pred SUPABASE_PUBLISHABLE_KEY z integrácie Vercelu. `SUPABASE_ANON_KEY` je podporovaný ako staršia alternatíva.
Tieto premenné nepotrebujú prefix `PUBLIC_`, pretože prihlásenie beží na serveri.

Najskôr aplikuj migráciu `supabase_auth_admin_sessions`, potom nasaď web.
V Auth → Providers povoľ e-mail/heslo. Verejnú registráciu nechaj vypnutú;
aplikácia registračnú trasu neposkytuje. Pre lokálny vývoj použi lokálny Supabase
a lokálne kľúče; režim `APP_ENV=local` zámerne nepovoľuje cloudovú databázu.

Existujúci aktívni administrátori sa pri prvom úspešnom prihlásení pôvodným heslom
automaticky prenesú do Supabase Auth cez serverové `admin.createUser`. Samotný prenos neposiela potvrdzovací e-mail. Na dokončenie prihlásenia je potrebný jednorazový kód zaslaný cez Lettermint. Existujúci Auth účet sa týmto postupom nikdy neprepíše ani neobnoví jeho
heslo. Po vytvorení Auth účtu spravuj heslo v Supabase Auth; zmena starého hesla
v `admin_users` nemôže zmeniť heslo Auth účtu. Nový administrátor potrebuje potvrdený
Auth účet a aktívny záznam s rovnakým e-mailom v existujúcom admin allowliste.

Middleware chráni celé `/sprava` vrátane všetkých akcií. Výnimkou sú iba prihlasovací
a odhlasovací endpoint, ktoré overujú Origin pri POST. Každý chránený požiadavok
overuje používateľa cez `auth.getUser()` a porovná jeho potvrdený e-mail s aktívnou
databázovou reláciou. Stará admin cookie samotná prístup neumožní. Zápisové požiadavky
bez prihlásenia vracajú 401, cudzie alebo chýbajúce Origin 403.
Pri chýbajúcej konfigurácii alebo nedostupnom serveri sa prístup zamietne (503).
Cookies sú HttpOnly, na HTTPS aj Secure; odpovede majú `private, no-store`. Relácia správy trvá najviac
8 hodín a odhlásenie zruší Auth aj databázovú reláciu.

Kontrola po nasadení: otvor `/sprava` bez cookies, prihlás sa existujúcim admin účtom,
over prehľad a akciu, odhlás sa a skús obnoviť prehľad. Účet mimo admin allowlistu
nesmie získať prístup. Existujúce tabuľky zostávajú dostupné iba serverovým RPC;
bežní Auth používatelia nedostávajú oprávnenie na čítanie objednávok.

## Overovanie a čistenie údajov

Pred nasadením aplikuj aj migráciu `email_access_retention`. Over prítomnosť
`RATE_LIMIT_SECRET` (aspoň 32 znakov), `LETTERMINT_PROJECT_TOKEN` a `CRON_SECRET`.
Administrátor po hesle zadá kód z e-mailu v tom istom prehliadači.
Kód na správu objednávky dostane iba adresa z objednávky. Každý kód platí
10 minút a má najviac päť pokusov. Prístup k objednávke po overení trvá 30 minút.
Čerstvé potvrdenie umožňuje iba čítanie na 10 minút.

Vercel denne o 02.25 UTC volá `/api/cron/privacy-cleanup`. Funkcia odstráni
expirované relácie správy, kódy, overovacie tokeny a počítadlá požiadaviek.
Zo správ so stavom sent po 30 dňoch odstráni iba pole outboxMessage.
Záznam o doručení, príjemca, predmet aj ostatné metadáta zostávajú.
Pri návrate na predchádzajúce nasadenie môžu nové databázové objekty zostať.

## Bezpečnostné poznámky

- Priamy prístup `anon` a `authenticated` na tabuľky je v migráciách vypnutý cez RLS a revoke pravidlá.
- Web používa iba serverové RPC volania cez service role key.
- Rate limit používa hashovaný fingerprint a samostatné buckety v privátnej schéme.
- Pred ostrým prehodením domény treba vymeniť preview captcha/e-mail adaptéry za produkčné integrácie.
