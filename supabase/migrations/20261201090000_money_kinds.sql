-- New ledger entries: a purchase paid through the payment service, a manual adjustment by an admin.
-- Added apart: a new enum value can only be used once committed.
alter type public.credit_transaction_kind add value if not exists 'purchase';
alter type public.credit_transaction_kind add value if not exists 'adjustment';
