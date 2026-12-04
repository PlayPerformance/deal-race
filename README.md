# Play Performance Deal Race

A live sales race for the office TVs. Reps push shopping trolleys down a midnight LA boulevard, and every deal moves them closer to the flag.

- **Website**: `index.html` + `config.js`, hosted free on GitHub Pages. Any TV browser can open it, with no sign-in.
- **Data**: Supabase (database, edge functions and a one-minute schedule). It pulls from ActiveCampaign every minute, even when every TV is off.
- **Live updates**: the TVs update the moment a deal lands, and check again every 15 seconds as a backup.
- **Preview**: add `#demo` to the address to see the race running with made-up deals.

## What counts as a deal
- A deal moved into **Credit Check** (Working Pipe 30 days, stage 63) or **Play Contacted** (Forge Finance Pipe, stage 124).
- Only moves in the current month count, Brisbane time.
- Credit goes to the racer who moved it. If an admin or automation moved it, credit goes to the deal owner.
- Each deal counts once per month.
- Racers: Ryan (ActiveCampaign user 15), Timmy (11), Bailey (25), Lior (26), Preston (17). The roster lives in `REPS`, at the top of `supabase/functions/sync/index.ts` and at the top of the script in `index.html`.

## Set-up

### 1. Supabase
1. Create a project at supabase.com. Pick the Sydney region.
2. **SQL Editor**: run `supabase/migrations/20261203000000_deal_race.sql`.
3. **Edge Functions**: create two functions, named `sync` and `admin`, with the code from `supabase/functions/*/index.ts`. Turn **Verify JWT** off for both, because each function checks its own secret.
4. **Edge Functions > Secrets**: add the following.
   - `AC_URL`: the ActiveCampaign API URL (Settings > Developer), for example `https://yourname.api-us1.com`
   - `AC_KEY`: the ActiveCampaign API key
   - `ADMIN_PIN`: a PIN for the admin controls
   - `CRON_SECRET`: any long random string
5. **SQL Editor**: run `supabase/cron.sql`, with your project ref and `CRON_SECRET` filled in. This starts the one-minute sync.

### 2. Website
1. Put your Supabase **Project URL** and **anon / publishable key** in `config.js`. Get them from Project Settings > API. The key is safe to publish, because the database only lets it read the board.
2. In the GitHub repo, go to **Settings > Pages**. Under Source, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
3. Open the Pages address on each TV and bookmark it. Press OK on the remote once to enable the horn.
4. To use your own domain, go to **Settings > Pages > Custom domain**, for example `race.playperformance.com.au`.

## Admin
Open the site with `?admin=1` on the end of the address, then click **Controls** and enter your PIN. From there you can:
- add or clear test deals
- show the winner screen
- set the monthly target, takeover length and horn
- upload each rep's photo

## What it does on screen
- Scrolling skyline, palms and streetlights.
- Moving road lines, spinning trolley wheels and exhaust puffs.
- The leader gets a crown and a flame trail.
- Every 5 deals is a lap, shown with lap pips. The crew target bar has a sheen and fires confetti at 25%, 50%, 75% and 100% of the daily crew goal (50 a day, set in Controls).
- Every deal triggers a full-screen takeover: a flash, the photo slams in, "DEAL DONE!" sprays on and the numbers count up. Confetti fires, the screen shakes, the horn sounds and that rep's trolley gets a nitro boost. Deals that land close together queue up.
- Lap-complete deals get a bigger celebration.
- A ticker along the bottom shows the latest deals.
