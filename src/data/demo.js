// Pacchetto di esempio, tutto inventato (Persona A e Persona B, esercenti fittizi):
// serve per provare l'app senza dati veri e per i test. Il repository è pubblico.

const PRIORITA = [
  ['P0', 'Casa'], ['P1', 'Cassa malati'], ['P2', 'Aiuto casa'], ['P3', 'Auto'], ['P4', 'Bambini'],
  ['P5', 'Utenze'], ['P6', 'Spesa alimentare'], ['P7', 'Altre spese fisse'], ['P8', 'Tutto il resto'], ['FC', 'Fuori cascata']
].map(([codice, nome], i) => ({ codice, ordine: codice === 'FC' ? 99 : i, nome, descrizione: '' }))

const CATEGORIE = [
  ['stipendi', 'Stipendi', 'Entrate', 'entrata', null],
  ['spesa', 'Spesa alimentare', 'Cibo', 'uscita', 'P6'],
  ['ristoranti', 'Ristoranti e bar', 'Cibo', 'uscita', 'P8'],
  ['trasporti', 'Trasporti pubblici', 'Mobilità', 'uscita', 'P8'],
  ['svago', 'Uscite, cultura ed eventi', 'Tempo libero', 'uscita', 'P8'],
  ['abbigliamento', 'Abbigliamento e scarpe', 'Acquisti', 'uscita', 'P8'],
  ['mutuo', 'Mutuo', 'Casa', 'uscita', 'P8'],
  ['cassa-malati', 'Cassa malati (premi)', 'Salute e assicurazioni', 'uscita', 'P8'],
  ['utenze', 'Telefono, internet e utenze', 'Casa', 'uscita', 'P8'],
  ['abbonamenti', 'Abbonamenti digitali e media', 'Tempo libero', 'uscita', 'P8']
].map(([id, nome, gruppo, tipo, priorita]) => ({ id, nome, gruppo, tipo, priorita, flessibilita: priorita === 'P6' ? 'comprimibile' : 'libera' }))

// voce: [id, nome, tipo, priorita, flessibilita, quota, canale, contenitore, giorno, categoria, esercente]
const VOCI = [
  ['mutuo', 'Mutuo', 'obbligatoria', 'P0', 'automatica', 120000, 'Conto comune', null, 30, 'mutuo', 'BANCA FITTIZIA'],
  ['cassa-malati', 'Cassa malati', 'obbligatoria', 'P1', 'automatica', 85000, 'Conto comune', null, 5, 'cassa-malati', 'CASSA MALATI ESEMPIO'],
  ['telecom', 'Telecom Esempio', 'abbonamento', 'P5', 'automatica', 15000, 'Conto comune', null, 28, 'utenze', 'TELECOM ESEMPIO'],
  ['telecom-tv', 'Televisore a rate', 'obbligatoria', 'P5', 'automatica', 3000, 'Bolletta Telecom', 'telecom', null, null, null],
  ['musica', 'Musica in streaming', 'abbonamento', 'P7', 'saltabile', 1300, 'Carta Persona B', null, 12, 'abbonamenti', 'STREAMING MUSICA'],
  ['video', 'Video in streaming', 'abbonamento', 'P5', 'saltabile', 1900, 'Carta Persona A', null, 20, 'abbonamenti', 'STREAMING VIDEO']
]

const VARIABILI = [
  ['spesa', 'SUPERMERCATO CENTRO', -8450], ['spesa', 'SUPERMERCATO CENTRO', -6120], ['spesa', 'PANETTERIA DEL LAGO', -1280],
  ['ristoranti', 'PIZZERIA AL PORTO', -6400], ['ristoranti', 'BAR DELLA STAZIONE', -820],
  ['trasporti', 'TRENI REGIONALI', -2400], ['svago', 'CINEMA ESEMPIO', -3600], ['abbigliamento', 'NEGOZIO SPORT', -8990],
  ['spesa', 'SUPERMERCATO CENTRO', 1250] // un rimborso
]

const pad = (n) => String(n).padStart(2, '0')

export function demoBundle(today = new Date().toISOString().slice(0, 10)) {
  const [y, m] = today.split('-').map(Number)
  const monthsBack = (k) => {
    const idx = y * 12 + (m - 1) - k
    return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`
  }
  const mesi = [2, 1, 0].map(monthsBack)
  const day = Math.min(Number(today.slice(8, 10)), 28)
  const movimenti = []
  const voci_mese = []
  const piano = []
  const cascata = []
  for (const [i, mese] of mesi.entries()) {
    const current = i === mesi.length - 1
    const lastDay = current ? day : 28
    if (!current || day >= 25) movimenti.push({ id: `s-${mese}`, data: `${mese}-25`, conto: 'comune', esercente: 'DATORE DI LAVORO SA', esercente_key: 'DATORE DI LAVORO', categoria: 'stipendi', voce: null, importo: 980000, natura: 'entrata', priorita: null, in_sospeso: false })
    for (const v of VOCI) {
      if (v[7]) {
        voci_mese.push({ voce_id: v[0], mese_key: `${mese}-01`, quota_prevista: v[5], importo_effettivo: v[5], n_pagamenti: 1 })
        continue
      }
      const paid = v[8] <= lastDay
      if (paid) movimenti.push({ id: `${v[0]}-${mese}`, data: `${mese}-${pad(v[8])}`, conto: 'comune', esercente: v[10], esercente_key: v[10], categoria: v[9], voce: v[0], importo: -v[5], natura: v[2], priorita: v[3], in_sospeso: false })
      voci_mese.push({ voce_id: v[0], mese_key: `${mese}-01`, quota_prevista: v[5], importo_effettivo: paid ? v[5] : 0, n_pagamenti: paid ? 1 : 0 })
    }
    VARIABILI.forEach(([cat, es, imp], j) => {
      const d = Math.min(lastDay, 2 + j * 3)
      if (current && 2 + j * 3 > lastDay) return
      movimenti.push({ id: `v-${mese}-${j}`, data: `${mese}-${pad(d)}`, conto: 'carta-a', esercente: es, esercente_key: es, categoria: cat, voce: null, importo: imp, natura: 'variabile', priorita: cat === 'spesa' ? 'P6' : 'P8', in_sospeso: current && j === 0 })
    })
    const entrateReali = movimenti.filter((x) => x.natura === 'entrata' && x.data.startsWith(mese)).reduce((s, x) => s + x.importo, 0)
    const previste = 980000
    const usate = Math.max(previste, entrateReali)
    const fisse = VOCI.filter((v) => !v[7] && v[2] === 'obbligatoria').reduce((s, v) => s + v[5], 0)
    const abb = VOCI.filter((v) => !v[7] && v[2] === 'abbonamento').reduce((s, v) => s + v[5], 0)
    const variabili = -movimenti.filter((x) => x.natura === 'variabile' && x.data.startsWith(mese)).reduce((s, x) => s + x.importo, 0) || 0
    piano.push({ mese_key: `${mese}-01`, entrate_previste: previste, entrate_reali: entrateReali, entrate_usate: usate, fisse, abbonamenti: abb, disponibile: usate - fisse - abb, variabili, resta: usate - fisse - abb - variabili })
    let cum = 0
    for (const p of PRIORITA) {
      const quota = VOCI.filter((v) => !v[7] && v[3] === p.codice).reduce((s, v) => s + v[5], 0)
      const speso = -movimenti.filter((x) => x.natura === 'variabile' && x.priorita === p.codice && x.data.startsWith(mese)).reduce((s, x) => s + x.importo, 0) || 0
      const attese = p.codice === 'P6' ? 60000 : p.codice === 'P8' ? 150000 : 0
      const impegno = quota + Math.max(attese, speso)
      if (p.codice !== 'FC') cum += impegno
      cascata.push({
        mese_key: `${mese}-01`, priorita: p.codice, ordine: p.ordine, nome: p.nome, quota_voci: quota, pagato_voci: 0,
        attese_variabili: attese, speso_variabili: speso, impegno: p.codice === 'FC' ? 120000 : impegno,
        cumulato: p.codice === 'FC' ? null : cum, entrate_usate: usate,
        coperto: p.codice === 'FC' ? null : cum <= usate, scoperto: p.codice === 'FC' ? null : Math.min(Math.max(cum - usate, 0), impegno),
        accantonabile: null
      })
    }
    const fc = cascata[cascata.length - 1]
    fc.accantonabile = Math.max(usate - cum, 0)
  }
  const mese = mesi[mesi.length - 1]
  const saldo = 245000
  let s = saldo
  const calendario = VOCI.filter((v) => !v[7] && v[4] === 'automatica').map((v) => ({
    mese_key: `${mese}-01`, data_prevista: `${mese}-${pad(v[8])}`, tipo: 'addebito', voce_id: v[0], nome: v[1], priorita: v[3],
    canale: v[6], importo_previsto: v[5], pagato: v[8] <= day, pagato_il: v[8] <= day ? `${mese}-${pad(v[8])}` : null,
    dal_conto_corrente: true, saldo_conto_corrente: saldo, saldo_al: today, saldo_previsto_dopo: null
  }))
  calendario.push({ mese_key: `${mese}-01`, data_prevista: `${mese}-25`, tipo: 'entrata', voce_id: 'entrata:stipendi', nome: 'Stipendi', priorita: null, canale: null, importo_previsto: 980000, pagato: day >= 25, pagato_il: null, dal_conto_corrente: true, saldo_conto_corrente: saldo, saldo_al: today, saldo_previsto_dopo: null })
  calendario.sort((a, c) => (a.data_prevista < c.data_prevista ? -1 : 1))
  for (const r of calendario) {
    if (r.pagato) continue
    s += r.tipo === 'entrata' ? r.importo_previsto : -r.importo_previsto
    r.saldo_previsto_dopo = s
  }
  return {
    meta: { schema: 1, generato_il: `${today}T08:00:00`, dati_al: today, mese_corrente: `${mese}-01`, esempio: true },
    priorita: PRIORITA,
    flessibilita: [],
    categorie: CATEGORIE,
    conti: [
      { id: 'comune', nome: 'Conto comune', tipo: 'corrente', rif_mascherato: '…0000', intestatario: 'Persona A e Persona B' },
      { id: 'carta-a', nome: 'Carta Persona A', tipo: 'carta di credito', rif_mascherato: '…1111', intestatario: 'Persona A' }
    ],
    piano,
    cascata,
    calendario,
    voci: VOCI.map((v, i) => ({
      id: v[0], ordine: i + 1, nome: v[1], tipo: v[2], gruppo: null, frequenza: 'mensile', importo_atteso: v[5],
      mese_inizio: null, mese_fine: null, stato: 'attiva', decisione: v[0] === 'musica' ? 'da valutare' : null,
      decisione_app_il: null, canale: v[6], contenitore: v[7], priorita: v[3], flessibilita: v[4],
      giorno_addebito: v[8], fuori_conto: false, nota: null, quota_corrente: v[5], costo_annuo: v[5] * 12,
      pagato_12_mesi: v[5] * 3, ultimo_mese_pagato: `${mese}-01`
    })),
    voci_mese,
    rinnovi: [{ voce: 'musica', voce_nome: 'Musica in streaming', etichetta: null, data: `${monthsBack(-1)}-15`, preavviso_giorni: 30, stato: 'attiva' }],
    movimenti: movimenti.sort((a, c) => (a.data < c.data ? 1 : -1)),
    righe_fattura: []
  }
}
