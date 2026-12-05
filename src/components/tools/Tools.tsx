import { Container, Paper, SimpleGrid, Text, Title } from '@mantine/core';

const FEATURES = [
  {
    title: 'GraphDefinition-driven traversals',
    text: 'Use R5 GraphDefinition objects to define explicit relationships between resources and automate traversal logic.',
  },
  {
    title: 'Local SQLite storage',
    text: 'Persist the retrieved FHIR data in a local SQLite database for querying and offline analysis.',
  },
  {
    title: 'Analyst-friendly dataframes',
    text: 'Convert stored FHIR resources into pandas dataframes for ease of use in analytical workflows.',
  },
  {
    title: 'Reusable graph definitions',
    text: 'Maintain a library of GraphDefinition YAML files that can be reused across different workflows and projects.',
  },
];

const Tools = () => (
  <Container size="lg" className="page page-top">
    <Title order={1}>NCPI FHIR-Aggregator Query</Title>
    <Text mt="sm" maw={760}>
      Designed to simplify data retrieval and local analysis for users of all backgrounds, the NCPI FHIR-Aggregator
      query operates as a locally hosted command line interface (CLI) tool that executes graph-based traversals across
      multiple interconnected FHIR graphs.
    </Text>
    <Title order={3} mt={32}>Key technical features</Title>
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
