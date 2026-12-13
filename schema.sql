-- Last Resort schema. Run in Supabase: SQL Editor > New query > Run.
create extension if not exists pgcrypto;

create table villas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tagline text,
  capacity_guests int not null,
  bedroom_count int not null,
  amenities text[] default '{}',
  image_url text,
  created_at timestamptz default now()
);

create table experiences (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  icon_name text,
  created_at timestamptz default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  middle_initial text,
  last_name text not null,
  extension text,
  age int,
  email text not null,
  phone_number text not null,
  home_address text,
  created_at timestamptz default now()
);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  villa_id uuid not null references villas(id),
  cottage_option text,
  guest_count int not null check (guest_count > 0),
  check_in_date date not null,
  check_out_date date not null,
  reservation_fee numeric(10,2) not null default 0,
  status text not null default 'pending',
  created_at timestamptz default now(),
  check (check_out_date > check_in_date)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references reservations(id) on delete cascade,
  payment_method text not null,
  amount numeric(10,2) not null,
  status text not null default 'pending',
  transaction_ref text,
  paid_at timestamptz
);

-- Row Level Security: public can read villas/experiences and submit bookings,
-- but cannot read anyone's personal data back.
alter table villas enable row level security;
alter table experiences enable row level security;
alter table customers enable row level security;
alter table reservations enable row level security;
alter table payments enable row level security;

create policy "public read villas" on villas for select to anon using (true);
create policy "public read experiences" on experiences for select to anon using (true);
create policy "public insert customers" on customers for insert to anon with check (true);
create policy "public insert reservations" on reservations for insert to anon with check (status = 'pending');
create policy "public insert payments" on payments for insert to anon with check (status = 'pending');

-- Seed data (swap the image URLs for your own photos anytime)
insert into villas (name, tagline, capacity_guests, bedroom_count, amenities, image_url) values
('Lagoon Ocean Villa','2 guests · Private deck',2,1,'{Private deck,Ocean view,Outdoor shower}','https://images.unsplash.com/photo-1582719508461-905c673771fd?w=900'),
('Palm Garden Cottage','2 guests · Plunge pool',2,1,'{Plunge pool,Garden view,Hammock}','https://images.unsplash.com/photo-1540541338287-41700207dee6?w=900'),
('Horizon Residence','4 guests · Two bedrooms',4,2,'{Infinity pool,Beachfront,Butler service}','https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=900');

insert into experiences (title, description, icon_name) values
('Island wellness','Botanical rituals and open-air treatments beside the sea.','leaf'),
('Blue-water days','Private sailing, reef dives, and moonlit cove picnics.','sail'),
('Coastal table','Daily-caught seafood and garden produce, served barefoot.','fork');
