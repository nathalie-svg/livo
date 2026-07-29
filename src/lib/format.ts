export function formatCOP(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatCOPShort(amount: number): string {
  if (Math.abs(amount) >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(amount) >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (Math.abs(amount) >= 1_000) return `$${(amount / 1_000).toFixed(0)}K`;
  return `$${amount.toFixed(0)}`;
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

export function timeAgo(date: string | Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `hace ${days}d`;
  if (hours > 0) return `hace ${hours}h`;
  const mins = Math.floor(diff / 60_000);
  return `hace ${mins}m`;
}

export function monthName(month: number): string {
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return months[(month - 1) % 12] || '';
}

export function monthFullName(month: number): string {
  const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return months[(month - 1) % 12] || '';
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter((w) => w.length > 2 && !['de', 'del', 'la', 'los', 'las'].includes(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function daysUntil(date: string | Date): number {
  const diff = new Date(date).getTime() - Date.now();
  return Math.ceil(diff / 86_400_000);
}

export function isOverdue(dueDate: string | Date): boolean {
  return new Date(dueDate).getTime() < Date.now();
}

/**
 * Calculate daily interest on an overdue balance using the annual mora rate.
 * Returns the interest amount to add.
 */
export function calculateMoraInterest(balance: number, dueDate: string | Date, moraRateAnnual: number): number {
  const due = new Date(dueDate);
  const now = new Date();
  if (now <= due || balance <= 0) return 0;
  const daysOverdue = Math.floor((now.getTime() - due.getTime()) / 86_400_000);
  const dailyRate = moraRateAnnual / 100 / 365;
  return Math.round(balance * dailyRate * daysOverdue);
}

/**
 * Calculate pronto pago discount if the payment is made X days before the due date.
 */
export function calculateProntoPagoDiscount(subtotal: number, dueDate: string | Date, discountPercent: number, daysBefore: number): number {
  const due = new Date(dueDate);
  const now = new Date();
  const daysUntilDue = Math.ceil((due.getTime() - now.getTime()) / 86_400_000);
  if (daysUntilDue >= daysBefore) {
    return Math.round(subtotal * (discountPercent / 100));
  }
  return 0;
}

export function invoiceStatusMeta(status: string) {
  switch (status) {
    case 'paid':
      return { label: 'Paz y salvo', color: 'success', dot: 'bg-success-500' };
    case 'pending':
      return { label: 'Pendiente', color: 'warning', dot: 'bg-warning-500' };
    case 'partial':
      return { label: 'Pago parcial', color: 'accent', dot: 'bg-accent-500' };
    case 'overdue':
      return { label: 'En mora', color: 'danger', dot: 'bg-danger-500' };
    default:
      return { label: status, color: 'ink', dot: 'bg-ink-400' };
  }
}

export function ticketStatusMeta(status: string) {
  switch (status) {
    case 'new':
      return { label: 'Nuevo', color: 'accent', dot: 'bg-accent-500' };
    case 'in_progress':
      return { label: 'En proceso', color: 'warning', dot: 'bg-warning-500' };
    case 'resolved':
      return { label: 'Resuelto', color: 'success', dot: 'bg-success-500' };
    case 'closed':
      return { label: 'Cerrado', color: 'ink', dot: 'bg-ink-400' };
    default:
      return { label: status, color: 'ink', dot: 'bg-ink-400' };
  }
}

export function ticketCategoryMeta(cat: string) {
  switch (cat) {
    case 'complaint':
      return { label: 'Queja', icon: 'AlertTriangle' };
    case 'question':
      return { label: 'Pregunta', icon: 'HelpCircle' };
    case 'request':
      return { label: 'Solicitud', icon: 'FileText' };
    case 'suggestion':
      return { label: 'Sugerencia', icon: 'Lightbulb' };
    default:
      return { label: cat, icon: 'MessageSquare' };
  }
}

export function priorityMeta(priority: string) {
  switch (priority) {
    case 'urgent':
      return { label: 'Urgente', color: 'danger' };
    case 'high':
      return { label: 'Alta', color: 'warning' };
    case 'normal':
      return { label: 'Normal', color: 'accent' };
    case 'low':
      return { label: 'Baja', color: 'ink' };
    default:
      return { label: priority, color: 'ink' };
  }
}

export function paymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    PSE: 'PSE',
    credit_card: 'Tarjeta de crédito',
    nequi: 'Nequi',
    daviplata: 'Daviplata',
    cash: 'Efectivo',
    transfer: 'Transferencia',
  };
  return labels[method] || method;
}

export function providerCategoryMeta(cat: string): { label: string; icon: string } {
  const map: Record<string, { label: string; icon: string }> = {
    plumbing: { label: 'Plomería', icon: 'Wrench' },
    locksmith: { label: 'Cerrajería', icon: 'Key' },
    electrical: { label: 'Electricidad', icon: 'Zap' },
    security: { label: 'Seguridad', icon: 'ShieldCheck' },
    cleaning: { label: 'Aseo', icon: 'Sparkles' },
    gas: { label: 'Gas', icon: 'Flame' },
    admin: { label: 'Administración', icon: 'Building2' },
    other: { label: 'Otros', icon: 'Briefcase' },
  };
  return map[cat] || { label: cat, icon: 'Briefcase' };
}

export function sanitizePhone(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const clean = sanitizePhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function formatUnitName(pattern: string, towerName: string, internalId: string): string {
  return pattern
    .replace(/\{tower\}/g, towerName)
    .replace(/\{unit\}/g, internalId);
}
