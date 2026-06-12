-- TRADEBRIDGE migration 0002 — one position row per (strategy_id, symbol).
--
-- The paper broker keeps a single position per strategy+symbol. A UNIQUE
-- constraint makes that an invariant the database enforces, lets the broker
-- upsert with INSERT ... ON CONFLICT, and prevents duplicate position rows when
-- fills race across concurrent executor transactions.
DO $$ BEGIN
  ALTER TABLE positions
    ADD CONSTRAINT positions_strategy_id_symbol_key UNIQUE (strategy_id, symbol);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
