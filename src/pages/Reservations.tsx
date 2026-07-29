import { useEffect, useState, useCallback } from 'react';
import {
  CalendarDays, Plus, Clock, Check, X, ChevronLeft, ChevronRight,
  PartyPopper, UtensilsCrossed, Trophy, CircleDot,
} from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Reservation, CommonArea, Unit } from '@/lib/types';
import { formatDateTime, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

const iconMap: Record<string, typeof PartyPopper> = {
  party: PartyPopper,
  utensils: UtensilsCrossed,
  trophy: Trophy,
  volleyball: CircleDot,
};

export function Reservations() {
  const [loading, setLoading] = useState(true);
  const [reservations, setReservations] = useState<(Reservation & { common_area: CommonArea; unit: Unit })[]>([]);
  const [areas, setAreas] = useState<CommonArea[]>([]);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [newModal, setNewModal] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: areaData } = await supabase
      .from('common_areas')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .eq('active', true);
    const areaIds = (areaData || []).map((a) => a.id);
    const { data: resData } = areaIds.length
      ? await supabase
          .from('reservations')
          .select('*, common_area:common_areas(*), unit:units(*)')
          .in('common_area_id', areaIds)
          .order('start_time', { ascending: true })
      : { data: [] as (Reservation & { common_area: CommonArea; unit: Unit })[] };
    setAreas(areaData || []);
    setReservations(resData as unknown as (Reservation & { common_area: CommonArea; unit: Unit })[] || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = selectedArea === 'all' ? reservations : reservations.filter((r) => r.common_area_id === selectedArea);
  const upcoming = filtered.filter((r) => new Date(r.start_time) >= new Date() && r.status !== 'cancelled');
  const past = filtered.filter((r) => new Date(r.start_time) < new Date() || r.status === 'cancelled');

  if (loading) return <LoadingState label="Cargando reservas..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Reservas de zonas comunes</h1>
          <p className="text-sm text-ink-500 mt-0.5">Calendario y gestión de bloqueos</p>
        </div>
        <Button onClick={() => setNewModal(true)}><Plus className="w-4 h-4" /> Nueva reserva</Button>
      </div>

      {/* Area cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {areas.map((a) => {
          const Icon = iconMap[a.icon] || CalendarDays;
          const count = reservations.filter((r) => r.common_area_id === a.id && new Date(r.start_time) >= new Date() && r.status !== 'cancelled').length;
          return (
            <button
              key={a.id}
              onClick={() => setSelectedArea(selectedArea === a.id ? 'all' : a.id)}
              className={`card card-hover p-4 text-left transition-all ${selectedArea === a.id ? 'ring-2 ring-brand-500' : ''}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-brand-600" />
                </div>
                <Badge color="ink">{count}</Badge>
              </div>
              <p className="text-sm font-semibold text-ink-900">{a.name}</p>
              <p className="text-xs text-ink-400">Máx {a.max_hours}h · Dep. ${a.deposit.toLocaleString('es-CO')}</p>
            </button>
          );
        })}
      </div>

      {/* Filter toggle */}
      <div className="flex items-center gap-2">
        <button onClick={() => setView('list')} className={`px-3 py-2 rounded-lg text-sm font-medium ${view === 'list' ? 'bg-ink-900 text-white' : 'bg-white border border-ink-200 text-ink-600'}`}>Lista</button>
        <button onClick={() => setView('calendar')} className={`px-3 py-2 rounded-lg text-sm font-medium ${view === 'calendar' ? 'bg-ink-900 text-white' : 'bg-white border border-ink-200 text-ink-600'}`}>Calendario</button>
        {selectedArea !== 'all' && (
          <button onClick={() => setSelectedArea('all')} className="text-xs text-brand-600 hover:underline ml-2">Quitar filtro</button>
        )}
      </div>

      {view === 'calendar' ? (
        <CalendarView reservations={filtered} currentMonth={currentMonth} onPrev={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))} onNext={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))} />
      ) : (
        <div className="space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-ink-700 mb-2">Próximas reservas ({upcoming.length})</h3>
            {upcoming.length === 0 ? (
              <EmptyState icon={<CalendarDays className="w-7 h-7" />} title="Sin reservas próximas" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {upcoming.map((r) => <ReservationCard key={r.id} reservation={r} onUpdate={load} />)}
              </div>
            )}
          </div>
          {past.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink-700 mb-2">Historial ({past.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {past.slice(0, 10).map((r) => <ReservationCard key={r.id} reservation={r} onUpdate={load} />)}
              </div>
            </div>
          )}
        </div>
      )}

      <Modal open={newModal} onClose={() => setNewModal(false)} title="Nueva reserva" subtitle="Selecciona zona, fecha y unidad" footer={<><Button variant="secondary" onClick={() => setNewModal(false)}>Cancelar</Button><Button onClick={() => setNewModal(false)}><Check className="w-4 h-4" /> Crear reserva</Button></>}>
        <div className="space-y-4">
          <div>
            <label className="label">Zona común</label>
            <select className="input">{areas.map((a) => <option key={a.id} value={a.id}>{a.name} (máx {a.max_hours}h)</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Fecha</label><input type="date" className="input" /></div>
            <div><label className="label">Hora inicio</label><input type="time" className="input" /></div>
          </div>
          <div><label className="label">Unidad</label><input placeholder="Ej: 101" className="input" /></div>
          <div><label className="label">Notas</label><textarea className="input" rows={2} placeholder="Observaciones..." /></div>
        </div>
      </Modal>
    </div>
  );
}

function ReservationCard({ reservation, onUpdate }: { reservation: Reservation & { common_area: CommonArea; unit: Unit }; onUpdate: () => void }) {
  const statusColors = {
    pending: { color: 'warning' as const, label: 'Pendiente' },
    confirmed: { color: 'success' as const, label: 'Confirmada' },
    completed: { color: 'ink' as const, label: 'Completada' },
    cancelled: { color: 'danger' as const, label: 'Cancelada' },
  };
  const meta = statusColors[reservation.status];
  const Icon = iconMap[reservation.common_area.icon] || CalendarDays;

  async function updateStatus(status: string) {
    await supabase.from('reservations').update({ status }).eq('id', reservation.id);
    onUpdate();
  }

  return (
    <div className="card p-4">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-brand-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-ink-900">{reservation.resident_name}</p>
          <p className="text-xs text-ink-400">{reservation.common_area.name} · Apt {reservation.unit?.internal_id}</p>
        </div>
        <Badge color={meta.color}>{meta.label}</Badge>
      </div>
      <div className="flex items-center gap-2 text-xs text-ink-500 mb-3">
        <Clock className="w-3.5 h-3.5" />
        {formatDateTime(reservation.start_time)} — {new Date(reservation.end_time).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
      </div>
      {reservation.notes && <p className="text-xs text-ink-500 mb-3 italic">"{reservation.notes}"</p>}
      {reservation.status === 'pending' && (
        <div className="flex gap-2">
          <Button size="sm" variant="primary" onClick={() => updateStatus('confirmed')}><Check className="w-3.5 h-3.5" /> Confirmar</Button>
          <Button size="sm" variant="secondary" onClick={() => updateStatus('cancelled')}><X className="w-3.5 h-3.5" /> Rechazar</Button>
        </div>
      )}
    </div>
  );
}

function CalendarView({ reservations, currentMonth, onPrev, onNext }: {
  reservations: (Reservation & { common_area: CommonArea })[];
  currentMonth: Date;
  onPrev: () => void;
  onNext: () => void;
}) {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
  const days = Array.from({ length: lastDay.getDate() }, (_, i) => i + 1);
  const blanks = Array.from({ length: startWeekday }, () => null);

  const resByDay = reservations.reduce<Record<number, typeof reservations>>((acc, r) => {
    const d = new Date(r.start_time);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const day = d.getDate();
      if (!acc[day]) acc[day] = [];
      acc[day].push(r);
    }
    return acc;
  }, {});

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-ink-900 capitalize">{currentMonth.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}</h3>
        <div className="flex gap-1">
          <button onClick={onPrev} className="p-2 rounded-lg hover:bg-ink-100 text-ink-500"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={onNext} className="p-2 rounded-lg hover:bg-ink-100 text-ink-500"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 mb-2">
        {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map((d) => (
          <div key={d} className="text-center text-[10px] font-semibold text-ink-400 uppercase">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {blanks.map((_, i) => <div key={`b-${i}`} className="aspect-square rounded-lg bg-ink-50/50" />)}
        {days.map((day) => {
          const dayRes = resByDay[day] || [];
          const isToday = new Date().toDateString() === new Date(year, month, day).toDateString();
          return (
            <div key={day} className={`aspect-square rounded-lg border p-1 flex flex-col gap-0.5 ${isToday ? 'border-brand-400 bg-brand-50/30' : 'border-ink-100'}`}>
              <span className={`text-[10px] font-semibold ${isToday ? 'text-brand-700' : 'text-ink-500'}`}>{day}</span>
              <div className="flex-1 flex flex-col gap-0.5 overflow-hidden">
                {dayRes.slice(0, 2).map((r) => (
                  <div key={r.id} className="text-[8px] px-1 py-0.5 rounded bg-brand-100 text-brand-700 truncate">{r.common_area.name}</div>
                ))}
                {dayRes.length > 2 && <span className="text-[8px] text-ink-400">+{dayRes.length - 2}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
