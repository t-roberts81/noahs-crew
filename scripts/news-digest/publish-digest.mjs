#!/usr/bin/env node
/**
 * Noah's Crew — weekly stillbirth news digest.
 *
 * Takes a researched digest JSON file (written by the news agent), then:
 *   1. Skips any story whose source URL was already sent in a previous digest
 *      (tracked in the admin-only Firestore collection `newsDigestLog`).
 *   2. Saves each story as an UNPUBLISHED draft in the site's `news` collection,
 *      so nothing goes live until a Crew admin reviews it.
 *   3. Builds an HTML email with a "Review & post" button per story that deep
 *      links to https://<site>/?review=<draftId> (opens the Crew Portal editor).
 *   4. Sends the email via the Gmail CLI (falls back to a Gmail draft if sending
 *      is not permitted in the current environment).
 *
 * Usage:
 *   node scripts/news-digest/publish-digest.mjs <digest.json> [--dry-run] [--no-email]
 *
 * Digest JSON shape: see scripts/news-digest/README.md
 *
 * Auth: uses the gcloud CLI's current credentials (`gcloud auth print-access-token`)
 * to call the Firestore REST API with project-owner permissions (bypasses client
 * security rules, which is why drafts are always written with published=false).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT_ID = process.env.NEWS_DIGEST_PROJECT_ID || 'coherent-pager-5tpdm';
const DATABASE_ID = process.env.NEWS_DIGEST_DATABASE_ID || 'noahs-crew-db';
const SITE_URL = (process.env.NEWS_DIGEST_SITE_URL || 'https://noahs-crew-org-stage.cloud.run').replace(/\/$/, '');
const RECIPIENTS = (process.env.NEWS_DIGEST_RECIPIENTS || 'troberts81@gmail.com,aghardiman@gmail.com')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const AUTHOR_ID = 'news-digest-agent';
const AUTHOR_NAME = 'Noah’s Crew';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

const args = process.argv.slice(2);
const digestPath = args.find((a) => !a.startsWith('--'));
const DRY_RUN = args.includes('--dry-run');
const NO_EMAIL = args.includes('--no-email');

if (!digestPath) {
  console.error('Usage: node publish-digest.mjs <digest.json> [--dry-run] [--no-email]');
  process.exit(2);
}

// ---------- helpers ----------

function accessToken() {
  return execFileSync('gcloud', ['auth', 'print-access-token', '--quiet'], { encoding: 'utf8' }).trim();
}

let cachedToken = null;
async function firestore(method, urlPath, body) {
  cachedToken ??= accessToken();
  const resp = await fetch(`${FIRESTORE_BASE}${urlPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${cachedToken}`,
      'X-Goog-User-Project': PROJECT_ID,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Firestore ${method} ${urlPath} failed (${resp.status}): ${JSON.stringify(data).slice(0, 500)}`);
  }
  return data;
}

function normalizeUrl(u) {
  try {
    const url = new URL(u);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return String(u || '').trim().toLowerCase();
  }
}

function clamp(str, max) {
  const s = String(str ?? '').trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// ---------- load & validate digest ----------

const digest = JSON.parse(fs.readFileSync(digestPath, 'utf8'));
const weekOf = isIsoDate(digest.weekOf) ? digest.weekOf : new Date().toISOString().slice(0, 10);
const rawItems = Array.isArray(digest.items) ? digest.items : [];

const items = rawItems
  .map((it, idx) => {
    const sourceUrl = String(it.sourceUrl || '').trim();
    if (!/^https?:\/\//i.test(sourceUrl)) {
      console.warn(`Skipping item ${idx}: missing/invalid sourceUrl`);
      return null;
    }
    const title = clamp(it.title, 140);
    const summary = clamp(it.summary, 320);
    const sourceLine = `Source: ${it.sourceName ? `${String(it.sourceName).trim()} — ` : ''}${sourceUrl}`;
    const body = clamp(`${String(it.body || it.summary || '').trim()}\n\n${sourceLine}`, 6000);
    if (title.length < 3 || summary.length < 5 || body.length < 10) {
      console.warn(`Skipping item ${idx}: title/summary/body too short`);
      return null;
    }
    return {
      title,
      summary,
      body,
      sourceUrl,
      sourceName: String(it.sourceName || '').trim(),
      publishedDate: isIsoDate(it.publishedDate) ? it.publishedDate : '',
      whyItMatters: String(it.whyItMatters || '').trim(),
      topic: String(it.topic || '').trim(),
      category: ['update', 'story', 'event'].includes(it.category) ? it.category : 'update',
      eventLocation: clamp(it.eventLocation || '', 120),
    };
  })
  .filter(Boolean);

// ---------- dedupe against previous digests ----------

async function loadPreviouslySentUrls() {
  const seen = new Set();
  let pageToken = '';
  do {
    const qs = new URLSearchParams({ pageSize: '300' });
    if (pageToken) qs.set('pageToken', pageToken);
    const data = await firestore('GET', `/newsDigestLog?${qs}`);
    for (const doc of data.documents || []) {
      for (const v of doc.fields?.sourceUrls?.arrayValue?.values || []) {
        if (v.stringValue) seen.add(normalizeUrl(v.stringValue));
      }
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return seen;
}

const previouslySent = await loadPreviouslySentUrls();
const seenThisRun = new Set();
const freshItems = items.filter((it) => {
  const key = normalizeUrl(it.sourceUrl);
  if (previouslySent.has(key) || seenThisRun.has(key)) {
    console.log(`Already sent before, skipping: ${it.title}`);
    return false;
  }
  seenThisRun.add(key);
  return true;
});

console.log(`Digest week of ${weekOf}: ${rawItems.length} researched, ${items.length} valid, ${freshItems.length} new.`);

// ---------- create drafts ----------

const created = [];
for (const it of freshItems) {
  const now = new Date().toISOString();
  const fields = {
    category: { stringValue: it.category },
    title: { stringValue: it.title },
    summary: { stringValue: it.summary },
    body: { stringValue: it.body },
    eventDate: { stringValue: it.publishedDate },
    eventLocation: { stringValue: it.eventLocation },
    photoDataUrl: { stringValue: '' },
    photoCaption: { stringValue: '' },
    published: { booleanValue: false },
    authorId: { stringValue: AUTHOR_ID },
    authorName: { stringValue: AUTHOR_NAME },
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now },
  };
  if (DRY_RUN) {
    created.push({ ...it, id: `dry-run-${created.length + 1}` });
    continue;
  }
  const doc = await firestore('POST', '/news', { fields });
  const id = doc.name.split('/').pop();
  created.push({ ...it, id });
  console.log(`Draft created: ${id} — ${it.title}`);
}

if (!DRY_RUN && created.length > 0) {
  await firestore('POST', '/newsDigestLog', {
    fields: {
      weekOf: { stringValue: weekOf },
      createdAt: { timestampValue: new Date().toISOString() },
      draftIds: { arrayValue: { values: created.map((c) => ({ stringValue: c.id })) } },
      sourceUrls: { arrayValue: { values: created.map((c) => ({ stringValue: c.sourceUrl })) } },
    },
  });
}

// ---------- build email ----------

const prettyWeek = new Date(`${weekOf}T12:00:00Z`).toLocaleDateString('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const BRAND = '#154363';
const ACCENT = '#c9734a';

function itemHtml(it, idx) {
  const reviewUrl = `${SITE_URL}/?review=${encodeURIComponent(it.id)}`;
  const meta = [it.sourceName, it.publishedDate && new Date(`${it.publishedDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), it.topic]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' &middot; ');
  return `
  <tr><td style="padding:0 0 18px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e9ee;border-radius:12px;background:#ffffff;">
      <tr><td style="padding:20px 22px;">
        <div style="font-size:12px;color:#6b7a88;letter-spacing:.02em;margin-bottom:6px;">${idx + 1}. ${meta}</div>
        <div style="font-size:18px;line-height:1.35;font-weight:700;color:${BRAND};margin-bottom:8px;">${escapeHtml(it.title)}</div>
        <div style="font-size:15px;line-height:1.55;color:#2b3640;margin-bottom:10px;">${escapeHtml(it.summary)}</div>
        ${it.whyItMatters ? `<div style="font-size:14px;line-height:1.5;color:#4a5763;background:#f6f1ec;border-left:3px solid ${ACCENT};padding:8px 12px;border-radius:4px;margin-bottom:14px;"><strong>Why it matters for our families:</strong> ${escapeHtml(it.whyItMatters)}</div>` : ''}
        <details style="margin-bottom:14px;"><summary style="font-size:13px;color:#6b7a88;cursor:pointer;">Drafted post text</summary>
          <div style="font-size:14px;line-height:1.55;color:#2b3640;white-space:pre-wrap;padding-top:8px;">${escapeHtml(it.body)}</div>
        </details>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="padding-right:10px;">
            <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:999px;">✏️ Review &amp; post to website</a>
          </td>
          <td>
            <a href="${escapeHtml(it.sourceUrl)}" style="display:inline-block;color:${BRAND};text-decoration:none;font-weight:600;font-size:14px;padding:9px 16px;border-radius:999px;border:1px solid ${BRAND};">Read original ↗</a>
          </td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>`;
}

const intro = String(digest.intro || '').trim();
const emptyNote = digest.emptyNote || 'No significant new stillbirth news or research surfaced this week. We’ll keep watching.';

const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f6f8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f8;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <tr><td style="padding:0 0 18px 0;">
        <div style="font-size:13px;color:#6b7a88;">Noah’s Crew &middot; Weekly digest</div>
        <div style="font-size:24px;font-weight:700;color:${BRAND};margin:4px 0 6px;">Stillbirth news &amp; research — week of ${escapeHtml(prettyWeek)}</div>
        <div style="font-size:15px;line-height:1.55;color:#2b3640;">${escapeHtml(intro || `Here are ${created.length} new stories worth considering for the Recent News section. Each one is already saved as a private draft on the website — nothing is public until you click “Review & post”, make any edits, and hit “Save & publish”.`)}</div>
      </td></tr>
      ${created.length ? created.map(itemHtml).join('\n') : `<tr><td style="padding:20px;background:#fff;border-radius:12px;font-size:15px;color:#2b3640;">${escapeHtml(emptyNote)}</td></tr>`}
      <tr><td style="padding:8px 0 0 0;">
        <a href="${SITE_URL}/?portal=news" style="display:inline-block;background:${ACCENT};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:999px;">Open all drafts in the Crew Portal</a>
      </td></tr>
      <tr><td style="padding:18px 0 0 0;font-size:12px;line-height:1.5;color:#7c8894;">
        How it works: “Review &amp; post” opens the Noah’s Crew site and loads that draft into the Crew Portal editor (sign in with Google as a Crew admin). Change anything you like — headline, summary, full text, add a photo — then click <strong>Save &amp; publish</strong>. Drafts you don’t want can be deleted from the portal’s News tab. Stories are gathered automatically every Thursday; please verify facts against the original source before posting.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'noahs-digest-'));
const htmlPath = path.join(outDir, 'digest.html');
fs.writeFileSync(htmlPath, html);
console.log(`Email HTML written to ${htmlPath}`);

if (NO_EMAIL || DRY_RUN) {
  console.log('Email not sent (--dry-run / --no-email).');
  process.exit(0);
}

// ---------- send ----------

const subject = `Noah’s Crew: stillbirth news digest — week of ${prettyWeek}${created.length ? ` (${created.length} draft${created.length === 1 ? '' : 's'} to review)` : ''}`;
const gmailArgs = ['--to', RECIPIENTS.join(','), '--subject', subject, '--body-file', htmlPath, '--html', '--default-style', ''];
try {
  execFileSync('gmail', ['mutate', 'send', ...gmailArgs], { stdio: 'inherit' });
  console.log(`DIGEST_SENT to ${RECIPIENTS.join(', ')}`);
} catch (err) {
  console.error(`gmail send failed (${err.message}); creating a Gmail draft instead.`);
  execFileSync('gmail', ['mutate', 'create-draft', ...gmailArgs], { stdio: 'inherit' });
  console.log('DIGEST_DRAFTED (Gmail draft in troberts81@gmail.com — open Drafts and click Send)');
}
