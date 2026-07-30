import { useEffect, useState, useCallback } from 'react';
import {
  Building2, Plus, Edit2, Trash2, Home, Settings as SettingsIcon,
  Check, ChevronDown, ChevronRight, Layers,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import { isLocalComplex, localGetTowers, localUnitCount, localGetSettings, localGetUnits, localCreateTower, localUpdateTower, localDeleteTower, localCreateUnit, localSaveSettings } from '@/lib/localData';
import type { Tower, Unit, Settings as SettingsType } from '@/lib/types';
import { formatUnitName } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

export function Structure() {
  const [loading, setLoading] = useState(true);
  const [towers, setTowers] = useState<(Tower & { unit_count?: number })[]>([]);
  const [expandedTower, setExpandedTower] = useState<string | null>(null);
  const [towerUnits, setTowerUnits] = useState<Unit[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [towerModal, setTowerModal] = useState<{ open: boolean; editing?: Tower }>({ open: false });
  const [unitModal, setUnitModal] = useState<{ open: boolean; towerId?: string }>({ open: false });
  const [patternModal, setPatternModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Tower | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      const towerList = localGetTowers();
      setTowers(towerList.map((t) => ({ ...t, unit_count: localUnitCount(t.id) })));
      setSettings(localGetSettings());
      setLoading(false);
      return;
    }
    const [tRes, sRes] = await Promise.all([
      supabase.from('towers').select('*').eq('complex_id', COMPLEX_ID).order('name'),
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
    ]);
    const towerList = tRes.data || [];
    // Get unit counts per tower
    const counts = await Promise.all(
      towerList.map(async (t) => {
        const { count } = await supabase
          .from('units')
          .select('id', { count: 'exact', head: true })
          .eq('tower_id', t.id);
        return { ...t, unit_count: count || 0 };
      })
    );
    setTowers(counts);
    setSettings(sRes.data as unknown as SettingsType | null);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function loadUnits(towerId: string) {
    setUnitsLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setTowerUnits(localGetUnits(towerId));
      setUnitsLoading(false);
      return;
    }
    const { data } = await supabase
      .from('units')
      .select('*')
      .eq('tower_id', towerId)
      .order('internal_id');
    setTowerUnits(data || []);
    setUnitsLoading(false);
  }

  async function saveTower(name: string, floors: number, editingId?: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      if (editingId) localUpdateTower(editingId, name, floors);
      else localCreateTower(name, floors);
      setTowerModal({ open: false });
      load();
      return;
    }
    if (editingId) {
      await supabase.from('towers').update({ name, floors }).eq('id', editingId);
    } else {
      await supabase.from('towers').insert({ complex_id: COMPLEX_ID, name, floors });
    }
    setTowerModal({ open: false });
    load();
  }

  async function saveUnit(towerId: string, internalId: string, floor: number, area: number) {
    if (isLocalComplex(COMPLEX_ID)) {
      localCreateUnit(towerId, internalId, floor, area);
      setUnitModal({ open: false });
      loadUnits(towerId);
      load();
      return;
    }
    await supabase.from('units').insert({
      tower_id: towerId,
      complex_id: COMPLEX_ID,
      internal_id: internalId,
      floor,
      area,
      coefficient: 0.0035,
    });
    setUnitModal({ open: false });
    loadUnits(towerId);
    load();
  }

  async function deleteTower(towerId: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      localDeleteTower(towerId);
      setDeleteConfirm(null);
      setExpandedTower(null);
      load();
      return;
    }
    await supabase.from('towers').delete().eq('id', towerId);
    setDeleteConfirm(null);
    setExpandedTower(null);
    load();
  }

  async function savePattern(pattern: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localSaveSettings({ nomenclature_pattern: pattern }));
      setPatternModal(false);
      return;
    }
    if (settings) {
      await supabase.from('settings').update({ nomenclature_pattern: pattern }).eq('id', settings.id);
      setSettings({ ...settings, nomenclature_pattern: pattern });
    } else {
      const { data } = await supabase.from('settings').insert({ complex_id: COMPLEX_ID, nomenclature_pattern: pattern }).select().maybeSingle();
      if (data) setSettings(data as unknown as SettingsType);
    }
    setPatternModal(false);
  }

  const totalUnits = towers.reduce((s, t) => s + (t.unit_count || 0), 0);

  if (loading) return <LoadingState label="Cargando estructura física..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Estructura física y nomenclatura</h1>
          <p className="text-sm text-ink-500 mt-0.5">{towers.length} torres · {totalUnits} unidades registradas</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setPatternModal(true)}><SettingsIcon className="w-4 h-4" /> Nomenclatura</Button>
          <Button onClick={() => setTowerModal({ open: true })}><Plus className="w-4 h-4" /> Nueva torre</Button>
        </div>
      </div>

      {/* Nomenclature banner */}
      {settings && (
        <div className="card p-4 flex items-center gap-3 bg-brand-50/40 border-brand-200">
          <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center">
            <Layers className="w-5 h-5 text-brand-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink-800">Patrón de nomenclatura activo</p>
            <p className="text-xs text-ink-500">
              Ejemplo: <code className="px-1.5 py-0.5 rounded bg-white border border-ink-200 font-mono text-brand-700">{formatUnitName(settings.nomenclature_pattern, 'Torre 1', '104')}</code>
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setPatternModal(true)}>Cambiar</Button>
        </div>
      )}

      {/* Towers */}
      {towers.length === 0 ? (
        <EmptyState icon={<Building2 className="w-7 h-7" />} title="Sin torres registradas" description="Agrega la primera torre o etapa del conjunto" action={<Button onClick={() => setTowerModal({ open: true })}><Plus className="w-4 h-4" /> Agregar torre</Button>} />
      ) : (
        <div className="space-y-3">
          {towers.map((t) => (
            <div key={t.id} className="card overflow-hidden">
              <div
                className="flex items-center gap-3 p-4 cursor-pointer hover:bg-ink-50/50 transition-colors"
                onClick={() => {
                  if (expandedTower === t.id) {
                    setExpandedTower(null);
                  } else {
                    setExpandedTower(t.id);
                    loadUnits(t.id);
                  }
                }}
              >
                {expandedTower === t.id ? <ChevronDown className="w-4 h-4 text-ink-400" /> : <ChevronRight className="w-4 h-4 text-ink-400" />}
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-50 to-accent-100 flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-accent-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-ink-900">{t.name}</p>
                  <p className="text-xs text-ink-400">{t.floors} pisos · {t.unit_count || 0} unidades</p>
                </div>
                <Badge color="ink">{t.unit_count || 0} apts</Badge>
                <button
                  onClick={(e) => { e.stopPropagation(); setTowerModal({ open: true, editing: t }); }}
                  className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-600 transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); setDeleteConfirm(t); }}
                  className="p-1.5 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {expandedTower === t.id && (
                <div className="border-t border-ink-100 p-4 bg-ink-50/30 animate-slide-down">
                  {unitsLoading ? (
                    <div className="text-sm text-ink-400 py-4 text-center">Cargando unidades...</div>
                  ) : towerUnits.length === 0 ? (
                    <div className="text-center py-6">
                      <p className="text-sm text-ink-400 mb-3">Sin unidades en esta torre</p>
                      <Button size="sm" onClick={() => setUnitModal({ open: true, towerId: t.id })}><Plus className="w-4 h-4" /> Agregar unidad</Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-semibold text-ink-500 uppercase tracking-wide">{towerUnits.length} unidades</p>
                        <Button size="sm" variant="secondary" onClick={() => setUnitModal({ open: true, towerId: t.id })}><Plus className="w-3.5 h-3.5" /> Agregar</Button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                        {towerUnits.map((u) => (
                          <div key={u.id} className="p-2.5 rounded-lg bg-white border border-ink-100 text-center">
                            <Home className="w-4 h-4 text-ink-400 mx-auto mb-1" />
                            <p className="text-sm font-bold text-ink-800">{u.internal_id}</p>
                            <p className="text-[10px] text-ink-400">Piso {u.floor} · {u.area}m²</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tower modal */}
      <TowerModal
        open={towerModal.open}
        editing={towerModal.editing}
        onClose={() => setTowerModal({ open: false })}
        onSave={saveTower}
      />

      {/* Unit modal */}
      <UnitModal
        open={unitModal.open}
        towerName={towers.find((t) => t.id === unitModal.towerId)?.name || ''}
        pattern={settings?.nomenclature_pattern || '{tower} {unit}'}
        onClose={() => setUnitModal({ open: false })}
        onSave={(internalId, floor, area) => unitModal.towerId && saveUnit(unitModal.towerId, internalId, floor, area)}
      />

      {/* Pattern modal */}
      <PatternModal
        open={patternModal}
        currentPattern={settings?.nomenclature_pattern || '{tower} {unit}'}
        onClose={() => setPatternModal(false)}
        onSave={savePattern}
      />

      {/* Delete confirm */}
      <Modal
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Eliminar torre"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteConfirm(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deleteConfirm && deleteTower(deleteConfirm.id)}><Trash2 className="w-4 h-4" /> Eliminar</Button>
          </>
        }
      >
        <p className="text-sm text-ink-600">
          ¿Seguro que deseas eliminar <strong>{deleteConfirm?.name}</strong>? Se eliminarán también todas sus unidades, residentes y datos financieros asociados. Esta acción no se puede deshacer.
        </p>
      </Modal>
    </div>
  );
}

function TowerModal({ open, editing, onClose, onSave }: {
  open: boolean;
  editing?: Tower;
  onClose: () => void;
  onSave: (name: string, floors: number, editingId?: string) => void;
}) {
  const [name, setName] = useState('');
  const [floors, setFloors] = useState(8);

  useEffect(() => {
    if (open) {
      setName(editing?.name || '');
      setFloors(editing?.floors || 8);
    }
  }, [open, editing]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar torre' : 'Nueva torre'}
      subtitle="Define el nombre y número de pisos"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => name.trim() && onSave(name.trim(), floors, editing?.id)} disabled={!name.trim()}><Check className="w-4 h-4" /> Guardar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">Nombre de la torre o etapa</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Torre 1, Etapa A, Bloque C" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Número de pisos</label>
          <input type="number" min="1" max="100" value={floors} onChange={(e) => setFloors(Number(e.target.value))} className="input" />
        </div>
      </div>
    </Modal>
  );
}

function UnitModal({ open, towerName, pattern, onClose, onSave }: {
  open: boolean;
  towerName: string;
  pattern: string;
  onClose: () => void;
  onSave: (internalId: string, floor: number, area: number) => void;
}) {
  const [internalId, setInternalId] = useState('');
  const [floor, setFloor] = useState(1);
  const [area, setArea] = useState(72);

  useEffect(() => {
    if (open) {
      setInternalId('');
      setFloor(1);
      setArea(72);
    }
  }, [open]);

  const preview = internalId ? formatUnitName(pattern, towerName, internalId) : '';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Agregar unidad"
      subtitle={towerName ? `En ${towerName}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => internalId.trim() && onSave(internalId.trim(), floor, area)} disabled={!internalId.trim()}><Check className="w-4 h-4" /> Crear unidad</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">Identificador del inmueble</label>
          <input value={internalId} onChange={(e) => setInternalId(e.target.value)} placeholder="Ej: 101, 402, PH" className="input font-mono" autoFocus />
          {preview && (
            <p className="text-xs text-ink-400 mt-1.5">Se mostrará como: <span className="font-mono text-brand-700 font-semibold">{preview}</span></p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Piso</label>
            <input type="number" min="1" value={floor} onChange={(e) => setFloor(Number(e.target.value))} className="input" />
          </div>
          <div>
            <label className="label">Área (m²)</label>
            <input type="number" step="0.1" value={area} onChange={(e) => setArea(Number(e.target.value))} className="input" />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function PatternModal({ open, currentPattern, onClose, onSave }: {
  open: boolean;
  currentPattern: string;
  onClose: () => void;
  onSave: (pattern: string) => void;
}) {
  const [pattern, setPattern] = useState(currentPattern);

  useEffect(() => { setPattern(currentPattern); }, [currentPattern, open]);

  const presets = [
    { label: 'Torre + Apartamento', value: '{tower} {unit}', example: 'Torre 1 104' },
    { label: 'Prefijo T + Torre + Apto', value: 'T{tower}-{unit}', example: 'TTorre 1-104' },
    { label: 'Solo apartamento', value: '{unit}', example: '104' },
    { label: 'Torre · Apto', value: '{tower} · {unit}', example: 'Torre 1 · 104' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Patrón de nomenclatura"
      subtitle="Define cómo se nombran los inmuebles en todo el sistema"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onSave(pattern)} disabled={!pattern.trim()}><Check className="w-4 h-4" /> Aplicar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">Patrón personalizado</label>
          <input value={pattern} onChange={(e) => setPattern(e.target.value)} className="input font-mono" placeholder="{tower} {unit}" />
          <p className="text-xs text-ink-400 mt-1.5">Variables disponibles: <code className="text-brand-700">{'{tower}'}</code> y <code className="text-brand-700">{'{unit}'}</code></p>
        </div>

        <div>
          <label className="label">Vista previa</label>
          <div className="p-3 rounded-xl bg-ink-50 border border-ink-200">
            <p className="text-sm font-mono font-semibold text-brand-700">{formatUnitName(pattern, 'Torre 1', '104')}</p>
          </div>
        </div>

        <div>
          <label className="label">Plantillas rápidas</label>
          <div className="space-y-2">
            {presets.map((p) => (
              <button
                key={p.value}
                onClick={() => setPattern(p.value)}
                className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left ${pattern === p.value ? 'border-brand-400 bg-brand-50' : 'border-ink-200 hover:bg-ink-50'}`}
              >
                <div>
                  <p className="text-sm font-medium text-ink-800">{p.label}</p>
                  <p className="text-xs text-ink-400 font-mono">{p.example}</p>
                </div>
                {pattern === p.value && <Check className="w-4 h-4 text-brand-600" />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
