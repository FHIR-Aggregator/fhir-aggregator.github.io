import { Button, Container, Paper, SimpleGrid, Text, Title } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';

const notebooks = [
  {
    title: "A Researcher's Guide: Explore projects linked to specific conditions or available via dbGAP",
    url: 'https://colab.research.google.com/github/FHIR-Aggregator/fhir-aggregator-client/blob/development/notebooks/GraphDefinition.ipynb',
  },
  {
    title: 'The Vocabulary DataFrame: Comprehensive Overview of Data Elements for Query Design',
    url: 'https://colab.research.google.com/github/FHIR-Aggregator/fhir-aggregator-client/blob/development/notebooks/Vocabularies.ipynb',
  },
  {
    title: 'Survival Analysis: A Hands-On Demo with FHIR Aggregator Data',
    url: 'https://colab.research.google.com/github/FHIR-Aggregator/fhir-aggregator-client/blob/development/notebooks/SurvivalCurves.ipynb',
  },
  {
    title: 'Cholangiocarcinoma: Bridging Data and Discovery Across Studies',
    url: 'https://colab.research.google.com/github/FHIR-Aggregator/fhir-aggregator-client/blob/development/notebooks/Cholangiocarcinoma.ipynb',
  },
];

const NoteBook = () => (
  <Container size="lg" pt={40} pb={56}>
    <Title order={3}>Interactive Jupyter notebooks</Title>
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mt="md">
      {notebooks.map((nb, i) => (
        <Paper key={nb.url} withBorder radius="md" p="lg" className="nb-card">
          <Text size="xs" c="dimmed" fw={600}>NOTEBOOK {i + 1}</Text>
          <Text fw={600} mt={4}>{nb.title}</Text>
          <Button mt="md" variant="light" size="sm" rightSection={<IconExternalLink size={15} />} component="a"
                  href={nb.url} target="_blank" rel="noopener noreferrer">
            Open in Colab
          </Button>
        </Paper>
      ))}
    </SimpleGrid>
  </Container>
);

export default NoteBook;
