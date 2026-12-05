import { Anchor, Button, Group, Paper, SegmentedControl, SimpleGrid, Table, Text, Title } from '@mantine/core';
import * as d3 from 'd3';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import data from '@/data/explore/cholangiocarcinoma.json';
import { CAT, Commands, day, fmt, HoverTip, Panel, Tip, tipAt } from './shared';
import FilesView from './Bridge';

const D = data as any;
const P = D.provenance;
const PER_TYPE: Record<string, number> = D.per_type;
const GRAPH_YAML = `https://github.com/FHIR-Aggregator/fhir-aggregator-client/blob/${P.client_commit}/fhir_aggregator_client/graph-definitions/${P.graph_definition_file}`;
const NOTEBOOK = 'https://colab.research.google.com/github/FHIR-Aggregator/fhir-aggregator-client/blob/development/notebooks/Cholangiocarcinoma.ipynb';
const REPRODUCE = (
  <>
    <Text size="sm">Retrieve the cohort with fq, then aggregate it for this page:</Text>
    <Commands lines={`pip install fhir-aggregator-client
explore/cholangiocarcinoma/retrieve.sh        # ${P.command}
python3 explore/cholangiocarcinoma/derive.py`} />
    <Text size="sm" mt={6}>The analysis as a notebook: <Anchor href={NOTEBOOK} target="_blank" rel="noopener noreferrer">Cholangiocarcinoma.ipynb</Anchor>.</Text>
  </>
);

/* ---------------- 1. the traversal ---------------- */
type Hop = { source: string; target: string; params: string | null };
function useTraversal() {
  return useMemo(() => {
    const hops: Hop[] = D.cohort.hops;
    const edges = Array.from(new Map(hops.map((h) => [`${h.source}>${h.target}`, h])).values());
    const depth: Record<string, number> = { Condition: 0 };
    for (let k = 0; k < 6; k++) edges.forEach((e) => { if (depth[e.source] !== undefined && depth[e.target] === undefined) depth[e.target] = depth[e.source] + 1; });
    const cols = d3.groups(Object.keys(depth), (t) => depth[t]).sort((a, b) => a[0] - b[0]);
    cols.forEach(([, ts]) => ts.sort((a, b) => (PER_TYPE[b] || 0) - (PER_TYPE[a] || 0) || a.localeCompare(b)));
    return { edges, depth, cols, maxDepth: cols.length - 1 };
  }, []);
}

function Counter({ value, run, animate }: { value: number; run: boolean; animate: boolean }) {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (!run) { setV(0); return; }
    if (!animate) { setV(value); return; }
    const i = d3.interpolateNumber(0, value);
    const t = d3.timer((ms) => { const k = Math.min(1, ms / 700); setV(Math.round(i(d3.easeCubicOut(k)))); if (k === 1) t.stop(); });
    return () => t.stop();
  }, [value, run, animate]);
  return <>{fmt(v)}</>;
}

const BR = D.bridge;
const GDC_NODES: Record<string, { label: string; n: number; col: number; row: number }> = BR ? {
  'gdc:Patient': { label: 'Patient (GDC)', n: BR.gdc_patients, col: 1, row: 0 },
  'gdc:DocumentReference': { label: 'DocumentReference', n: BR.files, col: 2, row: 0 },
  'gdc:ResearchStudy': { label: 'ResearchStudy (project)', n: BR.projects.length, col: 2, row: 1 },
} : {};

function Traversal() {
  const { edges, depth, cols, maxDepth } = useTraversal();
  const last = BR ? maxDepth + 2 : maxDepth;          // two more steps: the join, then the GDC records
  const [step, setStep] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState<string>('gdc:Patient');
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setStep((s) => s + 1), 1000);
    return () => clearTimeout(t);
  }, [playing, step, last]);
  const play = () => { setStep(0); setPlaying(true); };
  const W = 900, rowH = 46, bw = 214, bh = 36;
  const Hm = Math.max(...cols.map(([, ts]) => ts.length)) * rowH + 20;
  const band = BR ? 2 * rowH + 64 : 0, H = Hm + band;
  const colX = (d: number) => 112 + d * ((W - 224) / maxDepth);
  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach(([d, ts]) => ts.forEach((t, i) => { pos[t] = { x: colX(d), y: Hm / 2 + (i - (ts.length - 1) / 2) * rowH }; }));
  Object.entries(GDC_NODES).forEach(([k, g]) => { pos[k] = { x: colX(g.col), y: Hm + 48 + g.row * rowH }; });
  const stepOf = (k: string) => (k === 'gdc:Patient' ? maxDepth + 1 : k.startsWith('gdc:') ? maxDepth + 2 : depth[k]);
  const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
  const hop = edges.filter((e) => e.target === sel);
  const nodes: [string, string, number][] = [
    ...Object.keys(depth).map((t) => [t, t, PER_TYPE[t] || 0] as [string, string, number]),
    ...Object.entries(GDC_NODES).map(([k, g]) => [k, g.label, g.n] as [string, string, number]),
  ];
  return (
    <>
      <Group gap="sm" mb="xs" justify="space-between">
        <Group gap="sm">
          <Button size="xs" variant="light" onClick={play} disabled={playing}>{playing ? 'Traversing…' : 'Replay traversal'}</Button>
          <Text size="xs" c="dimmed">Step {Math.min(step, last)} of {last}. Select a resource type for the search behind it.</Text>
        </Group>
        <Group gap="md">
          <Group gap={6}><span className="ex-key is-ref" /><Text size="xs">FHIR reference, followed by fq</Text></Group>
          {BR && <Group gap={6}><span className="ex-key is-join" /><Text size="xs">Identifier join</Text></Group>}
        </Group>
      </Group>
      <div className="viz-scroll">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 700 }} className="ex-trav" role="img" aria-label="GraphDefinition traversal and identifier bridge">
          {BR && <g className={`ex-band${step > maxDepth ? ' is-on' : ''}`}>
            <line x1={0} x2={W} y1={Hm + 6} y2={Hm + 6} />
            <text x={4} y={Hm + 24}>Identifier bridge · outside the GraphDefinition</text>
          </g>}
          {edges.map((e) => {
            const s = pos[e.source], t = pos[e.target];
            const back = depth[e.target] <= depth[e.source];
            const x1 = s.x + bw / 2, x2 = back ? t.x + bw / 2 : t.x - bw / 2;
            const d = back ? `M${x1},${s.y} C${x1 + 60},${s.y} ${x2 + 60},${t.y} ${x2},${t.y}` : curve(x1, s.y, x2, t.y);
            const on = depth[e.source] < step || (back && depth[e.source] <= step);
            const empty = !PER_TYPE[e.target];
            return <path key={e.source + e.target} d={d} pathLength={1} className={`ex-trav-edge${on ? ' is-on' : ''}${empty ? ' is-empty' : ''}`} />;
          })}
          {BR && <>
            <line x1={pos.Patient.x} x2={pos.Patient.x} y1={pos.Patient.y + bh / 2} y2={pos['gdc:Patient'].y - bh / 2 - 2}
                  className={`ex-trav-join${step > maxDepth ? ' is-on' : ''}`} />
            <text x={pos.Patient.x - 10} y={(pos.Patient.y + pos['gdc:Patient'].y) / 2 - 6} textAnchor="end"
                  className={`ex-join-label${step > maxDepth ? ' is-on' : ''}`}>submitter_id</text>
            <text x={pos.Patient.x - 10} y={(pos.Patient.y + pos['gdc:Patient'].y) / 2 + 9} textAnchor="end"
                  className={`ex-join-label${step > maxDepth ? ' is-on' : ''}`}>= case_submitter_id</text>
            {['gdc:DocumentReference', 'gdc:ResearchStudy'].map((k) => (
              <path key={k} d={curve(pos['gdc:Patient'].x + bw / 2, pos['gdc:Patient'].y, pos[k].x - bw / 2, pos[k].y)} pathLength={1}
                    className={`ex-trav-edge${step > maxDepth + 1 ? ' is-on' : ''}`} />
            ))}
          </>}
          {nodes.map(([k, lab, n]) => {
            const p = pos[k], on = stepOf(k) <= step;
            return (
              <g key={k} transform={`translate(${p.x - bw / 2},${p.y - bh / 2})`} role="button" tabIndex={0}
                 className={`ex-trav-node${on ? ' is-on' : ''}${n ? '' : ' is-empty'}${sel === k ? ' is-sel' : ''}${k.startsWith('gdc:') ? ' is-gdc' : ''}`}
                 onClick={() => setSel(k)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(k)}>
                <rect width={bw} height={bh} rx={8} />
                <text x={12} y={bh / 2 + 4} className="ex-trav-type">{lab}</text>
                <text x={bw - 12} y={bh / 2 + 4} textAnchor="end" className="ex-trav-n"><Counter value={n} run={on} animate={playing || step < last} /></text>
              </g>
            );
          })}
        </svg>
      </div>
      <Paper withBorder radius="md" p="sm" mt="xs" className="ex-detail">
        {sel.startsWith('gdc:') && BR ? (
          <>
            <Text size="sm"><b>{GDC_NODES[sel].label}</b> · {fmt(GDC_NODES[sel].n)}</Text>
            {sel === 'gdc:Patient' && <Text size="sm" c="dimmed">The GDC record for the same participant. It is not referenced from the cohort&rsquo;s Patient; the two share the GDC barcode, stored as <code>{BR.join.cda_system}</code> on the cohort Patient and <code>{BR.join.gdc_system}</code> here. {BR.matched} of {BR.with_barcode} cohort barcodes match.</Text>}
            {sel === 'gdc:DocumentReference' && <Text size="sm" c="dimmed">From each GDC Patient: <code>DocumentReference?subject=&#123;ref&#125;</code>. {fmt(BR.files)} data files for {BR.gdc_patients} participants.</Text>}
            {sel === 'gdc:ResearchStudy' && <Text size="sm" c="dimmed">From each GDC Patient: <code>ResearchSubject?individual=&#123;ref&#125;&amp;_include=ResearchSubject:study</code>. The GDC projects of the matched participants.</Text>}
          </>
        ) : (
          <>
            <Text size="sm"><b>{sel}</b> · {fmt(PER_TYPE[sel] || 0)} resources retrieved</Text>
            {sel === 'Condition'
              ? <Text size="sm" c="dimmed">Seed search: <Anchor href={D.cohort.seed_url} target="_blank" rel="noopener noreferrer" className="ex-url">{P.seed_query}</Anchor></Text>
              : hop.map((h) => <Text key={h.source} size="sm" c="dimmed">From each {h.source}: <code>{sel}?{h.params || '(included with the previous search)'}</code></Text>)}
            {!PER_TYPE[sel] && <Text size="sm" mt={4}>No resource of this type references the cohort&rsquo;s Patient records.{BR && (sel === 'DocumentReference' || sel === 'ImagingStudy') ? ' Data files are attached to the GDC record of each participant, reached below through the identifier bridge.' : ''}</Text>}
          </>
        )}
      </Paper>
    </>
  );
}

/* ---------------- 2. entities linked through patients ---------------- */
type Ent = { kind: string; label: string; patients: number };
const KINDS: Record<string, string> = { study: 'Studies', specimen: 'Specimens', gene: 'Genes', treatment: 'Treatments', sex: 'Sex' };
const KIND_ORDER = Object.keys(KINDS);
const kindColor = (k: string) => CAT[KIND_ORDER.indexOf(k)];

function Network() {
  const ents: Ent[] = D.entities;
  const links: [number, number, number][] = D.links;
  const [hover, setHover] = useState<number | null>(null);
  const [pin, setPin] = useState<number>(() => ents.findIndex((e) => e.kind === 'gene'));
  const focus = hover ?? pin;
  const R = 230, S = 2 * R + 330;
  const layout = useMemo(() => {
    const gap = 0.09, n = ents.length, groups = KIND_ORDER.filter((k) => ents.some((e) => e.kind === k));
    const step = (2 * Math.PI - gap * groups.length) / n;
    let a = -Math.PI / 2 + gap / 2, prev = ents[0].kind;
    const arcs: Record<string, [number, number]> = {};
    const ang = ents.map((e, i) => {
      if (i > 0 && e.kind !== prev) { a += gap; prev = e.kind; }
      const v = a + step / 2; a += step;
      arcs[e.kind] = arcs[e.kind] ? [arcs[e.kind][0], v] : [v, v];
      return v;
    });
    return { ang, arcs, step };
  }, [ents]);
  const max = d3.max(links, (l) => l[2]) || 1;
  const rScale = d3.scaleSqrt().domain([0, d3.max(ents, (e) => e.patients) || 1]).range([2, 11]);
  const xy = (i: number, r = R) => [r * Math.cos(layout.ang[i]), r * Math.sin(layout.ang[i])];
  const near = links.filter((l) => l[0] === focus || l[1] === focus)
    .map(([a, b, n]) => ({ i: a === focus ? b : a, n })).sort((x, y) => y.n - x.n);
  const fe = ents[focus];
  return (
    <div className="ex-net">
      <div className="ex-net-chart">
        <svg viewBox={`${-S / 2} ${-S / 2} ${S} ${S}`} role="img" aria-label="Entities connected through shared patients"
             onMouseLeave={() => setHover(null)}>
          {Object.entries(layout.arcs).map(([k, [a0, a1]]) => {
            const arc = d3.arc()({ innerRadius: R + 16, outerRadius: R + 19, startAngle: a0 + Math.PI / 2 - layout.step / 2, endAngle: a1 + Math.PI / 2 + layout.step / 2 });
            const mid = (a0 + a1) / 2, [lx, ly] = [(R + 150) * Math.cos(mid), (R + 150) * Math.sin(mid)];
            return <g key={k}><path d={arc || ''} fill={kindColor(k)} />
              <text x={lx} y={ly} textAnchor="middle" className="ex-net-group">{KINDS[k]}</text></g>;
          })}
          <g>
            {links.map(([a, b, n]) => {
              const [x1, y1] = xy(a, R - 14), [x2, y2] = xy(b, R - 14);
              const on = a === focus || b === focus;
              return <path key={`${a}-${b}`} d={`M${x1},${y1} Q0,0 ${x2},${y2}`} className={`ex-net-link${on ? ' is-on' : ''}`}
                           style={on ? { stroke: kindColor(ents[focus].kind) } : undefined} strokeWidth={on ? 0.8 + 7 * Math.sqrt(n / max) : 0.6} />;
            })}
          </g>
          {ents.map((e, i) => {
            const [x, y] = xy(i), deg = (layout.ang[i] * 180) / Math.PI, flip = Math.cos(layout.ang[i]) < 0;
            const linked = i === focus || near.some((x2) => x2.i === i);
            return (
              <g key={e.kind + e.label} className={`ex-net-node${linked ? ' is-on' : ''}${i === focus ? ' is-focus' : ''}`}
                 onMouseEnter={() => setHover(i)} onClick={() => setPin(i)} role="button" tabIndex={0}
                 onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && setPin(i)}>
                <circle cx={x} cy={y} r={rScale(e.patients)} fill={kindColor(e.kind)} />
                <text transform={`translate(${x},${y}) rotate(${flip ? deg + 180 : deg}) translate(${flip ? -16 : 16},0)`}
                      textAnchor={flip ? 'end' : 'start'} dy="0.32em" className="ex-net-label"
                      fontStyle={e.kind === 'gene' ? 'italic' : undefined}>{e.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <Paper withBorder radius="md" p="md" className="ex-net-side">
        <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{KINDS[fe.kind]}</Text>
        <Text fw={700} size="lg" fs={fe.kind === 'gene' ? 'italic' : undefined}>{fe.label}</Text>
        <Text size="sm" c="dimmed">{fmt(fe.patients)} patients. Of these, the number also linked to:</Text>
        {KIND_ORDER.filter((k) => k !== fe.kind).map((k) => {
          const rows = near.filter((x) => ents[x.i].kind === k).slice(0, 6);
          if (!rows.length) return null;
          return (
            <div key={k} className="ex-net-list">
              <Text size="xs" fw={700} mt="sm" c="dimmed">{KINDS[k]}</Text>
              {rows.map(({ i, n }) => (
                <div key={i} className="ex-net-row" onMouseEnter={() => setHover(i)} onClick={() => setPin(i)}>
                  <span className="ex-net-row-label" style={{ fontStyle: k === 'gene' ? 'italic' : undefined }}>{ents[i].label}</span>
                  <span className="ex-net-row-bar"><span style={{ width: `${(100 * n) / fe.patients}%`, background: kindColor(k) }} /></span>
                  <span className="ex-net-row-n">{n}</span>
                </div>
              ))}
            </div>
          );
        })}
      </Paper>
    </div>
  );
}

/* ---------------- 3. characteristics ---------------- */
function Composition({ title, rows }: { title: string; rows: [string, number][] }) {
  const total = d3.sum(rows, (r) => r[1]);
  const named = rows.filter((r) => r[0] !== 'not recorded');
  let x = 0;
  return (
    <div>
      <Text size="sm" fw={600}>{title}</Text>
      <div className="ex-stack">
        {rows.map(([k, n]) => {
          const i = named.findIndex((r) => r[0] === k), w = (100 * n) / total, left = x; x += w;
          return <span key={k} title={`${k}: ${n}`} style={{ left: `${left}%`, width: `${w}%`, background: k === 'not recorded' ? 'var(--viz-empty)' : CAT[i % CAT.length] }} />;
        })}
      </div>
      <Group gap={10} mt={4}>
        {rows.map(([k, n]) => {
          const i = named.findIndex((r) => r[0] === k);
          return <Group key={k} gap={4}><span className="viz-swatch" style={{ background: k === 'not recorded' ? 'var(--viz-empty)' : CAT[i % CAT.length] }} />
            <Text size="xs">{k} {fmt(n)}</Text></Group>;
        })}
      </Group>
    </div>
  );
}

function AgeHistogram() {
  const a = D.characteristics.age_at_diagnosis;
  const bins: [number, number][] = [...a.bins].sort((x: any, y: any) => x[0] - y[0]);
  const lo = bins[0][0], hi = bins[bins.length - 1][0];
  const all = d3.range(lo, hi + 10, 10).map((b) => [b, bins.find((x) => x[0] === b)?.[1] || 0] as [number, number]);
  const W = 360, H = 130, m = 22, bw = (W - 2 * m) / all.length, max = d3.max(all, (x) => x[1]) || 1;
  return (
    <div>
      <Text size="sm" fw={600}>Age at diagnosis <Text span size="xs" c="dimmed">(recorded for {a.n} of {D.patients} patients)</Text></Text>
      <svg viewBox={`0 0 ${W} ${H}`} className="ex-mini">
        {all.map(([b, n], i) => {
          const h = ((H - 2 * m) * n) / max;
          return <g key={b}><rect x={m + i * bw + 2} y={H - m - h} width={bw - 4} height={h} rx={3} fill={CAT[0]}><title>{`${b}–${b + 9} years: ${n}`}</title></rect>
            <text x={m + i * bw + bw / 2} y={H - m + 14} textAnchor="middle" className="viz-label">{b}s</text>
            {n > 0 && <text x={m + i * bw + bw / 2} y={H - m - h - 4} textAnchor="middle" className="viz-value">{n}</text>}</g>;
        })}
      </svg>
    </div>
  );
}

/* ---------------- 4. specimens: lineage levels ---------------- */
function SpecimenLineage() {
  const levels: any[] = D.specimens.by_depth;
  const types = D.specimens.by_type.map((t: any) => t[0]);
  const max = d3.max(levels, (l) => d3.sum(types, (t: string) => l[t] || 0)) || 1;
  const W = 760, H = 230, m = { l: 20, t: 18, b: 52 }, cw = (W - 40) / levels.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Specimens by lineage level">
      {levels.map((l, i) => {
        let y = H - m.b;
        const x = m.l + i * cw;
        return (
          <g key={l.depth}>
            {i > 0 && <path d={`M${x - cw + cw * 0.62},${H - m.b - 18} C${x - 8},${H - m.b - 18} ${x - 8},${H - m.b - 18} ${x + 8},${H - m.b - 18}`} className="ex-lineage-arrow" markerEnd="url(#ex-arr)" />}
            {types.map((t: string, k: number) => {
              const h = ((H - m.t - m.b) * (l[t] || 0)) / max; y -= h;
              return <rect key={t} x={x + 10} y={y} width={cw * 0.52} height={Math.max(0, h - 2)} rx={3} fill={CAT[k]}><title>{`Level ${l.depth} · ${t}: ${fmt(l[t] || 0)}`}</title></rect>;
            })}
            <text x={x + 10 + cw * 0.26} y={y - 5} textAnchor="middle" className="viz-value">{fmt(d3.sum(types, (t: string) => l[t] || 0))}</text>
            <text x={x + 10 + cw * 0.26} y={H - m.b + 16} textAnchor="middle" className="viz-label">{l.depth === 0 ? 'Collected' : `Derived, level ${l.depth}`}</text>
            <text x={x + 10 + cw * 0.26} y={H - m.b + 31} textAnchor="middle" className="viz-label ex-dim">{l.depth === 0 ? 'no parent' : `${l.depth} parent${l.depth > 1 ? 's' : ''} up`}</text>
          </g>
        );
      })}
      <defs><marker id="ex-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8z" fill="#9b9a95" /></marker></defs>
    </svg>
  );
}

/* ---------------- 5. molecular findings ---------------- */
const CLASSES = ['SNV', 'deletion', 'insertion', 'indel'];
function Genes() {
  const [set, setSet] = useState('drivers');
  const [tip, setTip] = useState<Tip>(null);
  const box = useRef<HTMLDivElement>(null);
  const M = D.molecular;
  const rows: any[] = set === 'drivers' ? [...M.drivers].sort((a, b) => b.patients - a.patients || a.gene.localeCompare(b.gene)) : M.top_genes;
  const max = d3.max(rows, (r) => r.patients) || 1;
  return (
    <>
      <SegmentedControl size="xs" mb="xs" value={set} onChange={setSet}
                        data={[{ label: 'Selected genes', value: 'drivers' }, { label: 'Most frequently altered genes', value: 'top' }]} />
      <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
        {rows.map((r) => {
          const obs = d3.sum(Object.values(r.classes) as number[]);
          let x = 0;
          return (
            <div key={r.gene} className="hbar-row" onMouseMove={(e) => setTip({ ...tipAt(e, box.current), html: (
              <><b><i>{r.gene}</i></b>{r.pathway ? ` · ${r.pathway}` : ''}<br />{r.patients} of {M.patients} patients with variant calls<br />
                {obs} variant observations: {Object.entries(r.classes).map(([k, v]) => `${k} ${v}`).join(', ')}</>) })}>
              <span className="hbar-label"><i>{r.gene}</i></span>
              <span className="hbar-track">
                <span className="ex-genebar" style={{ width: `calc((100% - 70px) * ${r.patients / max})` }}>
                  {CLASSES.map((c, k) => { const w = (100 * (r.classes[c] || 0)) / obs, l = x; x += w; return <span key={c} style={{ left: `${l}%`, width: `${w}%`, background: CAT[k] }} />; })}
                </span>
                <span className="hbar-value">{r.patients}</span>
              </span>
            </div>
          );
        })}
        <HoverTip tip={tip} />
      </div>
      <Text size="xs" c="dimmed" mt={6}>Bar length: number of patients. Fill: proportion of variant observations by variant class.</Text>
      <Group gap="md" mt={4}>
        {CLASSES.map((c, k) => <Group key={c} gap={4}><span className="viz-swatch" style={{ background: CAT[k] }} /><Text size="xs">{c}</Text></Group>)}
      </Group>
    </>
  );
}

function Consequences() {
  const rows: [string, number][] = D.molecular.consequences;
  const max = rows[0][1];
  return (
    <div>
      {rows.slice(0, 8).map(([k, n]) => (
        <div key={k} className="hbar-row ex-compact">
          <span className="hbar-label">{k.replace(/_/g, ' ')}</span>
          <span className="hbar-track"><span className="hbar-bar" style={{ width: `max(3px, calc((100% - 60px) * ${n / max}))`, background: '#6aabf1' }} /><span className="hbar-value">{fmt(n)}</span></span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- 6. data availability ---------------- */
function Availability() {
  const kinds: string[] = D.availability.kinds;
  const combos: [string[], number][] = D.availability.combinations;
  const per = kinds.map((k) => d3.sum(combos.filter((c) => c[0].includes(k)), (c) => c[1]));
  const W = 760, top = 130, rowH = 26, lw = 170, cw = Math.min(90, (W - lw - 120) / combos.length);
  const H = top + kinds.length * rowH + 10, max = d3.max(combos, (c) => c[1]) || 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Patients by combination of available data">
      {combos.map(([set, n], j) => {
        const x = lw + j * cw + cw / 2, h = ((top - 30) * n) / max;
        const ys = kinds.map((k, i) => (set.includes(k) ? top + i * rowH + rowH / 2 : null)).filter((y) => y !== null) as number[];
        return (
          <g key={j}>
            <rect x={x - cw * 0.3} y={top - 10 - h} width={cw * 0.6} height={h} rx={3} fill={CAT[0]} />
            <text x={x} y={top - 14 - h} textAnchor="middle" className="viz-value">{n}</text>
            {ys.length > 1 && <line x1={x} x2={x} y1={ys[0]} y2={ys[ys.length - 1]} className="ex-upset-line" />}
            {kinds.map((k, i) => <circle key={k} cx={x} cy={top + i * rowH + rowH / 2} r={6} className={set.includes(k) ? 'ex-upset-on' : 'ex-upset-off'} />)}
          </g>
        );
      })}
      {kinds.map((k, i) => (
        <g key={k}>
          <text x={lw - 12} y={top + i * rowH + rowH / 2 + 4} textAnchor="end" className="viz-label">{k}</text>
          <text x={lw + combos.length * cw + 16} y={top + i * rowH + rowH / 2 + 4} className="viz-value">{per[i]} patients</text>
        </g>
      ))}
    </svg>
  );
}

/* ---------------- page ---------------- */
export default function Cohort() {
  const C = D.characteristics;
  const prov: [string, React.ReactNode][] = [
    ['Server', P.server], ['FHIR version', P.server_fhir_version],
    ['Retrieved', `${P.retrieval_started.replace('T', ' ').replace('Z', '')} to ${P.retrieval_finished.slice(11, 19)} UTC`],
    ['Command', <code key="c">{P.command}</code>],
    ['GraphDefinition', <Anchor key="g" href={GRAPH_YAML} target="_blank" rel="noopener noreferrer">{P.graph_definition_file}</Anchor>],
    ['GraphDefinition SHA-256', <code key="h">{P.graph_definition_sha256}</code>],
    ['fq', `${String(P.fq_version).replace('fq, version ', '')} (fhir-aggregator-client ${String(P.client_commit).slice(0, 7)})`],
    ['Resources retrieved', fmt(P.resources_retrieved)],
    ['Aggregated by', D.derivation.script],
  ];
  return (
    <>
      <Title order={2}>Cholangiocarcinoma</Title>
      <Text mt="xs" maw={800}>
        Explore a disease-defined cohort of {fmt(D.patients)} Patient resources across {fmt(PER_TYPE.ResearchStudy)} research
        studies, connecting clinical characteristics, biospecimens, molecular findings, treatment information, and associated
        data files where available.
      </Text>
      <Text mt="sm" maw={800}>
        This example illustrates how standardized biomedical relationships can support cross-study and cross-repository discovery.
      </Text>
      <Text size="sm" c="dimmed" mt="sm" fs="italic">
        Data retrieved {day(P.retrieval_started)} (UTC) · {fmt(D.total)} FHIR resources in the initial cohort traversal
      </Text>
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mt="md">
        {[[D.patients, 'patients'], [PER_TYPE.ResearchStudy, 'studies'], [PER_TYPE.Specimen, 'specimens'], [D.molecular.variant_observations, 'variant observations']].map(([v, l]) => (
          <Paper key={l as string} withBorder radius="md" p="sm"><Text fw={700} className="stat-value">{fmt(v as number)}</Text><Text size="xs" c="dimmed">{l}</Text></Paper>
        ))}
      </SimpleGrid>

      {BR && (
        <Panel title="Associated data files"
               lead={`${fmt(BR.files)} GDC data files associated with ${fmt(BR.gdc_patients)} cohort participants, by GDC project, data category and data format.`}
               reproduce={<Commands lines={`explore/cholangiocarcinoma/retrieve.sh
explore/cholangiocarcinoma/retrieve_bridge.sh
python3 explore/cholangiocarcinoma/derive.py`} />}>
          <FilesView />
        </Panel>
      )}

      <Panel title="Co-occurrence across patients"
             lead="Studies, specimen types, genes, treatments and sex, connected when recorded for the same patients. Link weight corresponds to the number of shared patients."
             reproduce={REPRODUCE}>
        <Network />
      </Panel>

      <Panel title="Cohort characteristics" lead="Values as recorded in Patient resources. Missing values are reported as not recorded." reproduce={REPRODUCE}>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
          <div className="ex-stack-group">
            <Composition title="Sex" rows={C.sex} />
            <Composition title="Race" rows={C.race} />
            <Composition title="Ethnicity" rows={C.ethnicity} />
          </div>
          <AgeHistogram />
        </SimpleGrid>
      </Panel>

      <Panel title="Study enrollment" lead={`${fmt(PER_TYPE.ResearchSubject)} ResearchSubject enrollments for ${fmt(D.patients)} patients across ${fmt(PER_TYPE.ResearchStudy)} studies. Cholangiocarcinoma is not necessarily the primary diagnosis of each study.`}
             reproduce={REPRODUCE}>
        <div className="viz-frame">
          {(D.studies as [string, number][]).map(([s, n]) => (
            <div key={s} className="hbar-row ex-compact">
              <span className="hbar-label">{s}</span>
              <span className="hbar-track"><span className="hbar-bar" style={{ width: `max(3px, calc((100% - 60px) * ${n / D.studies[0][1]}))`, background: CAT[0] }} /><span className="hbar-value">{n}</span></span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Biospecimen composition and lineage"
             lead={`${fmt(PER_TYPE.Specimen)} specimens: ${fmt(D.specimens.by_depth[0].Tumor + D.specimens.by_depth[0].Normal)} collected specimens and ${fmt(PER_TYPE.Specimen - D.specimens.by_depth[0].Tumor - D.specimens.by_depth[0].Normal)} derived specimens up to three derivation levels, linked through Specimen.parent.`}
             reproduce={REPRODUCE}>
        <SpecimenLineage />
        <Group gap="md">{D.specimens.by_type.map(([t, n]: [string, number], k: number) => <Group key={t} gap={4}><span className="viz-swatch" style={{ background: CAT[k] }} /><Text size="xs">{t} {fmt(n)}</Text></Group>)}</Group>
      </Panel>

      <Panel title="Molecular findings"
             lead={`${fmt(D.molecular.variant_observations)} somatic variant observations in ${D.molecular.patients} patients.`}
             query={<Text size="sm">Observation code NCIT_C164934, components <code>hugo_symbol</code>, <code>variant_class</code> and <code>one_consequence</code>, retrieved per patient by the GraphDefinition.</Text>}
             reproduce={REPRODUCE}>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
          <div><Genes /></div>
          <div><Text size="sm" fw={600} mb={4}>Predicted consequence <Text span size="xs" c="dimmed">(variant observations)</Text></Text><Consequences /></div>
        </SimpleGrid>
      </Panel>

      <Panel title="Data availability"
             lead="Patients grouped by the combination of data types recorded for them. Each column represents one combination."
             reproduce={REPRODUCE}>
        <Availability />
      </Panel>

      <Title order={3} mt={40}>Provenance</Title>
      <Table mt="xs" fz="sm" verticalSpacing={5}>
        <Table.Tbody>{prov.map(([k, v]) => <Table.Tr key={k}><Table.Td c="dimmed" w={200}>{k}</Table.Td><Table.Td style={{ wordBreak: 'break-all' }}>{v}</Table.Td></Table.Tr>)}</Table.Tbody>
      </Table>
    </>
  );
}
