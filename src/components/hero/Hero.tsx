import { Badge, Button, Container, Grid, Group, Paper, SimpleGrid, Stack, Text, ThemeIcon, Title, Tooltip } from '@mantine/core';
import { IconArrowRight, IconCheck, IconProgressCheck } from '@tabler/icons-react';
import { RiGithubFill } from 'react-icons/ri';
import { BsDatabaseDown } from 'react-icons/bs';
import siteData from '@/data/site-data.json';

const BY_TYPE = siteData.byType as Record<string, number>;
const nSources = Object.keys(siteData.bySource).filter((s) => s !== 'Aggregator vocabulary').length;
const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`);

const SOURCES: { name: string; done: boolean }[] = [
  { name: 'Genomic Data Commons (GDC)', done: true },
  { name: 'Cancer Data Aggregator (CDA)', done: true },
  { name: 'Human Tumor Atlas Network (HTAN)', done: true },
  { name: 'Cellosaurus', done: true },
  { name: '1000 Genomes', done: true },
  { name: 'International Cancer Genome Consortium (ICGC-ARGO)', done: false },
  { name: 'Genotype-Tissue Expression Portal (GTEx)', done: false },
];

const BULK =
  'https://console.cloud.google.com/storage/browser/fhir-aggregator-public;tab=objects?forceOnBucketsSortingFiltering=true&hl=en&invt=AbuJTA&project=ncpi-rti-p01-007-ohsu&prefix=&forceOnObjectsSortingFiltering=false';

function StatusIcon({ done }: { done: boolean }) {
  return (
    <Tooltip label={done ? 'Completed' : 'Advanced progress'} withArrow>
      <ThemeIcon size={20} radius="xl" color={done ? 'blue' : 'teal'} variant={done ? 'filled' : 'light'}>
        {done ? <IconCheck size={12} stroke={2} /> : <IconProgressCheck size={13} stroke={1.8} />}
      </ThemeIcon>
    </Tooltip>
  );
}

const Hero = () => (
  <Container size="lg" className="page hero">
    <Grid gutter={{ base: 28, md: 48 }} align="center">
      <Grid.Col span={{ base: 12, md: 7 }}>
        <Badge variant="light" size="lg" radius="sm" className="hero-badge">NIH Cloud Platform Interoperability (NCPI)</Badge>
        <Title className="hero-title" mt="md">FHIR-Aggregator</Title>
        <Text className="hero-lead" mt="md">
          Integrating Fast Healthcare Interoperability Resources (FHIR) from across the NIH Cloud Platform
          Interoperability Program.
        </Text>
        <Text mt="md" size="sm" className="hero-body">
          The NCPI FHIR-Aggregator provides a computational infrastructure for integrating and querying large-scale,
          multimodal biomedical metadata through a standardized, graph-based schema. This representation preserves
          relationships between patients, biospecimens, molecular findings, clinical characteristics, and associated data
          files, enabling researchers to navigate these relationships across otherwise heterogeneous data repositories. For
          example, researchers can identify cohorts based on disease characteristics, molecular alterations, and the
          availability of complementary data modalities across studies.
        </Text>
        <Text mt="sm" size="sm" className="hero-body">
          The framework leverages Google&rsquo;s Cloud Healthcare API to host and serve FHIR-transformed information
          through standardized, programmatic interfaces. By harmonizing both metadata and the relationships between
          biomedical entities, FHIR-Aggregator provides a foundation for cross-study cohort discovery, multimodal data
          integration, and hypothesis-driven research, enabling researchers to incorporate harmonized data into their own
          analytical workflows and develop novel computational approaches.
        </Text>
        <Group mt={28} gap="sm" className="hero-actions">
          <Button size="lg" radius="md" rightSection={<IconArrowRight size={18} />} component="a"
                  href="https://fhir-aggregator.readthedocs.io/en/latest/" target="_blank" rel="noopener noreferrer">
            Get started
          </Button>
          <Button size="lg" radius="md" variant="default" leftSection={<RiGithubFill size={20} />} component="a"
                  href="https://github.com/fhir-aggregator" target="_blank" rel="noopener noreferrer">
            Source code
          </Button>
          <Button size="lg" radius="md" variant="default" leftSection={<BsDatabaseDown size={18} />} component="a"
                  href={BULK} target="_blank" rel="noopener noreferrer">
            Bulk download
          </Button>
        </Group>
      </Grid.Col>

      <Grid.Col span={{ base: 12, md: 5 }}>
        <Paper withBorder radius="lg" p={{ base: 'md', sm: 'xl' }} className="hero-card">
          <SimpleGrid cols={3} spacing="xs">
            <div><Text className="hero-stat">{compact(siteData.total)}</Text><Text size="xs" c="dimmed">FHIR resources</Text></div>
            <div><Text className="hero-stat">{BY_TYPE.ResearchStudy}</Text><Text size="xs" c="dimmed">studies</Text></div>
            <div><Text className="hero-stat">{nSources}</Text><Text size="xs" c="dimmed">sources</Text></div>
          </SimpleGrid>
          <Stack gap={10} mt="lg">
            {SOURCES.map((s) => (
              <Group key={s.name} gap="sm" wrap="nowrap">
                <StatusIcon done={s.done} />
                <Text size="sm" fw={s.done ? 600 : 400}>{s.name}</Text>
              </Group>
            ))}
          </Stack>
          <Text size="xs" c="dimmed" mt="lg">Data last loaded {new Date(`${siteData.lastLoaded}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</Text>
        </Paper>
      </Grid.Col>
    </Grid>

  </Container>
);

export default Hero;
