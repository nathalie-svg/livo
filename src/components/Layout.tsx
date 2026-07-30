import { type ReactNode, useEffect, useState } from 'react';
import {
  LayoutDashboard, Building2, Wallet, MessageSquare,
  Megaphone, Smartphone, Settings, Search, Menu, X, ChevronRight,
  Layers, Briefcase, LogOut,
} from 'lucide-react';
import { Spotlight, type SpotlightResult } from './Spotlight';
import { initials } from '@/lib/format';

export type Page =
  | 'dashboard' | 'directory' | 'finance' | 'reservations'
  | 'tickets' | 'communications' | 'whatsapp' | 'settings'
  | 'structure' | 'providers' | 'profile';

interface NavItem {
  id: Page;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Tablero', icon: LayoutDashboard },
  { id: 'directory', label: 'Directorio', icon: Building2 },
  { id: 'finance', label: 'Cartera', icon: Wallet },
  { id: 'tickets', label: 'PQRS', icon: MessageSquare },
  { id: 'communications', label: 'Comunicados', icon: Megaphone },
  { id: 'whatsapp', label: 'WhatsApp Bot', icon: Smartphone },
  { id: 'providers', label: 'Proveedores', icon: Briefcase },
  { id: 'structure', label: 'Estructura', icon: Layers },
  { id: 'settings', label: 'Configuración', icon: Settings },
];

interface LayoutProps {
  current: Page;
  displayName: string;
  onNavigate: (page: Page) => void;
  children: ReactNode;
  badgeCounts?: Partial<Record<Page, number>>;
  onSpotlightSelect: (result: SpotlightResult) => void;
  onLogout: () => void;
}

export function Layout({ current, displayName, onNavigate, children, badgeCounts, onSpotlightSelect, onLogout }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSpotlightOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="min-h-screen bg-ink-50 flex">
      {/* Sidebar */}
      <aside className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-ink-100 flex flex-col transition-transform duration-300 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`}>
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-ink-100 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-soft">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-ink-900 tracking-tight">Livo</h1>
            <p className="text-[10px] text-ink-400 font-medium -mt-0.5">Gestión inmobiliaria</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="ml-auto lg:hidden text-ink-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4 space-y-0.5">
          {navItems.map((item) => {
            const active = current === item.id;
            const badge = badgeCounts?.[item.id];
            return (
              <button
                key={item.id}
                onClick={() => { onNavigate(item.id); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group ${
                  active
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-500 hover:bg-ink-50 hover:text-ink-700'
                }`}
              >
                <item.icon className={`w-4.5 h-4.5 ${active ? 'text-brand-600' : 'text-ink-400 group-hover:text-ink-600'}`} />
                <span className="flex-1 text-left">{item.label}</span>
                {badge ? (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-brand-200 text-brand-800' : 'bg-ink-100 text-ink-500'
                  }`}>{badge}</span>
                ) : null}
                {active && <ChevronRight className="w-3.5 h-3.5 text-brand-500" />}
              </button>
            );
          })}
        </nav>

        {/* User card */}
        <div className="p-3 border-t border-ink-100 shrink-0 space-y-2">
          <button
            onClick={() => onNavigate('profile')}
            className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl transition-colors ${current === 'profile' ? 'bg-brand-50' : 'bg-ink-50 hover:bg-ink-100'}`}
          >
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {initials(displayName)}
            </div>
            <div className="min-w-0 text-left">
              <p className="text-sm font-semibold text-ink-800 truncate">{displayName}</p>
              <p className="text-xs text-ink-400 truncate">Administradora</p>
            </div>
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-ink-500 hover:bg-ink-50 hover:text-danger-600 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-ink-950/30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 bg-white/80 backdrop-blur-md border-b border-ink-100 flex items-center gap-3 px-4 lg:px-6">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-ink-500 hover:text-ink-700">
            <Menu className="w-5 h-5" />
          </button>

          <button
            onClick={() => setSpotlightOpen(true)}
            className="flex items-center gap-2.5 w-full max-w-md px-3.5 py-2 rounded-xl bg-ink-50 border border-ink-200 text-ink-400 hover:border-ink-300 hover:bg-white transition-all duration-150 group"
          >
            <Search className="w-4 h-4" />
            <span className="text-sm flex-1 text-left">Buscar apartamento, residente o cédula...</span>
            <kbd className="text-[10px] font-semibold text-ink-400 bg-white border border-ink-200 px-1.5 py-0.5 rounded">⌘K</kbd>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-success-50 border border-success-200">
              <span className="w-2 h-2 rounded-full bg-success-500 animate-pulse-soft" />
              <span className="text-xs font-semibold text-success-700">Wompi conectado</span>
            </div>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-accent-50 border border-accent-200">
              <span className="w-2 h-2 rounded-full bg-accent-500 animate-pulse-soft" />
              <span className="text-xs font-semibold text-accent-700">WhatsApp API activo</span>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 lg:p-6 animate-fade-in">{children}</main>
      </div>

      <Spotlight open={spotlightOpen} onClose={() => setSpotlightOpen(false)} onSelect={onSpotlightSelect} />
    </div>
  );
}
