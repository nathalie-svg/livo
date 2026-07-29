-- # Livo - Providers table + Nomenclature settings
--
-- ## Overview
-- 1. Creates a `providers` table for the emergency/services directory (plomería,
--    cerrajería, electricidad, etc.) with WhatsApp quick-contact support.
-- 2. Adds `nomenclature_pattern` column to `settings` so the admin can configure
--    how unit names are formatted (e.g. "T{tower}-{unit}", "{tower} {unit}", or
--    just the unit number).
--
-- ## New Tables
-- - providers: id, complex_id, name, category, phone, notes, active, created_at
--
-- ## Modified Tables
-- - settings: adds nomenclature_pattern text column (default "{tower} {unit}")
--
-- ## Security
-- - RLS enabled on providers. Policies: TO anon, authenticated full CRUD.

-- ============================================================
-- providers
-- ============================================================
CREATE TABLE IF NOT EXISTS providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complex_id uuid NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('plumbing','locksmith','electrical','security','cleaning','gas','admin','other')),
  phone text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_providers_complex ON providers(complex_id);

-- ============================================================
-- settings: add nomenclature_pattern
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'settings' AND column_name = 'nomenclature_pattern') THEN
    ALTER TABLE settings ADD COLUMN nomenclature_pattern text NOT NULL DEFAULT '{tower} {unit}';
  END IF;
END $$;

-- ============================================================
-- RLS on providers
-- ============================================================
ALTER TABLE providers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_providers" ON providers;
CREATE POLICY "anon_select_providers" ON providers FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_providers" ON providers;
CREATE POLICY "anon_insert_providers" ON providers FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_providers" ON providers;
CREATE POLICY "anon_update_providers" ON providers FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_providers" ON providers;
CREATE POLICY "anon_delete_providers" ON providers FOR DELETE
  TO anon, authenticated USING (true);
