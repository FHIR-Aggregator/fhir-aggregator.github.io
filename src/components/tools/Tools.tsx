import { Container, Paper, SimpleGrid, Text, Title } from '@mantine/core';

const FEATURES = [
  {
    title: 'Declarative graph traversal',
    text: 'Queries are specified as FHIR GraphDefinition resources that name the resource types to retrieve and the references connecting them, for example from a research study to its participants, their specimens and the associated data files. The client resolves each reference in turn and returns the complete set of connected resources, replacing a sequence of manually composed FHIR searches.',
  },
  {
    title: 'Reusable traversal library',
    text: 'GraphDefinitions for common tasks, including whole-study retrieval, survival analysis, condition-based cohorts and data-file discovery, are distributed with the client and can be adapted to new questions.',
  },
  {
    title: 'Local persistence',
    text: 'Retrieved resources are stored in a local SQLite database, so analyses can be repeated offline without querying the server again.',
  },
  {
    title: 'Tabular export',
    text: 'Stored resources can be flattened into pandas data frames with one row per patient or per specimen.',
  },
];

const Tools = () => (
  <Container size="lg" className="page page-top">
    <Title order={1}>FHIR-Aggregator client</Title>
    <Text mt="sm" maw={760}>
      The FHIR-Aggregator client is an open-source Python package and command-line interface (<code>fq</code>) for
      retrieving cohorts from the FHIR-Aggregator. It executes graph traversals defined as FHIR GraphDefinition
      resources, stores the results locally and exports them as data frames. It assumes working knowledge of Python.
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
