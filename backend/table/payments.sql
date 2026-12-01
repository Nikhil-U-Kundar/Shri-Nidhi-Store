-- Online payments: what the shopper is paying for, saved before they pay, so the
-- order can be created even if the browser closes after the money is taken.
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS payment_intents (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at          timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  gateway_order_id    varchar NOT NULL UNIQUE,
  gateway_payment_id  varchar,
  user_id             uuid REFERENCES users(id) ON DELETE SET NULL,
  amount_paise        integer NOT NULL,
  request             jsonb NOT NULL,
  status              varchar NOT NULL DEFAULT 'created',
  order_id            uuid REFERENCES orders(id) ON DELETE SET NULL,
  failure_reason      text NOT NULL DEFAULT '',
  CONSTRAINT payment_intents_status_valid CHECK (status IN ('created', 'placed', 'unfulfilled', 'refunded'))
);

-- Refunds. Written as changes so a table made from the earlier definition is upgraded too.
ALTER TABLE payment_intents ADD COLUMN IF NOT EXISTS refund_id varchar;
ALTER TABLE payment_intents ADD COLUMN IF NOT EXISTS refunded_at timestamptz;
ALTER TABLE payment_intents DROP CONSTRAINT IF EXISTS payment_intents_status_valid;
ALTER TABLE payment_intents ADD CONSTRAINT payment_intents_status_valid
  CHECK (status IN ('created', 'placed', 'unfulfilled', 'refunded'));
