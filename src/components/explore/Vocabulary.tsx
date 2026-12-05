import { Anchor, Badge, CloseButton, Group, Paper, SegmentedControl, Table, Text, TextInput, Title } from '@mantine/core';
import * as d3 from 'd3';
import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Commands, day, fmt, HoverTip, Panel, SEQ, seq, Tip, tipAt } from './shared';

type Study = { title: string; id: string; integration: string; repositories: string[]; programs: string[]; namespaces: [string, string][]; dbgap: string | null };
type Concept = { p: string; s: string; c: string; d: string; e: string; rows: [number, number][]; u: string; ranges?: [number, string, string][] };
export type VocabData = { provenance: any; derivation: any; studies: Study[]; concepts: Concept[] };

const INTEGRATIONS = ['CDA', 'GDC', 'HTAN', 'GTEx', 'ICGC', '1000 Genomes', 'Cellosaurus'];
const REPOS = ['GDC', 'PDC', 'IDC', 'CDS', 'HTAN', 'GTEx', 'ICGC', '1000 Genomes', 'Cellosaurus'];
const shortSys = (s: string) => (s ? s.replace(/^https?:\/\//, '').replace(/\/$/, '') : 'no code system');
const label = (c: Concept) => c.d || c.c || '(no display)';
const where = (c: Concept) => (c.e ? c.e.replace(/^us-core-/, '').replace(/^StructureDefinition-|\.html$/g, '') : c.p.split('.').slice(1).join('.') || c.p);
const rowLabel = (c: Concept) => { const l = label(c), w = `${c.p.split('.')[0]}.${where(c)}`; return `${l.length > 30 ? l.slice(0, 29) + '…' : l} · ${w}`; };

export default function Vocabulary({ data }: { data: VocabData }) {
  const { studies, concepts, provenance: P } = data;
  const initialQ = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') || '' : '';
  const [text, setText] = useState(initialQ);
  const q = useDeferredValue(text.trim().toLowerCase());
  const [rtype, setRtype] = useState<string | null>(null);
  const [col, setCol] = useState<string | null>(null);
  const [axis, setAxis] = useState<'integration' | 'repository'>('integration');
  const [sel, setSel] = useState<number | null>(null);
  const [autoSel, setAutoSel] = useState(Boolean(initialQ));
  const [tip, setTip] = useState<Tip>(null);
  const heatBox = useRef<HTMLDivElement>(null);

  const columns = axis === 'integration' ? INTEGRATIONS : REPOS;
  const studyCols = (s: Study) => (axis === 'integration' ? [s.integration] : s.repositories);
  const types = useMemo(() => d3.groups(concepts, (c) => c.p.split('.')[0]).map(([t, cs]) => [t, cs.length] as [string, number]).sort((a, b) => b[1] - a[1]), [concepts]);

  // text filter only (the overview shows every type x column for it)
  const textHits = useMemo(() => concepts.map((c, i) => i).filter((i) => {
    if (!q) return true;
    const c = concepts[i];
    return (`${c.d} ${c.c} ${c.p} ${c.e} ${c.s}`).toLowerCase().includes(q);
  }), [concepts, q]);
  const overview = useMemo(() => {
    const m = new Map<string, number>();
    textHits.forEach((i) => {
      const c = concepts[i], t = c.p.split('.')[0], seen = new Set<string>();
      c.rows.forEach(([s]) => studyCols(studies[s]).forEach((k) => seen.add(k)));
      seen.forEach((k) => m.set(`${t}|${k}`, (m.get(`${t}|${k}`) || 0) + 1));
    });
    return m;
  }, [textHits, axis]); // eslint-disable-line react-hooks/exhaustive-deps

  const hits = useMemo(() => textHits.filter((i) => {
    const c = concepts[i];
    if (rtype && c.p.split('.')[0] !== rtype) return false;
    if (col && !c.rows.some(([s]) => studyCols(studies[s]).includes(col))) return false;
    return true;
  }).sort((a, b) => concepts[b].rows.length - concepts[a].rows.length || label(concepts[a]).localeCompare(label(concepts[b]))),
  [textHits, rtype, col, axis]); // eslint-disable-line react-hooks/exhaustive-deps

  // cross-study heatmap: top elements x the studies that record them
  const heat = useMemo(() => {
    const rows = hits.slice(0, 28);
    const sset = new Set<number>();
    rows.forEach((i) => concepts[i].rows.forEach(([s]) => { if (!col || studyCols(studies[s]).includes(col)) sset.add(s); }));
    const order = (s: number) => { const st = studies[s]; const k = studyCols(st)[0] || st.integration; const ci = columns.indexOf(k); return ci < 0 ? 99 : ci; };
    const cols = [...sset].sort((a, b) => order(a) - order(b) || studies[a].title.localeCompare(studies[b].title));
    const shown = cols;
    const val = new Map<string, number>();
    rows.forEach((i) => concepts[i].rows.forEach(([s, n]) => val.set(`${i}|${s}`, n)));
    return { rows, cols: shown, hidden: cols.length - shown.length, val, order };
  }, [hits, col, axis]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => { if (autoSel && hits.length) { setSel(hits[0]); setAutoSel(false); } }, [autoSel, hits]);

  const typeOrder = types.map((t) => t[0]);
  const maxCell = d3.max([...overview.values()]) || 1;
  const cell = d3.scaleSequentialLog([1, maxCell], (t) => SEQ[Math.min(SEQ.length - 1, Math.floor(t * SEQ.length))]);

  const C = sel !== null ? concepts[sel] : null;
  const reproduce = (
    <>
      <Text size="sm">Retrieve the vocabulary with fq, then compact it for this page:</Text>
      <Commands lines={`pip install fhir-aggregator-client
explore/vocabulary/retrieve.sh       # ${P.command}
python3 explore/vocabulary/derive.py`} />
      <Text size="sm" mt={6}>Each row of <code>vocabulary.tsv</code> is one data element in one study, with the FHIR query that returns its resources.</Text>
    </>
  );

  return (
    <>
      <Text size="sm" c="dimmed">Retrieved {day(P.retrieval_started)} · fq vocabulary · {fmt(concepts.length)} data elements in {fmt(studies.length)} studies</Text>
      <Title order={2} mt={4}>Vocabulary</Title>
      <Text mt="xs" maw={820}>
        When a study is loaded, the server records which coded values occur in it and on how many resources. Search those records
        to see where a clinical or biological concept is available, compare studies and repositories, and open the query behind any
        count.
      </Text>

      <Group mt="md" gap="sm" align="flex-end" wrap="wrap">
        <TextInput label="Search" placeholder="e.g. adenocarcinoma, RNA-Seq, liver, gemcitabine" value={text}
                   onChange={(e) => { setText(e.currentTarget.value); setSel(null); }} w={340}
                   rightSection={text ? <CloseButton size="sm" onClick={() => setText('')} aria-label="Clear" /> : null} />
        <SegmentedControl size="xs" value={axis} onChange={(v) => { setAxis(v as any); setCol(null); }}
                          data={[{ label: 'By source integration', value: 'integration' }, { label: 'By original repository', value: 'repository' }]} />
        {(rtype || col) && <Badge variant="light" rightSection={<CloseButton size="xs" onClick={() => { setRtype(null); setCol(null); }} aria-label="Clear filter" />}>
          {[rtype, col].filter(Boolean).join(' · ')}</Badge>}
        <Text size="sm" c="dimmed">{fmt(hits.length)} matching data elements</Text>
      </Group>

      <Panel title="Where the matches are"
               lead={axis === 'integration'
                 ? 'Distinct data elements per resource type and source integration (the pipeline that loaded the study). Select a cell to filter.'
                 : 'Distinct data elements per resource type and original repository. CDA studies are assigned the CRDC repositories they belong to; a study may belong to several. Select a cell to filter.'}>
          <div className="viz-scroll">
            <svg viewBox={`0 0 ${190 + columns.length * 62} ${70 + typeOrder.length * 24}`} style={{ minWidth: 190 + columns.length * 62, maxWidth: 190 + columns.length * 62 + 40 }} role="img" aria-label="Data elements by resource type and source">
              {columns.map((k, j) => (
                <text key={k} transform={`translate(${190 + j * 62 + 31},62) rotate(-30)`} className={`viz-label${col === k ? ' ex-strong' : ''}`}
                      onClick={() => setCol(col === k ? null : k)} style={{ cursor: 'pointer' }}>{k}</text>
              ))}
              {typeOrder.map((t, i) => (
                <g key={t}>
                  <text x={180} y={70 + i * 24 + 16} textAnchor="end" className={`viz-label${rtype === t ? ' ex-strong' : ''}`}
                        onClick={() => setRtype(rtype === t ? null : t)} style={{ cursor: 'pointer' }}>{t}</text>
                  {columns.map((k, j) => {
                    const n = overview.get(`${t}|${k}`) || 0;
                    const on = (!rtype || rtype === t) && (!col || col === k);
                    return (
                      <g key={k} onClick={() => { setRtype(rtype === t && col === k ? null : t); setCol(rtype === t && col === k ? null : k); setSel(null); }}
                         style={{ cursor: n ? 'pointer' : 'default' }} opacity={on ? 1 : 0.35}>
                        <rect x={190 + j * 62 + 1} y={70 + i * 24 + 1} width={60} height={22} rx={4} fill={n ? cell(n) : 'var(--viz-empty)'} />
                        {n > 0 && <text x={190 + j * 62 + 31} y={70 + i * 24 + 16} textAnchor="middle" className="viz-cell" fill={n / maxCell > 0.08 ? '#fff' : '#191919'}>{fmt(n)}</text>}
                      </g>
                    );
                  })}
                </g>
              ))}
            </svg>
          </div>
        </Panel>

      <div className="ex-vocab-grid">
        <Panel title="Data elements" lead="Ranked by the number of studies that record them. Select one for its studies and queries.">
          <div className="ex-list-scroll">
            {hits.slice(0, 250).map((i) => {
              const c = concepts[i];
              return (
                <div key={i} className={`ex-el${sel === i ? ' is-sel' : ''}`} onClick={() => setSel(i)} role="button" tabIndex={0}
                     onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(i)}>
                  <div className="ex-el-main"><Text size="sm" fw={600} lineClamp={1}>{label(c)}</Text>
                    <Text size="xs" c="dimmed" lineClamp={1}>{c.p}{c.e ? ` · ${c.e}` : ''} · {shortSys(c.s)}</Text></div>
                  <div className="ex-el-n"><Text size="sm" fw={600}>{c.rows.length}</Text><Text size="xs" c="dimmed">{c.rows.length === 1 ? 'study' : 'studies'}</Text></div>
                </div>
              );
            })}
            {hits.length > 250 && <Text size="xs" c="dimmed" p="xs">{fmt(hits.length - 250)} more; refine the search to see them.</Text>}
            {!hits.length && <Text size="sm" c="dimmed" p="xs">No data element matches.</Text>}
          </div>
        </Panel>
        <div className="ex-drill-col">
        {C && (
          <Paper withBorder radius="lg" p="lg" className="ex-drill">
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <div>
                <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Data element</Text>
                <Title order={3}>{label(C)}</Title>
                <Text size="sm" c="dimmed" mt={2}>{C.p}{C.e ? ` · extension ${C.e}` : ''} · code <code>{C.c || '—'}</code> · system <code>{shortSys(C.s)}</code></Text>
              </div>
              <CloseButton onClick={() => setSel(null)} aria-label="Close" />
            </Group>
            <Text size="sm" mt="sm">Recorded in {C.rows.length} {C.rows.length === 1 ? 'study' : 'studies'} on {fmt(d3.sum(C.rows, (r) => r[1]))} resources. Each study shows the integration that loaded it, the repository it comes from (outlined) and its identifier namespace.</Text>
            <div className="ex-drill-table">
              {[...C.rows].sort((x, y) => y[1] - x[1]).map(([si, n]) => {
                const st = studies[si];
                const url = P.server + C.u.replace('{s}', st.id);
                const range = C.ranges?.find((r) => r[0] === si);
                return (
                  <div key={si} className="ex-study">
                    <div className="ex-study-main">
                      <Text size="sm" fw={600}>{st.title}{st.programs.length ? <Text span size="xs" c="dimmed" fw={400}> · program {st.programs.join(', ')}</Text> : null}</Text>
                      <Group gap={4} mt={3}>
                        <Badge size="xs" variant="light" color="blue" radius="sm">via {st.integration}</Badge>
                        {st.repositories.filter((r) => r !== st.integration || st.integration === 'CDA').map((r) => <Badge key={r} size="xs" variant="outline" color="gray" radius="sm">{r}</Badge>)}
                      </Group>
                      <Text size="xs" c="dimmed" mt={3} className="ex-ns">{st.namespaces.map(([sy, v]) => `${shortSys(sy)} | ${v}`).join('  ·  ')}</Text>
                    </div>
                    <div className="ex-study-n">
                      <Text size="sm" fw={600}>{fmt(n)}</Text>
                      {range && <Text size="xs" c="dimmed">{range[1]}–{range[2]}</Text>}
                      <Anchor href={url} target="_blank" rel="noopener noreferrer" size="xs">Open query</Anchor>
                    </div>
                  </div>
                );
              })}
            </div>
          <Text size="xs" c="dimmed" mt="xs">&ldquo;Open query&rdquo; runs the FHIR search on the server and shows its JSON response. The same search, as a template:</Text>
            <code className="ex-url">{P.server}{C.u.replace('{s}', '{study id}')}</code>
          </Paper>
        )}
          {!C && <Text size="sm" c="dimmed" className="ex-drill-empty">Select a data element to see the studies that record it, how each study is identified, and the query behind every count.</Text>}
        </div>
      </div>

      <Panel title="Across studies"
             lead={`The ${Math.min(28, hits.length)} most widely recorded matching elements (rows) in every study that records them (columns, grouped by ${axis === 'integration' ? 'source integration' : 'original repository'}). Shade: resources carrying the value, on a log scale.`}
             reproduce={reproduce}>
        {heat.rows.length ? (
          <div ref={heatBox} className="viz-scroll" style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
            {(() => {
              const lw = 330, cw = heat.cols.length > 150 ? 5 : 9, rh = 16, top = 26, W = lw + heat.cols.length * cw + 10, H = top + heat.rows.length * rh + 4;
              const groups = d3.groups(heat.cols.map((s, j) => ({ s, j })), (x) => columns[heat.order(x.s)] || 'Other');
              return (
                <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: W, maxWidth: W }} role="img" aria-label="Data elements across studies">
                  {groups.map(([g, xs]) => {
                    const x0 = lw + xs[0].j * cw, x1 = lw + (xs[xs.length - 1].j + 1) * cw;
                    return <g key={g}><line x1={x0} x2={x1 - 2} y1={top - 6} y2={top - 6} className="ex-group-rule" />
                      <text x={x0} y={top - 11} className="viz-label">{x1 - x0 > 34 ? `${g} (${xs.length})` : ''}</text></g>;
                  })}
                  {heat.rows.map((i, r) => (
                    <g key={i}>
                      <text x={lw - 8} y={top + r * rh + 12} textAnchor="end" className={`viz-label${sel === i ? ' ex-strong' : ''}`}
                            onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>{rowLabel(concepts[i])}</text>
                      {heat.cols.map((s, j) => {
                        const n = heat.val.get(`${i}|${s}`);
                        return <rect key={s} x={lw + j * cw} y={top + r * rh + 1} width={cw - 1} height={rh - 2} rx={1.5}
                                     fill={n ? seq(n) : 'var(--viz-empty)'} className={sel === i ? 'ex-heat-sel' : undefined}
                                     onClick={() => setSel(i)}
                                     onMouseMove={(e) => { const st = studies[s]; setTip({ ...tipAt(e, heatBox.current), html: (
                                       <><b>{st.title}</b><br />Integration: {st.integration}{st.repositories.length ? ` · Repository: ${st.repositories.join(', ')}` : ''}
                                         {st.programs.length ? ` · Program: ${st.programs.join(', ')}` : ''}<br />{label(concepts[i])}: {n ? `${fmt(n)} resources` : 'not recorded'}</>) }); }} />;
                      })}
                    </g>
                  ))}
                </svg>
              );
            })()}
            <HoverTip tip={tip} />
            {heat.hidden > 0 && <Text size="xs" c="dimmed" mt={4}>{heat.hidden} further studies not shown; narrow the search or filter.</Text>}
          </div>
        ) : <Text size="sm" c="dimmed">No data element matches.</Text>}
      </Panel>

    </>
  );
}
