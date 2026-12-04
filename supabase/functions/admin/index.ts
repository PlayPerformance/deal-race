// PLAY PERFORMANCE DEAL RACE: admin actions (test deals, settings, photos). Every action needs ADMIN_PIN.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const REPS = ['ryan', 'timmy', 'bailey', 'lior', 'preston'];
const BNE = 10 * 3600e3;
const monthKey = (t: number) => { const d = new Date(t + BNE); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
const reply = (o: unknown, status = 200) => Response.json(o, { status, headers: cors });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const b = await req.json().catch(() => ({}));
  const pin = Deno.env.get('ADMIN_PIN');
  if (!pin || String(b.pin || '') !== pin) return reply({ error: 'Wrong PIN' }, 403);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  if (b.action === 'test') {
    if (!REPS.includes(b.rep)) return reply({ error: 'Unknown racer' }, 400);
    const now = Date.now(), id = `test-${now}`;
    const { error } = await sb.from('deals').insert({ id, month: monthKey(now), deal_id: id, rep: b.rep, stage: 'Test', at: now, test: true });
    return error ? reply({ error: 'Couldn’t save the test deal' }, 500) : reply({ ok: true });
  }
  if (b.action === 'clear') {
    await sb.from('deals').delete().eq('test', true);
    return reply({ ok: true });
  }
  if (b.action === 'config') {
    const target = Math.max(1, Math.min(10000, Number(b.target) || 50)), secs = Math.max(5, Math.min(60, Number(b.secs) || 20));
    await sb.from('settings').update({ target, secs, sound: !!b.sound }).eq('id', 1);
    return reply({ ok: true });
  }
  if (b.action === 'photo') {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
    if (!REPS.includes(b.rep) || !m || m[2].length > 1_400_000) return reply({ error: 'Use a JPG or PNG photo' }, 400);
    const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
    const path = `${b.rep}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    const up = await sb.storage.from('photos').upload(path, bytes, { contentType: `image/${m[1]}`, upsert: true });
    if (up.error) return reply({ error: 'Photo upload failed' }, 500);
    const url = sb.storage.from('photos').getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`;
    const { data: s } = await sb.from('settings').select('photos').eq('id', 1).single();
    await sb.from('settings').update({ photos: { ...(s?.photos || {}), [b.rep]: url } }).eq('id', 1);
    return reply({ ok: true });
  }
  return reply({ error: 'Unknown action' }, 400);
});
