import { useEffect, useRef, useState } from 'react';
import { Search, Building2, User, X, ArrowRight } from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Unit } from '@/lib/types';

export interface SpotlightResult {
  type: 'unit' | 'resident';
  id: string;
  label: string;
  sublabel: string;
  meta: string;
}

interface SpotlightProps {
  open: boolean;
  onClose: () => void;
  onSelect: (result: SpotlightResult) => void;
}

export function Spotlight({ open, onClose, onSelect }: SpotlightProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SpotlightResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      const q = query.trim().toLowerCase();
      const [units, residents] = await Promise.all([
        supabase
          .from('units')
          .select('id, internal_id, floor, tower:towers(name)')
          .eq('complex_id', COMPLEX_ID)
          .ilike('internal_id', `%${q}%`)
          .limit(10),
        supabase
          .from('residents')
          .select('id, full_name, document_id, phone, role, unit:units!inner(id, internal_id, tower:towers(name), complex_id)')
          .eq('unit.complex_id', COMPLEX_ID)
          .or(`full_name.ilike.%${q}%,document_id.ilike.%${q}%`)
          .limit(10),
      ]);

      const unitResults: SpotlightResult[] = (units.data as unknown as Unit[] || []).map((u) => ({
        type: 'unit',
        id: u.id,
        label: `Apt ${u.internal_id}`,
        sublabel: (u.tower as unknown as { name: string })?.name || '',
        meta: `Piso ${u.floor}`,
      }));

      const residentResults: SpotlightResult[] = (residents.data as unknown as { full_name: string; document_id: string; role: string; unit: Unit | null }[] || []).map((r) => ({
        type: 'resident',
        id: r.unit?.id || '',
        label: r.full_name,
        sublabel: r.role === 'owner' ? 'Propietario' : 'Arrendatario',
        meta: `Apt ${r.unit?.internal_id} · CC ${r.document_id}`,
      }));

      setResults([...unitResults, ...residentResults]);
      setActiveIndex(0);
      setLoading(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, results.length - 1));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      }
      if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        onSelect(results[activeIndex]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, results, activeIndex, onClose, onSelect]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 animate-fade-in">
      <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-pop animate-scale-in overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-ink-100">
          <Search className="w-5 h-5 text-ink-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por torre, apartamento, nombre o cédula..."
            className="flex-1 text-sm bg-transparent outline-none placeholder-ink-400"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-ink-400 hover:text-ink-600">
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="text-[10px] font-semibold text-ink-400 bg-ink-100 px-1.5 py-0.5 rounded">ESC</kbd>
        </div>

        <div className="max-h-[50vh] overflow-y-auto scrollbar-thin">
          {loading && <div className="px-4 py-8 text-center text-sm text-ink-400">Buscando...</div>}
          {!loading && query.length >= 2 && results.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-ink-400">Sin resultados para "{query}"</div>
          )}
          {!loading && query.length < 2 && (
            <div className="px-4 py-8 text-center text-sm text-ink-400">Escribe al menos 2 caracteres para buscar</div>
          )}
          {results.map((r, i) => (
            <button
              key={`${r.type}-${r.id}-${i}`}
              onClick={() => onSelect(r)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                i === activeIndex ? 'bg-brand-50' : 'hover:bg-ink-50'
              }`}
              onMouseEnter={() => setActiveIndex(i)}
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                r.type === 'unit' ? 'bg-accent-50 text-accent-600' : 'bg-brand-50 text-brand-600'
              }`}>
                {r.type === 'unit' ? <Building2 className="w-4.5 h-4.5" /> : <User className="w-4.5 h-4.5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-ink-900 truncate">{r.label}</p>
                <p className="text-xs text-ink-500 truncate">{r.sublabel} · {r.meta}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-ink-300 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
