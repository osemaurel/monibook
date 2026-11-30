-- The credit history names what was bought: a purchase shows its pack, an adjustment its kind.
-- Columns are only added at the end, so the view keeps its shape for existing readers.

create or replace view public.credit_history
with (security_invoker = true)
as
with ledger as (
  select
    t.*,
    sum(t.amount) over (partition by t.user_id order by t.id) as balance_after,
    bool_or(t.kind = 'debit') over (partition by t.job_id) as job_debited
  from public.credit_transactions t
)
select
  l.id,
  l.user_id,
  l.created_at,
  l.kind,
  l.amount,
  l.balance_after::bigint as balance_after,
  l.job_id,
  j.kind as job_kind,
  j.project_id,
  p.name as project_name,
  pay.label as payment_label
from ledger l
left join public.jobs j on j.id = l.job_id
left join public.projects p on p.id = j.project_id
left join public.payments pay on pay.id = l.payment_id
where not (l.kind = 'release' and l.job_id is not null and l.job_debited);

revoke all on table public.credit_history from anon, authenticated, service_role;
grant select on table public.credit_history to authenticated, service_role;
