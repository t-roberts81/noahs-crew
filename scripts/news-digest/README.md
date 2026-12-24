# Weekly Stillbirth News Digest

This script powers Noah's Crew's automated weekly stillbirth news & research digest.

## What `publish-digest.mjs` does

1. Reads a researched digest JSON file (`weekOf`, `intro`, `items[]`).
2. Deduplicates items against previously sent source URLs recorded in the Firestore `newsDigestLog` collection.
3. Saves each new item as an **unpublished draft** (`published: false`) in the `news` collection on `noahs-crew-db` (via the Firestore REST API using `gcloud auth print-access-token`). Nothing goes live automatically.
4. Sends an HTML digest email via `gmail mutate send` (falling back to `gmail mutate create-draft` if unattended send is blocked) to `troberts81@gmail.com` and `aghardiman@gmail.com`.
5. Each story card includes a **Review & post to website** button linking to:
   `https://<site-url>/?review=<draftId>`
   Opening that link opens the Crew Portal **News** tab with that draft loaded into the editor so either admin can edit the headline, summary, body, date, location, or add a photo before clicking **Save & publish**.

## Usage

```bash
node scripts/news-digest/publish-digest.mjs /path/to/digest.json
node scripts/news-digest/publish-digest.mjs /path/to/digest.json --dry-run
node scripts/news-digest/publish-digest.mjs /path/to/digest.json --no-email
```

## Digest JSON format

```json
{
  "weekOf": "2026-12-24",
  "intro": "Optional custom intro paragraph.",
  "items": [
    {
      "category": "update",
      "topic": "Research",
      "title": "Headline (3–140 chars)",
      "summary": "1–2 sentence card summary (5–320 chars)",
      "body": "Full draft text (plain text, paragraphs separated by blank lines).",
      "sourceName": "Publication or Organization",
      "sourceUrl": "https://example.com/article",
      "publishedDate": "2026-12-20",
      "whyItMatters": "1 sentence explaining relevance to Noah's Crew families.",
      "eventLocation": ""
    }
  ]
}
```
