import { Container, Group, Paper, SegmentedControl, SimpleGrid, Table, Text, Title } from '@mantine/core';
import React, { useMemo, useState } from 'react';
import siteData from '@/data/site-data.json';

type Counts = Record<string, number>;
const BY_SOURCE = siteData.bySource as Record<string, Counts>;
const BY_TYPE = siteData.byType as Counts;

// resource types in the order a reader meets them: study -> participant -> sample -> data
const TYPE_ORDER = [
  'ResearchStudy', 'ResearchSubject', 'Group', 'Patient', 'Condition', 'BodyStructure', 'Specimen',
  'Observation', 'DocumentReference', 'ServiceRequest', 'ImagingStudy', 'MedicationAdministration', 'Medication',
  'Practitioner', 'Organization',
].filter((t) => BY_TYPE[t]);
const SOURCES = Object.keys(BY_SOURCE);
const sourceTotal = (s: string) => Object.values(BY_SOURCE[s]).reduce((a, b) => a + b, 0);

const fmt = (n: number) => n.toLocaleString('en-US');
const compact = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : `${n}`;

// sequential blue (reference palette, light->dark); cells are binned by order of magnitude
const SEQ = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
const seqColor = (n: number) => SEQ[Math.min(SEQ.length - 1, Math.max(0, Math.floor(Math.log10(n))))];
const seqInk = (n: number) => (Math.floor(Math.log10(n)) >= 3 ? '#ffffff' : '#191919');
const BAR = '#257de0';

function Tooltip({ tip }: { tip: { x: number; y: number; html: React.ReactNode } | null }) {
  if (!tip) return null;
  return (
    <div className="viz-tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
      {tip.html}
    </div>
  );
}

function Stat({ value, label, note }: { value: string; label: string; note?: string }) {
  return (
    <Paper withBorder radius="md" p="md">
      <Text fz={30} fw={700} lh={1.15} className="stat-value">{value}</Text>
      <Text size="sm" fw={600}>{label}</Text>
      {note && <Text size="xs" c="dimmed">{note}</Text>}
    </Paper>
  );
}

function SourceBars() {
  const [tip, setTip] = useState<{ x: number; y: number; html: React.ReactNode } | null>(null);
  const rows = SOURCES.map((s) => ({ s, n: sourceTotal(s) })).sort((a, b) => b.n - a.n);
  const max = rows[0].n;
  const W = 720, labelW = 150, valueW = 70, rowH = 30, barH = 16;
  const plotW = W - labelW - valueW;
  return (
    <div className="viz-frame" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${rows.length * rowH + 8}`} style={{ maxWidth: W }} role="img" aria-label="Resources per source">
        {rows.map(({ s, n }, i) => {
          const y = i * rowH + 4;
          const w = Math.max(2, (n / max) * plotW);
          return (
            <g key={s}
               onMouseMove={(e) => setTip({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY,
                 html: <><b>{s}</b><br />{fmt(n)} resources<br />{(100 * n / siteData.total).toFixed(1)}% of all</> })}>
              <rect x={0} y={y - 2} width={W} height={rowH - 4} fill="transparent" />
              <text x={labelW - 10} y={y + barH / 2 + 4} textAnchor="end" className="viz-label">{s}</text>
              <rect x={labelW} y={y} width={w} height={barH} rx={4} fill={BAR} />
              <text x={labelW + w + 8} y={y + barH / 2 + 4} className="viz-value">{fmt(n)}</text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

function SourceTypeMatrix() {
  const [tip, setTip] = useState<{ x: number; y: number; html: React.ReactNode } | null>(null);
  const cellW = 74, cellH = 30, labelW = 190, headH = 92;
  const W = labelW + SOURCES.length * cellW + 90;
  const H = headH + TYPE_ORDER.length * cellH;
  return (
    <div className="viz-frame viz-scroll" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 640, maxWidth: W }} role="img"
           aria-label="Resources by source and resource type">
        {SOURCES.map((s, j) => (
          <text key={s} transform={`translate(${labelW + j * cellW + cellW / 2}, ${headH - 10}) rotate(-35)`}
                className="viz-label">{s}</text>
        ))}
        <text x={labelW + SOURCES.length * cellW + 10} y={headH - 10} className="viz-label" fontWeight={600}>Total</text>
        {TYPE_ORDER.map((t, i) => {
          const y = headH + i * cellH;
          return (
            <g key={t}>
              <text x={labelW - 10} y={y + cellH / 2 + 4} textAnchor="end" className="viz-label">{t}</text>
              {SOURCES.map((s, j) => {
                const n = BY_SOURCE[s][t] || 0;
                const x = labelW + j * cellW;
                return (
                  <g key={s}
                     onMouseMove={(e) => setTip({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY,
                       html: <><b>{s}</b> · {t}<br />{n ? `${fmt(n)} resources` : 'none'}</> })}>
                    <rect x={x + 1} y={y + 1} width={cellW - 2} height={cellH - 2} rx={4}
                          fill={n ? seqColor(n) : 'var(--viz-empty)'} />
                    {n > 0 && (
                      <text x={x + cellW / 2} y={y + cellH / 2 + 4} textAnchor="middle" className="viz-cell"
                            fill={seqInk(n)}>{compact(n)}</text>
                    )}
                  </g>
                );
              })}
              <text x={labelW + SOURCES.length * cellW + 10} y={y + cellH / 2 + 4} className="viz-value">
                {fmt(BY_TYPE[t])}
              </text>
            </g>
          );
        })}
      </svg>
      <Group gap={6} mt={6} className="viz-legend" aria-hidden>
        <Text size="xs" c="dimmed">fewer</Text>
        {SEQ.map((c, k) => (
          <span key={c} title={`10^${k}–10^${k + 1}`} style={{ background: c }} className="viz-swatch" />
        ))}
        <Text size="xs" c="dimmed">more (each step ×10)</Text>
      </Group>
      <Tooltip tip={tip} />
    </div>
  );
}

function CountsTable() {
  return (
    <div className="viz-scroll">
      <Table striped withTableBorder fz="sm" miw={760}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Resource type</Table.Th>
            {SOURCES.map((s) => <Table.Th key={s} ta="right">{s}</Table.Th>)}
            <Table.Th ta="right">Total</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {TYPE_ORDER.map((t) => (
            <Table.Tr key={t}>
              <Table.Td>{t}</Table.Td>
              {SOURCES.map((s) => <Table.Td key={s} ta="right">{BY_SOURCE[s][t] ? fmt(BY_SOURCE[s][t]) : '–'}</Table.Td>)}
              <Table.Td ta="right" fw={600}>{fmt(BY_TYPE[t])}</Table.Td>
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td fw={600}>All</Table.Td>
            {SOURCES.map((s) => <Table.Td key={s} ta="right" fw={600}>{fmt(sourceTotal(s))}</Table.Td>)}
            <Table.Td ta="right" fw={700}>{fmt(siteData.total)}</Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    </div>
  );
}

export default function Data() {
  const [view, setView] = useState('chart');
  const nSources = useMemo(() => SOURCES.filter((s) => s !== 'Aggregator vocabulary').length, []);
  return (
    <Container size="lg" className="page">
      <Title order={1}>Data</Title>
      <Text mt="sm" maw={760}>
        The FHIR-Aggregator converts records from the Genomic Data Commons (GDC), the Cancer Data Aggregator (CDA),
        the Human Tumor Atlas Network (HTAN), GTEx, ICGC, 1000 Genomes and Cellosaurus into FHIR resources and serves
        them from one endpoint.
      </Text>

      <SimpleGrid cols={{ base: 2, sm: 4 }} mt="xl" spacing="md">
        <Stat value={fmt(siteData.total)} label="FHIR resources" note="data resources in the store" />
        <Stat value={`${nSources}`} label="sources" />
        <Stat value={fmt(BY_TYPE.ResearchStudy)} label="research studies" />
        <Stat value={fmt(BY_TYPE.Patient)} label="Patient resources" note="per source; one person can appear in several" />
      </SimpleGrid>

      <Title order={3} mt={48}>Resources per source</Title>
      <SourceBars />

      <Group justify="space-between" mt={48} align="flex-end">
        <Title order={3}>What each source contributes</Title>
        <SegmentedControl size="xs" value={view} onChange={setView}
                          data={[{ label: 'Chart', value: 'chart' }, { label: 'Table', value: 'table' }]} />
      </Group>
      <Text size="sm" c="dimmed" mt={4}>Resources by type and source. Hover a cell for the exact count.</Text>
      {view === 'chart' ? <SourceTypeMatrix /> : <CountsTable />}

      <Text size="xs" c="dimmed" mt="xl" maw={760}>
        Counts are exact: one per resource id in the release files loaded into the store (last loaded August 2025),
        generated {siteData.generated}. They exclude the server&apos;s 19 SearchParameter definitions. The server&apos;s
        search totals (<code>Bundle.total</code>) are estimates and should not be used as counts. &ldquo;Aggregator
        vocabulary&rdquo; is the set of summary Observations describing the codes used across sources.
      </Text>
    </Container>
  );
}
