# Family Dragons

App web per gestire le finanze personali e il budget di famiglia (due membri,
conto cointestato, CHF ed EUR). Stesso stack e stessa CI/CD di
[tb-maturite-ia](https://github.com/saveriomartini/tb-maturite-ia):
Vue 3 + Vite, ESLint, Vitest, deploy su GitHub Pages.

## Comandi

```bash
npm ci            # installa le dipendenze dal lockfile
npm run dev       # sviluppo su http://localhost:5173
npm run lint      # ESLint (style guide Vue)
npm test          # Vitest
npm run build     # build di produzione in dist/
```

La CI (`.github/workflows/deploy.yml`) esegue lint, test e build su ogni push
e pull request; pubblica su Pages solo da `main`.

## Dove stanno i dati

**Il repository è pubblico. Nessun dato reale entra mai nel repo**: niente
nomi, importi, IBAN, estratti conto, export. `src/data/demo.js` contiene solo
dati inventati e `.gitignore` esclude export, CSV e XML.

- v1: i dati vivono nel `localStorage` del browser di chi usa l'app.
- Backup e condivisione: export JSON **cifrato** con passphrase
  (AES-GCM 256, chiave PBKDF2-SHA256). Senza passphrase il file è illeggibile;
  se la passphrase si perde, il file non è recuperabile.
- Più avanti: un backend. Tutta l'app passa da `src/data/repository.js`
  (`load` / `save` / `clear`, asincroni): basterà un `createApiRepository` con
  lo stesso contratto, senza toccare dominio e UI.

## Struttura

```
src/domain/     logica pura, senza Vue né browser — testata in tests/
  money.js        importi in centesimi interi, parsing "1'250.50", cambio
  dates.js        mesi 'YYYY-MM' e giorni 'YYYY-MM-DD' come stringhe
  model.js        schema del documento e validateData()
  balances.js     saldi dei conti (giroconti inclusi, anche tra valute)
  budget.js       budget vs speso per categoria, nella valuta di base
  recurring.js    ricorrenze mensili/annuali e quelle ancora da registrare
src/data/
  repository.js   persistenza (localStorage oggi, API domani)
  encrypted-export.js  export/import cifrato
  demo.js         dati di esempio inventati
```

## Decisioni di modellazione

| # | Decisione | Perché |
|---|-----------|--------|
| D01 | Importi interi in centesimi, sempre positivi; il segno lo dà `kind` (`expense`, `income`, `transfer`) | Niente errori di arrotondamento, nessuna ambiguità sul segno |
| D02 | Date e mesi come stringhe ISO, mai `Date` nel modello | Niente sorprese di fuso orario; confronti lessicografici |
| D03 | Ogni conto ha una valuta; budget e totali nella valuta di base (`baseCurrency`, default CHF) | Il budget di famiglia si legge in una sola valuta |
| D04 | Tassi di cambio inseriti a mano per mese; vale l'ultimo ≤ mese del movimento; se manca, il movimento è segnalato e **non** conteggiato | Nessuna API esterna, nessun tasso inventato |
| D05 | Giroconti esclusi da entrate/uscite; `toAmount` per i giroconti tra valute | Spostare soldi tra conti non è spendere |
| D06 | Conto cointestato = `ownerIds` con più membri | Copre il conto comune e i conti personali con lo stesso modello |
| D07 | Budget per categoria: standard (`month: null`) + eccezione per mese | Si imposta una volta, si ritocca solo dove serve |
| D08 | Ricorrenze collegate ai movimenti con `recurringId`; il 31 diventa l'ultimo giorno del mese | Si vede cosa è già pagato e cosa manca |
| D09 | Un unico documento JSON validato a ogni salvataggio e import | Semplice da esportare, cifrare e migrare verso un backend |

## Prossimi passi

1. Schermata Movimenti: lista del mese e inserimento rapido
2. Schermata Budget: modifica dei budget per categoria
3. Conti, categorie, membri, ricorrenze (impostazioni)
4. Export/import cifrato nell'interfaccia
5. Backend con accesso separato per i due membri
