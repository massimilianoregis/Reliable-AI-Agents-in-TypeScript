-- Apply to a SEPARATE supplier database, not the restaurant database.
-- Design migration: not executed in the available environment.
CREATE TABLE supplier_order (
 customer_id text NOT NULL,intent_key uuid NOT NULL,body jsonb NOT NULL,
 receipt_id uuid NOT NULL UNIQUE, PRIMARY KEY(customer_id,intent_key)
);
