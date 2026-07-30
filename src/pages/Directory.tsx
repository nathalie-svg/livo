import { useEffect, useState, useCallback } from 'react';
import {
  Building2, Search, Phone, Mail, CreditCard, Car, PawPrint,
  ChevronRight, ChevronLeft, Home, Users, ArrowLeft, Send, CheckCircle2,
  Upload, FileSpreadsheet, AlertCircle, Loader2, Download, Pencil, Plus, Trash2, Check,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Unit, Resident, Vehicle, Pet, Invoice, InvoiceItem, Tower, Settings as SettingsType } from '@/lib/types';
import { calculateMoraInterest, formatCOP, initials, invoiceStatusMeta, monthName } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { downloadTemplate, parseAndValidate, type ValidationResult, type BulkUploadRow } from '@/lib/bulkUpload';
import { isLocalComplex } from '@/lib/localData';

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
  const [selectedUnit, setSelectedUnit] = useState<(Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] }) | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [bulkModal, setBulkModal] = useState(false);
  const [bulkStep, setBulkStep] = useState<'upload' | 'preview' | 'processing' | 'done'>('upload');
  const [bulkResult, setBulkResult] = useState<ValidationResult | null>(null);
  const [bulkSummary, setBulkSummary] = useState<{ created: number; updated: number; errors: number } | null>(null);
  const [bulkError, setBulkError] = useState('');
  const [settings, setSettings] = useState<SettingsType | null>(null);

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

  const loadSettings = useCallback(async () => {
    const { data } = await supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle();
    setSettings(data as unknown as SettingsType | null);
  }, []);

  useEffect(() => {
    loadUnits();
    loadTowers();
    loadSettings();
  }, [loadUnits, loadTowers, loadSettings]);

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
      .select('*, tower:towers(*), residents(*), vehicles(*), pets(*), invoices(*, items:invoice_items(*))')
      .eq('id', unitId)
      .maybeSingle();
    if (data) setSelectedUnit(data as unknown as (Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] }) | null);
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

  async function handleBulkFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkError('');
    try {
      const result = await parseAndValidate(file);
      setBulkResult(result);
      setBulkStep('preview');
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Error al procesar el archivo');
    }
    e.target.value = '';
  }

  async function processBulkUpload(rows: BulkUploadRow[]) {
    setBulkStep('processing');
    let created = 0;
    let updated = 0;
    let errors = 0;

    // Get or create towers
    const { data: existingTowers } = await supabase.from('towers').select('id, name').eq('complex_id', COMPLEX_ID);
    const towerMap = new Map<string, string>();
    (existingTowers || []).forEach((t) => towerMap.set(t.name.toLowerCase(), t.id));

    for (const row of rows) {
      try {
        // Find or create tower
        let towerId = towerMap.get(row.towerName.toLowerCase());
        if (!towerId) {
          const { data: newTower } = await supabase.from('towers').insert({
            complex_id: COMPLEX_ID,
            name: row.towerName,
            floors: 1,
          }).select().single();
          if (newTower) {
            towerMap.set(row.towerName.toLowerCase(), newTower.id);
            towerId = newTower.id;
          }
        }
        if (!towerId) { errors++; continue; }

        // Check if unit exists (tower + internal_id)
        const { data: existingUnit } = await supabase
          .from('units')
          .select('id')
          .eq('tower_id', towerId)
          .eq('internal_id', row.unitId)
          .maybeSingle();

        if (existingUnit) {
          // Update: update owner resident info
          updated++;
          const { data: owner } = await supabase
            .from('residents')
            .select('id')
            .eq('unit_id', existingUnit.id)
            .eq('role', 'owner')
            .eq('is_primary', true)
            .maybeSingle();
          if (owner) {
            await supabase.from('residents').update({
              full_name: row.ownerName,
              phone: row.ownerPhone,
              email: row.ownerEmail || null,
            }).eq('id', owner.id);
          } else {
            await supabase.from('residents').insert({
              unit_id: existingUnit.id,
              full_name: row.ownerName,
              phone: row.ownerPhone,
              email: row.ownerEmail || null,
              role: 'owner',
              is_primary: true,
            });
          }
          // Tenant upsert
          if (row.tenantName) {
            const { data: tenant } = await supabase
              .from('residents')
              .select('id')
              .eq('unit_id', existingUnit.id)
              .eq('role', 'tenant')
              .maybeSingle();
            if (tenant) {
              await supabase.from('residents').update({
                full_name: row.tenantName,
                phone: row.tenantPhone || null,
              }).eq('id', tenant.id);
            } else {
              await supabase.from('residents').insert({
                unit_id: existingUnit.id,
                full_name: row.tenantName,
                phone: row.tenantPhone || null,
                role: 'tenant',
                is_primary: false,
              });
            }
          }
        } else {
          // Create new unit
          created++;
          const { data: newUnit } = await supabase.from('units').insert({
            tower_id: towerId,
            complex_id: COMPLEX_ID,
            internal_id: row.unitId,
            floor: 1,
            area: 72,
            coefficient: 0.0035,
          }).select().single();
          if (newUnit) {
            await supabase.from('residents').insert({
              unit_id: newUnit.id,
              full_name: row.ownerName,
              phone: row.ownerPhone,
              email: row.ownerEmail || null,
              role: 'owner',
              is_primary: true,
            });
            if (row.tenantName) {
              await supabase.from('residents').insert({
                unit_id: newUnit.id,
                full_name: row.tenantName,
                phone: row.tenantPhone || null,
                role: 'tenant',
                is_primary: false,
              });
            }
            if (row.hasPets) {
              await supabase.from('pets').insert({
                unit_id: newUnit.id,
                name: 'Mascota',
                species: 'Perro',
                breed: 'Criollo',
              });
            }
          }
        }
      } catch {
        errors++;
      }
    }

    setBulkSummary({ created, updated, errors });
    setBulkStep('done');
  }

  if (loading) return <LoadingState label="Cargando directorio..." />;

  if (detailLoading) return <LoadingState label="Abriendo perfil del inmueble..." />;

  if (selectedUnit) {
    return (
      <UnitDetail
        unit={selectedUnit}
        settings={settings}
        onBack={() => { setSelectedUnit(null); onClearSelection?.(); }}
        onRefresh={() => { openUnitDetail(selectedUnit.id); loadUnits(); }}
      />
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Directorio de inmuebles</h1>
          <p className="text-sm text-ink-500 mt-0.5">{units.length} unidades · Conjunto Residencial Los Altos del Bosque</p>
        </div>
        {!isLocalComplex(COMPLEX_ID) && (
          <Button variant="secondary" onClick={() => { setBulkModal(true); setBulkStep('upload'); setBulkResult(null); setBulkError(''); setBulkSummary(null); }}>
            <Upload className="w-4 h-4" /> Carga masiva Excel
          </Button>
        )}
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

      {/* Bulk upload modal */}
      <Modal
        open={bulkModal}
        onClose={() => setBulkModal(false)}
        title="Carga masiva desde Excel"
        subtitle="Upsert inteligente: crea o actualiza inmuebles automáticamente"
        size="xl"
        footer={bulkStep === 'done' ? (
          <Button onClick={() => { setBulkModal(false); loadUnits(); }}><CheckCircle2 className="w-4 h-4" /> Listo</Button>
        ) : bulkStep === 'preview' && bulkResult ? (
          <>
            <Button variant="secondary" onClick={() => setBulkStep('upload')}>Volver</Button>
            <Button onClick={() => processBulkUpload(bulkResult.rows)} disabled={bulkResult.errors.length > 0}>
              <Upload className="w-4 h-4" /> {bulkResult.errors.length > 0 ? 'Corrige errores primero' : `Procesar ${bulkResult.rows.length} registros`}
            </Button>
          </>
        ) : null}
      >
        {bulkStep === 'upload' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button onClick={downloadTemplate} className="card card-hover p-4 text-left border-2 border-dashed border-ink-200 hover:border-brand-400">
                <FileSpreadsheet className="w-7 h-7 text-brand-500 mb-2" />
                <p className="text-sm font-semibold text-ink-900">Descargar plantilla</p>
                <p className="text-xs text-ink-400">Archivo .xlsx con columnas obligatorias y opcionales</p>
              </button>
              <label className="card card-hover p-4 text-left border-2 border-dashed border-ink-200 hover:border-brand-400 cursor-pointer">
                <Upload className="w-7 h-7 text-accent-500 mb-2" />
                <p className="text-sm font-semibold text-ink-900">Subir archivo</p>
                <p className="text-xs text-ink-400">Selecciona un .xlsx o .csv procesado</p>
                <input type="file" accept=".xlsx,.csv" className="hidden" onChange={handleBulkFile} />
              </label>
            </div>

            {bulkError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-danger-50 border border-danger-200">
                <AlertCircle className="w-4 h-4 text-danger-600" />
                <p className="text-sm text-danger-700">{bulkError}</p>
              </div>
            )}

            <div className="p-4 rounded-xl bg-ink-50">
              <p className="text-xs font-semibold text-ink-600 mb-2">Columnas de la plantilla:</p>
              <div className="grid grid-cols-2 gap-1.5 text-xs text-ink-500">
                <span><strong className="text-ink-700">Número de Torre</strong> *</span>
                <span><strong className="text-ink-700">Número de Apartamento</strong> *</span>
                <span><strong className="text-ink-700">Nombre Propietario</strong> *</span>
                <span><strong className="text-ink-700">Teléfono Propietario</strong> *</span>
                <span>Correo Propietario</span>
                <span>Nombre Arrendatario (opc.)</span>
                <span>Teléfono Arrendatario (opc.)</span>
                <span>Número de Personas</span>
                <span>Mascotas (Sí/No)</span>
              </div>
              <p className="text-xs text-ink-400 mt-2">* Campos obligatorios. El sistema identifica cada inmueble por la combinación Torre + Apartamento.</p>
            </div>
          </div>
        )}

        {bulkStep === 'preview' && bulkResult && (
          <div className="space-y-4">
            {/* Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-ink-50 text-center">
                <p className="text-2xl font-bold text-ink-900 tabular">{bulkResult.rows.length}</p>
                <p className="text-xs text-ink-400">Filas detectadas</p>
              </div>
              <div className={`p-3 rounded-xl text-center ${bulkResult.errors.length > 0 ? 'bg-danger-50' : 'bg-success-50'}`}>
                <p className={`text-2xl font-bold tabular ${bulkResult.errors.length > 0 ? 'text-danger-600' : 'text-success-600'}`}>{bulkResult.errors.length}</p>
                <p className="text-xs text-ink-400">Errores</p>
              </div>
              <div className="p-3 rounded-xl bg-warning-50 text-center">
                <p className="text-2xl font-bold text-warning-600 tabular">{bulkResult.warnings.length}</p>
                <p className="text-xs text-ink-400">Advertencias</p>
              </div>
            </div>

            {/* Errors */}
            {bulkResult.errors.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-danger-700 mb-2 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> Errores de validación ({bulkResult.errors.length})</p>
                <div className="max-h-40 overflow-y-auto scrollbar-thin space-y-1">
                  {bulkResult.errors.map((err, i) => (
                    <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-danger-50 text-xs">
                      <span className="font-mono font-semibold text-danger-700">Fila {err.row}</span>
                      <span className="text-ink-600">{err.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Warnings */}
            {bulkResult.warnings.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-warning-700 mb-2 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> Advertencias ({bulkResult.warnings.length})</p>
                <div className="max-h-32 overflow-y-auto scrollbar-thin space-y-1">
                  {bulkResult.warnings.map((w, i) => (
                    <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-warning-50 text-xs">
                      <span className="font-mono font-semibold text-warning-700">Fila {w.row}</span>
                      <span className="text-ink-600">{w.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Data preview */}
            <div>
              <p className="text-sm font-semibold text-ink-700 mb-2">Vista previa de datos</p>
              <div className="overflow-x-auto scrollbar-thin max-h-60 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-ink-50">
                    <tr>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Torre</th>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Apto</th>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Propietario</th>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Teléfono</th>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Arrendatario</th>
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Mascotas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bulkResult.rows.slice(0, 20).map((r, i) => (
                      <tr key={i} className="border-b border-ink-50">
                        <td className="px-3 py-2 text-ink-700">{r.towerName}</td>
                        <td className="px-3 py-2 text-ink-700 font-mono">{r.unitId}</td>
                        <td className="px-3 py-2 text-ink-700">{r.ownerName}</td>
                        <td className="px-3 py-2 text-ink-600 font-mono">{r.ownerPhone}</td>
                        <td className="px-3 py-2 text-ink-600">{r.tenantName || '—'}</td>
                        <td className="px-3 py-2 text-ink-600">{r.hasPets ? 'Sí' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {bulkResult.rows.length > 20 && <p className="text-xs text-ink-400 mt-1 text-center">Mostrando 20 de {bulkResult.rows.length} filas</p>}
            </div>
          </div>
        )}

        {bulkStep === 'processing' && (
          <div className="flex flex-col items-center justify-center py-12 gap-3">
            <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
            <p className="text-sm text-ink-500">Procesando {bulkResult?.rows.length || 0} registros...</p>
          </div>
        )}

        {bulkStep === 'done' && bulkSummary && (
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-success-600" />
            </div>
            <h3 className="text-lg font-bold text-ink-900">¡Carga masiva completada!</h3>
            <div className="flex items-center justify-center gap-6 mt-4">
              <div className="text-center">
                <p className="text-2xl font-bold text-success-600 tabular">{bulkSummary.created}</p>
                <p className="text-xs text-ink-400">Creados</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-accent-600 tabular">{bulkSummary.updated}</p>
                <p className="text-xs text-ink-400">Actualizados</p>
              </div>
              {bulkSummary.errors > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-danger-600 tabular">{bulkSummary.errors}</p>
                  <p className="text-xs text-ink-400">Errores</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

type VehicleFormRow = { id?: string; plate: string; type: string; brand: string; color: string };
type PetFormRow = { id?: string; name: string; species: string; breed: string };

interface EditUnitFormResult {
  owner: { full_name: string; document_id: string; phone: string; email: string };
  hasTenant: boolean;
  tenant: { full_name: string; document_id: string; phone: string; email: string };
  payerRole: 'owner' | 'tenant';
  vehicles: VehicleFormRow[];
  pets: PetFormRow[];
}

function UnitDetail({ unit, settings, onBack, onRefresh }: {
  unit: Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] };
  settings: SettingsType | null;
  onBack: () => void;
  onRefresh: () => void;
}) {
  const [costModal, setCostModal] = useState(false);
  const [costSending, setCostSending] = useState(false);
  const [costSent, setCostSent] = useState(false);
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [activeTab, setActiveTab] = useState<'info' | 'payments'>('info');
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
  const [editModal, setEditModal] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const owner = unit.residents.find((r) => r.role === 'owner' && r.is_primary);
  const tenant = unit.residents.find((r) => r.role === 'tenant');
  const otherResidents = unit.residents.filter((r) => r !== owner && r !== tenant);

  const sortedInvoices = [...unit.invoices].sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month);
  const currentInvoice = sortedInvoices[0];
  const isPazYSalvo = currentInvoice?.status === 'paid' || !currentInvoice;

  const payer = unit.payer_role === 'tenant' && tenant ? tenant : owner;
  const moraInterest = currentInvoice && currentInvoice.status === 'overdue' && settings
    ? calculateMoraInterest(Number(currentInvoice.balance), currentInvoice.due_date, settings.mora_rate_annual)
    : 0;
  const cobroAmount = currentInvoice ? Number(currentInvoice.balance) + moraInterest : 0;

  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / pageSize));
  const pagedInvoices = sortedInvoices.slice((page - 1) * pageSize, page * pageSize);

  function invoiceCuotaBase(inv: Invoice & { items: InvoiceItem[] }): number {
    return (inv.items || []).filter((i) => i.kind === 'ordinary').reduce((sum, i) => sum + Number(i.amount), 0);
  }

  function invoiceExtras(inv: Invoice & { items: InvoiceItem[] }): { total: number; concept: string | null } {
    const extraItems = (inv.items || []).filter((i) => i.kind !== 'ordinary');
    const total = extraItems.reduce((sum, i) => sum + Number(i.amount), 0);
    const concept = extraItems.length === 1 ? extraItems[0].concept : null;
    return { total, concept };
  }

  function downloadPaymentHistory() {
    const headers = ['Mes', 'Cuota Base', 'Extras y Multas', 'Descuento Pronto Pago', 'Intereses Mora', 'Total Cobrado', 'Pagado', 'Estado'];
    const rows = sortedInvoices.map((inv) => {
      const extras = invoiceExtras(inv);
      return [
        `${monthName(inv.period_month)} ${inv.period_year}`,
        invoiceCuotaBase(inv),
        extras.total,
        -Number(inv.discount_applied),
        Number(inv.interest_applied),
        Number(inv.total),
        Number(inv.amount_paid),
        invoiceStatusMeta(inv.status).label,
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 2, 16) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Historial de pagos');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Historial_pagos_Apt${unit.internal_id}_${unit.tower?.name || ''}.xlsx`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  }

  function openCostModal() {
    setPayerPhone(payer?.phone || '');
    setPayerEmail(payer?.email || '');
    setCostSent(false);
    setCostModal(true);
  }

  async function saveUnitEdits(result: EditUnitFormResult) {
    setEditSaving(true);
    setEditError('');
    try {
      if (owner) {
        const { error } = await supabase.from('residents').update({
          full_name: result.owner.full_name,
          document_id: result.owner.document_id || null,
          phone: result.owner.phone || null,
          email: result.owner.email || null,
        }).eq('id', owner.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('residents').insert({
          unit_id: unit.id,
          role: 'owner',
          is_primary: true,
          full_name: result.owner.full_name,
          document_id: result.owner.document_id || null,
          phone: result.owner.phone || null,
          email: result.owner.email || null,
        });
        if (error) throw error;
      }

      if (result.hasTenant) {
        if (tenant) {
          const { error } = await supabase.from('residents').update({
            full_name: result.tenant.full_name,
            document_id: result.tenant.document_id || null,
            phone: result.tenant.phone || null,
            email: result.tenant.email || null,
          }).eq('id', tenant.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('residents').insert({
            unit_id: unit.id,
            role: 'tenant',
            is_primary: false,
            full_name: result.tenant.full_name,
            document_id: result.tenant.document_id || null,
            phone: result.tenant.phone || null,
            email: result.tenant.email || null,
          });
          if (error) throw error;
        }
      } else if (tenant) {
        const { error } = await supabase.from('residents').delete().eq('id', tenant.id);
        if (error) throw error;
      }

      const { error: payerRoleError } = await supabase.from('units').update({ payer_role: result.hasTenant ? result.payerRole : 'owner' }).eq('id', unit.id);
      if (payerRoleError) throw payerRoleError;

      const existingVehicleIds = unit.vehicles.map((v) => v.id);
      const keptVehicleIds = new Set(result.vehicles.filter((v) => v.id).map((v) => v.id as string));
      const removedVehicleIds = existingVehicleIds.filter((id) => !keptVehicleIds.has(id));
      if (removedVehicleIds.length > 0) {
        const { error } = await supabase.from('vehicles').delete().in('id', removedVehicleIds);
        if (error) throw error;
      }
      for (const v of result.vehicles) {
        if (v.id) {
          const { error } = await supabase.from('vehicles').update({ plate: v.plate, type: v.type || null, brand: v.brand || null, color: v.color || null }).eq('id', v.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('vehicles').insert({ unit_id: unit.id, plate: v.plate, type: v.type || null, brand: v.brand || null, color: v.color || null });
          if (error) throw error;
        }
      }

      const existingPetIds = unit.pets.map((p) => p.id);
      const keptPetIds = new Set(result.pets.filter((p) => p.id).map((p) => p.id as string));
      const removedPetIds = existingPetIds.filter((id) => !keptPetIds.has(id));
      if (removedPetIds.length > 0) {
        const { error } = await supabase.from('pets').delete().in('id', removedPetIds);
        if (error) throw error;
      }
      for (const p of result.pets) {
        if (p.id) {
          const { error } = await supabase.from('pets').update({ name: p.name, species: p.species || null, breed: p.breed || null }).eq('id', p.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('pets').insert({ unit_id: unit.id, name: p.name, species: p.species || null, breed: p.breed || null });
          if (error) throw error;
        }
      }

      setEditModal(false);
      onRefresh();
    } catch {
      setEditError('No se pudo guardar. Intenta de nuevo.');
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto animate-slide-up">
      {/* Back + header */}
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-ink-500 hover:text-ink-700 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Volver al directorio
      </button>

      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-xl font-bold">
              {unit.internal_id}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink-900">Apartamento {unit.internal_id}</h1>
              <p className="text-sm text-ink-500">{unit.tower?.name} · Piso {unit.floor} · {unit.area} m²</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isPazYSalvo ? (
              <Badge color="success" dot dotColor="bg-success-500">Paz y salvo</Badge>
            ) : currentInvoice?.status === 'overdue' ? (
              <Badge color="danger" dot dotColor="bg-danger-500">En mora</Badge>
            ) : (
              <Badge color="warning" dot dotColor="bg-warning-500">Saldo pendiente</Badge>
            )}
            <span className="text-xs text-ink-400">Coef. {unit.coefficient}</span>
            <Button onClick={openCostModal} disabled={isPazYSalvo} title={isPazYSalvo ? 'No hay saldo pendiente' : undefined}>
              <Send className="w-4 h-4" /> Generar link de cobro
            </Button>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('info')}
          className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === 'info' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
        >
          Datos del inmueble
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === 'payments' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
        >
          Historial de pagos
        </button>
      </div>

      {activeTab === 'info' && (
        <>
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => { setEditError(''); setEditModal(true); }}>
              <Pencil className="w-3.5 h-3.5" /> Editar
            </Button>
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
        </>
      )}

      {activeTab === 'payments' && (
        <div className="card p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h3 className="font-semibold text-ink-900">Historial de pagos</h3>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-ink-500">
                Filas por página
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="input !w-auto !py-1.5 text-xs"
                >
                  {[5, 15, 25, 35, 45, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <Button variant="secondary" size="sm" onClick={downloadPaymentHistory} disabled={sortedInvoices.length === 0}>
                <Download className="w-4 h-4" /> Descargar Excel
              </Button>
            </div>
          </div>

          {sortedInvoices.length === 0 ? (
            <EmptyState title="Sin historial de pagos" />
          ) : (
            <>
              <div className="overflow-x-auto scrollbar-thin">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-100">
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Mes</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Cuota Base</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Extras y Multas</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Descuento Pronto Pago</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Intereses Mora</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Total Cobrado</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Pagado</th>
                      <th className="text-center font-semibold text-ink-500 px-3 py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedInvoices.map((inv) => {
                      const meta = invoiceStatusMeta(inv.status);
                      const extras = invoiceExtras(inv);
                      return (
                        <tr key={inv.id} className="border-b border-ink-50">
                          <td className="px-3 py-2.5 text-ink-800 font-medium">{monthName(inv.period_month)} {inv.period_year}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">{formatCOP(invoiceCuotaBase(inv))}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">
                            {formatCOP(extras.total)}
                            {extras.concept && <span className="block text-[10px] text-ink-400">{extras.concept}</span>}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular text-success-600">{Number(inv.discount_applied) > 0 ? `-${formatCOP(inv.discount_applied)}` : formatCOP(0)}</td>
                          <td className="px-3 py-2.5 text-right tabular text-danger-600">{Number(inv.interest_applied) > 0 ? `+${formatCOP(inv.interest_applied)}` : formatCOP(0)}</td>
                          <td className="px-3 py-2.5 text-right tabular font-semibold text-ink-900">{formatCOP(inv.total)}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">{formatCOP(inv.amount_paid)}</td>
                          <td className="px-3 py-2.5 text-center"><Badge color={meta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{meta.label}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {sortedInvoices.length > pageSize && (
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-ink-100">
                  <p className="text-xs text-ink-400">Página {page} de {totalPages}</p>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}><ChevronLeft className="w-4 h-4" /></Button>
                    <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}><ChevronRight className="w-4 h-4" /></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <Modal
        open={costModal}
        onClose={() => setCostModal(false)}
        title="Generar link de cobro"
        subtitle={payer ? `${payer.full_name} · ${unit.payer_role === 'tenant' ? 'Arrendatario' : 'Propietario'}` : undefined}
        footer={
          !payer ? (
            <Button variant="secondary" onClick={() => setCostModal(false)}>Cerrar</Button>
          ) : costSent ? (
            <Button onClick={() => setCostModal(false)}><CheckCircle2 className="w-4 h-4" /> Listo</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setCostModal(false)}>Cancelar</Button>
              <Button
                onClick={async () => { setCostSending(true); await new Promise((r) => setTimeout(r, 1200)); setCostSending(false); setCostSent(true); }}
                disabled={costSending}
              >
                {costSending ? 'Enviando...' : <><Send className="w-4 h-4" /> Enviar</>}
              </Button>
            </>
          )
        }
      >
        {!payer ? (
          <p className="text-sm text-ink-600">Esta unidad no tiene un residente registrado para generar el cobro.</p>
        ) : costSent ? (
          <div className="text-center py-6">
            <div className="w-14 h-14 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-7 h-7 text-success-600" />
            </div>
            <p className="text-sm font-semibold text-ink-900">Link de cobro enviado</p>
            <p className="text-xs text-ink-500 mt-1">{payer.full_name} recibirá el link por WhatsApp</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">Nombre</label>
              <p className="text-sm font-medium text-ink-800 mt-1">{payer.full_name}</p>
            </div>
            <div>
              <label className="label">Teléfono</label>
              <input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Correo</label>
              <input value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Monto a cobrar</label>
              <p className="text-lg font-bold text-ink-900 tabular mt-1">{formatCOP(cobroAmount)}</p>
            </div>
          </div>
        )}
      </Modal>

      <EditUnitModal
        unit={unit}
        open={editModal}
        saving={editSaving}
        error={editError}
        onClose={() => setEditModal(false)}
        onSave={saveUnitEdits}
      />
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

function EditUnitModal({ unit, open, saving, error, onClose, onSave }: {
  unit: Unit & { residents: Resident[]; vehicles: Vehicle[]; pets: Pet[] };
  open: boolean;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (result: EditUnitFormResult) => void;
}) {
  const [ownerName, setOwnerName] = useState('');
  const [ownerDoc, setOwnerDoc] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [hasTenant, setHasTenant] = useState(false);
  const [tenantName, setTenantName] = useState('');
  const [tenantDoc, setTenantDoc] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [payerRole, setPayerRole] = useState<'owner' | 'tenant'>('owner');
  const [vehicles, setVehicles] = useState<VehicleFormRow[]>([]);
  const [pets, setPets] = useState<PetFormRow[]>([]);

  useEffect(() => {
    if (!open) return;
    const owner = unit.residents.find((r) => r.role === 'owner' && r.is_primary);
    const tenant = unit.residents.find((r) => r.role === 'tenant');
    setOwnerName(owner?.full_name || '');
    setOwnerDoc(owner?.document_id || '');
    setOwnerPhone(owner?.phone || '');
    setOwnerEmail(owner?.email || '');
    setHasTenant(!!tenant);
    setTenantName(tenant?.full_name || '');
    setTenantDoc(tenant?.document_id || '');
    setTenantPhone(tenant?.phone || '');
    setTenantEmail(tenant?.email || '');
    setPayerRole(unit.payer_role || 'owner');
    setVehicles(unit.vehicles.map((v) => ({ id: v.id, plate: v.plate, type: v.type, brand: v.brand, color: v.color })));
    setPets(unit.pets.map((p) => ({ id: p.id, name: p.name, species: p.species, breed: p.breed })));
  }, [open, unit]);

  function updateVehicle(index: number, field: keyof VehicleFormRow, value: string) {
    setVehicles((prev) => prev.map((v, i) => (i === index ? { ...v, [field]: value } : v)));
  }
  function updatePet(index: number, field: keyof PetFormRow, value: string) {
    setPets((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }

  const canSave = ownerName.trim().length > 0 && (!hasTenant || tenantName.trim().length > 0);

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title="Editar inmueble"
      subtitle={`Apartamento ${unit.internal_id}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button
            disabled={!canSave || saving}
            onClick={() => onSave({
              owner: { full_name: ownerName.trim(), document_id: ownerDoc.trim(), phone: ownerPhone.trim(), email: ownerEmail.trim() },
              hasTenant,
              tenant: { full_name: tenantName.trim(), document_id: tenantDoc.trim(), phone: tenantPhone.trim(), email: tenantEmail.trim() },
              payerRole,
              vehicles: vehicles
                .map((v) => ({ ...v, plate: v.plate.trim(), type: v.type.trim(), brand: v.brand.trim(), color: v.color.trim() }))
                .filter((v) => v.plate.length > 0),
              pets: pets
                .map((p) => ({ ...p, name: p.name.trim(), species: p.species.trim(), breed: p.breed.trim() }))
                .filter((p) => p.name.length > 0),
            })}
          >
            {saving ? 'Guardando...' : <><Check className="w-4 h-4" /> Guardar cambios</>}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-danger-50 border border-danger-200">
            <AlertCircle className="w-4 h-4 text-danger-600" />
            <p className="text-sm text-danger-700">{error}</p>
          </div>
        )}

        <div>
          <h4 className="text-sm font-semibold text-ink-900 mb-3">Propietario</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Nombre</label><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="input" /></div>
            <div><label className="label">Cédula</label><input value={ownerDoc} onChange={(e) => setOwnerDoc(e.target.value)} className="input" /></div>
            <div><label className="label">Teléfono</label><input value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} className="input" /></div>
            <div><label className="label">Correo</label><input value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="input" /></div>
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2.5 mb-3">
            <input type="checkbox" checked={hasTenant} onChange={(e) => setHasTenant(e.target.checked)} className="w-4 h-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500" />
            <span className="text-sm font-semibold text-ink-900">Esta unidad tiene arrendatario</span>
          </label>
          {hasTenant && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">Nombre</label><input value={tenantName} onChange={(e) => setTenantName(e.target.value)} className="input" /></div>
              <div><label className="label">Cédula</label><input value={tenantDoc} onChange={(e) => setTenantDoc(e.target.value)} className="input" /></div>
              <div><label className="label">Teléfono</label><input value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} className="input" /></div>
              <div><label className="label">Correo</label><input value={tenantEmail} onChange={(e) => setTenantEmail(e.target.value)} className="input" /></div>
            </div>
          )}
        </div>

        <div>
          <label className="label">Responsable de pago</label>
          <select
            value={hasTenant ? payerRole : 'owner'}
            onChange={(e) => setPayerRole(e.target.value as 'owner' | 'tenant')}
            disabled={!hasTenant}
            className="input disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <option value="owner">Propietario</option>
            <option value="tenant">Arrendatario</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-ink-900">Vehículos</h4>
            <Button variant="secondary" size="sm" onClick={() => setVehicles((prev) => [...prev, { plate: '', type: '', brand: '', color: '' }])}>
              <Plus className="w-3.5 h-3.5" /> Agregar vehículo
            </Button>
          </div>
          {vehicles.length === 0 ? (
            <p className="text-sm text-ink-400">Sin vehículos registrados</p>
          ) : (
            <div className="space-y-2">
              {vehicles.map((v, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-center p-2.5 rounded-xl bg-ink-50">
                  <input value={v.plate} onChange={(e) => updateVehicle(i, 'plate', e.target.value)} placeholder="Placa" className="input !py-2 text-sm" />
                  <input value={v.type} onChange={(e) => updateVehicle(i, 'type', e.target.value)} placeholder="Tipo" className="input !py-2 text-sm" />
                  <input value={v.brand} onChange={(e) => updateVehicle(i, 'brand', e.target.value)} placeholder="Marca" className="input !py-2 text-sm" />
                  <input value={v.color} onChange={(e) => updateVehicle(i, 'color', e.target.value)} placeholder="Color" className="input !py-2 text-sm" />
                  <button onClick={() => setVehicles((prev) => prev.filter((_, idx) => idx !== i))} className="p-2 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-ink-900">Mascotas</h4>
            <Button variant="secondary" size="sm" onClick={() => setPets((prev) => [...prev, { name: '', species: '', breed: '' }])}>
              <Plus className="w-3.5 h-3.5" /> Agregar mascota
            </Button>
          </div>
          {pets.length === 0 ? (
            <p className="text-sm text-ink-400">Sin mascotas registradas</p>
          ) : (
            <div className="space-y-2">
              {pets.map((p, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center p-2.5 rounded-xl bg-ink-50">
                  <input value={p.name} onChange={(e) => updatePet(i, 'name', e.target.value)} placeholder="Nombre" className="input !py-2 text-sm" />
                  <input value={p.species} onChange={(e) => updatePet(i, 'species', e.target.value)} placeholder="Especie" className="input !py-2 text-sm" />
                  <input value={p.breed} onChange={(e) => updatePet(i, 'breed', e.target.value)} placeholder="Raza" className="input !py-2 text-sm" />
                  <button onClick={() => setPets((prev) => prev.filter((_, idx) => idx !== i))} className="p-2 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
