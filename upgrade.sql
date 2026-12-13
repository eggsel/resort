-- Run AFTER schema.sql (once) in Supabase SQL Editor. Safe to run again.
grant usage on schema public to anon;
grant select on villas, experiences to anon;

-- Stop direct writes from the browser; everything goes through the function below.
drop policy if exists "public insert customers" on customers;
drop policy if exists "public insert reservations" on reservations;
drop policy if exists "public insert payments" on payments;
revoke insert, update, delete on customers, reservations, payments from anon, authenticated;

create index if not exists reservations_villa_dates on reservations (villa_id, check_in_date);

create or replace function create_reservation(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  fee constant numeric := 450;  -- change the fee here (and in config.js)
  v_villa uuid := (p->>'villa_id')::uuid;
  d_in date := (p->>'check_in_date')::date;
  d_out date := (p->>'check_out_date')::date;
  guests int := (p->>'guest_count')::int;
  cap int; cust uuid; res uuid;
  ref text := 'LR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if coalesce(trim(p->>'first_name'),'') = '' or coalesce(trim(p->>'last_name'),'') = ''
     or coalesce(trim(p->>'phone_number'),'') = '' or coalesce(p->>'email','') !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$'
  then raise exception 'Enter your name, a valid email and a mobile number.'; end if;
  if length(p::text) > 2000 then raise exception 'Some details are too long.'; end if;
  if nullif(p->>'age','')::int not between 1 and 120 then raise exception 'Enter a valid age.'; end if;
  if d_in is null or d_out is null or d_in < current_date - 1 or d_out <= d_in or d_out - d_in > 30
  then raise exception 'Choose future dates, for a stay of 1 to 30 nights.'; end if;
  if coalesce(p->>'payment_method','') not in ('Credit / debit card','GCash','Bank transfer','Pay on arrival')
  then raise exception 'Choose a payment method.'; end if;

  -- Locking the villa row stops two guests booking the same dates at the same moment.
  select capacity_guests into cap from villas where id = v_villa for update;
  if not found then raise exception 'Choose a villa.'; end if;
  if guests is null or guests < 1 or guests > cap
  then raise exception 'This villa sleeps up to % guests.', cap; end if;
  if exists (select 1 from reservations where villa_id = v_villa and status in ('pending','confirmed')
             and check_in_date < d_out and check_out_date > d_in)
  then raise exception 'That villa is already booked for those dates. Try other dates or another villa.'; end if;

  insert into customers (first_name, middle_initial, last_name, extension, age, email, phone_number, home_address)
  values (trim(p->>'first_name'), nullif(p->>'middle_initial',''), trim(p->>'last_name'), nullif(p->>'extension',''),
          nullif(p->>'age','')::int, p->>'email', p->>'phone_number', nullif(p->>'home_address',''))
  returning id into cust;
  insert into reservations (customer_id, villa_id, cottage_option, guest_count, check_in_date, check_out_date, reservation_fee)
  values (cust, v_villa, nullif(p->>'cottage_option',''), guests, d_in, d_out, fee)
  returning id into res;
  insert into payments (reservation_id, payment_method, amount, transaction_ref)
  values (res, p->>'payment_method', fee, ref);
  return ref;
end $$;

revoke all on function create_reservation(jsonb) from public;
grant execute on function create_reservation(jsonb) to anon;
