// PLAY PERFORMANCE DEAL RACE: ActiveCampaign sync (runs every minute from pg_cron)
//
// A deal counts when it's moved into Credit Check (Working Pipe 30 days, stage 63) or
// Play Contacted (Forge Finance Pipe, stage 124) this month, Brisbane time.
// Credit goes to the racer who moved it, else the deal owner. Each deal counts once per day; the board shows 7am-7pm Brisbane.
//
// Secrets: AC_URL, AC_KEY  (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const REPS: Record<string, string> = { '15': 'ryan', '11': 'timmy', '25': 'bailey', '26': 'lior', '17': 'preston' };
const STAGES: Record<string, string> = { '63': 'Credit Check', '124': 'Play Contacted' };
const GROUPS = [7, 8];
const H = 3600e3, BNE = 10 * H, TIME_BUDGET = 50e3, VER = 3; // runs every minute, so stay under 60s

const monthKey = (t: number) => { const d = new Date(t + BNE); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const dayKey = (t: number) => new Date(t + BNE).toISOString().slice(0, 10);
const monthStart = (t: number) => { const d = new Date(t + BNE); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - BNE; };
const iso = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, '+00:00');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

Deno.serve(async req => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: ck } = await sb.from('cron_key').select('k').eq('id', 1).single(); // private table, written by the database itself
  if (!ck?.k || req.headers.get('x-cron-secret') !== ck.k) return new Response('Forbidden', { status: 403 });
  const base = String(Deno.env.get('AC_URL') || '').replace(/\/+$/, ''), key = Deno.env.get('AC_KEY') || '';
  const started = Date.now();

  async function ac(path: string) {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${base}/api/3/${path}`, { headers: { 'Api-Token': key } });
      if (r.status === 429) { await sleep(1200 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`ActiveCampaign ${r.status}`);
      return await r.json();
    }
    throw new Error('ActiveCampaign rate limit');
  }

  try {
    if (!base || !key) throw new Error('AC_URL / AC_KEY not set');
    const { data: s } = await sb.from('settings').select('last_poll').eq('id', 1).single();
    const ms = monthStart(Date.now()), mk = monthKey(Date.now());
    let last = Number(s?.last_poll) || 0;

    while (Date.now() - started < TIME_BUDGET) {
      const from = Math.max(ms, last - 10 * 60e3), to = Math.min(Date.now(), from + H);
      const list: any[] = [];
      for (const g of GROUPS) for (let off = 0; off < 3000; off += 100) {
        const p = await ac(`deals?filters[group]=${g}&filters[updated_after]=${encodeURIComponent(iso(from))}&filters[updated_before]=${encodeURIComponent(iso(to))}&limit=100&offset=${off}`);
        const ds = p.deals || []; list.push(...ds); if (ds.length < 100) break;
      }
      const ids = list.map(d => String(d.id));
      const seen = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await sb.from('checked').select('deal_id,mdate').eq('ver', VER).in('deal_id', ids.slice(i, i + 200));
        (data || []).forEach(r => seen.set(r.deal_id, r.mdate));
      }
      let finished = true;
      for (const d of list) {
        const id = String(d.id);
        if (seen.get(id) === String(d.mdate)) continue;
        if (Date.now() - started > TIME_BUDGET) { finished = false; break; }
        const acts: any[] = (await ac(`deals/${id}/dealActivities?limit=100`)).dealActivities || [];
        // one count per deal per day (the race resets daily); first qualifying move each day wins
        const byDay = new Map<string, any>();
        for (const a of acts.filter(a => a.dataType === 'd_stageid' && STAGES[a.dataAction] && a.deleted !== '1' && Date.parse(a.cdate) >= ms)
          .sort((a, b) => Date.parse(a.cdate) - Date.parse(b.cdate))) {
          if (!(REPS[String(a.userid)] || REPS[String(d.owner)])) continue;
          const dk = dayKey(Date.parse(a.cdate)); if (!byDay.has(dk)) byDay.set(dk, a);
        }
        for (const [dk, hit] of byDay) {
          const at = Date.parse(hit.cdate);
          await sb.from('deals').upsert({ id: `${dk}:${id}`, month: monthKey(at), deal_id: id, rep: REPS[String(hit.userid)] || REPS[String(d.owner)], stage: STAGES[hit.dataAction], at, test: false }, { onConflict: 'id', ignoreDuplicates: true });
        }
        await sb.from('checked').upsert({ deal_id: id, mdate: String(d.mdate), ver: VER });
        await sleep(200); // ActiveCampaign allows about 5 requests a second
      }
      if (!finished) break; // carry on next minute; checked deals are skipped
      last = to;
      await sb.from('settings').update({ last_poll: to }).eq('id', 1);
      if (to >= Date.now() - 1000) break;
    }
    await sb.from('settings').update({ last_sync: Date.now(), last_error: null }).eq('id', 1);
    return Response.json({ ok: true });
  } catch (e) {
    await sb.from('settings').update({ last_error: String((e as Error).message || e).slice(0, 200) }).eq('id', 1);
    return Response.json({ ok: false }, { status: 500 });
  }
});
