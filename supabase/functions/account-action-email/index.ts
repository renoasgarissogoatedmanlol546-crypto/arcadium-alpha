// Sends a branded Arcadium email after the server creates a temporary or permanent suspension/ban.
// Configure the Supabase Database Webhook and the secrets listed in supabase/EMAIL_SETUP.md before enabling it.
declare const Deno: { env: { get(name: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };

type Penalty = {
  id?: string;
  player?: string;
  kind?: string;
  reason?: string;
  at?: string;
  until?: string | null;
};

const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]!));

const formatUtc = (value: string) => {
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return "the date shown in your Arcadium account";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long", timeStyle: "short", timeZone: "UTC",
  }).format(date) + " UTC";
};

function emailContent(record: Penalty, siteUrl: string) {
  const banned = record.kind === "ban";
  const action = banned ? "ban" : "suspension";
  const actionTitle = banned ? "Account banned" : "Account suspended";
  const permanent = !record.until;
  const duration = permanent
    ? "This action is permanent and remains in effect until Arcadium lifts it after review."
    : "This action is temporary and is scheduled to end on " + formatUtc(record.until! ) + ".";
  const subject = `Arcadium account notice: ${permanent ? "permanent" : "temporary"} ${action}`;
  const reason = esc((record.reason || "A decision was made under the Arcadium player rules.").trim());
  const link = esc(siteUrl);
  const title = `${permanent ? "Permanent" : "Temporary"} ${banned ? "ban" : "suspension"}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#071329;color:#f4f7ff;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#071329;padding:34px 12px"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#102449;border:1px solid #294675;border-radius:18px;overflow:hidden">
<tr><td style="padding:25px 32px;background:#0b1b39;border-bottom:1px solid #284370">
<div style="font-size:22px;letter-spacing:3px;font-weight:900;color:#ffd04e">ARCADIUM</div><div style="padding-top:5px;font-size:10px;letter-spacing:1.8px;color:#aebdd4">PLAYER ACCOUNT SERVICES</div>
</td></tr>
<tr><td style="padding:34px 32px 12px"><div style="font-size:12px;letter-spacing:1.6px;font-weight:700;color:#ffd04e">ACCOUNT STATUS UPDATE</div>
<h1 style="margin:12px 0 16px;font-size:28px;line-height:1.2;color:#fff">${esc(title)}</h1>
<p style="margin:0 0 18px;font-size:16px;line-height:1.65;color:#d2dced">Hello,</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.65;color:#d2dced">Arcadium’s moderation team has placed your account under a ${permanent ? "permanent" : "temporary"} ${action}. ${esc(duration)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0;background:#0b1b39;border:1px solid #294675;border-radius:12px"><tr><td style="padding:18px 20px">
<div style="font-size:11px;letter-spacing:1.2px;color:#9fb2d2">REASON PROVIDED</div>
<div style="padding-top:8px;font-size:15px;line-height:1.6;color:#f4f7ff">${reason}</div>
</td></tr></table>
<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#d2dced">While this action is active, access to Arcadium is limited according to the account status shown above. Your games, progress, inventory and balances are retained.</p>
<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#d2dced">To review the decision or submit an appeal, sign in and open <strong style="color:#fff">Report → Your record</strong>. Any available appeal option and instructions are shown there. The Arcadium team will review your submission and send a separate update when a decision is made.</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:25px 0 12px"><tr><td style="border-radius:10px;background:#ffd04e"><a href="${link}" style="display:inline-block;padding:13px 20px;color:#111b30;text-decoration:none;font-weight:800">Open Arcadium</a></td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#9fb2d2">This message was sent because an account action was recorded for your Arcadium account. If you believe this email is unexpected, sign in directly through the official Arcadium site and review your record.</p>
</td></tr>
<tr><td style="padding:20px 32px;background:#0b1b39;border-top:1px solid #284370">
<div style="font-size:11px;letter-spacing:1.5px;font-weight:800;color:#ffd04e">ARCADIUM</div>
<div style="padding-top:7px;font-size:11px;line-height:1.5;color:#91a4c4">Your next level of play. Games · Challenges · Competition</div>
<div style="padding-top:9px;font-size:10px;color:#7489ab">Automated account notice · Please do not reply to this address.</div>
</td></tr></table></td></tr></table></body></html>`;
  const text = `ARCADIUM | ${actionTitle}

Arcadium’s moderation team has placed your account under a ${permanent ? "permanent" : "temporary"} ${action}. ${permanent ? "This action is permanent and remains in effect until Arcadium lifts it after review." : "It is scheduled to end on " + formatUtc(record.until!) + "."}

Reason provided: ${record.reason || "A decision was made under the Arcadium player rules."}

To review the decision or submit an appeal, sign in to Arcadium and open Report > Your record. Any available appeal option and instructions are shown there.

Open Arcadium: ${siteUrl}

Your games, progress, inventory and balances are retained.`;
  return { subject, html, text };
}

Deno.serve(async req => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("ARCADIUM_WEBHOOK_SECRET");
  if (!expected || req.headers.get("x-arcadium-webhook-secret") !== expected) return new Response("Unauthorized", { status: 401 });

  const payload = await req.json().catch(() => null);
  if (!payload || payload.type !== "INSERT" || payload.schema !== "public" || payload.table !== "penalties") {
    return new Response(JSON.stringify({ skipped: "event" }), { status: 200, headers: { "content-type": "application/json" } });
  }
  const record = payload.record as Penalty | undefined;
  if (!record?.id || !record.player || !["suspend", "ban"].includes(record.kind || "")) {
    return new Response(JSON.stringify({ skipped: "not an account suspension or ban" }), { status: 200, headers: { "content-type": "application/json" } });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("ARCADIUM_MAIL_FROM");
  const siteUrl = Deno.env.get("ARCADIUM_SITE_URL") || "https://renoasgarissogoatedmanlol546-crypto.github.io/arcadium-alpha/";
  if (!supabaseUrl || !serviceKey || !resendKey || !from) {
    console.error("Arcadium account email is missing required server configuration.");
    return new Response("Mail service is not configured", { status: 503 });
  }

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(record.player)}`, {
    headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
  });
  if (!userResponse.ok) {
    console.error("Could not read the account email for a moderation notice.", userResponse.status);
    return new Response("Could not load recipient", { status: 502 });
  }
  const user = await userResponse.json();
  if (!user.email) return new Response(JSON.stringify({ skipped: "account has no email address" }), { status: 200, headers: { "content-type": "application/json" } });

  const mail = emailContent(record, siteUrl);
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${resendKey}`,
      "content-type": "application/json",
      "idempotency-key": `arcadium-penalty-${record.id}`,
    },
    body: JSON.stringify({ from, to: [user.email], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  if (!sent.ok) {
    console.error("Arcadium moderation email delivery failed.", sent.status);
    return new Response("Email provider rejected the message", { status: 502 });
  }
  return new Response(JSON.stringify({ sent: true }), { status: 200, headers: { "content-type": "application/json" } });
});
