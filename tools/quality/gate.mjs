// Quality gate: combines the critics' criteria into a score per item and lists every item under the bar.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BAR = 8.5;
const MAX_ABOVE_WEAKEST = 1.5;

/** Overall score of one item, or null when it has not been graded properly. */
export function overall(item) {
  const v = Object.values(item.criteria || {});
  if (item.score === 'ungraded' || !v.length || v.some((x) => typeof x !== 'number' || !(x >= 0 && x <= 10))) return null;
  if (!item.evidence?.length) return null;
  const mean = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1e6) / 1e6; // (8.499999999999998 is 8.5)
  return Math.min(mean, Math.min(...v) + MAX_ABOVE_WEAKEST);
}

/** Latest round of each item wins. */
export function latest(files) {
  const out = new Map();
  for (const f of files) for (const it of f.items) {
    const old = out.get(it.id);
    if (!old || f.round >= old.round) out.set(it.id, { ...it, round: f.round, overall: overall(it) });
  }
  return [...out.values()];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('../../docs/quality/scores/', import.meta.url);
  const only = process.argv[2];
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const items = latest(files.filter((f) => !only || f.batch === only)).sort((a, b) => (a.overall ?? -1) - (b.overall ?? -1));
  const passes = (i) => i.overall !== null && i.overall >= BAR;
  for (const i of items) {
    console.log(`${passes(i) ? 'PASS' : 'REDO'}  ${i.overall === null ? 'ungraded' : i.overall.toFixed(2)}  r${i.round}  ${i.id}`);
    if (!passes(i)) for (const s of i.improve || []) console.log(`        - ${s}`);
  }
  const redo = items.filter((i) => !passes(i)).length;
  console.log(`\n${items.length - redo} passed, ${redo} to redo, bar ${BAR}`);
  process.exit(redo || !items.length ? 1 : 0);
}
