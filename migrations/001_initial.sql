-- Design migration: NOT executed in the available environment.
BEGIN;
CREATE TABLE reorder (
 tenant_id text NOT NULL, id uuid NOT NULL, intent_key uuid NOT NULL,
 sku text NOT NULL, body jsonb NOT NULL, policy_version text NOT NULL,
 quote_expires_at timestamptz NOT NULL,
 state text NOT NULL CHECK(state IN ('PROPOSED','APPROVED','REJECTED','DISPATCHING','UNKNOWN','CONFIRMED','FAILED')),
 version bigint NOT NULL DEFAULT 0, approved_by text, approved_at timestamptz,
 first_dispatch_at timestamptz, lease_until timestamptz, receipt jsonb,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,intent_key)
);
CREATE UNIQUE INDEX one_active_reorder_per_sku ON reorder(tenant_id,sku)
 WHERE state IN ('PROPOSED','APPROVED','DISPATCHING','UNKNOWN');
CREATE TABLE reorder_attempt (
 tenant_id text NOT NULL, reorder_id uuid NOT NULL,
 attempt_no int NOT NULL CHECK(attempt_no>0), claim_version bigint NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 outcome text, evidence jsonb, PRIMARY KEY(tenant_id,reorder_id,attempt_no),
 FOREIGN KEY(tenant_id,reorder_id) REFERENCES reorder(tenant_id,id)
);
CREATE TABLE reorder_history (
 tenant_id text NOT NULL, reorder_id uuid NOT NULL, version bigint NOT NULL,
 from_state text NOT NULL,to_state text NOT NULL, actor text NOT NULL,
 reason text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,reorder_id,version),
 FOREIGN KEY(tenant_id,reorder_id) REFERENCES reorder(tenant_id,id)
);
CREATE TABLE outbox (
 event_id uuid PRIMARY KEY, tenant_id text NOT NULL,reorder_id uuid NOT NULL,
 event_type text NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),published_at timestamptz,
 UNIQUE(tenant_id,reorder_id,event_type),
 FOREIGN KEY(tenant_id,reorder_id) REFERENCES reorder(tenant_id,id)
);
CREATE TABLE incoming_reservation (
 tenant_id text NOT NULL,reorder_id uuid NOT NULL,sku text NOT NULL,
 grams bigint NOT NULL CHECK(grams>0),received_at timestamptz,
 PRIMARY KEY(tenant_id,reorder_id),
 FOREIGN KEY(tenant_id,reorder_id) REFERENCES reorder(tenant_id,id)
);
COMMIT;
