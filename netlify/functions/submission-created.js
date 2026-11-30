// Runs automatically after every verified (non-spam) Netlify Forms submission.
// For the "demo-request" form it emails the private demo link (email 1) from
// Gmail, then adds the person to Kit and tags them. The Kit automation starts the
// follow-up emails (2 to 5). Nothing secret lives in this file: keys are Netlify environment
// variables.
//
// How it reaches Kit:
//   1. Always: subscribes the person through the public "Comps demo signup" Kit
//      form (no API key needed). The Kit automation starts on "joins form".
//      Note: Kit quarantines form sign-ups sent from servers (it answers 200
//      with status "quarantined"), so the demo forms join the Kit form from the
//      visitor's browser (window.kitJoin in index.html and demo.html). That
//      browser call is what starts the emails; this step is only a backup.
//   2. Optional: if KIT_API_KEY and KIT_TAG_ID are set in Netlify, it also saves
//      the business details as custom fields and applies the tag.
//
// Email 1 (the private demo link) is sent from Google Workspace, not Kit, so it
// arrives as a normal one-to-one email from info@clearfieldcomps.com and is
// more likely to land in the Gmail Primary tab. A Google Apps Script web app
// ("Clearfield demo email 1 sender", owned by info@clearfieldcomps.com) does the
// sending. Kit still sends emails 2 to 5; email 1 is unpublished in Kit.
//
// Comps requests are also logged in the Clearfield Terminal (Requests page), so a
// request we turn down can be followed up when new P&Ls arrive, and the requester
// is added to Kit for marketing emails. Texts are only ever sent to people who
// ticked the text box on the form (sms_consent = yes).
//
// For the "comps-request" and "comps-request-detail" forms it forwards the
// request to a second Apps Script web app ("Clearfield comps request handler",
// also owned by info@clearfieldcomps.com). That script puts a ready-to-send
// first reply in the Drafts folder and logs one row per request in the
// "Comps requests" sheet. It emails the buyer nothing: Anthony's reply is the
// first touch, and sending it starts the follow-ups. Off until
// COMPS_REQUEST_URL is set.
//
// Netlify environment variables (Project configuration > Environment variables):
//   DEMO_EMAIL1_URL     Apps Script web app URL (ends in /exec)
//   DEMO_EMAIL1_SECRET  shared secret that matches SHARED_SECRET in the script
//   COMPS_REQUEST_URL     optional, comps request handler web app URL (ends in /exec)
//   COMPS_REQUEST_SECRET  optional, its shared secret (defaults to DEMO_EMAIL1_SECRET)
//   KIT_FORM_ID  optional, Kit form ID (defaults to the Comps demo signup form)
//   KIT_API_KEY  optional, Kit v4 API key (Kit > Settings > Developer > API keys)
//   KIT_TAG_ID   optional, numeric ID of the "Comps demo" tag in Kit
//   KIT_REQUEST_TAG_ID  optional, numeric ID of a "Comps request" tag in Kit. When set (with
//                       KIT_API_KEY), every comps requester is added to Kit with that tag, so
//                       they get newsletters and offers. Tagging alone sends nothing.
//   TERMINAL_SUPABASE_URL       optional, the Clearfield Terminal's Supabase URL
//   TERMINAL_SUPABASE_ANON_KEY  optional, its public anon key
//   TERMINAL_INTAKE_SECRET      optional, the intake secret saved in the Terminal (see
//                               supabase/migrations/004_buyer_requests.sql in clearfield-terminal).
//                               With all three set, every comps request is logged on the Terminal's
//                               Requests page with its niche, size and status.

const KIT = 'https://api.kit.com/v4';
const DEFAULT_FORM_ID = '10251951'; // Kit form "Comps demo signup"

async function joinForm(formId, email, firstName) {
  const body = new URLSearchParams({ email_address: email });
  if (firstName) body.set('fields[first_name]', firstName);
  const res = await fetch('https://app.kit.com/forms/' + encodeURIComponent(formId) + '/subscriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function sendEmail1(email, firstName) {
  const url = process.env.DEMO_EMAIL1_URL;
  const secret = process.env.DEMO_EMAIL1_SECRET;
  if (!url || !secret) {
    console.error('DEMO_EMAIL1_URL or DEMO_EMAIL1_SECRET is not set; demo email 1 was not sent.');
    return;
  }
  try {
    // Apps Script answers with a redirect to the result; fetch follows it.
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, email, first_name: firstName }),
    });
    const text = await res.text();
    if (!res.ok || text.indexOf('"ok":true') === -1) {
      console.error('Demo email 1 send failed', res.status, text.slice(0, 300));
    }
  } catch (e) {
    console.error('Demo email 1 send error', e && e.message);
  }
}

// Fields the comps request handler uses. Anything else in the submission is ignored.
const REQUEST_FIELDS = ['name', 'email', 'phone', 'website', 'monthly_revenue', 'monthly_profit', 'category', 'niche', 'sales_channel', 'package', 'want_to_know', 'sms_consent', 'consent_version'];

// Exactly what the text box on the form says. Saved with each request as the record of consent.
const SMS_CONSENT_TEXT = 'Text me about my request and occasional offers from Clearfield Comps. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out. Not required to buy.';
const EMAIL_NOTICE_TEXT = 'By sending this, you agree to get emails from Clearfield Comps about your request and occasional updates. Unsubscribe anytime.';

function cleanFields(data) {
  const fields = {};
  for (const k of REQUEST_FIELDS) fields[k] = String(data[k] || '').trim().slice(0, 600);
  fields.email = fields.email.toLowerCase();
  fields.sms_consent = fields.sms_consent === 'yes' ? 'yes' : 'no';
  return fields;
}

// Logs the request in the Clearfield Terminal through a locked-down database function.
// The function only accepts calls carrying the intake secret, and can only add or
// update a request: it can't read anything back. Off until the three variables are set.
async function logInTerminal(payload, fields, createdAt) {
  const url = process.env.TERMINAL_SUPABASE_URL, key = process.env.TERMINAL_SUPABASE_ANON_KEY, secret = process.env.TERMINAL_INTAKE_SECRET;
  if (!url || !key || !secret) return;
  const consent = fields.sms_consent === 'yes';
  const body = {
    p_secret: secret,
    p: {
      ...fields,
      form_name: payload.form_name,
      submission_id: payload.id || null,
      received_at: createdAt || new Date().toISOString(),
      page_url: payload.data && payload.data.referrer ? String(payload.data.referrer).slice(0, 300) : null,
      sms_consent: consent,
      sms_consent_text: consent ? SMS_CONSENT_TEXT : null,
      email_notice_text: EMAIL_NOTICE_TEXT,
    },
  };
  try {
    const res = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/intake_buyer_request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
      body: JSON.stringify(body),
    });
    if (!res.ok) console.error('Terminal intake failed', res.status, (await res.text()).slice(0, 300));
  } catch (e) {
    console.error('Terminal intake error', e && e.message);
  }
}

// Adds the requester to Kit with the "Comps request" tag (email marketing). Off until
// KIT_API_KEY and KIT_REQUEST_TAG_ID are set. Never blocks the request.
async function addRequesterToKit(fields) {
  const key = process.env.KIT_API_KEY, tagId = process.env.KIT_REQUEST_TAG_ID;
  if (!key || !tagId || !fields.email) return;
  const first = fields.name.split(/\s+/)[0] || '';
  try {
    let r = await kit('/subscribers', { email_address: fields.email, first_name: first, state: 'active', fields: { phone: fields.phone, website: fields.website, niche: fields.niche, monthly_revenue: fields.monthly_revenue } }, key);
    if (!r.ok && r.status === 422) r = await kit('/subscribers', { email_address: fields.email, first_name: first, state: 'active' }, key);
    if (!r.ok) { console.error('Kit requester create failed', r.status, r.text.slice(0, 300)); return; }
    const t = await kit('/tags/' + encodeURIComponent(tagId) + '/subscribers', { email_address: fields.email }, key);
    if (!t.ok) console.error('Kit requester tag failed', t.status, t.text.slice(0, 300));
  } catch (e) {
    console.error('Kit requester error', e && e.message);
  }
}

async function forwardCompsRequest(formName, data, createdAt) {
  const url = process.env.COMPS_REQUEST_URL;
  const secret = process.env.COMPS_REQUEST_SECRET || process.env.DEMO_EMAIL1_SECRET;
  if (!url || !secret) {
    console.warn('COMPS_REQUEST_URL is not set; no auto-reply or draft for this comps request.');
    return { statusCode: 200, body: 'Comps request handler not configured' };
  }
  const fields = cleanFields(data);
  if (!fields.email) return { statusCode: 200, body: 'No email' };
  const type = formName === 'comps-request' ? 'request' : 'detail';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, type, received_at: createdAt || new Date().toISOString(), ...fields }),
    });
    const text = await res.text();
    if (!res.ok || text.indexOf('"ok":true') === -1) {
      console.error('Comps request handler failed', res.status, text.slice(0, 300));
      return { statusCode: 502, body: 'Comps request handler error' };
    }
  } catch (e) {
    console.error('Comps request handler error', e && e.message);
    return { statusCode: 502, body: 'Comps request handler error' };
  }
  return { statusCode: 200, body: 'ok' };
}

async function kit(path, body, key) {
  const res = await fetch(KIT + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Kit-Api-Key': key },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

exports.handler = async (event) => {
  let payload;
  try {
    payload = JSON.parse(event.body || '{}').payload || {};
  } catch (e) {
    return { statusCode: 400, body: 'Bad payload' };
  }
  if (payload.form_name === 'comps-request' || payload.form_name === 'comps-request-detail') {
    const fields = cleanFields(payload.data || {});
    // The Terminal log and Kit run alongside the Gmail draft, and a failure in either never blocks it.
    const side = fields.email ? Promise.all([
      logInTerminal(payload, fields, payload.created_at),
      payload.form_name === 'comps-request' ? addRequesterToKit(fields) : null,
    ]) : Promise.resolve();
    const out = await forwardCompsRequest(payload.form_name, payload.data || {}, payload.created_at);
    await side;
    return out;
  }
  if (payload.form_name !== 'demo-request') return { statusCode: 200, body: 'Not a handled form' };

  const d = payload.data || {};
  const email = String(d.email || '').trim().toLowerCase();
  if (!email) return { statusCode: 200, body: 'No email' };
  const firstName = String(d.first_name || '').trim();

  // Send the private demo link from Gmail first, so a Kit problem can't block it.
  await sendEmail1(email, firstName);

  // Joining the Kit form starts the automation that emails the demo link.
  const f = await joinForm(process.env.KIT_FORM_ID || DEFAULT_FORM_ID, email, firstName);
  if (f.ok && f.text.indexOf('"quarantined"') !== -1) {
    console.warn('Kit quarantined the server-side form sign-up; the browser sign-up is the one that counts.');
  }
  if (!f.ok) {
    console.error('Kit form subscribe failed', f.status, f.text.slice(0, 300));
    return { statusCode: 502, body: 'Kit form error' };
  }

  const key = process.env.KIT_API_KEY;
  const tagId = process.env.KIT_TAG_ID;
  if (!key || !tagId) return { statusCode: 200, body: 'ok (form only)' };

  const fields = {
    company: d.company || '',
    website: d.website || '',
    niche: d.niche || '',
    monthly_revenue: d.monthly_revenue || '',
    role: d.role || '',
    goal: d.goal || '',
    lead_source: d.source || '',
  };

  // Create or update the subscriber with their business details.
  let r = await kit('/subscribers', { email_address: email, first_name: d.first_name || '', state: 'active', fields }, key);
  if (!r.ok && r.status === 422) {
    // Usually a custom field that doesn't exist in Kit yet. Save the person anyway.
    console.warn('Kit rejected custom fields, retrying without them:', r.text.slice(0, 300));
    r = await kit('/subscribers', { email_address: email, first_name: d.first_name || '', state: 'active' }, key);
  }
  if (!r.ok) {
    console.error('Kit subscriber create failed', r.status, r.text.slice(0, 300));
    return { statusCode: 502, body: 'Kit error' };
  }

  // Tag as well, for segmenting.
  const t = await kit('/tags/' + encodeURIComponent(tagId) + '/subscribers', { email_address: email }, key);
  if (!t.ok) {
    console.error('Kit tag failed', t.status, t.text.slice(0, 300));
    return { statusCode: 502, body: 'Kit tag error' };
  }
  return { statusCode: 200, body: 'ok' };
};
