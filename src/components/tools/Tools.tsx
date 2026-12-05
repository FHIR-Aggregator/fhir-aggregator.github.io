import { Container, Paper, SimpleGrid, Text, Title } from '@mantine/core';

const FEATURES = [
  {
    title: 'Describe the data you need once',
    text: 'A GraphDefinition is a short YAML file that lays out a path, such as study → subjects → patients → specimens → files. fq follows it and collects every linked resource, so you don\u2019t chain dozens of FHIR searches by hand.',
  },
  {
    title: 'Ready-made graphs',
    text: 'Graphs for a whole study, survival analysis, conditions and data files ship with fq. Use them as they are or copy and edit one.',
  },
  {
    title: 'Results stay on your machine',
    text: 'Everything retrieved is saved in a local SQLite database, so you can query it again offline without hitting the server.',
  },
  {
    title: 'Straight into pandas',
    text: 'Flatten the stored resources into dataframes, one row per patient or per specimen, ready for analysis.',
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
