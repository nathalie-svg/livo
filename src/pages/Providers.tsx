import { useEffect, useState, useCallback } from 'react';
import {
  Wrench, Key, Zap, ShieldCheck, Sparkles, Flame, Building2, Briefcase,
  Plus, Search, Phone, MessageCircle, Edit2, Trash2, ExternalLink, Check,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Provider } from '@/lib/types';
import { providerCategoryMeta, buildWhatsAppLink } from '@/lib/format';
import { isLocalComplex, localGetProviders, localCreateProvider, localUpdateProvider, localDeleteProvider } from '@/lib/localData';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

const categoryIcons: Record<string, typeof Wrench> = {
  Wrench: Wrench,
  Key: Key,
  Zap: Zap,
  ShieldCheck: ShieldCheck,
  Sparkles: Sparkles,
  Flame: Flame,
  Building2: Building2,
  Briefcase: Briefcase,
};

const categoryColors: Record<string, 'brand' | 'accent' | 'warning' | 'danger' | 'ink' | 'success'> = {
  plumbing: 'accent',
  locksmith: 'warning',
  electrical: 'warning',
  security: 'danger',
  cleaning: 'success',
  gas: 'danger',
  admin: 'brand',
  other: 'ink',
};

export function Providers() {
  const [loading, setLoading] = useState(true);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [editModal, setEditModal] = useState<{ open: boolean; editing?: Provider }>({ open: false });
  const [deleteConfirm, setDeleteConfirm] = useState<Provider | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setProviders(localGetProviders());
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('providers')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .order('category')
      .order('name');
    setProviders(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function saveProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>, editingId?: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      if (editingId) localUpdateProvider(editingId, p);
      else localCreateProvider(p);
      setEditModal({ open: false });
      load();
      return;
    }
    if (editingId) {
      await supabase.from('providers').update({
        name: p.name, category: p.category, phone: p.phone, notes: p.notes, active: p.active,
      }).eq('id', editingId);
    } else {
      await supabase.from('providers').insert({ ...p, complex_id: COMPLEX_ID });
    }
    setEditModal({ open: false });
    load();
  }

  async function deleteProvider(id: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      localDeleteProvider(id);
      setDeleteConfirm(null);
      load();
      return;
    }
    await supabase.from('providers').delete().eq('id', id);
    setDeleteConfirm(null);
    load();
  }

  const filtered = providers.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.phone?.includes(q) || p.notes?.toLowerCase().includes(q);
  });

  const categories = ['plumbing','locksmith','electrical','security','cleaning','gas','admin','other'];

  if (loading) return <LoadingState label="Cargando proveedores..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Proveedores y servicios de emergencia</h1>
          <p className="text-sm text-ink-500 mt-0.5">{providers.length} contactos registrados · Contacto directo por WhatsApp</p>
        </div>
        <Button onClick={() => setEditModal({ open: true })}><Plus className="w-4 h-4" /> Nuevo proveedor</Button>
      </div>

      {/* Category chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setCategoryFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${categoryFilter === 'all' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
        >
          Todos ({providers.length})
        </button>
        {categories.map((cat) => {
          const meta = providerCategoryMeta(cat);
          const count = providers.filter((p) => p.category === cat).length;
          if (count === 0) return null;
          return (
            <button
              key={cat}
              onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
              className={`px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${categoryFilter === cat ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
            >
              {meta.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre, teléfono o notas..." className="input pl-10" />
      </div>

      {/* Provider grid */}
      {filtered.length === 0 ? (
        <EmptyState icon={<Briefcase className="w-7 h-7" />} title="Sin proveedores" description="Agrega el primer contacto de servicios" action={<Button onClick={() => setEditModal({ open: true })}><Plus className="w-4 h-4" /> Agregar proveedor</Button>} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((p) => {
            const meta = providerCategoryMeta(p.category);
            const Icon = categoryIcons[meta.icon] || Briefcase;
            const color = categoryColors[p.category] || 'ink';
            const waLink = p.phone ? buildWhatsAppLink(p.phone, `Hola ${p.name}, le escribimos de la administración del Conjunto Livo para solicitar servicio de ${meta.label.toLowerCase()}.`) : '';

            return (
              <div key={p.id} className="card card-hover p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-${color}-50 text-${color}-600`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-ink-900 truncate">{p.name}</p>
                    <Badge color={color} className="mt-0.5">{meta.label}</Badge>
                  </div>
                  <button
                    onClick={() => setEditModal({ open: true, editing: p })}
                    className="p-1.5 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-600 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(p)}
                    className="p-1.5 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {p.phone && (
                  <div className="flex items-center gap-2 text-sm text-ink-600 mb-2">
                    <Phone className="w-3.5 h-3.5 text-ink-400" />
                    <span className="font-mono">{p.phone}</span>
                  </div>
                )}

                {p.notes && (
                  <p className="text-xs text-ink-500 mb-3 line-clamp-2">{p.notes}</p>
                )}

                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#25D366] text-white text-sm font-semibold hover:bg-[#1da851] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Contactar por WhatsApp
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit modal */}
      <ProviderModal
        open={editModal.open}
        editing={editModal.editing}
        onClose={() => setEditModal({ open: false })}
        onSave={saveProvider}
      />

      {/* Delete confirm */}
      <Modal
        open={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Eliminar proveedor"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteConfirm(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => deleteConfirm && deleteProvider(deleteConfirm.id)}><Trash2 className="w-4 h-4" /> Eliminar</Button>
          </>
        }
      >
        <p className="text-sm text-ink-600">¿Seguro que deseas eliminar a <strong>{deleteConfirm?.name}</strong> del directorio de proveedores?</p>
      </Modal>
    </div>
  );
}

function ProviderModal({ open, editing, onClose, onSave }: {
  open: boolean;
  editing?: Provider;
  onClose: () => void;
  onSave: (p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>, editingId?: string) => void;
}) {
  const [form, setForm] = useState({
    name: '', category: 'plumbing' as Provider['category'], phone: '', notes: '', active: true,
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: editing?.name || '',
        category: editing?.category || 'plumbing',
        phone: editing?.phone || '',
        notes: editing?.notes || '',
        active: editing?.active ?? true,
      });
    }
  }, [open, editing]);

  const categories = [
    { value: 'plumbing', label: 'Plomería' },
    { value: 'locksmith', label: 'Cerrajería' },
    { value: 'electrical', label: 'Electricidad' },
    { value: 'security', label: 'Seguridad' },
    { value: 'cleaning', label: 'Aseo' },
    { value: 'gas', label: 'Gas' },
    { value: 'admin', label: 'Administración' },
    { value: 'other', label: 'Otros' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar proveedor' : 'Nuevo proveedor'}
      subtitle="Contacto de servicios para el conjunto"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => form.name.trim() && onSave(form, editing?.id)} disabled={!form.name.trim()}><Check className="w-4 h-4" /> Guardar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">Nombre del profesional o empresa</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Plomería El Goteo SAS" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Categoría</label>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Provider['category'] })} className="input">
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Teléfono de contacto</label>
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+57 310 456 7890" className="input font-mono" />
        </div>
        <div>
          <label className="label">Notas internas (horarios, restricciones)</label>
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Ej: Servicio 24 horas. Zona norte." className="input resize-none" />
        </div>
        {form.phone && (
          <div className="p-3 rounded-xl bg-[#25D366]/10 border border-[#25D366]/30">
            <p className="text-xs font-semibold text-[#1da851] mb-1">Vista previa del mensaje de WhatsApp:</p>
            <p className="text-xs text-ink-600 italic">"Hola {form.name || '[Nombre]'}, le escribimos de la administración del Conjunto Livo para solicitar servicio de {providerCategoryMeta(form.category).label.toLowerCase()}."</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
