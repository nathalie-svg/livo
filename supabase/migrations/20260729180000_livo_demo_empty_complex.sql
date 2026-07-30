-- NEVER APPLIED / SUPERSEDED: this migration was deliberately never run against
-- the real Supabase project. The empty demo account now uses src/lib/localData.ts
-- (browser localStorage) instead, per a later decision to avoid touching Supabase.
--
-- # Livo - Demo login support: settings uniqueness + empty demo complex
--
-- ## Overview
-- 1. Adds a UNIQUE constraint on settings.complex_id — the table was always
--    meant to be 1:1 with a complex (see comment in the base migration) but
--    never had this enforced. Required so `.upsert(..., { onConflict:
--    'complex_id' })` can be used safely (a double-click on "Guardar" must
--    not create two settings rows for the same complex).
-- 2. Seeds a second, deliberately empty `complexes` row used by the demo
--    login's "empty account" — no towers/units/residents/settings/etc. are
--    inserted for it; that emptiness is the point.
--
-- ## Security
-- No RLS changes. Existing permissive policies already cover the new row.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'settings_complex_id_key'
  ) THEN
    ALTER TABLE settings ADD CONSTRAINT settings_complex_id_key UNIQUE (complex_id);
  END IF;
END $$;

INSERT INTO complexes (id, name, city)
VALUES ('c2000000-0000-0000-0000-000000000002', 'Conjunto nuevo (demo)', 'Bogotá')
ON CONFLICT (id) DO NOTHING;
