-- Apply to a SEPARATE supplier database, not the restaurant database.
-- Teaching migration used by the disposable PostgreSQL lab.
CREATE TABLE supplier_order (
 customer_id text NOT NULL,intent_key uuid NOT NULL,body jsonb NOT NULL,
 receipt_id uuid NOT NULL UNIQUE, PRIMARY KEY(customer_id,intent_key)
);
