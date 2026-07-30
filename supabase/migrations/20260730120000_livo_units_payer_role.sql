-- # Livo - Payer role on units
--
-- ## Overview
-- Adds `payer_role` to `units`, marking whether the owner or the tenant is
-- the contact responsible for paying administration fees on that unit.
-- Defaults to 'owner' for all existing and future units — most units don't
-- have a tenant, and when they do, the owner remains the default payer
-- until an admin explicitly changes it from the unit's edit form.
--
-- ## Modified Tables
-- - units: adds payer_role text column (default 'owner', check constraint
--   'owner' | 'tenant')
--
-- ## Security
-- No RLS changes. Existing permissive policies on `units` already cover
-- the new column.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'units' AND column_name = 'payer_role') THEN
    ALTER TABLE units ADD COLUMN payer_role text NOT NULL DEFAULT 'owner';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'units_payer_role_check') THEN
    ALTER TABLE units ADD CONSTRAINT units_payer_role_check CHECK (payer_role IN ('owner', 'tenant'));
  END IF;
END $$;
