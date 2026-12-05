import { Tabs } from '@mantine/core';
import { FooterLanding } from '@/components/footer/FooterLanding';
import Hero from '@/components/hero/Hero';
import Tools from '@/components/tools/Tools';
import NoteBook from '@/components/notebook/NoteBook';
import Data from '@/components/data/Data';
import Schema from '@/components/schema/Schema';
import dynamic from 'next/dynamic';

const Explore = dynamic(() => import('@/components/explore/Explore'), { ssr: false });
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

export default function Home() {
  const router = useRouter();
  const initialTab = Array.isArray(router.query.tab)
    ? router.query.tab[0]
    : router.query.tab;
  const [activeTab, setActiveTab] = useState(initialTab || 'about');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleTabChange = (value: string | null) => {
    if (!value) return;
    setActiveTab(value);
    window.scrollTo({ top: 0 });
    router.replace({ query: value === 'about' ? {} : { tab: value } }, undefined, { shallow: true, scroll: false });
  };

  return (
    <Tabs value={activeTab} onChange={handleTabChange} className="site-tabs" keepMounted={false}>
      <header className="site-header">
        <div className="site-header-inner">
          <div className="site-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/logo.svg`} alt="" />
            NCPI FHIR-Aggregator
          </div>
          <Tabs.List>
            <Tabs.Tab value="about">About</Tabs.Tab>
            <Tabs.Tab value="data">Data Inventory</Tabs.Tab>
            <Tabs.Tab value="schema">Data Model</Tabs.Tab>
            <Tabs.Tab value="tools">Query Tools</Tabs.Tab>
            <Tabs.Tab value="explore">Explore</Tabs.Tab>
          </Tabs.List>
        </div>
      </header>

      <Tabs.Panel value="about">
        <Hero/>
      </Tabs.Panel>

      <Tabs.Panel value="schema">
        <Schema/>
      </Tabs.Panel>

      <Tabs.Panel value="data">
        <Data/>
      </Tabs.Panel>

      <Tabs.Panel value="tools">
        <Tools/>
        <NoteBook/>
      </Tabs.Panel>
      <Tabs.Panel value="explore">
        <Explore />
      </Tabs.Panel>
      <FooterLanding/>
    </Tabs>
  );
}
