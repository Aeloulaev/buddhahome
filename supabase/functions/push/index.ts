import webpush from "npm:web-push@3.6.7";

// Gizli anahtar repoda tutulmaz: Supabase panelinde Edge Function secret "PUSH_SECRET" olarak durur.
// private.config tablosundaki 'secret' değeriyle aynı olmalı.
const SECRET = Deno.env.get("PUSH_SECRET") ?? "";

Deno.serve(async (req: Request) => {
  if (!SECRET || req.method !== "POST" || req.headers.get("x-evimiz-secret") !== SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const { vapid, subs, title, body, tag } = await req.json();
  webpush.setVapidDetails("https://aeloulaev.github.io/buddhahome/", vapid.pub, vapid.priv);
  const payload = JSON.stringify({ title, body, tag });
  const results = await Promise.allSettled(
    (subs || []).map((s: any) => webpush.sendNotification(s, payload, { TTL: 86400, urgency: "high" })),
  );
  const out = results.map((r) => r.status === "fulfilled" ? "ok" : String((r as any).reason?.statusCode || (r as any).reason));
  return new Response(JSON.stringify({ out }), { headers: { "Content-Type": "application/json" } });
});
