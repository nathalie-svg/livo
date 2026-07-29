import { useEffect, useState, useCallback } from 'react';
import {
  Wallet, Search, Send, Link2, CheckCircle2, Clock, AlertTriangle,
  TrendingUp, Filter, ArrowUpRight, Receipt, Calculator, Percent,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Invoice, InvoiceItem, Unit, Tower, Settings as SettingsType, Payment } from '@/lib/types';
import {
  formatCOP, formatCOPShort, formatDate, monthName, invoiceStatusMeta,
  calculateMoraInterest, calculateProntoPagoDiscount, paymentMethodLabel,
} from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';
import { BarChart } from '@/components/ui/Charts';

export function Finance() {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<(Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] })[]>([]);
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<(Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] }) | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [sendModal, setSendModal] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [invRes, setRes] = await Promise.all([
      supabase
        .from('invoices')
        .select('*, unit:units(*, tower:towers(*)), items:invoice_items(*)')
        .eq('complex_id', COMPLEX_ID)
        .order('created_at', { ascending: false }),
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
    ]);
    setInvoices(invRes.data as unknown as (Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] })[] || []);
    setSettings(setRes.data as unknown as SettingsType | null);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function openInvoice(invoice: (Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] })) {
    setSelectedInvoice(invoice);
    const { data } = await supabase
      .from('payments')
      .select('*')
      .eq('invoice_id', invoice.id)
      .order('paid_at', { ascending: false });
    setPayments(data || []);
  }

  const filtered = invoices.filter((inv) => {
    if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      inv.unit?.internal_id?.toLowerCase().includes(q) ||
      inv.unit?.tower?.name?.toLowerCase().includes(q)
    );
  });

  const totalCollected = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + Number(i.amount_paid), 0);
  const totalPending = invoices.filter((i) => i.status === 'pending').reduce((s, i) => s + Number(i.balance), 0);
  const totalOverdue = invoices.filter((i) => i.status === 'overdue').reduce((s, i) => s + Number(i.balance), 0);

  // Calculate mora interest for overdue invoices
  const overdueWithInterest = invoices.filter((i) => i.status === 'overdue').map((i) => ({
    ...i,
    interest: settings ? calculateMoraInterest(Number(i.balance), i.due_date, settings.mora_rate_annual) : 0,
  }));
  const totalInterest = overdueWithInterest.reduce((s, i) => s + i.interest, 0);

  const statusCounts = {
    all: invoices.length,
    paid: invoices.filter((i) => i.status === 'paid').length,
    pending: invoices.filter((i) => i.status === 'pending').length,
    overdue: invoices.filter((i) => i.status === 'overdue').length,
  };

  // Monthly chart data
  const now = new Date();
  const monthlyData = Array.from({ length: 6 }, (_, idx) => {
    const m = ((now.getMonth() - idx) % 12 + 12) % 12 + 1;
    const monthInvoices = invoices.filter((i) => i.period_month === m);
    return {
      label: monthName(m),
      value: monthInvoices.reduce((s, i) => s + Number(i.amount_paid), 0) / 1_000_000,
    };
  }).reverse();

  if (loading) return <LoadingState label="Cargando cartera..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Gestión de cartera</h1>
        <p className="text-sm text-ink-500 mt-0.5">Facturación, cobros, intereses y conciliación de pagos</p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <FinanceKpi label="Recaudado" value={formatCOP(totalCollected)} icon={<CheckCircle2 className="w-5 h-5" />} color="success" />
        <FinanceKpi label="Pendiente" value={formatCOP(totalPending)} icon={<Clock className="w-5 h-5" />} color="warning" sublabel={`${statusCounts.pending} facturas`} />
        <FinanceKpi label="En mora" value={formatCOP(totalOverdue)} icon={<AlertTriangle className="w-5 h-5" />} color="danger" sublabel={`${statusCounts.overdue} facturas`} />
        <FinanceKpi label="Intereses de mora" value={formatCOP(totalInterest)} icon={<Calculator className="w-5 h-5" />} color="accent" sublabel={`Tasa ${settings?.mora_rate_annual}% anual`} />
      </div>

      {/* Chart */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-semibold text-ink-900">Tendencia de recaudo</h3>
            <p className="text-xs text-ink-400">Millones COP por mes</p>
          </div>
          <TrendingUp className="w-5 h-5 text-brand-500" />
        </div>
        <BarChart data={monthlyData} height={200} formatValue={(v) => `$${v.toFixed(1)}M`} />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por torre o apartamento..." className="input pl-10" />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'Todas', count: statusCounts.all },
            { id: 'paid', label: 'Paz y salvo', count: statusCounts.paid },
            { id: 'pending', label: 'Pendientes', count: statusCounts.pending },
            { id: 'overdue', label: 'En mora', count: statusCounts.overdue },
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

      {/* Invoice table */}
      {filtered.length === 0 ? (
        <EmptyState icon={<Wallet className="w-7 h-7" />} title="Sin facturas" description="No hay facturas que coincidan con el filtro" />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-100 bg-ink-50/50">
                  <th className="text-left font-semibold text-ink-500 px-4 py-3">Unidad</th>
                  <th className="text-left font-semibold text-ink-500 px-4 py-3">Periodo</th>
                  <th className="text-left font-semibold text-ink-500 px-4 py-3">Vence</th>
                  <th className="text-right font-semibold text-ink-500 px-4 py-3">Total</th>
                  <th className="text-right font-semibold text-ink-500 px-4 py-3">Saldo</th>
                  <th className="text-center font-semibold text-ink-500 px-4 py-3">Estado</th>
                  <th className="text-right font-semibold text-ink-500 px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 50).map((inv) => {
                  const meta = invoiceStatusMeta(inv.status);
                  const interest = inv.status === 'overdue' && settings ? calculateMoraInterest(Number(inv.balance), inv.due_date, settings.mora_rate_annual) : 0;
                  return (
                    <tr key={inv.id} className="border-b border-ink-50 hover:bg-ink-50/50 transition-colors cursor-pointer" onClick={() => openInvoice(inv)}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-accent-50 flex items-center justify-center text-xs font-bold text-accent-700">{inv.unit?.internal_id}</div>
                          <div>
                            <p className="font-medium text-ink-800">{inv.unit?.tower?.name} · {inv.unit?.internal_id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-600">{monthName(inv.period_month)} {inv.period_year}</td>
                      <td className="px-4 py-3 text-ink-600">{formatDate(inv.due_date)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-ink-900 tabular">{formatCOP(inv.total)}</td>
                      <td className="px-4 py-3 text-right tabular">
                        <span className={Number(inv.balance) > 0 ? 'text-danger-600 font-semibold' : 'text-ink-400'}>
                          {formatCOP(Number(inv.balance))}
                        </span>
                        {interest > 0 && <span className="block text-[10px] text-danger-500">+{formatCOP(interest)} int.</span>}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge color={meta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'} dot dotColor={meta.dot}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); openInvoice(inv); }}
                            className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-600 transition-colors"
                            title="Ver detalle"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          {inv.status !== 'paid' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setSelectedInvoice(inv); setSendModal(true); setSent(false); }}
                              className="p-1.5 rounded-lg text-brand-500 hover:bg-brand-50 transition-colors"
                              title="Enviar cobro"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > 50 && <div className="px-4 py-3 text-xs text-ink-400 text-center">Mostrando 50 de {filtered.length} facturas</div>}
        </div>
      )}

      {/* Invoice detail modal */}
      <Modal
        open={!!selectedInvoice && !sendModal}
        onClose={() => setSelectedInvoice(null)}
        title={selectedInvoice ? `Factura · ${monthName(selectedInvoice.period_month)} ${selectedInvoice.period_year}` : ''}
        subtitle={selectedInvoice ? `${selectedInvoice.unit?.tower?.name} · Apt ${selectedInvoice.unit?.internal_id}` : ''}
        size="lg"
      >
        {selectedInvoice && (
          <InvoiceDetail invoice={selectedInvoice} settings={settings} payments={payments} onSendCobro={() => setSendModal(true)} />
        )}
      </Modal>

      {/* Send cobro modal */}
      <Modal
        open={sendModal}
        onClose={() => setSendModal(false)}
        title="Generar y enviar cuenta de cobro"
        subtitle="Se calculan intereses/descuentos y se envía por WhatsApp"
        size="md"
        footer={
          sent ? (
            <Button onClick={() => { setSendModal(false); setSent(false); }}><CheckCircle2 className="w-4 h-4" /> Listo</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setSendModal(false)}>Cancelar</Button>
              <Button onClick={async () => { setSending(true); await new Promise((r) => setTimeout(r, 1200)); setSending(false); setSent(true); }} disabled={sending}>
                {sending ? 'Enviando...' : <><Send className="w-4 h-4" /> Enviar por WhatsApp</>}
              </Button>
            </>
          )
        }
      >
        {selectedInvoice && (
          <SendCobroContent invoice={selectedInvoice} settings={settings} sent={sent} />
        )}
      </Modal>
    </div>
  );
}

function InvoiceDetail({ invoice, settings, payments, onSendCobro }: {
  invoice: Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] };
  settings: SettingsType | null;
  payments: Payment[];
  onSendCobro: () => void;
}) {
  const meta = invoiceStatusMeta(invoice.status);
  const interest = invoice.status === 'overdue' && settings ? calculateMoraInterest(Number(invoice.balance), invoice.due_date, settings.mora_rate_annual) : 0;
  const discount = settings ? calculateProntoPagoDiscount(Number(invoice.subtotal), invoice.due_date, settings.pronto_pago_discount, settings.pronto_pago_days) : 0;

  return (
    <div className="space-y-5">
      {/* Status banner */}
      <div className={`flex items-center gap-3 p-3 rounded-xl ${meta.color === 'success' ? 'bg-success-50' : meta.color === 'danger' ? 'bg-danger-50' : meta.color === 'warning' ? 'bg-warning-50' : 'bg-accent-50'}`}>
        <div className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
        <span className={`text-sm font-semibold ${meta.color === 'success' ? 'text-success-700' : meta.color === 'danger' ? 'text-danger-700' : meta.color === 'warning' ? 'text-warning-700' : 'text-accent-700'}`}>
          {meta.label}
        </span>
        {interest > 0 && <span className="text-xs text-danger-600 ml-auto">+{formatCOP(interest)} en intereses de mora</span>}
      </div>

      {/* Items */}
      <div>
        <h4 className="text-sm font-semibold text-ink-700 mb-2">Conceptos cobrados</h4>
        <div className="space-y-1.5">
          {invoice.items?.map((item) => (
            <div key={item.id} className="flex items-center justify-between p-2.5 rounded-lg bg-ink-50">
              <div className="flex items-center gap-2">
                <Badge color={item.kind === 'ordinary' ? 'brand' : item.kind === 'extraordinary' ? 'accent' : item.kind === 'fine' ? 'danger' : 'ink'}>
                  {item.kind === 'ordinary' ? 'Ordinaria' : item.kind === 'extraordinary' ? 'Extraordinaria' : item.kind === 'fine' ? 'Multa' : 'Otro'}
                </Badge>
                <span className="text-sm text-ink-700">{item.concept}</span>
              </div>
              <span className="text-sm font-semibold text-ink-900 tabular">{formatCOP(item.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="border-t border-ink-100 pt-4 space-y-1.5">
        <div className="flex justify-between text-sm"><span className="text-ink-500">Subtotal</span><span className="font-medium text-ink-800 tabular">{formatCOP(invoice.subtotal)}</span></div>
        {Number(invoice.discount_applied) > 0 && (
          <div className="flex justify-between text-sm"><span className="text-success-600">Descuento pronto pago</span><span className="font-medium text-success-600 tabular">-{formatCOP(invoice.discount_applied)}</span></div>
        )}
        {interest > 0 && (
          <div className="flex justify-between text-sm"><span className="text-danger-600">Intereses de mora</span><span className="font-medium text-danger-600 tabular">+{formatCOP(interest)}</span></div>
        )}
        <div className="flex justify-between text-base font-bold pt-2 border-t border-ink-100"><span className="text-ink-900">Total a pagar</span><span className="text-ink-900 tabular">{formatCOP(Number(invoice.balance) + interest)}</span></div>
      </div>

      {/* Pronto pago info */}
      {discount > 0 && invoice.status !== 'paid' && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-brand-50 border border-brand-200">
          <Percent className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-brand-700">¡Descuento de pronto pago disponible!</p>
            <p className="text-xs text-brand-600">Paga antes del {formatDate(new Date(new Date(invoice.due_date).getTime() - (settings?.pronto_pago_days || 5) * 86_400_000))} y ahorda {formatCOP(discount)} ({settings?.pronto_pago_discount}%)</p>
          </div>
        </div>
      )}

      {/* Payment link */}
      {invoice.payment_link && invoice.status !== 'paid' && (
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-accent-50 border border-accent-200">
          <Link2 className="w-4 h-4 text-accent-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-accent-600 font-medium">Link de pago</p>
            <p className="text-sm text-accent-700 font-mono truncate">{invoice.payment_link}</p>
          </div>
        </div>
      )}

      {/* Payment history */}
      {payments.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-ink-700 mb-2">Pagos registrados</h4>
          <div className="space-y-1.5">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg bg-ink-50">
                <div className="flex items-center gap-2">
                  <Badge color="success">{paymentMethodLabel(p.method)}</Badge>
                  <span className="text-xs text-ink-500">{formatDate(p.paid_at)}</span>
                </div>
                <span className="text-sm font-semibold text-ink-900 tabular">{formatCOP(p.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {invoice.status !== 'paid' && (
        <Button onClick={onSendCobro} className="w-full"><Send className="w-4 h-4" /> Generar y enviar cobro por WhatsApp</Button>
      )}
    </div>
  );
}

function SendCobroContent({ invoice, settings, sent }: {
  invoice: Invoice & { unit: Unit & { tower: Tower }; items: InvoiceItem[] };
  settings: SettingsType | null;
  sent: boolean;
}) {
  const interest = invoice.status === 'overdue' && settings ? calculateMoraInterest(Number(invoice.balance), invoice.due_date, settings.mora_rate_annual) : 0;
  const discount = settings ? calculateProntoPagoDiscount(Number(invoice.subtotal), invoice.due_date, settings.pronto_pago_discount, settings.pronto_pago_days) : 0;
  const total = Number(invoice.balance) + interest - discount;

  if (sent) {
    return (
      <div className="text-center py-6">
        <div className="w-16 h-16 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8 text-success-600" />
        </div>
        <h3 className="text-lg font-bold text-ink-900">¡Cuenta de cobro enviada!</h3>
        <p className="text-sm text-ink-500 mt-1">El residente recibirá el mensaje por WhatsApp con el link de pago.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-ink-50 space-y-2">
        <div className="flex justify-between text-sm"><span className="text-ink-500">Saldo pendiente</span><span className="font-medium tabular">{formatCOP(Number(invoice.balance))}</span></div>
        {interest > 0 && (
          <div className="flex justify-between text-sm"><span className="text-danger-600">Intereses de mora</span><span className="font-medium text-danger-600 tabular">+{formatCOP(interest)}</span></div>
        )}
        {discount > 0 && (
          <div className="flex justify-between text-sm"><span className="text-success-600">Descuento pronto pago</span><span className="font-medium text-success-600 tabular">-{formatCOP(discount)}</span></div>
        )}
        <div className="flex justify-between text-base font-bold pt-2 border-t border-ink-200"><span className="text-ink-900">Total a cobrar</span><span className="tabular">{formatCOP(total)}</span></div>
      </div>

      {/* WhatsApp preview */}
      <div className="p-4 rounded-xl bg-[#e5ddd5]">
        <div className="bg-white rounded-lg p-3 max-w-sm shadow-sm">
          <p className="text-sm text-ink-800">
            <strong>Conjunto Los Altos del Bosque</strong>
            <br /><br />
            Estimado residente, su cuenta de cobro del mes está disponible.
            <br /><br />
            <strong>Unidad:</strong> {invoice.unit?.tower?.name} · Apt {invoice.unit?.internal_id}
            <br />
            <strong>Valor:</strong> {formatCOP(total)}
            <br />
            <strong>Vence:</strong> {formatDate(invoice.due_date)}
            <br /><br />
            Pague aquí: <span className="text-accent-600 underline">{invoice.payment_link}</span>
          </p>
          <p className="text-[10px] text-ink-400 text-right mt-2">12:30 PM ✓✓</p>
        </div>
      </div>
    </div>
  );
}

function FinanceKpi({ label, value, icon, color, sublabel }: {
  label: string; value: string; icon: React.ReactNode; color: 'success' | 'warning' | 'danger' | 'accent'; sublabel?: string;
}) {
  const colors = {
    success: 'bg-success-50 text-success-600',
    warning: 'bg-warning-50 text-warning-600',
    danger: 'bg-danger-50 text-danger-600',
    accent: 'bg-accent-50 text-accent-600',
  };
  return (
    <div className="card p-5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${colors[color]}`}>{icon}</div>
      <p className="text-xs font-medium text-ink-400 uppercase tracking-wide">{label}</p>
      <p className="text-xl font-bold text-ink-900 tabular mt-1">{value}</p>
      {sublabel && <p className="text-xs text-ink-400 mt-1">{sublabel}</p>}
    </div>
  );
}
