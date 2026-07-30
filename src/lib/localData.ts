import { EMPTY_DEMO_COMPLEX_ID } from '@/lib/auth';
import type { Tower, Unit, Provider, Complex, Settings as SettingsType } from '@/lib/types';

const STORAGE_KEY = 'livo_local_data';

interface LocalStore {
  towers: Tower[];
  units: Unit[];
  providers: Provider[];
  settings: SettingsType | null;
  complex: Complex | null;
}

const DEFAULT_SETTINGS_FIELDS: Omit<SettingsType, 'id' | 'complex_id'> = {
  mora_rate_annual: 22,
  ordinary_fee: 0,
  due_day: 10,
  pronto_pago_enabled: true,
  pronto_pago_discount: 5,
  pronto_pago_days: 5,
  payment_gateway: 'Wompi',
  nomenclature_pattern: '{tower} {unit}',
};

function emptyStore(): LocalStore {
  return { towers: [], units: [], providers: [], settings: null, complex: null };
}

function readStore(): LocalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...emptyStore(), ...JSON.parse(raw) } : emptyStore();
  } catch {
    return emptyStore();
  }
}

function writeStore(store: LocalStore) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function isLocalComplex(complexId: string): boolean {
  return complexId === EMPTY_DEMO_COMPLEX_ID;
}

function newId(): string {
  return crypto.randomUUID();
}

export function localGetTowers(): Tower[] {
  return readStore().towers;
}

export function localCreateTower(name: string, floors: number): Tower {
  const store = readStore();
  const tower: Tower = { id: newId(), complex_id: EMPTY_DEMO_COMPLEX_ID, name, floors };
  store.towers.push(tower);
  writeStore(store);
  return tower;
}

export function localUpdateTower(id: string, name: string, floors: number): void {
  const store = readStore();
  store.towers = store.towers.map((t) => (t.id === id ? { ...t, name, floors } : t));
  writeStore(store);
}

export function localDeleteTower(id: string): void {
  const store = readStore();
  store.towers = store.towers.filter((t) => t.id !== id);
  store.units = store.units.filter((u) => u.tower_id !== id);
  writeStore(store);
}

export function localGetUnits(towerId: string): Unit[] {
  return readStore().units.filter((u) => u.tower_id === towerId);
}

export function localUnitCount(towerId: string): number {
  return localGetUnits(towerId).length;
}

export function localCreateUnit(towerId: string, internalId: string, floor: number, area: number): Unit {
  const store = readStore();
  const unit: Unit = {
    id: newId(),
    tower_id: towerId,
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    internal_id: internalId,
    floor,
    area,
    coefficient: 0.0035,
    payer_role: 'owner',
  };
  store.units.push(unit);
  writeStore(store);
  return unit;
}

export function localGetProviders(): Provider[] {
  return readStore().providers;
}

export function localCreateProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>): Provider {
  const store = readStore();
  const provider: Provider = {
    ...p,
    id: newId(),
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    created_at: new Date().toISOString(),
  };
  store.providers.push(provider);
  writeStore(store);
  return provider;
}

export function localUpdateProvider(id: string, patch: Partial<Provider>): void {
  const store = readStore();
  store.providers = store.providers.map((p) => (p.id === id ? { ...p, ...patch } : p));
  writeStore(store);
}

export function localDeleteProvider(id: string): void {
  const store = readStore();
  store.providers = store.providers.filter((p) => p.id !== id);
  writeStore(store);
}

export function localGetSettings(): SettingsType {
  const store = readStore();
  if (store.settings) return store.settings;
  const created: SettingsType = {
    id: newId(),
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    ...DEFAULT_SETTINGS_FIELDS,
  };
  store.settings = created;
  writeStore(store);
  return created;
}

export function localSaveSettings(patch: Partial<SettingsType>): SettingsType {
  const current = localGetSettings();
  const updated: SettingsType = { ...current, ...patch };
  const store = readStore();
  store.settings = updated;
  writeStore(store);
  return updated;
}

const DEFAULT_COMPLEX_FIELDS: Omit<Complex, 'id'> = {
  name: '',
  nit: '',
  address: '',
  city: '',
  admin_name: '',
  admin_email: '',
  admin_phone: '',
  whatsapp_number: '',
};

export function localGetComplex(): Complex {
  const store = readStore();
  if (store.complex) return store.complex;
  const created: Complex = { id: EMPTY_DEMO_COMPLEX_ID, ...DEFAULT_COMPLEX_FIELDS };
  store.complex = created;
  writeStore(store);
  return created;
}

export function localSaveComplex(patch: Partial<Complex>): Complex {
  const current = localGetComplex();
  const updated: Complex = { ...current, ...patch };
  const store = readStore();
  store.complex = updated;
  writeStore(store);
  return updated;
}
