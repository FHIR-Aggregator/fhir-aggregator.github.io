import { Container, Group, Text } from '@mantine/core';
import { PiGraphDuotone } from "react-icons/pi";

const data = [
  {
    title: 'Project',
    links: [
      { label: 'Google Healthcare API', link: 'https://github.com/FHIR-Aggregator/healthcare-api?tab=readme-ov-file' },
      { label: 'FHIR Query', link: 'https://github.com/FHIR-Aggregator/fhir-query' },
      { label: 'Releases', link: 'https://github.com/orgs/FHIR-Aggregator/projects' },
    ],
  },
  {
    title: 'Community',
    links: [
      { label: 'NIH-NCPI', link: 'https://github.com/NIH-NCPI/ncpi-fhir-ig-2' },
      { label: 'dbGap', link: 'https://github.com/ncbi/DbGaP-FHIR-API-Docs/blob/production/quickstart.md' },
      { label: 'GitHub discussions', link: 'https://github.com/NIH-NCPI/ncpi-fhir-ig-2/issues' },
    ],
  },
];

export function FooterLanding() {
  const groups = data.map((group) => {
    const links = group.links.map((link, index) => (
      <Text<'a'>
        key={index}
        className="site-footer-link"
        component="a"
        href={link.link}
        target="_blank"
        rel="noopener noreferrer"
      >
        {link.label}
      </Text>
    ));

    return (
      <div className="site-footer-col" key={group.title}>
        <Text className="site-footer-title">{group.title}</Text>
        {links}
      </div>
    );
  });

  return (
    <footer className="site-footer">
      <Container size="lg" className="site-footer-inner">
        <Group gap="sm" wrap="nowrap">
          <PiGraphDuotone size={32} />
          <Text fw={700} size="lg">NCPI FHIR-Aggregator</Text>
        </Group>
        <div className="site-footer-groups">{groups}</div>
      </Container>
      <Container size="lg">
        <Text c="dimmed" size="sm" className="site-footer-copy">© 2025 NCPI FHIR-Aggregator.</Text>
      </Container>
    </footer>
  );
}
