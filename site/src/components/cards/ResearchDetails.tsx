import type { ReactNode } from 'react';
import type { CardRecordV2 } from '@/lib/cards/research';
import { withBase } from '@/lib/site';

const SECTIONS = [
  ['identity', 'Card identity', 'Issuer, network, availability and the card’s place in the catalog.'],
  ['fees_and_charges', 'Fees & charges', 'Joining, renewal, interest, cash advances and other costs.'],
  ['limits_and_non_credit_fields', 'Limits & non-credit features', 'Deposit requirements, debit limits, reloads and foreign-currency features.'],
  ['category_rates', 'Rewards by spending category', 'Published category rates, monthly caps and qualifying conditions.'],
  ['benefits_catalog', 'Benefit-by-benefit value', 'Quantities, direct costs, spend gates and sourced valuation assumptions.'],
  ['valuation_model', 'Valuation scenarios', 'Low-end, base-case and high-end inputs—not a promised return.'],
  ['rewards', 'Earning & redeeming rewards', 'Earning rules, redemption choices, transfers and expiry.'],
  ['lounge_access', 'Lounge access', 'Visit periods, spend gates, guests and add-on eligibility.'],
  ['lifestyle_and_perks', 'Lifestyle & perks', 'Golf, movies, dining and wellness, with their conditions.'],
  ['insurance_and_protection', 'Insurance & protection', 'Coverage limits are not cash benefits or guaranteed claim payments.'],
  ['exclusions', 'Exclusions', 'Spending and merchants that may not qualify.'],
  ['operational_and_friction', 'Everyday use & friction', 'Controls, servicing, booking requirements and restrictions.'],
  ['eligibility_and_application', 'Eligibility & application', 'Age, income, documents and official application information.'],
  ['audit_and_evidence', 'Sources & evidence', 'Field-level provenance, research dates, notes and remaining gaps.'],
] as const;
const WORDS: Record<string, string> = { inr: 'INR', usd: 'USD', gst: 'GST', upi: 'UPI', ncmc: 'NCMC', fd: 'FD', atm: 'ATM', pos: 'POS', ecom: 'online', apr: 'APR', mad: 'minimum amount due', mccs: 'MCCs', nri: 'NRI', cibil: 'CIBIL', itr: 'ITR', mitc: 'MITC', kfs: 'KFS', pdf: 'PDF', url: 'URL', id: 'ID', ids: 'IDs', pct: '(%)', ltf: 'lifetime free', dcc: 'DCC', ott: 'OTT' };
const LABELS: Record<string, string> = { category_21: 'Editorial category', is_ltf: 'Lifetime-free status', verified_by: 'Verifier recorded', confidence_score: 'Recorded confidence score', null_fields_count: 'Fields marked unknown', field_evidence: 'Field-level evidence', low_end: 'Low-end scenario', base_case: 'Base-case scenario', high_end: 'High-end scenario', source_url: 'Source URL', sourceUrl: 'Source URL', checkedAt: 'Research date', sourceKind: 'Evidence type', annual_fee_gst_extra: 'GST extra on annual fee', joining_fee_gst_extra: 'GST extra on joining fee' };
function label(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[_. ]/).map((word) => WORDS[word] ?? word);
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
/** A missing value is not a negative answer. Preserve recorded zero and false. */
export function hasRecordedValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.some(hasRecordedValue);
  if (typeof value === 'object') return Object.values(value).some(hasRecordedValue);
  return false;
}

function Value({ value, name }: { readonly value: unknown; readonly name: string }): ReactNode {
  if (!hasRecordedValue(value)) return null;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (name.endsWith('_inr')) return `₹${money.format(value)}`;
    if (name.endsWith('_usd')) return `US$${money.format(value)}`;
    if (name.endsWith('_pct')) return `${money.format(value)}%`;
    return money.format(value);
  }
  if (typeof value === 'string') {
    if (/^https?:\/\//i.test(value)) return <a href={value} target="_blank" rel="noopener noreferrer nofollow">{value}<span className="sr-only"> (opens in a new tab)</span></a>;
    return value.includes('_') && /^[a-z_]+$/.test(value) ? label(value) : value;
  }
  if (Array.isArray(value)) {
    return <ul className="cards-field-list">{value.map((item, index) => hasRecordedValue(item) ? <li key={`${name}-${index}`}><Value value={item} name={name} /></li> : null)}</ul>;
  }
  if (typeof value === 'object' && value !== null) return <RecordedFields fields={value as Record<string, unknown>} />;
  return null;
}
export function RecordedFields({ fields }: { readonly fields: Record<string, unknown> }) {
  if (!hasRecordedValue(fields)) return null;
  return <dl>{Object.entries(fields).map(([key, value]) => hasRecordedValue(value) ? <div className="cards-field-row" key={key}><dt>{label(key)}</dt><dd><Value name={key} value={value} /></dd></div> : null)}</dl>;
}
type Audit = CardRecordV2['audit_and_evidence'];
type Evidence = NonNullable<Audit['field_evidence']>[number] | NonNullable<Audit['sourced_claims']>[number];
function EvidenceEntry({ entry, documents }: { readonly entry: Evidence; readonly documents: NonNullable<Audit['documents']> }) {
  const document = documents.find((item) => entry.document_id != null && item.document_id === entry.document_id);
  const isClaim = 'claim_id' in entry;
  return <article className="rounded-xl border p-4">
    <dl>
      {hasRecordedValue(isClaim ? entry.topic : entry.path) && <div className="cards-field-row"><dt>Claim or field</dt><dd><Value name="path" value={isClaim ? entry.topic : entry.path} /></dd></div>}
      {isClaim && hasRecordedValue(entry.paths) && <div className="cards-field-row"><dt>Related record paths</dt><dd><Value name="paths" value={entry.paths} /></dd></div>}
      {isClaim && hasRecordedValue(entry.reported_value_json) && <div className="cards-field-row"><dt>Preserved reported value (JSON, not a calculator input)</dt><dd><Value name="reported_value_json" value={entry.reported_value_json} /></dd></div>}
      {hasRecordedValue(entry.status) && <div className="cards-field-row"><dt>Evidence status</dt><dd><Value name="status" value={entry.status} /></dd></div>}
      {(isClaim || hasRecordedValue(entry.source_kind)) && <div className="cards-field-row"><dt>Evidence role</dt><dd>{isClaim ? 'Preserved research claim; not an assigned calculator input' : <Value name="source_kind" value={entry.source_kind} />}</dd></div>}
    </dl>
    {hasRecordedValue(entry.quotation) && <><p className="mt-3 text-sm font-semibold">Exact quotation</p><blockquote className="my-2 border-l-2 pl-4 text-sm leading-7">{entry.quotation}</blockquote></>}
    <RecordedFields fields={{ locator: entry.locator, checked_at: entry.checked_at, effective_from: entry.effective_from, effective_to: entry.effective_to, source_url: entry.source_url ?? document?.url }} />
    {isClaim && <RecordedFields fields={{ reason: entry.reason }} />}
    {document && <details className="mt-3"><summary className="cursor-pointer font-medium">Source document and dates</summary><RecordedFields fields={document} /></details>}
    <details className="mt-3"><summary className="cursor-pointer font-medium">Every recorded evidence field</summary><RecordedFields fields={entry} /></details>
  </article>;
}
function EvidenceSummary({ audit }: { readonly audit: Audit }) {
  const documents = audit.documents ?? [];
  const evidence = audit.field_evidence ?? [];
  const claims = audit.sourced_claims ?? [];
  const grouped = new Map<string, Evidence[]>();
  for (const entry of [...evidence, ...claims]) {
    const paths = 'paths' in entry ? entry.paths : entry.path === null ? [] : [entry.path];
    const roots = paths.map((path) => path.split(/[.\[]/, 1)[0]);
    const title = SECTIONS.find(([key]) => roots.includes(key))?.[1] ?? 'Claims without a mapped record field';
    const group = grouped.get(title);
    if (group) group.push(entry); else grouped.set(title, [entry]);
  }
  return <div className="mb-6 space-y-5">
    <div className="cards-tone-blue rounded-xl border p-4"><h3 className="font-semibold">Read the claim with its evidence</h3><p className="mt-2 text-sm leading-7">Quoted wording, locator, dates and status belong together. A check date is not an effective date. Legacy entries and claims without mapped calculator fields are not promoted to supported calculations. Missing status means status was not recorded, not that the claim is verified.</p></div>
    {grouped.size ? [...grouped].map(([title, entries]) => <section key={title}><h3 className="mb-3 text-lg font-semibold">{title}</h3><div className="space-y-3">{entries.map((entry, index) => <EvidenceEntry key={`${title}-${index}`} entry={entry} documents={documents} />)}</div></section>) : <p className="cards-field-unknown">No claim-level evidence entries recorded; this does not confirm the record is verified.</p>}
  </div>;
}
export function ResearchDetails({ detail }: { readonly detail: CardRecordV2 }) {
  const audit = detail.audit_and_evidence;
  const jsonHref = withBase(`/data/details/${encodeURIComponent(detail.identity.bank_slug)}/${encodeURIComponent(detail.identity.id)}.json`);
  const sections = SECTIONS.map(([key, title, summary]) => ({ key, title, summary, value: detail[key] }))
    .filter(({ value }) => hasRecordedValue(value));
  return <section aria-labelledby="research-heading">
    <div className="cards-section-head"><div><p className="cards-eyebrow">The full record · schema {detail.schema_version}</p><h2 id="research-heading">Look beyond the headline</h2><p>Only recorded fields are shown. Omitted fields are neither zero nor proof of no benefit; the full JSON retains all fields.</p><div className="cards-actions"><a className="cards-button" href={jsonHref}>Full JSON record for {detail.identity.name}</a><a href={withBase('/methodology/')}>How to read the evidence and estimates</a></div></div></div>
    <div className="my-5 grid gap-3 md:grid-cols-3">
      <div className="cards-tone-blue rounded-xl border p-4"><h3 className="font-semibold">Issuer facts and terms</h3><p className="mt-2 text-sm leading-7">Public rules need claim-specific sources, dates and scope. Recorded facts may still be legacy, conflicting or unsupported by the calculator.</p></div>
      <div className="cards-tone-violet rounded-xl border p-4"><h3 className="font-semibold">Editorial and user assumptions</h3><p className="mt-2 text-sm leading-7">Benefit prices, haircuts, intended use and hypothetical spending are assumptions—not issuer promises or verified eligibility.</p></div>
      <div className="cards-tone-emerald rounded-xl border p-4"><h3 className="font-semibold">Computed output</h3><p className="mt-2 text-sm leading-7">Scenario amounts are arithmetic over available inputs. Numerical completeness does not establish issuer verification or research completeness.</p></div>
    </div>
    {hasRecordedValue(audit.research_gaps) && <details className="cards-detail-section mb-5"><summary><h3 id="research-gaps-heading" className="font-semibold">Unresolved research gaps</h3><span>Open the recorded limitations before relying on a number.</span></summary><div className="cards-detail-body"><p className="my-2 text-sm text-muted-foreground">No recorded gaps does not mean every topic was examined.</p><Value name="research_gaps" value={audit.research_gaps} /></div></details>}
    <nav className="cards-section-nav" aria-label="Card detail sections">{sections.map(({ key, title }) => <a key={key} href={`#detail-${key}`}>{title}</a>)}</nav>
    <div className="mt-4">{sections.map(({ key, title, summary, value }) => <details key={key} id={`detail-${key}`} className="cards-detail-section" open={key === 'fees_and_charges'}><summary><h2>{title}</h2><span>{summary}</span></summary><div className="cards-detail-body">
      {key === 'audit_and_evidence' && <EvidenceSummary audit={audit} />}
      {key === 'benefits_catalog' && <p className="cards-note mb-4">Issuer entitlement and spend gates are separate from pricing assumptions. Read value and direct-cost bases independently: per-unit amounts and annual totals must not be multiplied the same way. Transfer, gifting and resale are different permissions.</p>}
      {key === 'valuation_model' && <p className="cards-note mb-4">Hypothetical scenario inputs and computed outputs are not issuer facts. Stored scenarios are not your live estimator result; compare only matching assumptions and fee periods. Percentage fields use percentage points: 15 means 15%, while 0.15 means 0.15%.</p>}
      <Value name={key} value={value} />
    </div></details>)}</div>
  </section>;
}
