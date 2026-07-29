import { useEffect, useState, useCallback } from 'react';
import { Megaphone, Plus, Send, Users, Building2, Clock, CheckCircle2 } from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Communication } from '@/lib/types';
import { formatDateTime, timeAgo } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

export function Communications() {
  const [loading, setLoading] = useState(true);
  const [comms, setComms] = useState<Communication[]>([]);
  const [newModal, setNewModal] = useState(false);
  const [preview, setPreview] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', audience: 'all' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('communications')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false });
    setComms(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function sendCommunication() {
    setSending(true);
    await supabase.from('communications').insert({
      complex_id: COMPLEX_ID,
      title: form.title,
      body: form.body,
      audience: form.audience,
      channel: 'whatsapp',
      status: 'sent',
      sent_at: new Date().toISOString(),
    });
    setSending(false);
    setSent(true);
    setTimeout(() => {
      setNewModal(false);
      setSent(false);
      setForm({ title: '', body: '', audience: 'all' });
      load();
    }, 1500);
  }

  const audienceMeta: Record<string, { label: string; icon: typeof Users; color: 'brand' | 'accent' | 'ink' }> = {
    all: { label: 'Todos', icon: Building2, color: 'brand' },
    owners: { label: 'Propietarios', icon: Users, color: 'accent' },
    tenants: { label: 'Arrendatarios', icon: Users, color: 'ink' },
  };

  if (loading) return <LoadingState label="Cargando comunicados..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Centro de comunicaciones</h1>
          <p className="text-sm text-ink-500 mt-0.5">Comunicados institucionales y de mantenimiento</p>
        </div>
        <Button onClick={() => setNewModal(true)}><Plus className="w-4 h-4" /> Nuevo comunicado</Button>
      </div>

      {/* Templates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { title: 'Corte de servicios', icon: '⚠️', desc: 'Aviso de corte de agua, energía o gas' },
          { title: 'Asamblea', icon: '📋', desc: 'Convocatoria a asamblea de propietarios' },
          { title: 'Mantenimiento', icon: '🔧', desc: 'Trabajos de mantenimiento programados' },
        ].map((t) => (
          <button
            key={t.title}
            onClick={() => { setForm({ ...form, title: t.title }); setNewModal(true); }}
            className="card card-hover p-4 text-left"
          >
            <div className="text-2xl mb-2">{t.icon}</div>
            <p className="text-sm font-semibold text-ink-900">{t.title}</p>
            <p className="text-xs text-ink-400">{t.desc}</p>
          </button>
        ))}
      </div>

      {/* History */}
      <div>
        <h3 className="text-sm font-semibold text-ink-700 mb-3">Historial ({comms.length})</h3>
        {comms.length === 0 ? (
          <EmptyState icon={<Megaphone className="w-7 h-7" />} title="Sin comunicados" />
        ) : (
          <div className="space-y-2">
            {comms.map((c) => {
              const aMeta = audienceMeta[c.audience] || audienceMeta.all;
              return (
                <div key={c.id} className="card p-4 flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5 text-brand-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-semibold text-ink-900">{c.title}</p>
                      <Badge color={aMeta.color}>{aMeta.label}</Badge>
                    </div>
                    <p className="text-sm text-ink-500 line-clamp-2">{c.body}</p>
                    <p className="text-xs text-ink-400 mt-1 flex items-center gap-1.5"><Clock className="w-3 h-3" /> {c.sent_at ? timeAgo(c.sent_at) : timeAgo(c.created_at)}</p>
                  </div>
                  <Badge color="success" dot dotColor="bg-success-500">Enviado</Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* New communication modal */}
      <Modal
        open={newModal}
        onClose={() => { setNewModal(false); setPreview(false); setSent(false); }}
        title="Nuevo comunicado"
        subtitle="Plantilla con variables dinámicas para WhatsApp"
        size="lg"
        footer={
          sent ? (
            <Button onClick={() => { setNewModal(false); setSent(false); }}><CheckCircle2 className="w-4 h-4" /> Listo</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setPreview(!preview)}>{preview ? 'Editar' : 'Vista previa'}</Button>
              <Button onClick={sendCommunication} disabled={sending || !form.title || !form.body}>
                {sending ? 'Enviando...' : <><Send className="w-4 h-4" /> Difundir masivamente</>}
              </Button>
            </>
          )
        }
      >
        {sent ? (
          <div className="text-center py-6">
            <div className="w-16 h-16 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-success-600" />
            </div>
            <h3 className="text-lg font-bold text-ink-900">¡Comunicado enviado!</h3>
            <p className="text-sm text-ink-500 mt-1">Se difundió a los residentes por WhatsApp.</p>
          </div>
        ) : preview ? (
          <div className="p-4 rounded-xl bg-[#e5ddd5]">
            <div className="bg-white rounded-lg p-4 max-w-sm shadow-sm">
              <p className="text-sm text-ink-800 whitespace-pre-wrap">
                <strong>Conjunto Los Altos del Bosque</strong>
                <br /><br />
                <strong>{form.title || '[Título]'}</strong>
                <br /><br />
                {form.body || '[Contenido del comunicado]'}
              </p>
              <p className="text-[10px] text-ink-400 text-right mt-2">{new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })} ✓✓</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">Título</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ej: Corte de agua programado" className="input" />
            </div>
            <div>
              <label className="label">Audiencia</label>
              <div className="flex gap-2">
                {Object.entries(audienceMeta).map(([key, meta]) => (
                  <button
                    key={key}
                    onClick={() => setForm({ ...form, audience: key })}
                    className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${form.audience === key ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600'}`}
                  >
                    <meta.icon className="w-4 h-4" /> {meta.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Mensaje</label>
              <textarea
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                rows={6}
                placeholder="Estimados residentes, informamos que..."
                className="input resize-none"
              />
              <p className="text-xs text-ink-400 mt-1">Variables disponibles: {'{fecha}'}, {'{hora}'}, {'{lugar}'}, {'{torre}'}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
