import { useEffect, useState, useCallback } from 'react';
import {
  Smartphone, MessageCircle, Send, CheckCheck, Check, AlertCircle,
  Bot, User, Wallet, HelpCircle, FileText, Phone, ArrowRight,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { WhatsAppLog } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

const templateMeta: Record<string, { label: string; color: 'brand' | 'accent' | 'warning' | 'danger' | 'ink' }> = {
  cuenta_cobro: { label: 'Cuenta de cobro', color: 'brand' },
  confirmacion_pago: { label: 'Confirmación pago', color: 'success' as 'brand' },
  recordatorio_mora: { label: 'Recordatorio mora', color: 'warning' },
  aviso_mantenimiento: { label: 'Aviso mantenimiento', color: 'accent' },
  bot_consulta: { label: 'Bot consulta', color: 'ink' },
};

const statusIcons: Record<string, typeof Check> = {
  sent: Check,
  delivered: CheckCheck,
  read: CheckCheck,
  failed: AlertCircle,
};

export function WhatsAppBot() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<WhatsAppLog[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ from: 'bot' | 'user'; text: string; time: string }[]>([
    { from: 'bot', text: 'Hola! Soy LivoBot, tu asistente del Conjunto Los Altos del Bosque. ¿En qué te puedo ayudar?', time: '10:30 AM' },
  ]);
  const [input, setInput] = useState('');
  const [botMenu, setBotMenu] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('whatsapp_logs')
      .select('*, unit:units!inner(complex_id)')
      .eq('unit.complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false })
      .limit(50);
    setLogs(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function sendMessage(text: string) {
    if (!text.trim()) return;
    const now = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [...prev, { from: 'user', text, time: now }]);
    setInput('');
    setBotMenu(false);

    // Simulate bot response
    setTimeout(() => {
      const responses: Record<string, string> = {
        '1': 'Tu estado de cuenta: Cuota de administración Julio 2026 - $285.000. Estado: Pendiente. Paga aquí: https://livo.co/p/abc123',
        '2': 'Para reportar una incidencia, por favor describe el problema con tu número de apartamento. Ej: "Ruido en Apt 402"',
        '3': 'Tu mensaje ha sido enviado a administración. Te contactarán en horario de oficina (8am-5pm). ¡Gracias!',
        'estado': 'Tu estado de cuenta: Cuota Julio 2026 - $285.000. Pendiente. Vence: 10 de Julio. Link de pago: https://livo.co/p/abc123',
      };
      const reply = responses[text] || 'He registrado tu mensaje. Un asesor de administración te contactará pronto. ¿Necesitas algo más? Escribe "menú" para ver opciones.';
      setMessages((prev) => [...prev, { from: 'bot', text: reply, time: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) }]);
      if (text.toLowerCase().includes('menú') || text.toLowerCase().includes('menu')) setBotMenu(true);
    }, 800);
  }

  if (loading) return <LoadingState label="Cargando WhatsApp..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Motor de WhatsApp</h1>
        <p className="text-sm text-ink-500 mt-0.5">Bot conversacional y notificaciones automatizadas</p>
      </div>

      {/* Status cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={<MessageCircle className="w-5 h-5" />} label="Enviados hoy" value={logs.filter((l) => l.direction === 'outbound').length} color="brand" />
        <StatCard icon={<CheckCheck className="w-5 h-5" />} label="Entregados" value={logs.filter((l) => l.status === 'delivered' || l.status === 'read').length} color="accent" />
        <StatCard icon={<AlertCircle className="w-5 h-5" />} label="Fallidos" value={logs.filter((l) => l.status === 'failed').length} color="danger" />
        <StatCard icon={<Bot className="w-5 h-5" />} label="Interacciones bot" value={logs.filter((l) => l.template === 'bot_consulta').length} color="ink" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bot simulator */}
        <div className="card overflow-hidden flex flex-col" style={{ height: '600px' }}>
          <div className="px-4 py-3 bg-brand-600 text-white flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold">LivoBot</p>
              <p className="text-xs text-white/80 flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-success-300 animate-pulse-soft" /> En línea</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3 bg-[#e5ddd5]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'40\' height=\'40\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M0 0h40v40H0z\' fill=\'none\'/%3E%3Cpath d=\'M20 20h1v1h-1z\' fill=\'%23d4cabf\' fill-opacity=\'0.1\'/%3E%3C/svg%3E")' }}>
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 shadow-sm ${m.from === 'user' ? 'bg-brand-500 text-white rounded-br-md' : 'bg-white text-ink-800 rounded-bl-md'}`}>
                  <p className="text-sm whitespace-pre-wrap">{m.text}</p>
                  <p className={`text-[10px] text-right mt-1 ${m.from === 'user' ? 'text-white/70' : 'text-ink-400'}`}>{m.time} {m.from === 'user' && <CheckCheck className="w-3 h-3 inline ml-0.5" />}</p>
                </div>
              </div>
            ))}

            {botMenu && (
              <div className="flex justify-start">
                <div className="bg-white rounded-2xl rounded-bl-md p-3 shadow-sm max-w-[85%]">
                  <p className="text-xs text-ink-500 mb-2 font-medium">Selecciona una opción:</p>
                  <div className="space-y-1.5">
                    {[
                      { num: '1', icon: Wallet, text: 'Consultar estado de cuenta y link de pago' },
                      { num: '2', icon: AlertCircle, text: 'Reportar incidencia o ruido' },
                      { num: '3', icon: Phone, text: 'Hablar con administración' },
                    ].map((opt) => (
                      <button
                        key={opt.num}
                        onClick={() => sendMessage(opt.num)}
                        className="w-full flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-brand-50 transition-colors text-left border border-ink-100"
                      >
                        <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center shrink-0">
                          <opt.icon className="w-4 h-4 text-brand-600" />
                        </div>
                        <span className="text-sm text-ink-700">{opt.text}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-ink-300 ml-auto" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-3 bg-white border-t border-ink-100 flex items-center gap-2 shrink-0">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
              placeholder="Escribe un mensaje..."
              className="flex-1 px-3.5 py-2.5 rounded-full bg-ink-50 border border-ink-200 text-sm outline-none focus:border-brand-500"
            />
            <button onClick={() => sendMessage(input)} className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 transition-colors shrink-0">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message logs */}
        <div className="card p-5 flex flex-col" style={{ height: '600px' }}>
          <div className="flex items-center justify-between mb-3 shrink-0">
            <h3 className="font-semibold text-ink-900">Registro de mensajes</h3>
            <Badge color="brand" dot dotColor="bg-brand-500">Meta Cloud API</Badge>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin space-y-2">
            {logs.length === 0 ? (
              <EmptyState icon={<Smartphone className="w-7 h-7" />} title="Sin mensajes" />
            ) : (
              logs.map((log) => {
                const tMeta = templateMeta[log.template] || { label: log.template, color: 'ink' as const };
                const StatusIcon = statusIcons[log.status] || Check;
                return (
                  <div key={log.id} className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-ink-50 transition-colors">
                    <div className="w-9 h-9 rounded-lg bg-ink-50 flex items-center justify-center shrink-0">
                      {log.direction === 'outbound' ? <Send className="w-4 h-4 text-ink-500" /> : <MessageCircle className="w-4 h-4 text-ink-500" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Badge color={tMeta.color}>{tMeta.label}</Badge>
                        <span className="text-[10px] text-ink-400">{timeAgo(log.created_at)}</span>
                      </div>
                      <p className="text-xs text-ink-600 truncate">{log.body}</p>
                      <p className="text-[10px] text-ink-400">{log.phone}</p>
                    </div>
                    <StatusIcon className={`w-4 h-4 shrink-0 ${log.status === 'read' ? 'text-accent-500' : log.status === 'failed' ? 'text-danger-500' : 'text-ink-300'}`} />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Automation flows */}
      <div className="card p-5">
        <h3 className="font-semibold text-ink-900 mb-4">Flujos automatizados activos</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { icon: Wallet, title: 'Cuenta de cobro', desc: 'Se envía automáticamente al generar la factura del mes', active: true },
            { icon: CheckCheck, title: 'Confirmación de pago', desc: 'Recibo digital al recibir webhook de Wompi', active: true },
            { icon: AlertCircle, title: 'Recordatorio de mora', desc: 'Alerta a los 3 y 7 días de vencido', active: true },
            { icon: Bot, title: 'Bot de autoconsulta', desc: 'Menú interactivo 24/7 para residentes', active: true },
            { icon: Smartphone, title: 'Aviso de mantenimiento', desc: 'Notificación programada de cortes de servicio', active: true },
            { icon: FileText, title: 'Circulares masivas', desc: 'Difusión a propietarios o arrendatarios', active: false },
          ].map((flow) => (
            <div key={flow.title} className={`p-4 rounded-xl border ${flow.active ? 'border-brand-200 bg-brand-50/50' : 'border-ink-200 bg-ink-50'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${flow.active ? 'bg-brand-100 text-brand-600' : 'bg-ink-100 text-ink-400'}`}>
                  <flow.icon className="w-4.5 h-4.5" />
                </div>
                <span className={`w-2 h-2 rounded-full ${flow.active ? 'bg-success-500 animate-pulse-soft' : 'bg-ink-300'}`} />
              </div>
              <p className="text-sm font-semibold text-ink-900">{flow.title}</p>
              <p className="text-xs text-ink-400 mt-0.5">{flow.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: 'brand' | 'accent' | 'danger' | 'ink' }) {
  const colors = {
    brand: 'bg-brand-50 text-brand-600',
    accent: 'bg-accent-50 text-accent-600',
    danger: 'bg-danger-50 text-danger-600',
    ink: 'bg-ink-100 text-ink-600',
  };
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colors[color]}`}>{icon}</div>
      <div>
        <p className="text-xl font-bold text-ink-900 tabular">{value}</p>
        <p className="text-xs text-ink-400">{label}</p>
      </div>
    </div>
  );
}
