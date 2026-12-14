// Takvim aboneliği: https://<proje>.supabase.co/functions/v1/ical?t=<gizli anahtar>
// Google Takvim, Apple/iCloud Takvim, Outlook bu adrese "URL ile abone ol" diyerek bağlanır (sadece okuma).
// Anahtar calendar_feeds tablosundadır; kullanıcı uygulamadan yenileyince eski bağlantı çalışmaz olur.
// verify_jwt kapalı olmalı (takvim uygulamaları giriş yapamaz); erişimi gizli anahtar sağlar.
import { createClient } from "npm:@supabase/supabase-js@2.119.1";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const esc = (s: string) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
// 75 bayttan uzun satırları RFC 5545'e göre katla
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const d8 = (d: string) => d.replace(/-/g, "");
function nextDay(d: string) { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); }
function stamp(iso: string) { return new Date(iso || Date.now()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""); }

function vevent(uid: string, title: string, date: string, time: string, note: string, place: string, updated: string) {
  const l = ["BEGIN:VEVENT", `UID:${uid}@buddhahome`, `DTSTAMP:${stamp(updated)}`];
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    const [h, m] = time.split(":").map(Number);
    const end = h * 60 + m + 60;
    const endDate = end >= 1440 ? nextDay(date) : date;
    const eh = String(Math.floor((end % 1440) / 60)).padStart(2, "0"), em = String(end % 60).padStart(2, "0");
    l.push(`DTSTART;TZID=Europe/Istanbul:${d8(date)}T${time.replace(":", "")}00`, `DTEND;TZID=Europe/Istanbul:${d8(endDate)}T${eh}${em}00`);
  } else {
    l.push(`DTSTART;VALUE=DATE:${d8(date)}`, `DTEND;VALUE=DATE:${d8(nextDay(date))}`);
  }
  l.push(`SUMMARY:${esc(title)}`);
  if (note) l.push(`DESCRIPTION:${esc(note)}`);
  if (place) l.push(`LOCATION:${esc(place)}`);
  l.push("END:VEVENT");
  return l;
}

const TZ = ["BEGIN:VTIMEZONE", "TZID:Europe/Istanbul", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0300", "TZOFFSETTO:+0300", "TZNAME:+03", "END:STANDARD", "END:VTIMEZONE"];

Deno.serve(async (req: Request) => {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{48}$/.test(t)) return new Response("not found", { status: 404 });
  const { data, error } = await sb.rpc("calendar_feed", { p_token: t });
  if (error) return new Response("error", { status: 500 });
  if (!data) return new Response("not found", { status: 404 });
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Buddhahome//Takvim//TR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Buddhahome", "X-WR-TIMEZONE:Europe/Istanbul", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", ...TZ];
  for (const e of data.events ?? []) lines.push(...vevent("ev-" + e.id, e.title, e.date, e.time, e.note, "", e.updated));
  for (const k of data.tasks ?? []) lines.push(...vevent("tk-" + k.id, "Görev: " + k.title, k.date, k.time, k.note, k.place, k.updated));
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300", "Content-Disposition": 'inline; filename="buddhahome.ics"' },
  });
});
