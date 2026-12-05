import { Container, Paper, SimpleGrid, Text, Title } from '@mantine/core';

const FEATURES = [
  {
    title: 'Graph queries',
    text: 'A GraphDefinition names the resource types to collect and the references that connect them, for example study → participants → specimens → files. fq follows each reference and returns the connected set in one operation.',
  },
  {
    title: 'Query library',
    text: 'Predefined GraphDefinition templates cover whole-study retrieval, survival analysis, condition-based cohorts and file discovery.',
  },
  {
    title: 'Local storage',
    text: 'Results are written to SQLite for offline, repeatable analysis.',
  },
  {
    title: 'Data frames',
    text: 'Export to pandas, one row per patient or per specimen.',
  },
];

const Tools = () => (
  <Container size="lg" className="page page-top">
    <Title order={1}>FHIR-Aggregator Query</Title>
    <Text mt="sm" maw={760}>
      A locally hosted command-line tool (<code>fq</code>) and Python client library for graph-based retrieval
      from the FHIR-Aggregator. Queries are written as YAML GraphDefinition templates; results are stored in SQLite
      and converted to pandas data frames. Requires familiarity with Python.
    </Text>
    <Title order={3} mt={32}>Capabilities</Title>
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mt="md">
      {FEATURES.map((f) => (
        <Paper key={f.title} withBorder radius="md" p="lg">
          <Text fw={600}>{f.title}</Text>
          <Text size="sm" c="dimmed" mt={6}>{f.text}</Text>
        </Paper>
      ))}
    </SimpleGrid>
  </Container>
);

export default Tools;
