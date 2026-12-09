// Motore delle regole di categoria.
//
// Le regole sono DATI dell'utente (file regole.json, salvato con il resto dei dati
// e nell'export cifrato), non codice: qui c'è solo il motore, testato con esempi
// inventati. Il repository è pubblico.
//
// CategoryRules = {
//   merchantRules: [{ contains, categoryId, incomeCategoryId?, word?, textContains? }],
//   signedRules:   [{ contains, incomeCategoryId, expenseCategoryId, word? }],
//   keywordRules:  [{ contains, categoryId, word? }],
//   kindRules:     [{ kind, categoryId }],
//   sectorRules:   [{ anyOf: [testo], categoryId }]
// }
// Ordine: esercente → segno → parola chiave → tipo di movimento → settore della carta.
// Vince la prima regola che corrisponde. `word: true` = deve essere una parola intera.
// `textContains` = condizione in più sul testo completo del movimento (es. la causale).

export function stripAccents(s) {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '')
}

/**
 * Chiave esercente: maiuscolo, senza accenti, senza prefissi dei sistemi di pagamento,
 * senza numeri di negozio né forme societarie. "TWINT * Coop-1234 Neuchâtel SA" → "COOP NEUCHATEL".
 */
export function merchantKey(text) {
  let s = stripAccents(String(text ?? '')).toUpperCase().trim()
  s = s.replace(/^(TWINT \*|PAYPAL \*|SUMUP +\*|NYX\*|ZETTLE_\*|SP |WWW\.)/, '')
  s = s.replace(/[*_/\\.,\-()'"]/g, ' ')
  s = s.replace(/\b\d[\d ]*\b/g, ' ')
  s = s.replace(/\b(SA|AG|SARL|SAS|GMBH|SRL|SPA|INC|LTD|S A|SA$)\b/g, ' ')
  return s.replace(/\s+/g, ' ').trim()
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function matches(rule, key, text = '') {
  const p = rule.contains.trim()
  if (!p) return false
  if (rule.textContains && !stripAccents(text).toUpperCase().includes(rule.textContains.toUpperCase())) return false
  if (rule.word) return new RegExp(`(^| )${escapeRegExp(p)}( |$)`).test(key)
  return key.includes(p)
}

/**
 * Categoria per un movimento importato.
 * row: { merchantKey, amount (centesimi con segno), kind, sector, text }
 * Restituisce { categoryId, source } oppure { categoryId: null, source: null }.
 */
export function categorize(row, rules) {
  if (!rules) return { categoryId: null, source: null }
  const key = row.merchantKey ?? ''
  const incoming = row.amount > 0

  for (const r of rules.merchantRules ?? []) {
    if (matches(r, key, row.text)) {
      const id = incoming && r.incomeCategoryId ? r.incomeCategoryId : r.categoryId
      return { categoryId: id, source: 'esercente' }
    }
  }
  for (const r of rules.signedRules ?? []) {
    if (matches(r, key)) {
      return { categoryId: incoming ? r.incomeCategoryId : r.expenseCategoryId, source: 'segno' }
    }
  }
  for (const r of rules.keywordRules ?? []) {
    if (matches(r, key)) return { categoryId: r.categoryId, source: 'parola chiave' }
  }
  for (const r of rules.kindRules ?? []) {
    if (r.kind === row.kind) return { categoryId: r.categoryId, source: 'tipo' }
  }
  const sector = stripAccents(row.sector ?? '').toUpperCase()
  if (sector) {
    for (const r of rules.sectorRules ?? []) {
      if (r.anyOf.some((k) => sector.includes(stripAccents(k).toUpperCase()))) {
        return { categoryId: r.categoryId, source: 'settore' }
      }
    }
  }
  return { categoryId: null, source: null }
}

/** Controlla la forma di un file regole.json prima di caricarlo. */
export function validateRulesFile(json) {
  const errors = []
  if (!json || json.format !== 'family-dragons/rules') return ['Il file non è un file di regole di Family Dragons']
  if (!Array.isArray(json.categories)) errors.push('Elenco categorie mancante')
  const ids = new Set((json.categories ?? []).map((c) => c.id))
  for (const c of json.categories ?? []) {
    if (!c.id || !c.name || !['expense', 'income'].includes(c.kind)) errors.push(`Categoria non valida: ${JSON.stringify(c)}`)
  }
  const refs = []
  for (const r of json.merchantRules ?? []) refs.push(r.categoryId, r.incomeCategoryId)
  for (const r of json.signedRules ?? []) refs.push(r.incomeCategoryId, r.expenseCategoryId)
  for (const k of ['keywordRules', 'kindRules', 'sectorRules']) for (const r of json[k] ?? []) refs.push(r.categoryId)
  for (const id of refs) if (id != null && !ids.has(id)) errors.push(`Regola verso una categoria inesistente: ${id}`)
  for (const id of json.incomeCategoryIds ?? []) if (!ids.has(id)) errors.push(`Entrata inesistente: ${id}`)
  if (json.commitments != null && !Array.isArray(json.commitments)) errors.push('Voci ricorrenti non valide')
  return errors
}

/**
 * Carica un file di regole nei dati: aggiunge le categorie che mancano (stesso id)
 * e sostituisce le regole. Non tocca categorie e movimenti esistenti.
 */
export function loadRules(data, json) {
  const errors = validateRulesFile(json)
  if (errors.length) throw new Error(errors.join('\n'))
  // Le categorie del file aggiornano nome, tipo e gruppo di quelle con lo stesso id.
  const fromFile = new Map(json.categories.map((c) => [c.id, c]))
  const existing = new Set(data.categories.map((c) => c.id))
  const updated = data.categories.map((c) => {
    const f = fromFile.get(c.id)
    return f ? { ...c, name: f.name, kind: f.kind, ...(f.group ? { group: f.group } : {}) } : c
  })
  const added = json.categories
    .filter((c) => !existing.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, kind: c.kind, ...(c.group ? { group: c.group } : {}) }))
  const { merchantRules = [], signedRules = [], keywordRules = [], kindRules = [], sectorRules = [] } = json
  // Voci ricorrenti: quelle del file sostituiscono quelle con lo stesso id; le decisioni
  // prese nell'app (decision) restano se il file non le specifica.
  let commitments = data.commitments ?? []
  if (Array.isArray(json.commitments)) {
    const byId = new Map(commitments.map((c) => [c.id, c]))
    for (const c of json.commitments) byId.set(c.id, { ...c, decision: c.decision ?? byId.get(c.id)?.decision ?? null })
    commitments = [...byId.values()]
  }
  const settings = json.incomeCategoryIds ? { ...(data.settings ?? {}), incomeCategoryIds: json.incomeCategoryIds } : data.settings
  return {
    data: {
      ...data,
      categories: [...updated, ...added],
      categoryRules: { merchantRules, signedRules, keywordRules, kindRules, sectorRules },
      ...(commitments.length ? { commitments } : {}),
      ...(settings ? { settings } : {})
    },
    addedCategories: added.length,
    commitments: json.commitments?.length ?? 0
  }
}

/**
 * Riapplica le regole ai movimenti già importati, tranne quelli categorizzati a mano.
 * Utile dopo aver caricato regole nuove.
 */
export function reapplyRules(data) {
  let changed = 0
  const transactions = data.transactions.map((t) => {
    if (t.kind === 'transfer' || t.categorySource === 'manual' || t.merchantKey == null) return t
    const amount = t.kind === 'income' ? t.amount : -t.amount
    const row = { merchantKey: t.merchantKey, amount, kind: t.bankKind, sector: t.sector, text: t.description }
    const { categoryId, source } = categorize(row, data.categoryRules)
    if (categoryId === (t.categoryId ?? null)) return t
    changed++
    return { ...t, categoryId, categorySource: source ? 'rule' : null }
  })
  return { data: { ...data, transactions }, changed }
}
