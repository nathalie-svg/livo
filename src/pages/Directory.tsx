import { useEffect, useState, useCallback } from 'react';
import {
  Building2, Search, User, Phone, Mail, CreditCard, Car, PawPrint,
  ChevronRight, Home, Users, ArrowLeft, Send, Link2, CheckCircle2,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Unit, Resident, Vehicle, Pet, Invoice, Payment, Tower } from '@/lib/types';
import { formatCOP, formatDate, initials, invoiceStatusMeta, monthName, paymentMethodLabel } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface DirectoryProps {
  selectedUnitId?: string | null;
  onClearSelection?: () => void;
}

export function Directory({ selectedUnitId, onClearSelection }: DirectoryProps) {
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<(Unit & { tower: Tower; residents: Resident[] })[]>([]);
  const [search, setSearch] = useState('');
  const [towerFilter, setTowerFilter] = useState<string>('all');
  const [towers, setTowers] = useState<Tower[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<(Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: Invoice[] }) | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [sendModal, setSendModal] = useState(false);

  const loadUnits = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('units')
      .select('*, tower:towers(*), residents(*)')
      .eq('complex_id', COMPLEX_ID)
      .order('internal_id');
    setUnits(data as unknown as (Unit & { tower: Tower; residents: Resident[] })[] || []);
    setLoading(false);
  }, []);

  const loadTowers = useCallback(async () => {
    const { data } = await supabase.from('towers').select('*').eq('complex_id', COMPLEX_ID).order('name');
    setTowers(data || []);
  }, []);

  useEffect(() => {
    loadUnits();
    loadTowers();
  }, [loadUnits, loadTowers]);

  // Load unit detail when selected via spotlight
  useEffect(() => {
    if (selectedUnitId) {
      openUnitDetail(selectedUnitId);
    }
  }, [selectedUnitId]);

  async function openUnitDetail(unitId: string) {
    setDetailLoading(true);
    const { data } = await supabase
      .from('units')
      .select('*, tower:towers(*), residents(*), vehicles(*), pets(*), invoices(*)')
      .eq('id', unitId)
      .maybeSingle();
    if (data) setSelectedUnit(data as unknown as (Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: Invoice[] }) | null);
    setDetailLoading(false);
  }

  const filtered = units.filter((u) => {
    if (towerFilter !== 'all' && u.tower_id !== towerFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.internal_id.toLowerCase().includes(q) ||
      u.tower?.name?.toLowerCase().includes(q) ||
      u.residents?.some((r) => r.full_name.toLowerCase().includes(q) || r.document_id?.includes(q))
    );
  });

  if (loading) return <LoadingState label="Cargando directorio..." />;

  if (detailLoading) return <LoadingState label="Abriendo perfil del inmueble..." />;

  if (selectedUnit) {
    return <UnitDetail unit={selectedUnit} onBack={() => { setSelectedUnit(null); onClearSelection?.(); }} onSendCobro={() => setSendModal(true)} />;
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Directorio de inmuebles</h1>
        <p className="text-sm text-ink-500 mt-0.5">{units.length} unidades · Conjunto Residencial Los Altos del Bosque</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar apartamento, residente o cédula..."
            className="input pl-10"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setTowerFilter('all')}
            className={`px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${towerFilter === 'all' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
          >
            Todas
          </button>
          {towers.map((t) => (
            <button
              key={t.id}
              onClick={() => setTowerFilter(t.id)}
              className={`px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${towerFilter === t.id ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Unit grid */}
      {filtered.length === 0 ? (
        <EmptyState icon={<Building2 className="w-7 h-7" />} title="Sin resultados" description="Ajusta los filtros de búsqueda" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((u) => {
            const owner = u.residents?.find((r) => r.role === 'owner' && r.is_primary);
            const tenant = u.residents?.find((r) => r.role === 'tenant');
            return (
              <button
                key={u.id}
                onClick={() => openUnitDetail(u.id)}
                className="card card-hover p-4 text-left group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-50 to-accent-100 flex items-center justify-center">
                      <Home className="w-5 h-5 text-accent-600" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-ink-900">Apt {u.internal_id}</p>
                      <p className="text-xs text-ink-400">{u.tower?.name} · Piso {u.floor}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ink-300 group-hover:text-brand-500 transition-colors" />
                </div>
                <div className="space-y-1.5">
                  {owner && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded">Propietario</span>
                      <span className="text-xs text-ink-600 truncate">{owner.full_name}</span>
                    </div>
                  )}
                  {tenant && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-accent-600 bg-accent-50 px-1.5 py-0.5 rounded">Arrendatario</span>
                      <span className="text-xs text-ink-600 truncate">{tenant.full_name}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-ink-100">
                  {u.residents?.some((r) => r.role === 'tenant') && (
                    <span className="flex items-center gap-1 text-[10px] text-ink-400"><Users className="w-3 h-3" /> {u.residents?.length || 0}</span>
                  )}
                  <span className="text-[10px] text-ink-400">{u.area} m²</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Send cobro modal */}
      <Modal
        open={sendModal}
        onClose={() => setSendModal(false)}
        title="Enviar cuenta de cobro"
        subtitle="Se enviará por WhatsApp con link de pago"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSendModal(false)}>Cancelar</Button>
            <Button onClick={() => setSendModal(false)}><Send className="w-4 h-4" /> Enviar</Button>
          </>
        }
      >
        <p className="text-sm text-ink-600">Selecciona una unidad desde el directorio para generar y enviar la cuenta de cobro.</p>
      </Modal>
    </div>
  );
}

function UnitDetail({ unit, onBack, onSendCobro }: {
  unit: Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: Invoice[] };
  onBack: () => void;
  onSendCobro: () => void;
}) {
  const owner = unit.residents.find((r) => r.role === 'owner' && r.is_primary);
  const tenant = unit.residents.find((r) => r.role === 'tenant');
  const otherResidents = unit.residents.filter((r) => r !== owner && r !== tenant);

  const sortedInvoices = [...unit.invoices].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month);
  const currentInvoice = sortedInvoices[0];
  const isPazYSalvo = currentInvoice?.status === 'paid' || !currentInvoice;

  return (
    <div className="space-y-5 max-w-5xl mx-auto animate-slide-up">
      {/* Back + header */}
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-ink-500 hover:text-ink-700 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Volver al directorio
      </button>

      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-xl font-bold">
              {unit.internal_id}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink-900">Apartamento {unit.internal_id}</h1>
              <p className="text-sm text-ink-500">{unit.tower?.name} · Piso {unit.floor} · {unit.area} m²</p>
              <div className="flex items-center gap-2 mt-2">
                {isPazYSalvo ? (
                  <Badge color="success" dot dotColor="bg-success-500">Paz y salvo</Badge>
                ) : currentInvoice?.status === 'overdue' ? (
                  <Badge color="danger" dot dotColor="bg-danger-500">En mora</Badge>
                ) : (
                  <Badge color="warning" dot dotColor="bg-warning-500">Saldo pendiente</Badge>
                )}
                <span className="text-xs text-ink-400">Coef. {unit.coefficient}</span>
              </div>
            </div>
          </div>
          <Button onClick={onSendCobro}><Send className="w-4 h-4" /> Generar cobro</Button>
        </div>
      </div>

      {/* Residents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {owner && (
          <ResidentCard resident={owner} role="Propietario" roleColor="brand" description="Recibe avisos legales, asambleas y cuotas extraordinarias" />
        )}
        {tenant && (
          <ResidentCard resident={tenant} role="Arrendatario" roleColor="accent" description="Recibe notificaciones del día a día, reparaciones y multas" />
        )}
      </div>

      {/* Other residents */}
      {otherResidents.length > 0 && (
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3">Otros residentes</h3>
          <div className="space-y-2">
            {otherResidents.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-ink-50">
                <div className="w-8 h-8 rounded-lg bg-ink-100 flex items-center justify-center text-xs font-bold text-ink-600">{initials(r.full_name)}</div>
                <span className="text-sm font-medium text-ink-700">{r.full_name}</span>
                <span className="text-xs text-ink-400 ml-auto">{r.phone}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vehicles + Pets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><Car className="w-4 h-4 text-ink-400" /> Vehículos ({unit.vehicles.length})</h3>
          {unit.vehicles.length === 0 ? (
            <p className="text-sm text-ink-400">Sin vehículos registrados</p>
          ) : (
            <div className="space-y-2">
              {unit.vehicles.map((v) => (
                <div key={v.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-ink-50">
                  <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center">
                    <Car className="w-5 h-5 text-ink-500" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink-800">{v.brand} · {v.color}</p>
                    <p className="text-xs text-ink-400 font-mono">{v.plate}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><PawPrint className="w-4 h-4 text-ink-400" /> Mascotas ({unit.pets.length})</h3>
          {unit.pets.length === 0 ? (
            <p className="text-sm text-ink-400">Sin mascotas registradas</p>
          ) : (
            <div className="space-y-2">
              {unit.pets.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-ink-50">
                  <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center">
                    <PawPrint className="w-5 h-5 text-ink-500" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink-800">{p.name}</p>
                    <p className="text-xs text-ink-400">{p.breed}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Payment history */}
      <div className="card p-5">
        <h3 className="font-semibold text-ink-900 mb-4">Historial de pagos</h3>
        {sortedInvoices.length === 0 ? (
          <EmptyState title="Sin historial de pagos" />
        ) : (
          <div className="space-y-2">
            {sortedInvoices.map((inv) => {
              const meta = invoiceStatusMeta(inv.status);
              return (
                <div key={inv.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-ink-50 transition-colors">
                  <div className={`w-2.5 h-2.5 rounded-full ${meta.dot} shrink-0`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink-800">{monthName(inv.period_month)} {inv.period_year}</p>
                    <p className="text-xs text-ink-400">Vence {formatDate(inv.due_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-ink-900 tabular">{formatCOP(inv.total)}</p>
                    <p className="text-xs text-ink-400 tabular">{inv.amount_paid > 0 ? `Pagado ${formatCOP(inv.amount_paid)}` : 'Sin pagos'}</p>
                  </div>
                  <Badge color={meta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{meta.label}</Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function ResidentCard({ resident, role, roleColor, description }: {
  resident: Resident; role: string; roleColor: 'brand' | 'accent'; description: string;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-3">
        <Badge color={roleColor}>{role}</Badge>
        {resident.is_primary && <Badge color="ink">Principal</Badge>}
      </div>
      <div className="flex items-center gap-3 mb-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white text-sm font-bold ${roleColor === 'brand' ? 'bg-brand-500' : 'bg-accent-500'}`}>
          {initials(resident.full_name)}
        </div>
        <div>
          <p className="font-semibold text-ink-900">{resident.full_name}</p>
          <p className="text-xs text-ink-400">{description}</p>
        </div>
      </div>
      <div className="space-y-2 text-sm">
        <div className="flex items-center gap-2.5 text-ink-600">
          <CreditCard className="w-4 h-4 text-ink-400" /> <span className="font-mono">{resident.document_id}</span>
        </div>
        <div className="flex items-center gap-2.5 text-ink-600">
          <Phone className="w-4 h-4 text-ink-400" /> {resident.phone}
        </div>
        <div className="flex items-center gap-2.5 text-ink-600">
          <Mail className="w-4 h-4 text-ink-400" /> {resident.email}
        </div>
      </div>
    </div>
  );
}
