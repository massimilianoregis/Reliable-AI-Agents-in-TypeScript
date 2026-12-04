-- Disposable lab: replay contract is trusted and frozen at proposal creation.
ALTER TABLE reorder ADD COLUMN replay_contract jsonb,
 ADD COLUMN replay_until timestamptz;
