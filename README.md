# Last Resort
1. Supabase SQL Editor: run `schema.sql` (skip if already done), then `upgrade.sql`.
2. Check the URL and anon key in `config.js`. Never put the service_role key there.
3. Replace hello@example.com in `index.html` and `privacy.html`.
4. Deploy: push to GitHub, import at vercel.com/new (preset "Other", no build command), or run `npx vercel --prod` in this folder.

Manage bookings in Supabase Table Editor: set `reservations.status` to `confirmed` or `cancelled` (cancelled frees the dates).
