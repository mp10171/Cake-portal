-- =====================================================================
--  One-time plan payments via Razorpay Standard Checkout (Orders API).
--  applied_at makes "extend the plan" idempotent across verify-payment
--  and the webhook (whichever arrives first applies it, the other skips).
-- =====================================================================

alter table public.payments add column if not exists razorpay_order_id text;
alter table public.payments add column if not exists plan public.plan_code;
alter table public.payments add column if not exists applied_at timestamptz;
create index if not exists payments_order_idx on public.payments (razorpay_order_id);

-- Service-role only: extend a store after a verified payment
create or replace function public.apply_plan_payment(p_payment_id text, p_store uuid, p_plan public.plan_code, p_days int)
returns public.stores language plpgsql volatile security definer set search_path = public as $$
declare
  s public.stores;
begin
  -- claim the payment exactly once
  update public.payments set applied_at = now()
   where razorpay_payment_id = p_payment_id and applied_at is null and store_id = p_store;
  if not found then
    select * into s from public.stores where id = p_store;
    return s; -- already applied (or unknown payment): no change
  end if;

  update public.stores
     set paid_until = greatest(paid_until, now()) + make_interval(days => p_days),
         status     = case when status = 'suspended' then status else 'active'::public.store_status end,
         plan       = p_plan
   where id = p_store
  returning * into s;
  return s;
end $$;

revoke execute on function public.apply_plan_payment(text, uuid, public.plan_code, int) from public, anon, authenticated;
