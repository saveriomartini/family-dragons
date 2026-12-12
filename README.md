# Family Dragons

App per il budget di famiglia: mostra quanto resta questo mese per le spese variabili,
la cascata delle priorità, gli addebiti automatici in arrivo, quanto costano gli
abbonamenti in un anno e le scadenze delle disdette.

L'app **non calcola e non importa nulla**: legge il file cifrato prodotto dalla pipeline
dati (repository privato `family-dragons-pipeline`, comando `fd export`). Questo
repository è pubblico e non contiene dati reali: solo codice e dati di esempio inventati.

## Comandi

```bash
npm ci            # installa le dipendenze
npm run dev       # sviluppo su http://localhost:5173/family-dragons/
npm test          # test (Vitest)
npm run lint      # ESLint
npm run build     # build di produzione in dist/
```

Il push su `main` pubblica su GitHub Pages (`.github/workflows/deploy.yml`) dopo lint, test e build.

## Come arrivano i dati

1. Sul PC: `uv run fd run`, poi `uv run fd export` (chiede una passphrase) nel repository
   della pipeline. Nasce `C:\DATA\family-dragons\export\family-dragons-dati.fdm`.
2. Nell'app, scheda **Dati**: scegli il file, inserisci la passphrase, **Carica**.
   Sul telefono il file arriva come preferisci (cloud, mail a te stesso): senza passphrase è illeggibile.
3. Il pacchetto decifrato resta nel browser (IndexedDB) fino al prossimo caricamento.

Formato del file: JSON `{format: "family-dragons/marts", version: 1, compression: "gzip", kdf, cipher, ciphertext}`,
AES-GCM 256 con chiave PBKDF2-SHA256 (310'000 iterazioni). Il contenuto è descritto in `src/domain/view.js`.

## Decisioni sugli abbonamenti

Su **Abbonamenti** si segna tengo / da valutare / da disdire. Le decisioni restano nel
browser come «da inviare»; in **Dati** si scaricano in `decisioni-AAAA-MM-GG.json`
(`format: "family-dragons/decisioni"`), da buttare in `_inbox` del lake. Al prossimo
`fd run` + `fd export` tornano nel file dati e spariscono dalla coda.

## Struttura

```
src/
  App.vue                   schede e stato (pacchetto + decisioni da inviare)
  components/
    MonthView.vue           Questo mese: resta, cascata P0–P8, conto del mese, zoom delle variabili
    CalendarView.vue        addebiti automatici e saldo previsto del conto corrente
    SubscriptionsView.vue   abbonamenti e spese fisse con i figli (es. dentro Swisscom), decisioni
    DeadlinesView.vue       rinnovi e data entro cui disdire
    ExploreView.vue         zoom libero su 1, 3, 6, 12 mesi
    DataView.vue            caricamento del file, decisioni da inviare, dati di esempio
    DrillNode.vue           riga dello zoom
  domain/
    view.js                 viste pure sul pacchetto (testate)
    money.js, dates.js      importi in centesimi, date ISO
  data/
    bundle.js               decifratura del file della pipeline
    decisions.js            coda delle decisioni e file per il lake
    store.js                IndexedDB (memoria nei test)
    demo.js                 pacchetto di esempio inventato
tests/                      Vitest; fixtures/esempio-dalla-pipeline.fdm è creato dalla pipeline Python
```

## Decisioni di modellazione

| # | Decisione | Perché |
| --- | --- | --- |
| D01 | Importi interi in centesimi; nel pacchetto le uscite sono negative | Niente errori di arrotondamento |
| D02 | Date e mesi come stringhe ISO | Niente sorprese di fuso orario |
| D19 | L'app legge un pacchetto JSON già calcolato dalla pipeline (piano, cascata, quote, calendario) | Un solo posto in cui si calcola; l'app è leggera e funziona offline anche sul telefono |
| D20 | Il pacchetto è cifrato con la stessa tecnica del vecchio backup | Il file può viaggiare su cloud e mail |
| D21 | Le decisioni prese nell'app tornano alla pipeline come file nel lake, non sono stato definitivo dell'app | Lo stato manuale vive nella pipeline (seed e lake), mai solo in un dispositivo |

Le decisioni D03–D18 della versione precedente (import dei CSV nell'app, regole, voci
ricorrenti) sono passate alla pipeline: vedi il suo README.
