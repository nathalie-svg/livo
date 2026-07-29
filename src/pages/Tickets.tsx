import { useEffect, useState, useCallback } from 'react';
import {
  MessageSquare, AlertTriangle, HelpCircle, FileText, Lightbulb,
  Search, Clock, ArrowRight, ChevronRight,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Ticket, Unit } from '@/lib/types';
import {
  ticketStatusMeta, ticketCategoryMeta, priorityMeta, timeAgo,
} from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

const categoryIcons: Record<string, typeof AlertTriangle> = {
  complaint: AlertTriangle,
  question: HelpCircle,
  request: FileText,
  suggestion: Lightbulb,
};

export function Tickets() {
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<(Ticket & { unit: Unit })[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selected, setSelected] = useState<(Ticket & { unit: Unit }) | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('tickets')
      .select('*, unit:units(*)')
      .eq('complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false });
    setTickets(data as unknown as (Ticket & { unit: Unit })[] || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function updateStatus(ticketId: string, status: string) {
    await supabase.from('tickets').update({ status }).eq('id', ticketId);
    setTickets((prev) => prev.map((t) => t.id === ticketId ? { ...t, status: status as Ticket['status'] } : t));
    setSelected((prev) => prev && prev.id === ticketId ? { ...prev, status: status as Ticket['status'] } : prev);
  }

  const filtered = tickets.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return t.subject.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q);
  });

  const counts = {
    all: tickets.length,
    new: tickets.filter((t) => t.status === 'new').length,
    in_progress: tickets.filter((t) => t.status === 'in_progress').length,
    resolved: tickets.filter((t) => t.status === 'resolved').length,
  };

  if (loading) return <LoadingState label="Cargando PQRS..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Bandeja PQRS</h1>
        <p className="text-sm text-ink-500 mt-0.5">Quejas, Preguntas, Reclamos y Sugerencias</p>
      </div>

      {/* Category cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(['complaint','question','request','suggestion'] as const).map((cat) => {
          const Icon = categoryIcons[cat];
          const meta = ticketCategoryMeta(cat);
          const count = tickets.filter((t) => t.category === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
              className={`card card-hover p-4 text-left transition-all ${categoryFilter === cat ? 'ring-2 ring-brand-500' : ''}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="w-10 h-10 rounded-xl bg-ink-50 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-ink-600" />
                </div>
                <span className="text-lg font-bold text-ink-900 tabular">{count}</span>
              </div>
              <p className="text-sm font-semibold text-ink-900">{meta.label}s</p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar PQRS..." className="input pl-10" />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'Todos', count: counts.all },
            { id: 'new', label: 'Nuevos', count: counts.new },
            { id: 'in_progress', label: 'En proceso', count: counts.in_progress },
            { id: 'resolved', label: 'Resueltos', count: counts.resolved },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${statusFilter === f.id ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
            >
              {f.label}
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${statusFilter === f.id ? 'bg-brand-700' : 'bg-ink-100'}`}>{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ticket list */}
      {filtered.length === 0 ? (
        <EmptyState icon={<MessageSquare className="w-7 h-7" />} title="Sin PQRS" description="No hay solicitudes que coincidan" />
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => {
            const sMeta = ticketStatusMeta(t.status);
            const cMeta = ticketCategoryMeta(t.category);
            const pMeta = priorityMeta(t.priority);
            const Icon = categoryIcons[t.category];
            return (
              <button
                key={t.id}
                onClick={() => setSelected(t)}
                className="card card-hover p-4 w-full text-left flex items-center gap-4"
              >
                <div className="w-11 h-11 rounded-xl bg-ink-50 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-ink-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <Badge color={pMeta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{pMeta.label}</Badge>
                    <span className="text-xs text-ink-400">{cMeta.label}</span>
                  </div>
                  <p className="text-sm font-semibold text-ink-900 truncate">{t.subject}</p>
                  <p className="text-xs text-ink-400 truncate">{t.unit ? `Apt ${t.unit.internal_id}` : 'Sin unidad'} · {timeAgo(t.created_at)} · {t.channel}</p>
                </div>
                <Badge color={sMeta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'} dot dotColor={sMeta.dot}>{sMeta.label}</Badge>
                <ChevronRight className="w-4 h-4 text-ink-300 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {/* Detail modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? selected.subject : ''}
        subtitle={selected ? `${ticketCategoryMeta(selected.category).label} · ${selected.unit ? 'Apt ' + selected.unit.internal_id : 'Sin unidad'}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge color={ticketStatusMeta(selected.status).color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'} dot dotColor={ticketStatusMeta(selected.status).dot}>{ticketStatusMeta(selected.status).label}</Badge>
              <Badge color={priorityMeta(selected.priority).color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{priorityMeta(selected.priority).label}</Badge>
              <span className="text-xs text-ink-400 flex items-center gap-1"><Clock className="w-3 h-3" /> {timeAgo(selected.created_at)}</span>
            </div>

            <div className="p-4 rounded-xl bg-ink-50">
              <p className="text-sm text-ink-700">{selected.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><span className="text-ink-400">Canal:</span> <span className="font-medium text-ink-700 capitalize">{selected.channel}</span></div>
              <div><span className="text-ink-400">Reportado por:</span> <span className="font-medium text-ink-700">{selected.submitted_by}</span></div>
            </div>

            <div className="border-t border-ink-100 pt-4">
              <p className="text-sm font-semibold text-ink-700 mb-2">Cambiar estado</p>
              <div className="flex gap-2 flex-wrap">
                {(['new','in_progress','resolved','closed'] as const).map((s) => {
                  const meta = ticketStatusMeta(s);
                  return (
                    <button
                      key={s}
                      onClick={() => updateStatus(selected.id, s)}
                      className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-all ${selected.status === s ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
