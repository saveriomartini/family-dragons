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

- I dati vivono nell'IndexedDB del browser di chi usa l'app (il vecchio
  `localStorage` viene migrato automaticamente al primo avvio).
- Backup e condivisione: export JSON **cifrato** con passphrase
  (AES-GCM 256, chiave PBKDF2-SHA256). Senza passphrase il file è illeggibile;
  se la passphrase si perde, il file non è recuperabile.
- Più avanti: un backend. Tutta l'app passa da `src/data/repository.js`
  (`load` / `save` / `clear`, asincroni): basterà un `createApiRepository` con
  lo stesso contratto, senza toccare dominio e UI.

## Le tre domande dell'app

- **Questo mese**: quanto resta per le spese variabili. Disponibile = entrate (previste o
  reali) − quote mensili delle spese fisse obbligatorie − abbonamenti; poi si sottraggono le
  spese variabili del mese. Zoom gruppo → categoria → esercente → movimenti.
- **Abbonamenti**: costo annuo di ogni abbonamento, canale di pagamento, decisione
  (tengo / da valutare / da disdire). Le voci pagate dentro un'altra (es. App Store nella
  bolletta del telefono) sono mostrate dentro il loro contenitore e non contate due volte.
- **Scadenze**: rinnovi dei prossimi 12 mesi e data entro cui disdire.

Le voci ricorrenti e le entrate che contano stanno nel file di configurazione personale
(categorie, regole, voci ricorrenti): un file di dati, mai nel repository.

## Import degli export UBS

Scheda **Importa**: si caricano una volta le regole (`regole.json`, un file di dati
personale che non va nel repository) e poi, ogni settimana, i CSV esportati
dall'e-banking UBS: conto comune, conto mutuo e l'export delle carte. L'anteprima
mostra per ogni file righe nuove, righe già presenti e i controlli (saldi riga per
riga per i conti, totali UBS per le carte, export troncato a 1000 righe); poi si
conferma.

## Struttura

```
src/domain/     logica pura, senza Vue né browser — testata in tests/
  money.js        importi in centesimi interi, parsing "1'250.50", cambio
  dates.js        mesi 'YYYY-MM' e giorni 'YYYY-MM-DD' come stringhe
  model.js        schema del documento e validateData()
  balances.js     saldi dei conti (giroconti inclusi, anche tra valute)
  budget.js       budget vs speso per categoria, nella valuta di base
  recurring.js    ricorrenze mensili/annuali e quelle ancora da registrare
  rules.js        motore delle regole di categoria (le regole sono dati dell'utente)
  importer.js     deduplica, giroconti, categorizzazione delle righe importate
src/import/
  text.js         decodifica UTF-8 / Windows-1252 e CSV con ";"
  ubs.js          parser degli export UBS (conto e carte)
src/components/   schermate Mese, Importa, Dati
src/data/
  repository.js   persistenza (IndexedDB oggi, API domani)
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
| D10 | I parser UBS leggono le colonne per posizione, non per nome | L'intestazione cambia con la lingua dell'e-banking (EN, FR, DE, IT) |
| D11 | Deduplica: conto + n° di transazione per i conti; per le carte conto carta + data + testo + importo + direzione + numero di occorrenza | Le carte non hanno n° di transazione e possono avere righe identiche legittime nello stesso giorno |
| D12 | Giroconti: stesso n° di transazione su due conti propri; IBAN proprio come controparte; pagamento carta ↔ accredito carta (stesso importo, ±5 giorni). Un lato può restare aperto fino al prossimo import | UBS usa lo stesso n° sui due lati; gli export arrivano in momenti diversi |
| D13 | Le categorie sono nette: un'entrata su una categoria di spesa è un rimborso | Rimborsi della cassa malati, amici che restituiscono la loro parte |
| D14 | Le regole di categoria sono dati (salvati e cifrati con il resto), il repository contiene solo il motore | Le regole rivelano esercenti, medici, datori di lavoro: il repository è pubblico |
| D15 | Persistenza su IndexedDB, con ripiego su localStorage | Due anni di movimenti occupano ~2 MB, vicino al limite di ~5 MB del localStorage |
| D16 | Tre tipi di uscita: fissa obbligatoria, abbonamento, variabile. Il tipo sta sulla voce ricorrente (esercente), non sulla categoria | Nella stessa categoria convivono spese fisse e variabili (Swisscom vs acquisti) |
| D17 | Le spese fisse contano come quota mensile: trimestrali 1/3, annuali 1/12; dallo storico: mensili = mediana dei mesi pagati, annuali = ultimo rinnovo, irregolari = media 12 mesi | Il mese della rata non deve sembrare un disastro; un abbonamento nuovo vale subito il prezzo pieno |
| D18 | Entrate del mese = max(previste, reali); previste = media 6 mesi delle categorie scelte. Le entrate non previste non aumentano il disponibile | Prudenza: regali e rimborsi straordinari non diventano budget |

## Prossimi passi

1. Lista dei movimenti del mese, con cambio di categoria a mano
2. Budget per categoria (partendo dalle medie dello storico)
3. Mutuo come accantonamento mensile (la rata è trimestrale)
4. Nomi dei conti e membri modificabili
5. Backend con accesso separato per i due membri
