import React, { useMemo, useState } from 'react';
import {
  ReactFlow, Background, Handle, Position, MarkerType, type Node, type Edge, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Container, Grid, Group, Paper, Stack, Switch, Text, Title, UnstyledButton } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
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
const INK_EDGE = '#b9b8b2', INK_ACTIVE = '#3b3a37', INK_PARTOF = '#d6d5cf';

// geometry
const NW = 188;
type Geo = { pos: Record<string, { x: number; y: number }>; lanes: { name: string; color: string; x: number; y: number; w: number; h: number }[] };

function layout(vertical: boolean): Geo {
  const pos: Geo['pos'] = {};
  const lanes: Geo['lanes'] = [];
  if (!vertical) {
    const LW = 252, HEAD = 46, GAP = 92, maxN = Math.max(...LANES.map((l) => l.types.length));
    const h = HEAD + maxN * GAP + 8;
    LANES.forEach((l, i) => {
      const x = i * LW;
      lanes.push({ name: l.name, color: l.color, x, y: 0, w: LW - 28, h });
      l.types.forEach((t, k) => (pos[t] = { x: x + (LW - 28 - NW) / 2, y: HEAD + k * GAP + 10 }));
    });
  } else {
    // phones: each lane is a band, two nodes per row
    const W = 2 * NW + 44, HEAD = 34, GAP = 74;
    let y = 0;
    LANES.forEach((l) => {
      const rows = Math.ceil(l.types.length / 2);
      const h = HEAD + rows * GAP;
      lanes.push({ name: l.name, color: l.color, x: 0, y, w: W, h: h - 12 });
      l.types.forEach((t, k) => (pos[t] = { x: 14 + (k % 2) * (NW + 16), y: y + HEAD + Math.floor(k / 2) * GAP }));
      y += h;
    });
  }
  return { pos, lanes };
}

type TypeData = { type: string; count: number; color: string; selfLinks: string[]; state: 'normal' | 'active' | 'near' | 'dim' };

function TypeNode({ data }: NodeProps<Node<TypeData>>) {
  const sides: [Position, string][] = [[Position.Left, 'l'], [Position.Right, 'r'], [Position.Top, 't'], [Position.Bottom, 'b']];
  return (
    <div className={`schema-node schema-node-${data.state}`} style={{ borderLeftColor: data.color }}>
      {sides.map(([p, id]) => (
        <React.Fragment key={id}>
          <Handle type="source" position={p} id={`s${id}`} className="schema-handle" isConnectable={false} />
          <Handle type="target" position={p} id={`t${id}`} className="schema-handle" isConnectable={false} />
        </React.Fragment>
      ))}
      <div className="schema-node-name">{data.type}</div>
      <div className="schema-node-count">
        {fmt(data.count)}
        {data.selfLinks.length > 0 && <span className="schema-self"> · ↻ {data.selfLinks.join(', ')}</span>}
      </div>
    </div>
  );
}

function LaneNode({ data }: NodeProps<Node<{ name: string; color: string; w: number; h: number }>>) {
  return (
    <div className="schema-lane" style={{ width: data.w, height: data.h }}>
      <span className="schema-lane-dot" style={{ background: data.color }} />
      {data.name}
    </div>
  );
}
const nodeTypes = { type: TypeNode, lane: LaneNode };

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
  return { pairs: [...pairs.values()], self };
}

// which sides an edge leaves and enters by. Across lanes: facing sides. Within a lane: neighbours connect
// top/bottom; anything further apart loops around the right-hand side so it never runs behind other cards.
function route(a: { x: number; y: number }, b: { x: number; y: number }, vertical: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (!vertical) {
    if (Math.abs(dx) > 60) return dx < 0 ? ['sl', 'tr'] : ['sr', 'tl'];
    if (Math.abs(dy) <= 100) return dy < 0 ? ['st', 'tb'] : ['sb', 'tt'];
    return ['sr', 'tr'];
  }
  if (Math.abs(dy) < 30) return dx < 0 ? ['sl', 'tr'] : ['sr', 'tl'];
  return dy < 0 ? ['st', 'tb'] : ['sb', 'tt'];
}

export default function Schema() {
  const vertical = useMediaQuery('(max-width: 760px)') ?? false;
  const [showPartOf, setShowPartOf] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>('Specimen');
  const active = hover || picked;

  const geo = useMemo(() => layout(vertical), [vertical]);
  const { pairs, self } = useMemo(() => collect(showPartOf), [showPartOf]);

  const near = useMemo(() => {
    const s = new Set<string>();
    if (active) pairs.forEach((p) => {
      if (p.source === active) s.add(p.target);
      if (p.target === active) s.add(p.source);
    });
    return s;
  }, [active, pairs]);

  const nodes: Node[] = useMemo(() => [
    ...geo.lanes.map((l) => ({
      id: `lane-${l.name}`, type: 'lane', position: { x: l.x, y: l.y }, draggable: false, selectable: false,
      focusable: false, zIndex: -1, data: { name: l.name, color: l.color, w: l.w, h: l.h },
    })),
    ...Object.keys(geo.pos).map((t) => ({
      id: t, type: 'type', position: geo.pos[t], draggable: false,
      data: {
        type: t, count: BY_TYPE[t], color: LANE_OF[t].color, selfLinks: self.get(t) || [],
        state: !active ? 'normal' : t === active ? 'active' : near.has(t) ? 'near' : 'dim',
      } as TypeData,
    })),
  ], [geo, self, active, near]);

  const edges: Edge[] = useMemo(() => pairs.map((p) => {
    const on = !!active && (p.source === active || p.target === active);
    const [sh, th] = route(geo.pos[p.source], geo.pos[p.target], vertical);
    const stroke = on ? INK_ACTIVE : p.partOf ? INK_PARTOF : INK_EDGE;
    return {
      id: `${p.source}>${p.target}`, source: p.source, target: p.target, sourceHandle: sh, targetHandle: th,
      type: 'default', pathOptions: { curvature: sh === 'sr' && th === 'tr' ? 0.5 : 0.3 },
      zIndex: on ? 5 : 0,
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 13, height: 13 },
      style: {
        stroke, strokeWidth: on ? 2 : 1.25, opacity: active && !on ? 0.12 : 1,
        strokeDasharray: p.partOf ? '4 4' : undefined,
      },
      focusable: false,
    } as Edge;
  }), [pairs, active, geo, vertical]);

  const outgoing = active ? pairs.filter((p) => p.source === active) : [];
  const incoming = active ? pairs.filter((p) => p.target === active) : [];
  const bounds = useMemo(() => ({
    w: Math.max(...geo.lanes.map((l) => l.x + l.w)),
    h: Math.max(...geo.lanes.map((l) => l.y + l.h)),
  }), [geo]);

  return (
    <Container size="xl" className="page">
      <Title order={1}>Schema</Title>
      <Text mt="sm" maw={780}>
        Every source is converted to the same FHIR R4 resources, linked by the same references, so one query can follow
        a patient from study to specimen to data file in any source. This map is drawn from the data itself. Select a
        resource type to see what it references and what references it.
      </Text>
      <Group mt="md" justify="flex-end">
        <Switch size="sm" checked={showPartOf} onChange={(e) => setShowPartOf(e.currentTarget.checked)}
                label="Show part-of-study links" />
      </Group>

      <Grid mt="xs" gutter="md">
        <Grid.Col span={{ base: 12, lg: 9 }}>
          <div className="schema-canvas" style={{ aspectRatio: `${bounds.w + 40} / ${bounds.h + 40}` }}>
            <ReactFlow
              nodes={nodes} edges={edges} nodeTypes={nodeTypes}
              fitView fitViewOptions={{ padding: 0.03 }} key={vertical ? 'v' : 'h'}
              onNodeMouseEnter={(_, n) => n.type === 'type' && setHover(n.id)}
              onNodeMouseLeave={() => setHover(null)}
              onNodeClick={(_, n) => n.type === 'type' && setPicked(n.id)}
              onPaneClick={() => setPicked(null)}
              nodesConnectable={false} nodesDraggable={false} elementsSelectable={false}
              panOnDrag={false} zoomOnScroll={false} zoomOnPinch={false} zoomOnDoubleClick={false}
              preventScrolling={false} proOptions={{ hideAttribution: true }}
            >
              <Background gap={24} color="#f0efea" />
            </ReactFlow>
          </div>
          {!showPartOf && (
            <Text size="xs" c="dimmed" mt={6}>
              Every resource also points to its ResearchStudy through the part-of-study extension; these links are hidden
              to keep the map readable.
            </Text>
          )}
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 3 }}>
          <Paper withBorder radius="md" p="md" className="schema-panel">
            {!active ? (
              <Text size="sm" c="dimmed">Select a resource type in the map.</Text>
            ) : (
              <>
                <Group gap={8} wrap="nowrap">
                  <span className="viz-swatch" style={{ background: LANE_OF[active].color }} />
                  <Text fw={700}>{active}</Text>
                </Group>
                <Text size="sm" c="dimmed">{fmt(BY_TYPE[active])} resources · {LANE_OF[active].name}</Text>
                <RefList title="References"
                         rows={outgoing.flatMap((p) => p.elements.map(([e, n]) => ({ e, other: p.target, n })))}
                         onPick={setPicked} />
                <RefList title="Referenced by"
                         rows={incoming.flatMap((p) => p.elements.map(([e, n]) => ({ e, other: p.source, n })))}
                         onPick={setPicked} />
                {(self.get(active) || []).length > 0 && (
                  <Text size="xs" c="dimmed" mt="sm">
                    Also references other {active} resources: {(self.get(active) || []).join(', ')}
                  </Text>
                )}
              </>
            )}
          </Paper>
        </Grid.Col>
      </Grid>

      <Text size="xs" c="dimmed" mt="md" maw={780}>
        Counts are resources carrying each reference, from the release files loaded into the store, generated{' '}
        {siteData.generated}. MedicationAdministration records carry the drug as a code; Medication resources are linked
        to their study, not to individual administrations.
      </Text>
    </Container>
  );
}

function RefList({ title, rows, onPick }: {
  title: string; rows: { e: string; other: string; n: number }[]; onPick: (t: string) => void;
}) {
  return (
    <>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed" mt="md" mb={4}>{title}</Text>
      {rows.length === 0 ? <Text size="sm" c="dimmed">none</Text> : (
        <Stack gap={2}>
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
