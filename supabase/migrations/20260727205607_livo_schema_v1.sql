/*
# Livo - Property Management Platform Schema (Phase 1)

## Overview
Creates the full relational schema for Livo, a property management SaaS for
Colombian residential complexes (conjuntos residenciales). Models complexes,
towers, units, residents (owners + tenants), vehicles, pets, emergency
contacts, invoices with line items, payments, discount rules, common areas,
reservations, PQRS tickets, communications, WhatsApp message logs, and global
settings.

This is a single-tenant demo app (no sign-in screen), so all policies use
`TO anon, authenticated` with `USING (true)` — the data is intentionally shared
across the admin panel.

## New Tables
1. `complexes` — the residential complex (conjunto). One row for the demo.
2. `towers` — buildings/towers within a complex.
3. `units` — individual apartments/houses (inmuebles).
4. `residents` — people linked to a unit; role = owner (propietario) or tenant (arrendatario).
5. `vehicles` — vehicles registered to a unit.
6. `pets` — pets registered to a unit.
7. `emergency_contacts` — emergency contacts per unit.
8. `settings` — global financial settings per complex (mora rate, pronto pago rules).
9. `discount_rules` — early-payment discount rules per complex.
10. `common_areas` — reservable common areas (salón comunal, BBQ, cancha).
11. `reservations` — bookings of common areas by unit.
12. `invoices` — monthly billing statements (cuentas de cobro) per unit.
13. `invoice_items` — line items on an invoice (ordinaria, extraordinaria, multa).
14. `payments` — payments recorded against invoices.
15. `tickets` — PQRS (quejas, preguntas, reclamos, sugerencias).
16. `communications` — institutional announcements sent to residents.
17. `whatsapp_logs` — log of WhatsApp messages sent/attempted.

## Security
- RLS enabled on every table.
- All policies `TO anon, authenticated` with `USING (true)` / `WITH CHECK (true)`
  because this is a single-tenant admin panel with intentionally shared data.

## Notes
1. All monetary amounts stored as `numeric(14,2)` (COP).
2. `invoices.status` is derived but stored for quick filtering: pending / paid / overdue / partial.
3. `invoice_items.kind` enum: ordinary (cuota ordinaria), extraordinary (extraordinaria), fine (multa), other.
4. Interest on overdue invoices is calculated at read time from `settings.mora_rate_annual`
   (annual %, applied daily on outstanding balance) — not stored, to stay correct as days pass.
*/

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- complexes
-- ============================================================
CREATE TABLE IF NOT EXISTS complexes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  nit text,
  address text,
  city text DEFAULT 'Bogotá',
  admin_name text,
  admin_email text,
  admin_phone text,
  whatsapp_number text,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- settings (1:1 with complex via complex_id)
-- ============================================================
CREATE TABLE IF NOT EXISTS settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  mora_rate_annual numeric(6,3) NOT NULL DEFAULT 22.000, -- annual % (interés moratorio legal Colombia)
  ordinary_fee numeric(14,2) NOT NULL DEFAULT 0,
  due_day int NOT NULL DEFAULT 10, -- day of month the fee is due
  pronto_pago_enabled boolean NOT NULL DEFAULT true,
  pronto_pago_discount numeric(6,3) NOT NULL DEFAULT 5.000, -- % discount
  pronto_pago_days int NOT NULL DEFAULT 5, -- days before due date to qualify
  payment_gateway text DEFAULT 'Wompi',
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- towers
-- ============================================================
CREATE TABLE IF NOT EXISTS towers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  name text NOT NULL,
  floors int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- units (apartamentos / inmuebles)
-- ============================================================
CREATE TABLE IF NOT EXISTS units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tower_id uuid NOT NULL REFERENCES towers(id) ON DELETE CASCADE,
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  internal_id text NOT NULL, -- e.g. "101", "Apt 402"
  floor int DEFAULT 1,
  area numeric(8,2), -- m2
  coefficient numeric(8,4) DEFAULT 1.000, -- coeficiente de copropiedad
  created_at timestamptz DEFAULT now(),
  UNIQUE (tower_id, internal_id)
);

-- ============================================================
-- residents (propietarios / arrendatarios)
-- ============================================================
CREATE TABLE IF NOT EXISTS residents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  document_id text, -- cédula
  phone text,
  email text,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','tenant')),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- vehicles
-- ============================================================
CREATE TABLE IF NOT EXISTS vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  plate text,
  type text DEFAULT 'car', -- car / motorcycle
  brand text,
  color text,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- pets
-- ============================================================
CREATE TABLE IF NOT EXISTS pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name text NOT NULL,
  species text,
  breed text,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- emergency_contacts
-- ============================================================
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name text NOT NULL,
  relationship text,
  phone text,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- discount_rules (per complex, can have multiple)
-- ============================================================
CREATE TABLE IF NOT EXISTS discount_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  name text NOT NULL,
  discount_percent numeric(6,3) NOT NULL DEFAULT 5.000,
  days_before_due int NOT NULL DEFAULT 5,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- common_areas
-- ============================================================
CREATE TABLE IF NOT EXISTS common_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon text DEFAULT 'party',
  hourly_capacity boolean DEFAULT false,
  max_hours int DEFAULT 4,
  deposit numeric(14,2) DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- reservations
-- ============================================================
CREATE TABLE IF NOT EXISTS reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  common_area_id uuid NOT NULL REFERENCES common_areas(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  resident_name text,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled','completed')),
  notes text,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- invoices (cuentas de cobro)
-- ============================================================
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  period_month int NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  period_year int NOT NULL,
  due_date date NOT NULL,
  subtotal numeric(14,2) NOT NULL DEFAULT 0,
  discount_applied numeric(14,2) NOT NULL DEFAULT 0,
  interest_applied numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL DEFAULT 0,
  amount_paid numeric(14,2) NOT NULL DEFAULT 0,
  balance numeric(14,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','partial','overdue')),
  payment_link text,
  sent_via_whatsapp boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  UNIQUE (unit_id, period_month, period_year)
);

-- ============================================================
-- invoice_items
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('ordinary','extraordinary','fine','other')),
  concept text NOT NULL,
  amount numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- payments
-- ============================================================
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL,
  method text CHECK (method IN ('PSE','credit_card','nequi','daviplata','cash','transfer')),
  reference text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','failed')),
  receipt_sent boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- tickets (PQRS)
-- ============================================================
CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid REFERENCES units(id) ON DELETE SET NULL,
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('complaint','question','request','suggestion')),
  subject text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','resolved','closed')),
  priority text DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  submitted_by text,
  channel text DEFAULT 'whatsapp',
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- communications (comunicados)
-- ============================================================
CREATE TABLE IF NOT EXISTS communications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  channel text DEFAULT 'whatsapp',
  audience text DEFAULT 'all', -- all / owners / tenants
  status text DEFAULT 'draft' CHECK (status IN ('draft','sent','scheduled')),
  sent_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- whatsapp_logs
-- ============================================================
CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid REFERENCES units(id) ON DELETE SET NULL,
  phone text,
  template text, -- which template / flow
  body text,
  status text DEFAULT 'sent' CHECK (status IN ('sent','delivered','read','failed')),
  direction text DEFAULT 'outbound' CHECK (direction IN ('inbound','outbound')),
  created_at timestamptz DEFAULT now()
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_units_tower ON units(tower_id);
CREATE INDEX IF NOT EXISTS idx_residents_unit ON residents(unit_id);
CREATE INDEX IF NOT EXISTS idx_invoices_unit ON invoices(unit_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_reservations_area ON reservations(common_area_id);
CREATE INDEX IF NOT EXISTS idx_tickets_complex ON tickets(complex_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_unit ON whatsapp_logs(unit_id);

-- ============================================================
-- RLS — enable on all tables, anon+authenticated full access (single-tenant)
-- ============================================================
ALTER TABLE complexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE towers ENABLE ROW LEVEL SECURITY;
ALTER TABLE units ENABLE ROW LEVEL SECURITY;
ALTER TABLE residents ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE pets ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE discount_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE common_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_logs ENABLE ROW LEVEL SECURITY;

-- Helper to apply 4 CRUD policies to a table for anon+authenticated
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'complexes','settings','towers','units','residents','vehicles','pets',
    'emergency_contacts','discount_rules','common_areas','reservations',
    'invoices','invoice_items','payments','tickets','communications','whatsapp_logs'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "anon_select_%s" ON %I;', t, t);
    EXECUTE format('CREATE POLICY "anon_select_%s" ON %s FOR SELECT TO anon, authenticated USING (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_insert_%s" ON %I;', t, t);
    EXECUTE format('CREATE POLICY "anon_insert_%s" ON %s FOR INSERT TO anon, authenticated WITH CHECK (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_update_%s" ON %I;', t, t);
    EXECUTE format('CREATE POLICY "anon_update_%s" ON %s FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_delete_%s" ON %I;', t, t);
    EXECUTE format('CREATE POLICY "anon_delete_%s" ON %s FOR DELETE TO anon, authenticated USING (true);', t, t);
  END LOOP;
END $$;
