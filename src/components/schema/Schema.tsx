import React, { useMemo, useState } from 'react';
import { Container, Group, Paper, Stack, Switch, Text, Title, UnstyledButton } from '@mantine/core';
import siteData from '@/data/site-data.json';

type Link = { source: string; element: string; target: string; resources: number };
const LINKS = siteData.links as Link[];
const BY_TYPE = siteData.byType as Record<string, number>;

// lanes, left to right: study -> participant -> biospecimen -> data -> treatment.
// colors are reference-palette categorical slots 1-5 in their validated order
const LANES: { name: string; color: string; types: string[] }[] = [
  { name: 'Study', color: '#257de0', types: ['ResearchStudy', 'ResearchSubject', 'Group'] },
  { name: 'Participant', color: '#f47230', types: ['Patient', 'Condition', 'BodyStructure'] },
  { name: 'Biospecimen', color: '#00b894', types: ['Specimen', 'Practitioner', 'Organization'] },
  { name: 'Data and files', color: '#f2a600', types: ['ServiceRequest', 'DocumentReference', 'ImagingStudy', 'Observation'] },
  { name: 'Treatment', color: '#ee7fac', types: ['MedicationAdministration', 'Medication'] },
].map((l) => ({ ...l, types: l.types.filter((t) => BY_TYPE[t]) }));
const LANE_OF: Record<string, (typeof LANES)[number]> = Object.fromEntries(LANES.flatMap((l) => l.types.map((t) => [t, l])));

const fmt = (n: number) => n.toLocaleString('en-US');

// ---- geometry: fixed coordinates in one SVG, so nothing is measured or moves after render
const NW = 188, NH = 52;
type Box = { x: number; y: number };
type Geo = {
  w: number; h: number; vertical: boolean; pos: Record<string, Box>;
  lanes: { name: string; color: string; x: number; y: number; w: number; h: number }[];
};

function layout(vertical: boolean): Geo {
  const pos: Record<string, Box> = {};
  const lanes: Geo['lanes'] = [];
  if (!vertical) {
    const LW = 252, LANE_W = 224, HEAD = 44, GAP = 88, maxN = Math.max(...LANES.map((l) => l.types.length));
    const h = HEAD + maxN * GAP + 4;
    LANES.forEach((l, i) => {
      const x = i * LW;
      lanes.push({ name: l.name, color: l.color, x, y: 0, w: LANE_W, h });
      l.types.forEach((t, k) => (pos[t] = { x: x + (LANE_W - NW) / 2, y: HEAD + k * GAP }));
    });
    return { w: (LANES.length - 1) * LW + LANE_W, h, vertical, pos, lanes };
  }
  const W = 2 * NW + 40, HEAD = 34, GAP = 66, BAND_GAP = 12;
  let y = 0;
  LANES.forEach((l) => {
    const rows = Math.ceil(l.types.length / 2);
    const h = HEAD + rows * GAP - 6;
    lanes.push({ name: l.name, color: l.color, x: 0, y, w: W, h });
    l.types.forEach((t, k) => (pos[t] = { x: 12 + (k % 2) * (NW + 16), y: y + HEAD + Math.floor(k / 2) * GAP }));
    y += h + BAND_GAP;
  });
  return { w: W, h: y - BAND_GAP, vertical, pos, lanes };
}
const GEO_WIDE = layout(false);
const GEO_TALL = layout(true);

type Pair = { source: string; target: string; elements: [string, number][]; partOf: boolean };

function collect(showPartOf: boolean) {
  const pairs = new Map<string, Pair>();
  const self = new Map<string, string[]>();
  for (const l of LINKS) {
    if (!LANE_OF[l.source] || !LANE_OF[l.target]) continue;
    if (l.element === 'part-of-study' && !showPartOf) continue;
    if (l.source === l.target) {
      self.set(l.source, [...(self.get(l.source) || []), l.element]);
      continue;
    }
    const key = `${l.source}>${l.target}`;
    const p = pairs.get(key) || { source: l.source, target: l.target, elements: [], partOf: true };
    p.elements.push([l.element, l.resources]);
    p.partOf = p.partOf && l.element === 'part-of-study';
    pairs.set(key, p);
  }
  const list = [...pairs.values()];
  // a type with no links in the current view (Medication, unless study links are shown) is left out
  const shown = new Set(list.flatMap((p) => [p.source, p.target]));
  return { pairs: list, self, shown };
}

// path from the referencing box to the referenced box
function edgePath(a: Box, b: Box, vertical: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const sideways = vertical ? Math.abs(dy) < 30 : Math.abs(dx) > 60;
  if (sideways) {
    const [sx, tx] = dx < 0 ? [a.x, b.x + NW] : [a.x + NW, b.x];
    const sy = a.y + NH / 2, ty = b.y + NH / 2;
    const c = Math.max(36, Math.abs(tx - sx) * 0.45) * Math.sign(tx - sx);
    return `M${sx},${sy} C${sx + c},${sy} ${tx - c},${ty} ${tx},${ty}`;
  }
  if (!vertical && Math.abs(dy) > 100) {
    // same lane, not neighbours: loop around the right-hand side
    const sx = a.x + NW, tx = b.x + NW, sy = a.y + NH / 2, ty = b.y + NH / 2, c = 34 + Math.abs(dy) * 0.08;
    return `M${sx},${sy} C${sx + c},${sy} ${tx + c},${ty} ${tx},${ty}`;
  }
  const up = dy < 0;
  const sx = a.x + NW / 2, tx = b.x + NW / 2, sy = up ? a.y : a.y + NH, ty = up ? b.y + NH : b.y;
  const c = Math.max(24, Math.abs(ty - sy) * 0.45) * (up ? -1 : 1);
  return `M${sx},${sy} C${sx},${sy + c} ${tx},${ty - c} ${tx},${ty}`;
}

type MapProps = {
  geo: Geo; pairs: Pair[]; self: Map<string, string[]>; shown: Set<string>; active: string | null; onPick: (t: string) => void;
};

function SchemaMap({ geo, pairs, self, shown, active, onPick }: MapProps) {
  const ids = geo.vertical ? ['schema-arrow-t', 'schema-arrow-on-t'] : ['schema-arrow-w', 'schema-arrow-on-w'];
  const on = (p: Pair) => !!active && (p.source === active || p.target === active);
  const near = new Set<string>();
  pairs.forEach((p) => {
    if (on(p)) { near.add(p.source); near.add(p.target); }
  });
  const edge = (p: Pair) => (
    <path key={`${p.source}>${p.target}`} d={edgePath(geo.pos[p.source], geo.pos[p.target], geo.vertical)}
          className={`schema-edge${on(p) ? ' is-on' : active ? ' is-off' : ''}${p.partOf ? ' is-partof' : ''}`}
          markerEnd={`url(#${on(p) ? ids[1] : ids[0]})`} />
  );
  return (
    <svg viewBox={`-6 -6 ${geo.w + 12} ${geo.h + 12}`} className="schema-svg" role="img" aria-label="Schema map">
      <defs>
        {[[ids[0], '#b9b8b2'], [ids[1], '#3b3a37']].map(([id, c]) => (
          <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
                  orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {geo.lanes.map((l) => (
        <g key={l.name}>
          <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={12} className="schema-lane-bg" />
          <rect x={l.x + 14} y={l.y + 13} width={9} height={9} rx={2} fill={l.color} />
          <text x={l.x + 30} y={l.y + 21.5} className="schema-lane-label">{l.name.toUpperCase()}</text>
        </g>
      ))}
      {pairs.filter((p) => !on(p)).map(edge)}
      {Object.entries(geo.pos).filter(([t]) => shown.has(t)).map(([t, b]) => {
        const state = !active ? '' : t === active ? ' is-active' : near.has(t) ? ' is-near' : ' is-dim';
        const loops = self.get(t) || [];
        return (
          <g key={t} transform={`translate(${b.x},${b.y})`} className={`schema-box${state}`} role="button" tabIndex={0}
             aria-label={`${t}, ${fmt(BY_TYPE[t])} resources`} onClick={() => onPick(t)}
             onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick(t)}>
            <rect width={NW} height={NH} rx={8} className="schema-box-bg" />
            <rect width={5} height={NH} rx={2} fill={LANE_OF[t].color} />
            <text x={14} y={21} className="schema-box-name">{t}</text>
            <text x={14} y={39} className="schema-box-count">
              {fmt(BY_TYPE[t])}
              {loops.length > 0 && <tspan className="schema-box-self"> · ↻ {loops.join(', ')}</tspan>}
            </text>
          </g>
        );
      })}
      {pairs.filter(on).map(edge)}
    </svg>
  );
}

export default function Schema() {
  const [showPartOf, setShowPartOf] = useState(false);
  const [picked, setPicked] = useState<string>('Specimen');
  const { pairs, self, shown } = useMemo(() => collect(showPartOf), [showPartOf]);
  const active = shown.has(picked) ? picked : null;

  const outgoing = active ? pairs.filter((p) => p.source === active) : [];
  const incoming = active ? pairs.filter((p) => p.target === active) : [];
  const mapProps = { pairs, self, shown, active, onPick: setPicked };

  return (
    <Container size="lg" className="page">
      <Title order={1}>Schema</Title>
      <Text mt="sm" maw={780}>Resource types and the references between them, derived from the resources on the server. Select a resource type to list its references.</Text>

      <div className="schema-canvas">
        <div className="schema-wide"><SchemaMap geo={GEO_WIDE} {...mapProps} /></div>
        <div className="schema-tall"><SchemaMap geo={GEO_TALL} {...mapProps} /></div>
      </div>
      <Group mt={8} justify="flex-end">
        <Switch size="xs" checked={showPartOf} onChange={(e) => setShowPartOf(e.currentTarget.checked)}
                label="Show links to study" />
      </Group>

      <Paper withBorder radius="md" p="md" mt="md" className="schema-panel">
        {!active ? (
          <Text size="sm" c="dimmed">Select a resource type in the map.</Text>
        ) : (
          <>
            <Group gap={8} wrap="nowrap">
              <span className="viz-swatch" style={{ background: LANE_OF[active].color }} />
              <Text fw={700}>{active}</Text>
            </Group>
            <Text size="sm" c="dimmed">{fmt(BY_TYPE[active])} resources · {LANE_OF[active].name}</Text>
            <div className="schema-panel-cols">
              <div>
                <RefList title="References"
                         rows={outgoing.flatMap((p) => p.elements.map(([e, n]) => ({ e, other: p.target, n })))}
                         onPick={setPicked} />
              </div>
              <div>
                <RefList title="Referenced by"
                         rows={incoming.flatMap((p) => p.elements.map(([e, n]) => ({ e, other: p.source, n })))}
                         onPick={setPicked} />
              </div>
            </div>
            {(self.get(active) || []).length > 0 && (
              <Text size="xs" c="dimmed" mt="sm">Also links to itself: {(self.get(active) || []).join(', ')}</Text>
            )}
          </>
        )}
      </Paper>
    </Container>
  );
}

function RefList({ title, rows, onPick }: {
  title: string; rows: { e: string; other: string; n: number }[]; onPick: (t: string) => void;
}) {
  return (
    <>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed" mt="md" mb={6}>{title}</Text>
      {rows.length === 0 ? <Text size="sm" c="dimmed">none</Text> : (
        <Stack gap={0}>
          {[...rows].sort((a, b) => b.n - a.n).map((r) => (
            <UnstyledButton key={`${r.other}-${r.e}`} className="schema-ref" onClick={() => onPick(r.other)}>
              <span className="schema-ref-dot" style={{ background: LANE_OF[r.other].color }} />
              <span className="schema-ref-type">{r.other}</span>
              <span className="schema-ref-el">{r.e}</span>
              <span className="schema-ref-n">{fmt(r.n)}</span>
            </UnstyledButton>
          ))}
        </Stack>
      )}
    </>
  );
}
