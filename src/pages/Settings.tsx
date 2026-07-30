import { useEffect, useState, useCallback } from 'react';
import { Settings as SettingsIcon, Percent, Calendar, CreditCard, MessageSquare, Save, Check } from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Settings as SettingsType, Complex } from '@/lib/types';
import { formatCOP } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/Feedback';
import { isLocalComplex, localGetSettings, localSaveSettings, localGetComplex, localSaveComplex } from '@/lib/localData';

export function Settings() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [complex, setComplex] = useState<Complex | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [complexSaving, setComplexSaving] = useState(false);
  const [complexSaved, setComplexSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localGetSettings());
      setComplex(localGetComplex());
      setLoading(false);
      return;
    }
    const [sRes, cRes] = await Promise.all([
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
      supabase.from('complexes').select('*').eq('id', COMPLEX_ID).maybeSingle(),
    ]);
    setSettings((sRes.data as unknown as SettingsType | null) ?? {
      id: '',
      complex_id: COMPLEX_ID,
      mora_rate_annual: 22,
      ordinary_fee: 0,
      due_day: 10,
      pronto_pago_enabled: true,
      pronto_pago_discount: 5,
      pronto_pago_days: 5,
      payment_gateway: 'Wompi',
      nomenclature_pattern: '{tower} {unit}',
    });
    setComplex(cRes.data as unknown as Complex | null);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!settings) return;
    setSaving(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localSaveSettings({
        mora_rate_annual: settings.mora_rate_annual,
        ordinary_fee: settings.ordinary_fee,
        due_day: settings.due_day,
        pronto_pago_enabled: settings.pronto_pago_enabled,
        pronto_pago_discount: settings.pronto_pago_discount,
        pronto_pago_days: settings.pronto_pago_days,
        payment_gateway: settings.payment_gateway,
      }));
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      return;
    }
    const payload = {
      mora_rate_annual: settings.mora_rate_annual,
      ordinary_fee: settings.ordinary_fee,
      due_day: settings.due_day,
      pronto_pago_enabled: settings.pronto_pago_enabled,
      pronto_pago_discount: settings.pronto_pago_discount,
      pronto_pago_days: settings.pronto_pago_days,
      payment_gateway: settings.payment_gateway,
    };
    if (settings.id) {
      await supabase.from('settings').update(payload).eq('id', settings.id);
    } else {
      const { data } = await supabase.from('settings').insert({ complex_id: COMPLEX_ID, ...payload }).select().maybeSingle();
      if (data) setSettings(data as unknown as SettingsType);
    }
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function saveComplex() {
    if (!complex) return;
    setComplexSaving(true);
    const payload = {
      name: complex.name,
      nit: complex.nit,
      address: complex.address,
      city: complex.city,
      admin_name: complex.admin_name,
      whatsapp_number: complex.whatsapp_number,
    };
    if (isLocalComplex(COMPLEX_ID)) {
      setComplex(localSaveComplex(payload));
    } else {
      await supabase.from('complexes').update(payload).eq('id', COMPLEX_ID);
    }
    setComplexSaving(false);
    setComplexSaved(true);
    setTimeout(() => setComplexSaved(false), 2000);
  }

  if (loading || !settings) return <LoadingState label="Cargando configuración..." />;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Configuración</h1>
        <p className="text-sm text-ink-500 mt-0.5">Parámetros financieros y de integraciones</p>
      </div>

      {/* Complex info */}
      {complex && (
        <div className="card p-5 space-y-4">
          <h3 className="font-semibold text-ink-900 flex items-center gap-2"><SettingsIcon className="w-4 h-4 text-ink-400" /> Datos del conjunto</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Nombre</label>
              <input value={complex.name} onChange={(e) => setComplex({ ...complex, name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">NIT</label>
              <input value={complex.nit} onChange={(e) => setComplex({ ...complex, nit: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Dirección</label>
              <input value={complex.address} onChange={(e) => setComplex({ ...complex, address: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Ciudad</label>
              <input value={complex.city} onChange={(e) => setComplex({ ...complex, city: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Administrador</label>
              <input value={complex.admin_name} onChange={(e) => setComplex({ ...complex, admin_name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">WhatsApp</label>
              <input value={complex.whatsapp_number} onChange={(e) => setComplex({ ...complex, whatsapp_number: e.target.value })} className="input" />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={saveComplex} disabled={complexSaving}>
              {complexSaved ? <><Check className="w-4 h-4" /> Guardado</> : complexSaving ? 'Guardando...' : <><Save className="w-4 h-4" /> Guardar cambios</>}
            </Button>
          </div>
        </div>
      )}

      {/* Financial rules */}
      <div className="card p-5 space-y-5">
          <h3 className="font-semibold text-ink-900 flex items-center gap-2"><Percent className="w-4 h-4 text-ink-400" /> Reglas financieras</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Cuota de administración (COP)</label>
              <input
                type="number"
                value={settings.ordinary_fee}
                onChange={(e) => setSettings({ ...settings, ordinary_fee: Number(e.target.value) })}
                className="input tabular"
              />
              <p className="text-xs text-ink-400 mt-1">Actual: {formatCOP(settings.ordinary_fee)}</p>
            </div>
            <div>
              <label className="label">Día de vencimiento</label>
              <input
                type="number"
                min="1" max="28"
                value={settings.due_day}
                onChange={(e) => setSettings({ ...settings, due_day: Number(e.target.value) })}
                className="input"
              />
            </div>
            <div>
              <label className="label">Tasa de interés moratorio (% anual)</label>
              <input
                type="number"
                step="0.1"
                value={settings.mora_rate_annual}
                onChange={(e) => setSettings({ ...settings, mora_rate_annual: Number(e.target.value) })}
                className="input tabular"
              />
              <p className="text-xs text-ink-400 mt-1">Legal Colombia: 22% EA · Se calcula diario sobre saldo</p>
            </div>
            <div>
              <label className="label">Pasarela de pagos</label>
              <select
                value={settings.payment_gateway}
                onChange={(e) => setSettings({ ...settings, payment_gateway: e.target.value })}
                className="input"
              >
                <option value="Wompi">Wompi (Bancolombia)</option>
                <option value="ePayco">ePayco</option>
              </select>
            </div>
          </div>

          {/* Pronto pago */}
          <div className="border-t border-ink-100 pt-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-500" />
                <h4 className="font-semibold text-ink-800">Descuento por pronto pago</h4>
              </div>
              <button
                onClick={() => setSettings({ ...settings, pronto_pago_enabled: !settings.pronto_pago_enabled })}
                className={`relative w-11 h-6 rounded-full transition-colors ${settings.pronto_pago_enabled ? 'bg-brand-500' : 'bg-ink-200'}`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${settings.pronto_pago_enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
            {settings.pronto_pago_enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">% de descuento</label>
                  <input
                    type="number"
                    step="0.5"
                    value={settings.pronto_pago_discount}
                    onChange={(e) => setSettings({ ...settings, pronto_pago_discount: Number(e.target.value) })}
                    className="input tabular"
                  />
                </div>
                <div>
                  <label className="label">Días antes del vencimiento</label>
                  <input
                    type="number"
                    value={settings.pronto_pago_days}
                    onChange={(e) => setSettings({ ...settings, pronto_pago_days: Number(e.target.value) })}
                    className="input"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}>
              {saved ? <><Check className="w-4 h-4" /> Guardado</> : saving ? 'Guardando...' : <><Save className="w-4 h-4" /> Guardar cambios</>}
            </Button>
          </div>
        </div>

      {/* Integrations */}
      <div className="card p-5">
        <h3 className="font-semibold text-ink-900 mb-4">Integraciones</h3>
        <div className="space-y-3">
          <IntegrationRow
            icon={<CreditCard className="w-5 h-5" />}
            name="Wompi (Bancolombia)"
            description="PSE, tarjetas de crédito, Nequi, Daviplata · Webhooks activos"
            status="connected"
          />
          <IntegrationRow
            icon={<MessageSquare className="w-5 h-5" />}
            name="Meta WhatsApp Cloud API"
            description="Notificaciones y bot conversacional · Número +57 311 234 5678"
            status="connected"
          />
        </div>
      </div>
    </div>
  );
}

function IntegrationRow({ icon, name, description, status }: { icon: React.ReactNode; name: string; description: string; status: 'connected' | 'disconnected' }) {
  return (
    <div className="flex items-center gap-3 p-3.5 rounded-xl bg-ink-50">
      <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-ink-600 shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-ink-900">{name}</p>
        <p className="text-xs text-ink-400">{description}</p>
      </div>
      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${status === 'connected' ? 'bg-success-100 text-success-700' : 'bg-ink-100 text-ink-500'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${status === 'connected' ? 'bg-success-500 animate-pulse-soft' : 'bg-ink-400'}`} />
        {status === 'connected' ? 'Conectado' : 'Desconectado'}
      </div>
    </div>
  );
}
