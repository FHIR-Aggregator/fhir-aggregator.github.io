import { Badge, Button, Code, Collapse, Group, Text, Tooltip } from '@mantine/core';
import React, { useState } from 'react';

export const CAT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
export const SEQ = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
export const seq = (n: number) => SEQ[Math.min(SEQ.length - 1, Math.max(0, Math.floor(Math.log10(Math.max(1, n)))))];
export const fmt = (n: number) => n.toLocaleString('en-US');
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export type Tip = { x: number; y: number; html: React.ReactNode } | null;
export function HoverTip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return <div className="viz-tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>{tip.html}</div>;
}
/** position relative to a positioned container, for the hover tooltip */
export const tipAt = (e: React.MouseEvent, box: HTMLElement | null) => {
  const r = box?.getBoundingClientRect();
  return { x: e.clientX - (r?.left || 0), y: e.clientY - (r?.top || 0) };
};

export function Precomputed() {
  return (
    <Tooltip multiline w={290} withArrow
             label="Counts computed from the retrieval when the data were refreshed. Interacting here selects, filters or highlights those results; nothing is recomputed in the browser.">
      <Badge variant="light" color="blue" radius="sm" size="sm">Precomputed</Badge>
    </Tooltip>
  );
}

export function Panel({ title, lead, children, query, reproduce }: {
  title: string; lead?: React.ReactNode; children: React.ReactNode; query?: React.ReactNode; reproduce?: React.ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (k: string) => setOpen(open === k ? null : k);
  return (
    <section className="ex-panel">
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <div>
          <Text fw={700} className="ex-panel-title">{title}</Text>
          {lead && <Text size="sm" c="dimmed" mt={2} maw={760}>{lead}</Text>}
        </div>
        <Precomputed />
      </Group>
      <div className="ex-panel-body">{children}</div>
      {(query || reproduce) && (
        <>
          <Group gap={6} mt="xs">
            {query && <Button size="compact-xs" variant={open === 'q' ? 'light' : 'subtle'} onClick={() => toggle('q')}>View query</Button>}
            {reproduce && <Button size="compact-xs" variant={open === 'r' ? 'light' : 'subtle'} onClick={() => toggle('r')}>Reproduce</Button>}
          </Group>
          <Collapse in={open === 'q'}><div className="ex-drawer">{query}</div></Collapse>
          <Collapse in={open === 'r'}><div className="ex-drawer">{reproduce}</div></Collapse>
        </>
      )}
    </section>
  );
}

export function Commands({ lines }: { lines: string }) {
  return <Code block className="ex-code">{lines}</Code>;
}
