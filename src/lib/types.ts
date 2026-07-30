export interface Complex {
  id: string;
  name: string;
  nit: string;
  address: string;
  city: string;
  admin_name: string;
  admin_email: string;
  admin_phone: string;
  whatsapp_number: string;
}

export interface Settings {
  id: string;
  complex_id: string;
  mora_rate_annual: number;
  ordinary_fee: number;
  due_day: number;
  pronto_pago_enabled: boolean;
  pronto_pago_discount: number;
  pronto_pago_days: number;
  payment_gateway: string;
  nomenclature_pattern: string;
}

export interface Tower {
  id: string;
  complex_id: string;
  name: string;
  floors: number;
}

export interface Unit {
  id: string;
  tower_id: string;
  complex_id: string;
  internal_id: string;
  floor: number;
  area: number;
  coefficient: number;
  payer_role: 'owner' | 'tenant';
  tower?: Tower;
}

export interface Resident {
  id: string;
  unit_id: string;
  full_name: string;
  document_id: string;
  phone: string;
  email: string;
  role: 'owner' | 'tenant';
  is_primary: boolean;
}

export interface Vehicle {
  id: string;
  unit_id: string;
  plate: string;
  type: string;
  brand: string;
  color: string;
}

export interface Pet {
  id: string;
  unit_id: string;
  name: string;
  species: string;
  breed: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  kind: 'ordinary' | 'extraordinary' | 'fine' | 'other';
  concept: string;
  amount: number;
}

export interface Invoice {
  id: string;
  unit_id: string;
  complex_id: string;
  period_month: number;
  period_year: number;
  due_date: string;
  subtotal: number;
  discount_applied: number;
  interest_applied: number;
  total: number;
  amount_paid: number;
  balance: number;
  status: 'pending' | 'paid' | 'partial' | 'overdue';
  payment_link: string;
  sent_via_whatsapp: boolean;
  created_at: string;
  items?: InvoiceItem[];
  unit?: Unit;
}

export interface Payment {
  id: string;
  invoice_id: string;
  unit_id: string;
  amount: number;
  method: string;
  reference: string;
  paid_at: string;
  status: string;
  receipt_sent: boolean;
  invoice?: Invoice;
}

export interface CommonArea {
  id: string;
  complex_id: string;
  name: string;
  icon: string;
  max_hours: number;
  deposit: number;
  active: boolean;
}

export interface Reservation {
  id: string;
  common_area_id: string;
  unit_id: string;
  resident_name: string;
  start_time: string;
  end_time: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  notes: string;
  created_at: string;
  common_area?: CommonArea;
  unit?: Unit;
}

export interface Ticket {
  id: string;
  unit_id: string | null;
  complex_id: string;
  category: 'complaint' | 'question' | 'request' | 'suggestion';
  subject: string;
  description: string;
  status: 'new' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  submitted_by: string;
  channel: string;
  created_at: string;
  unit?: Unit;
}

export interface Communication {
  id: string;
  complex_id: string;
  title: string;
  body: string;
  channel: string;
  audience: string;
  status: 'draft' | 'sent' | 'scheduled';
  sent_at: string;
  created_at: string;
}

export interface WhatsAppLog {
  id: string;
  unit_id: string | null;
  phone: string;
  template: string;
  body: string;
  status: string;
  direction: string;
  created_at: string;
}

export interface UnitWithDetails extends Unit {
  tower?: Tower;
  residents?: Resident[];
  vehicles?: Vehicle[];
  pets?: Pet[];
  invoices?: Invoice[];
}

export interface Provider {
  id: string;
  complex_id: string;
  name: string;
  category: 'plumbing' | 'locksmith' | 'electrical' | 'security' | 'cleaning' | 'gas' | 'admin' | 'other';
  phone: string;
  notes: string;
  active: boolean;
  created_at: string;
}
