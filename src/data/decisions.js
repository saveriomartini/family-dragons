// Decisioni prese nell'app (tengo / da valutare / da disdire) e il file da buttare
// nel lake della pipeline, che le rende definitive.

export const DECISIONS_FORMAT = 'family-dragons/decisioni'
export const DECISIONS = ['tengo', 'da valutare', 'da disdire']

/** pending: { [voce]: { decisione, decisa_il } } */
export function setDecision(pending, voce, decisione, now = new Date().toISOString()) {
  if (decisione != null && !DECISIONS.includes(decisione)) throw new Error(`Decisione non valida: ${decisione}`)
  return { ...pending, [voce]: { decisione, decisa_il: now } }
}

export function decisionsFile(pending, now = new Date().toISOString()) {
  return JSON.stringify({
    format: DECISIONS_FORMAT,
    version: 1,
    esportato_il: now,
    decisioni: Object.entries(pending).map(([voce, d]) => ({ voce, decisione: d.decisione, decisa_il: d.decisa_il }))
  }, null, 2)
}

/**
 * Le decisioni già rientrate dalla pipeline (stessa decisione, registrata dopo che è stata
 * presa) si tolgono dalla coda; le altre restano.
 */
export function reconcile(pending, voci) {
  const byId = new Map(voci.map((v) => [v.id, v]))
  const out = {}
  for (const [voce, d] of Object.entries(pending)) {
    const v = byId.get(voce)
    const back = v && (v.decisione ?? null) === (d.decisione ?? null) && v.decisione_app_il && v.decisione_app_il >= d.decisa_il.slice(0, 19)
    if (v && !back) out[voce] = d
  }
  return out
}
