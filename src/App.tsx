import { useState, useEffect } from 'react';
import { Layout, type Page } from '@/components/Layout';
import { type SpotlightResult } from '@/components/Spotlight';
import { Login } from '@/components/Login';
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
import { Profile } from '@/pages/Profile';
import { supabase, setComplexId } from '@/lib/supabase';
import { DEMO_ACCOUNTS, type DemoAccount, getDisplayName, setDisplayName } from '@/lib/auth';

const SESSION_KEY = 'livo_session';

function restoreSession(): DemoAccount | null {
  const email = sessionStorage.getItem(SESSION_KEY);
  const account = email ? DEMO_ACCOUNTS.find((a) => a.email === email) : undefined;
  if (account) setComplexId(account.complexId);
  return account ?? null;
}

function App() {
  const [session, setSession] = useState<DemoAccount | null>(restoreSession);
  const [displayName, setDisplayNameState] = useState(() => session ? getDisplayName(session.email) : '');
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [badgeCounts, setBadgeCounts] = useState<Partial<Record<Page, number>>>({});

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { count } = await supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('complex_id', session.complexId).eq('status', 'new');
      setBadgeCounts({ tickets: count || 0 });
    })();
  }, [page, session]);

  function handleLogin(account: DemoAccount) {
    setComplexId(account.complexId);
    sessionStorage.setItem(SESSION_KEY, account.email);
    setSession(account);
    setDisplayNameState(getDisplayName(account.email));
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setDisplayNameState('');
    setPage('dashboard');
    setSelectedUnitId(null);
  }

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

  if (!session) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <Layout
      current={page}
      displayName={displayName}
      onNavigate={handleNavigate}
      badgeCounts={badgeCounts}
      onSpotlightSelect={handleSpotlightSelect}
      onLogout={handleLogout}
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
      {page === 'profile' && <Profile email={session.email} displayName={displayName} onDisplayNameChange={(name) => { setDisplayName(session.email, name); setDisplayNameState(name); }} />}
    </Layout>
  );
}

export default App;
