import { Container, Group, Text } from '@mantine/core';

const data = [
  {
    title: 'Project',
    links: [
      { label: 'GitHub Repository', link: 'https://github.com/FHIR-Aggregator' },
      { label: 'FHIR Query', link: 'https://github.com/FHIR-Aggregator/fhir-aggregator-client' },
      { label: 'Releases', link: 'https://github.com/FHIR-Aggregator/fhir-aggregator-client/releases' },
      { label: 'Report an issue', link: 'https://github.com/FHIR-Aggregator/fhir-aggregator-client/issues' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'HL7 FHIR', link: 'https://hl7.org/fhir/R4/' },
      { label: 'Google Cloud Healthcare API', link: 'https://cloud.google.com/healthcare-api' },
      { label: 'NIH-NCPI', link: 'https://github.com/NIH-NCPI/ncpi-fhir-ig-2' },
    ],
  },
];

export function FooterLanding() {
  return (
    <footer className="site-footer">
      <Container size="lg" className="site-footer-inner">
        <div>
          <Text className="site-footer-name">NCPI FHIR-Aggregator</Text>
          <Text className="site-footer-sub">NIH Cloud Platform Interoperability</Text>
        </div>
        <div className="site-footer-groups">
          {data.map((group) => (
            <Group key={group.title} gap={18} wrap="wrap" className="site-footer-row">
              <Text className="site-footer-title">{group.title}</Text>
              {group.links.map((link) => (
                <Text<'a'> key={link.label} className="site-footer-link" component="a" href={link.link} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </Text>
              ))}
            </Group>
          ))}
        </div>
      </Container>
    </footer>
  );
}
