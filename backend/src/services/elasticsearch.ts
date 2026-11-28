import { config } from '../config';
import { EmailRecord, getAllEmails } from '../db';

let isElasticsearchConnected = false;

// Check if Elasticsearch is up and ensure index exists
export async function initElasticsearch(): Promise<void> {
  try {
    const res = await fetch(config.elasticsearch.url, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`Status ${res.status}`);
    }

    isElasticsearchConnected = true;
    console.log('[Elasticsearch] Connected to Elasticsearch cluster at:', config.elasticsearch.url);

    // Create index if it does not exist
    const checkIndex = await fetch(`${config.elasticsearch.url}/${config.elasticsearch.index}`, {
      method: 'HEAD',
    });

    if (checkIndex.status === 404) {
      const createRes = await fetch(`${config.elasticsearch.url}/${config.elasticsearch.index}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mappings: {
            properties: {
              id: { type: 'keyword' },
              sender_email: { type: 'keyword' },
              recipient_email: { type: 'keyword' },
              subject: { type: 'text' },
              body: { type: 'text' },
              scheduled_time: { type: 'date' },
              sent_time: { type: 'date' },
              status: { type: 'keyword' },
            },
          },
        }),
      });

      if (createRes.ok) {
        console.log('[Elasticsearch] Created index:', config.elasticsearch.index);
      }
    }
  } catch (err: any) {
    isElasticsearchConnected = false;
    console.log('[Elasticsearch] Elasticsearch not running on ' + config.elasticsearch.url + '. Search will use database fallback.');
  }
}

// Index a single email into Elasticsearch
export async function indexEmail(email: EmailRecord): Promise<void> {
  if (!isElasticsearchConnected) return;

  try {
    const url = `${config.elasticsearch.url}/${config.elasticsearch.index}/_doc/${encodeURIComponent(email.id)}`;
    await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: email.id,
        sender_email: email.sender_email,
        recipient_email: email.recipient_email,
        subject: email.subject,
        body: email.body,
        scheduled_time: email.scheduled_time,
        sent_time: email.sent_time,
        status: email.status,
      }),
    });
  } catch (err: any) {
    console.error('[Elasticsearch] Error indexing email:', err.message);
  }
}

// Search emails using Elasticsearch query, with database fallback
export async function searchEmails(queryText: string): Promise<EmailRecord[]> {
  const cleanQuery = (queryText || '').trim();
  if (!cleanQuery) {
    return getAllEmails();
  }

  // If Elasticsearch is connected, query it first
  if (isElasticsearchConnected) {
    try {
      const searchUrl = `${config.elasticsearch.url}/${config.elasticsearch.index}/_search`;
      const body = {
        query: {
          multi_match: {
            query: cleanQuery,
            fields: ['subject^2', 'body', 'recipient_email', 'sender_email', 'status'],
            fuzziness: 'AUTO',
          },
        },
        size: 50,
      };

      const res = await fetch(searchUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const json = (await res.json()) as any;
        const hits = json.hits?.hits || [];
        const all = await getAllEmails();
        const map = new Map(all.map((item) => [item.id, item]));

        const results: EmailRecord[] = [];
        for (const hit of hits) {
          const email = map.get(hit._id);
          if (email) results.push(email);
        }
        return results;
      }
    } catch (err: any) {
      console.error('[Elasticsearch] Query failed, falling back to DB:', err.message);
    }
  }

  // Fallback: search in database records
  const all = await getAllEmails();
  const lower = cleanQuery.toLowerCase();
  return all.filter((item) => {
    return (
      item.recipient_email.toLowerCase().includes(lower) ||
      item.sender_email.toLowerCase().includes(lower) ||
      item.subject.toLowerCase().includes(lower) ||
      item.body.toLowerCase().includes(lower) ||
      item.status.toLowerCase().includes(lower)
    );
  });
}
