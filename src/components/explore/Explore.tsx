import { Badge, Container, Group, Loader, SegmentedControl, Text, Title } from '@mantine/core';
import React, { useEffect, useState } from 'react';
import Cohort from './Cohort';
import Vocabulary, { VocabData } from './Vocabulary';

export default function Explore() {
  const [view, setViewState] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'vocabulary' ? 'vocabulary' : 'cohort');
  const setView = (v: string) => {
    setViewState(v);
    const u = new URL(window.location.href);
    if (v === 'vocabulary') u.searchParams.set('view', v); else u.searchParams.delete('view');
    window.history.replaceState(window.history.state, '', u.toString());
  };
  const [vocab, setVocab] = useState<VocabData | null>(null);
  useEffect(() => {
    if (view === 'vocabulary' && !vocab) import('@/data/explore/vocabulary.json').then((m) => setVocab(m.default as unknown as VocabData));
  }, [view, vocab]);
  return (
    <Container size="lg" className="page">
      <Group gap="sm" align="center">
        <Title order={1}>Explore</Title>
        <Badge variant="outline" color="gray" radius="sm">Experimental</Badge>
      </Group>
      <Text mt="xs" maw={820}>
        Explore biomedical data and relationships across integrated repositories through interactive visualizations. These
        examples demonstrate how FHIR-Aggregator can support cohort discovery, molecular characterization, and the
        identification of associated data for downstream research.
      </Text>
      <Text mt="sm" maw={820}>
        All visualizations are derived from queries to the FHIR-Aggregator server, with query definitions and reproducible
        workflows provided.
      </Text>
      <SegmentedControl mt="lg" mb="xl" value={view} onChange={setView}
                        data={[{ label: 'Case study: cholangiocarcinoma', value: 'cohort' }, { label: 'Vocabulary', value: 'vocabulary' }]} />
      {view === 'cohort' ? <Cohort /> : vocab ? <Vocabulary data={vocab} /> : <Group gap="xs"><Loader size="sm" /><Text size="sm" c="dimmed">Loading vocabulary…</Text></Group>}
    </Container>
  );
}
