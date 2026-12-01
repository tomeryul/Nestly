-- The code a parcel is collected with (locker code, pickup code), read off the
-- SMS by the AI or typed in, so it's at hand at the counter.
alter table public.deliveries
  add column if not exists pickup_code text;
