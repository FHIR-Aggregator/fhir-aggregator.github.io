import React, { useMemo, useState } from 'react';
import { ReactFlow, Controls, Background, Handle, Position, MarkerType, type Node, type Edge, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Container, Group, Switch, Text, Title } from '@mantine/core';
import siteData from '@/data/site-data.json';

type Link = { source: string; element: string; target: string; resources: number };
const LINKS = siteData.links as Link[];
const BY_TYPE = siteData.byType as Record<string, number>;

// domain groups; colors are reference-palette categorical slots 1-5 in their validated order
const GROUPS: { name: string; color: string; types: string[] }[] = [
  { name: 'Study', color: '#257de0', types: ['ResearchStudy', 'ResearchSubject', 'Group'] },
  { name: 'Participant', color: '#f47230', types: ['Patient', 'Condition', 'BodyStructure'] },
  { name: 'Biospecimen', color: '#00b894', types: ['Specimen', 'Practitioner', 'Organization'] },
  { name: 'Data and files', color: '#f2a600', types: ['Observation', 'DocumentReference', 'ServiceRequest', 'ImagingStudy'] },
  { name: 'Treatment', color: '#ee7fac', types: ['MedicationAdministration', 'Medication'] },
];
const GROUP_OF: Record<string, (typeof GROUPS)[number]> = Object.fromEntries(
  GROUPS.flatMap((g) => g.types.map((t) => [t, g])),
);
// layered layout: referenced resources above the resources that point to them
const COL = 230, ROW = 150;
const POS: Record<string, [number, number]> = {
  ResearchStudy: [0, 0], Patient: [2.5, 0], Organization: [5, 0], Medication: [6.2, 0],
  ResearchSubject: [0, 1], Group: [1.1, 1.5], Condition: [2.2, 1], BodyStructure: [3.3, 1], Practitioner: [5, 1],
  MedicationAdministration: [6.2, 1],
  Specimen: [3.6, 2],
  ServiceRequest: [2.6, 3], ImagingStudy: [4.8, 3],
  DocumentReference: [3.4, 4],
  Observation: [3.6, 5.2],
};
const fmt = (n: number) => n.toLocaleString('en-US');
const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`);

type TypeNodeData = { type: string; count: number; color: string; selfLinks: string[] };

function TypeNode({ data }: NodeProps<Node<TypeNodeData>>) {
  return (
    <div className="schema-node" style={{ borderTopColor: data.color }}
         title={`${data.type}: ${fmt(data.count)} resources${data.selfLinks.length ? `\nalso links to itself: ${data.selfLinks.join(', ')}` : ''}`}>
      <Handle type="source" position={Position.Top} className="schema-handle" />
      <div className="schema-node-name">{data.type}</div>
      <div className="schema-node-count">
        {fmt(data.count)}
        {data.selfLinks.length > 0 && <span className="schema-self"> ↻ {data.selfLinks.join(', ')}</span>}
      </div>
      <Handle type="target" position={Position.Bottom} className="schema-handle" />
    </div>
  );
}
const nodeTypes = { type: TypeNode };

function build(showPartOf: boolean) {
  // one edge per (referencing type -> referenced type); elements merged
  const pairs = new Map<string, { source: string; target: string; elements: Map<string, number> }>();
  const selfLinks = new Map<string, string[]>();
  for (const l of LINKS) {
    if (!BY_TYPE[l.source] || !BY_TYPE[l.target]) continue;
    if (l.element === 'part-of-study' && !showPartOf) continue;
    if (l.source === l.target) {
      selfLinks.set(l.source, [...(selfLinks.get(l.source) || []), l.element]);
      continue;
    }
    const key = `${l.source}>${l.target}`;
    const p = pairs.get(key) || { source: l.source, target: l.target, elements: new Map() };
    p.elements.set(l.element, (p.elements.get(l.element) || 0) + l.resources);
    pairs.set(key, p);
  }
  const types = Object.keys(BY_TYPE).filter((t) => GROUP_OF[t] && POS[t]);

  const nodes: Node<TypeNodeData>[] = types.map((t) => {
    const [cx, cy] = POS[t];
    return {
      id: t, type: 'type', position: { x: cx * COL, y: cy * ROW },
      data: { type: t, count: BY_TYPE[t], color: GROUP_OF[t].color, selfLinks: selfLinks.get(t) || [] },
      draggable: true,
    };
  });
  const edges: Edge[] = [...pairs.values()].map((p) => {
    const total = Math.max(...p.elements.values());
    const isPartOf = p.elements.size === 1 && p.elements.has('part-of-study');
    const stroke = isPartOf ? '#c3c2bd' : '#9a998f';
    return {
      id: `${p.source}>${p.target}`,
      source: p.source, target: p.target, // from the resource holding the reference to the one it points at
      type: 'default',
      label: [...p.elements.keys()].join(', '),
      data: { elements: [...p.elements.entries()] },
      labelStyle: { fontSize: 11, fill: '#52514e' },
      labelBgStyle: { fill: '#ffffff', fillOpacity: 0.95 },
      labelBgPadding: [4, 2] as [number, number],
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
      style: { stroke, strokeWidth: 1 + Math.log10(total) * 0.55, strokeDasharray: isPartOf ? '4 4' : undefined },
      interactionWidth: 18,
    };
  });
  return { nodes, edges };
}

export default function Schema() {
  const [showPartOf, setShowPartOf] = useState(false);
  const { nodes, edges } = useMemo(() => build(showPartOf), [showPartOf]);
  const [tip, setTip] = useState<{ x: number; y: number; html: React.ReactNode } | null>(null);
  const onEdgeHover = (e: React.MouseEvent, edge: Edge) => {
    const box = (e.currentTarget as HTMLElement).closest('.schema-canvas')!.getBoundingClientRect();
    const els = (edge.data as { elements: [string, number][] }).elements;
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, html: (
      <><b>{edge.source}</b> → <b>{edge.target}</b>
        {els.map(([el, n]) => <div key={el}>{el}: {fmt(n)} resources</div>)}</>) });
  };
  return (
    <Container size="lg" className="page">
      <Title order={1}>Schema</Title>
      <Text mt="sm" maw={760}>
        Every source is converted to the same set of FHIR R4 resources and the same references between them, so one
        query can follow a patient from study to specimen to data file in any source. The graph is drawn from the
        data itself: each arrow points from a resource to the resource it references, labelled with the element that
        holds the reference. Hover an arrow for how many resources carry it. Node numbers are resource counts.
      </Text>
      <Group mt="md" gap="lg" wrap="wrap">
        {GROUPS.map((g) => (
          <Group key={g.name} gap={6}>
            <span className="viz-swatch" style={{ background: g.color }} />
            <Text size="sm">{g.name}</Text>
          </Group>
        ))}
        <Switch size="sm" ml="auto" checked={showPartOf} onChange={(e) => setShowPartOf(e.currentTarget.checked)}
                label="Show part-of-study links" />
      </Group>
      {!showPartOf && (
        <Text size="xs" c="dimmed" mt={6}>
          Every resource also references its ResearchStudy through the part-of-study extension; switch it on to see
          those links.
        </Text>
      )}
      <div className="schema-canvas" style={{ position: 'relative' }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.06 }}
                   onEdgeMouseEnter={onEdgeHover} onEdgeMouseMove={onEdgeHover} onEdgeMouseLeave={() => setTip(null)}
                   minZoom={0.3} zoomOnScroll={false} preventScrolling={false} nodesConnectable={false}
                   proOptions={{ hideAttribution: true }}>
          <Controls showInteractive={false} />
          <Background gap={24} color="#ebeae5" />
        </ReactFlow>
        {tip && <div className="viz-tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>{tip.html}</div>}
      </div>
      <Text size="xs" c="dimmed" mt="sm" maw={760}>
        Links counted in the release files loaded into the store, generated {siteData.generated}. MedicationAdministration
        records carry the drug as a code; Medication resources are linked to their study, not to individual administrations.
      </Text>
    </Container>
  );
}
