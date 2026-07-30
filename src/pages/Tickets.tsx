import { useEffect, useState, useCallback } from 'react';
import { MessageSquare, Search, ChevronLeft, Send } from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Ticket, Unit } from '@/lib/types';
import { ticketStatusMeta, ticketCategoryMeta, priorityMeta, timeAgo, initials } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

type TicketWithUnit = Ticket & { unit: Unit };

interface Reply {
  text: string;
  time: string;
}

const STATUS_OPTIONS = ['new', 'in_progress', 'resolved', 'closed'] as const;

export function Tickets() {
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<TicketWithUnit[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replies, setReplies] = useState<Record<string, Reply[]>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('tickets')
      .select('*, unit:units(*)')
      .eq('complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false });
    setTickets(data as unknown as TicketWithUnit[] || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function updateStatus(ticketId: string, status: string) {
    await supabase.from('tickets').update({ status }).eq('id', ticketId);
    setTickets((prev) => prev.map((t) => t.id === ticketId ? { ...t, status: status as Ticket['status'] } : t));
  }

  function sendReply(ticketId: string) {
    const draft = replyDrafts[ticketId] || '';
    if (!draft.trim()) return;
    const now = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    setReplies((prev) => ({
      ...prev,
      [ticketId]: [...(prev[ticketId] || []), { text: draft, time: now }],
    }));
    setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
  }

  const filtered = tickets.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return t.subject.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q);
  });

  const selected = tickets.find((t) => t.id === selectedId) || null;
  const replyDraft = selected ? (replyDrafts[selected.id] || '') : '';

  if (loading) return <LoadingState label="Cargando PQRS..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Bandeja PQRS</h1>
        <p className="text-sm text-ink-500 mt-0.5">Quejas, Preguntas, Reclamos y Sugerencias</p>
      </div>

      <div className="card overflow-hidden flex" style={{ height: '640px' }}>
        {/* List panel */}
        <div className={`w-full lg:w-96 shrink-0 border-r border-ink-100 flex-col ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <div className="p-4 border-b border-ink-100 shrink-0">
            <h2 className="text-sm font-bold text-ink-900 mb-3">Solicitudes {filtered.length}</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar solicitudes..." className="input pl-9 text-sm" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {filtered.length === 0 ? (
              <EmptyState icon={<MessageSquare className="w-7 h-7" />} title="Sin PQRS" description="No hay solicitudes que coincidan" />
            ) : (
              filtered.map((t) => {
                const sMeta = ticketStatusMeta(t.status);
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full flex items-start gap-3 p-4 text-left border-b border-ink-50 transition-colors ${active ? 'bg-brand-50' : 'hover:bg-ink-50'}`}
                  >
                    <div className="w-10 h-10 rounded-full bg-ink-100 flex items-center justify-center text-xs font-bold text-ink-600 shrink-0">
                      {initials(t.submitted_by) || '??'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink-900 truncate">{t.submitted_by}</p>
                        <span className="text-[10px] text-ink-400 shrink-0">{timeAgo(t.created_at)}</span>
                      </div>
                      <p className="text-xs text-ink-500 truncate">{t.unit ? `Apt ${t.unit.internal_id}` : 'Sin unidad'} · {t.subject}</p>
                    </div>
                    <Badge color={sMeta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'} dot dotColor={sMeta.dot} className="shrink-0">{sMeta.label}</Badge>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail panel */}
        <div className={`flex-1 min-w-0 flex-col ${selected ? 'flex' : 'hidden lg:flex'}`}>
          {!selected ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState icon={<MessageSquare className="w-7 h-7" />} title="Selecciona una solicitud" description="Elige una conversación de la lista para ver los detalles" />
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-ink-100 shrink-0 flex items-start gap-3">
                <button onClick={() => setSelectedId(null)} className="lg:hidden text-ink-400 hover:text-ink-700 mt-0.5">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ink-900">{selected.subject}</p>
                  <p className="text-xs text-ink-400 mt-0.5">{selected.submitted_by} · {selected.unit ? `Apt ${selected.unit.internal_id}` : 'Sin unidad'} · {timeAgo(selected.created_at)}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge color="ink">{ticketCategoryMeta(selected.category).label}</Badge>
                    <Badge color={priorityMeta(selected.priority).color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{priorityMeta(selected.priority).label}</Badge>
                  </div>
                </div>
                <select
                  value={selected.status}
                  onChange={(e) => updateStatus(selected.id, e.target.value)}
                  className="input py-1.5 text-xs w-auto shrink-0"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{ticketStatusMeta(s).label}</option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3 bg-ink-50/50">
                <div className="flex justify-start">
                  <div className="max-w-[80%] rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-white shadow-sm">
                    <p className="text-sm text-ink-800 whitespace-pre-wrap">{selected.description}</p>
                    <p className="text-[10px] text-ink-400 text-right mt-1">{timeAgo(selected.created_at)}</p>
                  </div>
                </div>
                {(replies[selected.id] || []).map((r, i) => (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-md px-3.5 py-2.5 bg-brand-600 text-white shadow-sm">
                      <p className="text-sm whitespace-pre-wrap">{r.text}</p>
                      <p className="text-[10px] text-white/70 text-right mt-1">{r.time}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 border-t border-ink-100 shrink-0 flex items-center gap-2">
                <input
                  value={replyDraft}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [selected.id]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && sendReply(selected.id)}
                  placeholder="Escribe tu respuesta..."
                  className="flex-1 px-3.5 py-2.5 rounded-full bg-ink-50 border border-ink-200 text-sm outline-none focus:border-brand-500"
                />
                <button
                  onClick={() => sendReply(selected.id)}
                  disabled={!replyDraft.trim()}
                  className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
