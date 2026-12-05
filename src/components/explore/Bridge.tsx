import { Group } from '@mantine/core';
import * as d3 from 'd3';
import { sankey, sankeyLinkHorizontal, SankeyNode, SankeyLink } from 'd3-sankey';
import React, { useMemo, useRef, useState } from 'react';
import data from '@/data/explore/cholangiocarcinoma.json';
import { fmt, HoverTip, Tip, tipAt } from './shared';

const BR = (data as any).bridge;
type Row = { participants: number; files: number; variants: number; treatments: number; specimens: number; with_files: number };
const PROJECTS: [string, Row][] = BR ? BR.projects : [];
const FLOWS: [string, string, string, number][] = BR ? BR.flows : [];
const REF = '#257de0', JOIN = '#f47230';

function total(sel: string | null): Row {
  const rows = PROJECTS.filter(([p]) => !sel || p === sel).map(([, r]) => r);
  const sum = (k: keyof Row) => d3.sum(rows, (r) => r[k]);
  return { participants: sum('participants'), files: sum('files'), variants: sum('variants'), treatments: sum('treatments'), specimens: sum('specimens'), with_files: sum('with_files') };
}

/* the bridge, drawn as four records */
function BridgeDiagram({ sel }: { sel: string | null }) {
  const t = total(sel);
  const W = 900, H = 210, bw = 210, y = 20, bh = 160;
  const xs = [10, 345, 680];
  const box = (x: number, title: string, sub: string, n: number, unit: string, color: string, lines?: React.ReactNode) => (
    <g transform={`translate(${x},${y})`}>
      <rect width={bw} height={bh} rx={10} className="ex-br-box" style={{ stroke: color }} />
      <text x={14} y={24} className="ex-br-title">{title}</text>
      <text x={14} y={41} className="ex-br-sub">{sub}</text>
      <text x={14} y={74} className="ex-br-n" style={{ fill: color === JOIN ? '#b5481a' : '#1757ac' }}>{fmt(n)}</text>
      <text x={14} y={92} className="ex-br-sub">{unit}</text>
      {lines}
    </g>
  );
  const arrow = (x1: number, x2: number, cls: string, label: string, label2: string) => (
    <g>
      <line x1={x1} x2={x2 - 6} y1={y + 70} y2={y + 70} className={cls} markerEnd={`url(#${cls === 'ex-key-join' ? 'ex-arr-join' : 'ex-arr-ref'})`} />
      <text x={(x1 + x2) / 2} y={y + 58} textAnchor="middle" className={cls === "ex-key-join" ? "ex-br-joinlabel" : "ex-br-reflabel"}>{label}</text>
      <text x={(x1 + x2) / 2} y={y + 90} textAnchor="middle" className="ex-br-sub">{label2}</text>
    </g>
  );
  return (
    <div className="viz-scroll">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 760 }} role="img" aria-label="Identity bridge from cohort records to data files">
        <defs>
          <marker id="ex-arr-ref" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8z" fill={REF} /></marker>
          <marker id="ex-arr-join" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8z" fill={JOIN} /></marker>
        </defs>
        {box(xs[0], 'Patient', 'cohort record (CDA)', t.participants, 'participants', REF,
          <g className="ex-br-lines">
            <text x={14} y={114}>{t.variants} with somatic variants</text>
            <text x={14} y={129}>{t.treatments} with treatment records</text>
            <text x={14} y={144}>{t.specimens} with specimens</text>
          </g>)}
        {arrow(xs[0] + bw, xs[1], 'ex-key-join', 'identifier join', 'same GDC barcode')}
        {box(xs[1], 'Patient', 'GDC record', t.participants, 'participants', JOIN,
          <g className="ex-br-lines"><text x={14} y={114}>case_submitter_id</text><text x={14} y={129}>= submitter_id</text></g>)}
        {arrow(xs[1] + bw, xs[2], 'ex-key-ref', 'FHIR reference', '.subject → Patient')}
        {box(xs[2], 'DocumentReference', 'data file records', t.files, `files, ${t.with_files} participants`, REF)}
      </svg>
    </div>
  );
}

/* files: GDC project -> data category -> format */
type N = { id: string; name: string; col: number };
function FileFlows({ sel, setSel }: { sel: string | null; setSel: (p: string | null) => void }) {
  const [tip, setTip] = useState<Tip>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const W = 900, H = 600;
  const graph = useMemo(() => {
    const nodes = new Map<string, N>();
    const add = (id: string, name: string, col: number) => { if (!nodes.has(id)) nodes.set(id, { id, name, col }); };
    const links = new Map<string, { source: string; target: string; value: number; projects: Map<string, number> }>();
    const link = (a: string, b: string, v: number, p: string) => {
      const k = `${a}>${b}`, l = links.get(k) || { source: a, target: b, value: 0, projects: new Map() };
      l.value += v; l.projects.set(p, (l.projects.get(p) || 0) + v); links.set(k, l);
    };
    FLOWS.forEach(([p, c, f, n]) => {
      add(`p:${p}`, p, 0); add(`c:${c}`, c, 1); add(`f:${f}`, f, 2);
      link(`p:${p}`, `c:${c}`, n, p); link(`c:${c}`, `f:${f}`, n, p);
    });
    const g = sankey<N, any>().nodeId((d) => d.id).nodeWidth(12).nodePadding(7).nodeSort(null as any).extent([[150, 10], [W - 150, H - 10]]);
    return g({ nodes: [...nodes.values()].map((d) => ({ ...d })), links: [...links.values()].map((d) => ({ ...d })) });
  }, []);
  const share = (l: any) => (sel ? l.projects.get(sel) || 0 : l.value);
  return (
    <div ref={boxRef} className="viz-scroll" style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 760 }} role="img" aria-label="Data files by GDC project, data category and format">
        {['GDC project', 'Data category', 'Format'].map((t, i) => (
          <text key={t} x={i === 0 ? 150 : i === 1 ? W / 2 : W - 150} y={8} textAnchor={i === 0 ? 'end' : i === 1 ? 'middle' : 'start'} className="ex-br-colhead">{t}</text>
        ))}
        <g fill="none">
          {graph.links.map((l: SankeyLink<N, any> & any, i: number) => {
            const part = share(l), w = Math.max(1, l.width || 1);
            return (
              <g key={i}>
                <path d={sankeyLinkHorizontal()(l) || ''} stroke={sel ? "#c9c8c2" : REF} strokeWidth={w} opacity={sel ? 0.25 : 0.35}
                      onMouseMove={(e) => setTip({ ...tipAt(e, boxRef.current), html: <>{(l.source as any).name} → {(l.target as any).name}<br />{fmt(l.value)} files{sel ? `, ${fmt(part)} from ${sel}` : ''}</> })} />
                {sel && part > 0 && <path d={sankeyLinkHorizontal()(l) || ''} stroke={REF} strokeWidth={Math.max(1, (w * part) / l.value)} opacity={0.75} pointerEvents="none" />}
              </g>
            );
          })}
        </g>
        {graph.nodes.map((n: SankeyNode<N, any> & any) => {
          const isP = n.col === 0, on = isP && sel === n.name;
          return (
            <g key={n.id} onClick={() => isP && setSel(sel === n.name ? null : n.name)} style={{ cursor: isP ? 'pointer' : 'default' }}
               onMouseMove={(e) => setTip({ ...tipAt(e, boxRef.current), html: <><b>{n.name}</b><br />{fmt(n.value)} files</> })}>
              <rect x={n.x0} y={n.y0} width={n.x1 - n.x0} height={Math.max(1, n.y1 - n.y0)} rx={2} fill={isP ? (on ? JOIN : '#6b6a66') : REF} />
              <text x={isP ? n.x0 - 6 : n.x1 + 6} y={(n.y0 + n.y1) / 2} dy="0.32em" textAnchor={isP ? 'end' : 'start'}
                    className={`ex-br-node${on ? ' ex-strong' : ''}`}>{n.y1 - n.y0 > 7 || on ? `${n.name} · ${fmt(n.value)}` : ''}</text>
            </g>
          );
        })}
      </svg>
      <HoverTip tip={tip} />
    </div>
  );
}

export default function FilesView() {
  const [sel, setSel] = useState<string | null>(null);
  if (!BR) return null;
  return (
    <>
      <Group gap={6} mb="xs" wrap="wrap">
        <button className={`ex-chip${sel === null ? ' is-on' : ''}`} onClick={() => setSel(null)}>All · {fmt(BR.files)} files</button>
        {PROJECTS.slice(0, 8).map(([p, r]) => (
          <button key={p} className={`ex-chip${sel === p ? ' is-on' : ''}`} onClick={() => setSel(sel === p ? null : p)}>{p} · {fmt(r.files)}</button>
        ))}
      </Group>
      <FileFlows sel={sel} setSel={setSel} />
    </>
  );
}
