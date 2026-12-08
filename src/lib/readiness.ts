import { FACTS, type FactDef } from './facts';
import { SOURCE_TAGS, SOURCE_LABELS, STATUS_LABELS, type Offer, type SourceTag } from './schema';

/** A bracketed placeholder such as [TBD] or [Broker-dealer], but not a [link](url). */
export const PLACEHOLDER = /\[[^\]\n]+\](?!\()/;

export interface FactRow {
  def: FactDef;
  source: SourceTag;
  value: unknown;
  ref?: string | undefined;
  note?: string | undefined;
}

export interface Readiness {
  slug: string;
  name: string;
  draft: boolean;
  cardOnly: boolean;
  counts: Record<SourceTag, number>;
  rows: FactRow[];
  /** Required facts that are missing (for card-only offers: only the card facts). */
  requiredMissing: FactRow[];
  /** Problems that block publishing (draft: false): missing Required facts, placeholders, unsourced research. */
  blockers: string[];
  /** Worth fixing but not blocking. */
  warnings: string[];
}

const hasPlaceholder = (v: unknown): boolean => {
  if (typeof v === 'string') return PLACEHOLDER.test(v);
  if (Array.isArray(v)) return v.some(hasPlaceholder);
  if (v && typeof v === 'object') return Object.values(v).some(hasPlaceholder);
  return false;
};

/** Short "On the page" text for the report, like the Reports tab in the Publishing Form. */
export function summarise(row: FactRow): string {
  const v = row.value;
  if (v === undefined || v === null) return row.note ?? (row.source === 'na' ? 'Not applicable' : 'Not given');
  if (typeof v === 'string') return row.def.id === 'A4' ? (STATUS_LABELS[v as keyof typeof STATUS_LABELS] ?? v) : v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) {
    const labels = v.map((x) =>
      typeof x === 'string'
        ? x
        : 'label' in (x as object) && 'value' in (x as object)
          ? `${(x as { label: string }).label} ${(x as { value: string }).value}`
          : (x as Record<string, unknown>).name ?? (x as Record<string, unknown>).title ?? (x as Record<string, unknown>).company ?? (x as Record<string, unknown>).label ?? (x as Record<string, unknown>).value ?? (x as Record<string, unknown>).date,
    );
    const s = labels.filter(Boolean).join(' · ');
    return row.note ? `${s} (${row.note})` : s;
  }
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (typeof o.display === 'string') return o.display;
    if (typeof o.summary === 'string') return o.summary;
    const s = Object.entries(o)
      .map(([k, x]) => `${k}: ${String(x)}`)
      .join('; ');
    return row.note ? `${s} (${row.note})` : s;
  }
  return String(v);
}

export function assess(offer: Offer): Readiness {
  const facts = offer.facts as Record<string, { value?: unknown; source: SourceTag; ref?: string; note?: string }>;
  const rows: FactRow[] = FACTS.map((def) => {
    const f = facts[def.id];
    if (!f) throw new Error(`${offer.slug}: fact ${def.id} is absent; every fact must be present (use source: missing or na)`);
    return { def, source: f.source, value: f.value, ref: f.ref, note: f.note };
  });

  const counts = Object.fromEntries(SOURCE_TAGS.map((t) => [t, 0])) as Record<SourceTag, number>;
  for (const r of rows) counts[r.source]++;

  const cardOnly = !offer.page;
  const inScope = (r: FactRow) => (cardOnly ? !!r.def.cardOnly : true);
  const requiredMissing = rows.filter((r) => inScope(r) && r.def.need === 'required' && r.source === 'missing');

  const blockers: string[] = [];
  const warnings: string[] = [];

  for (const r of requiredMissing) blockers.push(`${r.def.id} ${r.def.name} is missing${r.note ? `: ${r.note}` : ''}`);

  for (const r of rows) {
    if (!inScope(r)) continue;
    const tagged = r.source !== 'missing' && r.source !== 'na';
    if (tagged && (r.value === undefined || r.value === null)) {
      (r.def.need === 'required' ? blockers : warnings).push(`${r.def.id} ${r.def.name} is tagged ${SOURCE_LABELS[r.source]} but has no value`);
    }
    if (r.def.need === 'required' && hasPlaceholder(r.value)) blockers.push(`${r.def.id} ${r.def.name} contains a placeholder`);
    else if (hasPlaceholder(r.value)) warnings.push(`${r.def.id} ${r.def.name} contains a placeholder`);
  }

  if (!cardOnly) {
    // CS-5: disclaimer entities must all be real names.
    const g4 = offer.facts.G4.value ?? {};
    const missingEntities = (['sponsor', 'brokerDealer', 'manager'] as const).filter((k) => !g4[k] || PLACEHOLDER.test(g4[k] ?? ''));
    if (missingEntities.length) {
      const label = { sponsor: 'sponsor', brokerDealer: 'broker-dealer', manager: 'manager entity' };
      blockers.push(`G4 Disclaimer entities: ${missingEntities.map((k) => label[k]).join(', ')} not named (CS-5)`);
    }
    // IF-10: the fallback needs a real investor-relations email.
    if (offer.facts.H1.source !== 'missing' && !offer.facts.H1.value?.irEmail) blockers.push('H1 Interest routing: no investor-relations email for the fallback (IF-10)');
    // CS-13: publishing constraints must be answered.
    if (offer.facts.G3.source === 'missing') blockers.push('G3 Publishing constraints must be answered before publishing (CS-13)');
    // Content rule 4: every researched fact has an entry in sources.
    const sourceIds = new Set((offer.facts.G5.value ?? []).map((s) => s.id));
    for (const r of rows) {
      if (r.source === 'researched' && (!r.ref || !r.ref.split(/[,\s]+/).every((id) => sourceIds.has(id)))) {
        blockers.push(`${r.def.id} ${r.def.name} is Researched but its ref does not point to a source id in G5`);
      }
    }
    if (!offer.content) blockers.push('Offer has page: true but no content block');
  }

  return {
    slug: offer.slug,
    name: offer.facts.A1.value ?? offer.slug,
    draft: offer.draft,
    cardOnly,
    counts,
    rows,
    requiredMissing,
    blockers,
    warnings,
  };
}

/**
 * What must be fixed before members can see the offer as it is set up now: the full-page
 * checks, or only the card checks while the page is a draft (pageDraft) or there is no page.
 * The build, `npm run report --strict` and the tests all use this.
 */
export function publishingBlockers(offer: Offer): string[] {
  return assess(offer.pageDraft ? { ...offer, page: false } : offer).blockers;
}

/** Markdown report in the same shape as the Reports tab of the Offer Publishing Form. */
export function toMarkdown(r: Readiness): string {
  const c = r.counts;
  const total = r.rows.length;
  const lines: string[] = [];
  lines.push(`# Report: ${r.name}`, '');
  lines.push(
    `Of the ${total} facts, ${c.provided} were provided, ${c.researched} researched and ${c.drafted} drafted; ${c.missing} are missing and ${c.na} don’t apply.` +
      (r.cardOnly ? ' This offer is a home card only, so only the card facts are required.' : ''),
    '',
  );
  lines.push(`Status: ${r.draft ? 'draft (not visible to members)' : 'published'} · ${r.blockers.length ? `**${r.blockers.length} blocker(s) before publishing**` : 'ready to publish'}`, '');
  lines.push('### Required facts still missing', '');
  if (r.requiredMissing.length) for (const x of r.requiredMissing) lines.push(`- ${x.def.id} ${x.def.name}: ${x.note ?? 'not given'}`);
  else lines.push('- None');
  lines.push('');
  const other = r.blockers.filter((b) => !r.requiredMissing.some((m) => b.startsWith(`${m.def.id} `)));
  if (other.length) {
    lines.push('### Other blockers', '');
    for (const b of other) lines.push(`- ${b}`);
    lines.push('');
  }
  if (r.warnings.length) {
    lines.push('### Warnings', '');
    for (const w of r.warnings) lines.push(`- ${w}`);
    lines.push('');
  }
  lines.push('### All facts', '');
  lines.push('| # | Fact | On the page | Source | From |', '| --- | --- | --- | --- | --- |');
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  for (const row of r.rows) {
    lines.push(`| ${row.def.id} | ${row.def.name} | ${esc(summarise(row))} | ${SOURCE_LABELS[row.source]} | ${esc(row.ref ?? '')} |`);
  }
  return lines.join('\n') + '\n';
}
