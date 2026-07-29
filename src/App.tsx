import { useState, useEffect } from 'react';
import { Layout, type Page } from '@/components/Layout';
import { type SpotlightResult } from '@/components/Spotlight';
import { Dashboard } from '@/pages/Dashboard';
import { Directory } from '@/pages/Directory';
import { Finance } from '@/pages/Finance';
import { Reservations } from '@/pages/Reservations';
import { Tickets } from '@/pages/Tickets';
import { Communications } from '@/pages/Communications';
import { WhatsAppBot } from '@/pages/WhatsAppBot';
import { Settings } from '@/pages/Settings';
import { Structure } from '@/pages/Structure';
import { Providers } from '@/pages/Providers';
import { supabase, COMPLEX_ID } from '@/lib/supabase';

function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [badgeCounts, setBadgeCounts] = useState<Partial<Record<Page, number>>>({});

  useEffect(() => {
    (async () => {
      const [newTickets, pendingRes] = await Promise.all([
        supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('complex_id', COMPLEX_ID).eq('status', 'new'),
        supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      setBadgeCounts({
        tickets: newTickets.count || 0,
        reservations: pendingRes.count || 0,
      });
    })();
  }, [page]);

  function handleSpotlightSelect(result: SpotlightResult) {
    if (result.type === 'unit' || result.type === 'resident') {
      setSelectedUnitId(result.id);
      setPage('directory');
    }
  }

  function handleNavigate(p: string) {
    setPage(p as Page);
    if (p !== 'directory') setSelectedUnitId(null);
  }

  return (
    <Layout
      current={page}
      onNavigate={handleNavigate}
      badgeCounts={badgeCounts}
      onSpotlightSelect={handleSpotlightSelect}
    >
      {page === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
      {page === 'directory' && <Directory selectedUnitId={selectedUnitId} onClearSelection={() => setSelectedUnitId(null)} />}
      {page === 'finance' && <Finance />}
      {page === 'reservations' && <Reservations />}
      {page === 'tickets' && <Tickets />}
      {page === 'communications' && <Communications />}
      {page === 'whatsapp' && <WhatsAppBot />}
      {page === 'providers' && <Providers />}
      {page === 'structure' && <Structure />}
      {page === 'settings' && <Settings />}
    </Layout>
  );
}

export default App;
