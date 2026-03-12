/**
 * Vercel Serverless Function — Creem Subscription → Beehiiv Tagging
 *
 * When a customer subscribes to DOSED Updates (€9.99/mo) via Creem,
 * this webhook handler:
 *   1. Verifies the Creem HMAC-SHA256 signature
 *   2. Looks up the subscriber in Beehiiv by email
 *   3. Adds a "paid_updates" tag (subscription.active / subscription.paid)
 *   4. Sets a custom field "paid_status" = "active"
 *   5. Enrolls into a paid-subscriber automation (if configured)
 *   6. On cancellation: updates "paid_status" = "canceled"
 *
 * Environment variables required:
 *   CREEM_BEEHIIV_WEBHOOK_SECRET — Signing secret from the Beehiiv Paid Tagging webhook in Creem
 *   BEEHIIV_API_KEY — Beehiiv API key (full access)
 *   BEEHIIV_PUB_ID — Beehiiv publication ID
 *
 * ZERO npm dependencies — uses only Node.js built-ins.
 */

const crypto = require('crypto');

// ─── Configuration ───────────────────────────────────────────────
const UPDATES_PRODUCT_ID = 'prod_79rOOwcZkwiCx3dlEhilXV';
const PAID_TAG = 'paid_updates';
const BEEHIIV_BASE = 'https://api.beehiiv.com/v2';
const PAID_AUTOMATION_ID = process.env.BEEHIIV_PAID_AUTOMATION_ID || 'aut_f53a35e0-7c24-4253-be2f-0cdb0ad7d3cf';

// ─── Disable Vercel body parsing for HMAC verification ───────────
module.exports.config = {
  api: {
    bodyParser: false,
  },
};

// ─── Helpers ─────────────────────────────────────────────────────

function getRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function verifySignature(rawBody, signature, secret) {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(rawBody);
  const digest = hmac.digest('hex');
  try {
    return crypto.timingSafeEqual(
      Buffer.from(digest, 'utf8'),
      Buffer.from(signature, 'utf8')
    );
  } catch {
    return false;
  }
}

function beehiivHeaders(apiKey) {
  return {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Look up a Beehiiv subscriber by email.
 * Returns the subscription object (with sub_ ID) or null.
 */
async function findSubscriberByEmail(email, pubId, apiKey) {
  const encodedEmail = encodeURIComponent(email);
  const url = `${BEEHIIV_BASE}/publications/${pubId}/subscriptions?email=${encodedEmail}&limit=1`;

  const res = await fetch(url, {
    method: 'GET',
    headers: beehiivHeaders(apiKey),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Beehiiv lookup failed: ${res.status} ${errText}`);
    return null;
  }

  const data = await res.json();
  if (data.data && data.data.length > 0) {
    return data.data[0];
  }
  return null;
}

/**
 * Create a new Beehiiv subscriber (if they don't exist yet).
 * Returns the subscription object.
 */
async function createSubscriber(email, pubId, apiKey) {
  const url = `${BEEHIIV_BASE}/publications/${pubId}/subscriptions`;

  const res = await fetch(url, {
    method: 'POST',
    headers: beehiivHeaders(apiKey),
    body: JSON.stringify({
      email,
      reactivate_existing: true,
      send_welcome_email: false,
      double_opt_override: 'off',
      utm_source: 'creem',
      utm_medium: 'paid_subscription',
      custom_fields: [
        { name: 'paid_status', value: 'active' },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Beehiiv create failed: ${res.status} ${errText}`);
    return null;
  }

  const data = await res.json();
  return data.data || null;
}

/**
 * Add the "paid_updates" tag to a subscriber.
 * Beehiiv auto-creates the tag if it doesn't exist.
 */
async function addPaidTag(subscriptionId, pubId, apiKey) {
  const url = `${BEEHIIV_BASE}/publications/${pubId}/subscriptions/${subscriptionId}/tags`;

  const res = await fetch(url, {
    method: 'POST',
    headers: beehiivHeaders(apiKey),
    body: JSON.stringify({
      tags: [PAID_TAG],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Beehiiv tag failed: ${res.status} ${errText}`);
    return false;
  }

  return true;
}

/**
 * Update a custom field on the subscriber (e.g. paid_status).
 */
async function updateCustomField(subscriptionId, pubId, apiKey, fieldName, fieldValue) {
  const url = `${BEEHIIV_BASE}/publications/${pubId}/subscriptions/${subscriptionId}`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: beehiivHeaders(apiKey),
    body: JSON.stringify({
      custom_fields: [
        { name: fieldName, value: fieldValue },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Beehiiv custom field update failed: ${res.status} ${errText}`);
    return false;
  }

  return true;
}

/**
 * Enroll a subscriber into the paid automation.
 * This is required — Beehiiv's "Add by API" trigger only fires
 * when you explicitly call the automations/journeys endpoint.
 */
async function enrollInPaidAutomation(email, pubId, apiKey) {
  const url = `${BEEHIIV_BASE}/publications/${pubId}/automations/${PAID_AUTOMATION_ID}/journeys`;

  const res = await fetch(url, {
    method: 'POST',
    headers: beehiivHeaders(apiKey),
    body: JSON.stringify({
      email,
      double_opt_override: 'off',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`Beehiiv automation enrollment failed: ${res.status} ${errText}`);
    return false;
  }

  return true;
}

/**
 * Ensure subscriber exists in Beehiiv and return their subscription object.
 * Creates them if they're not already subscribed.
 */
async function ensureSubscriber(email, pubId, apiKey) {
  // First, try to find existing subscriber
  let subscriber = await findSubscriberByEmail(email, pubId, apiKey);

  if (subscriber) {
    return subscriber;
  }

  // Not found — create a new subscriber
  console.log(`Subscriber not found in Beehiiv, creating: ${email}`);
  subscriber = await createSubscriber(email, pubId, apiKey);

  return subscriber;
}

// ─── Main Handler ────────────────────────────────────────────────

module.exports = async function handler(req, res) {
  // Only accept POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Check env vars
  const secret = process.env.CREEM_BEEHIIV_WEBHOOK_SECRET || process.env.CREEM_WEBHOOK_SECRET;
  const apiKey = process.env.BEEHIIV_API_KEY;
  const pubId = process.env.BEEHIIV_PUB_ID;

  if (!secret) {
    console.error('CREEM_WEBHOOK_SECRET not set');
    return res.status(500).json({ error: 'Webhook secret not configured' });
  }
  if (!apiKey || !pubId) {
    console.error('BEEHIIV_API_KEY or BEEHIIV_PUB_ID not set');
    return res.status(500).json({ error: 'Beehiiv credentials not configured' });
  }

  try {
    // 1. Read raw body & verify signature
    const rawBody = await getRawBody(req);
    const signature = req.headers['creem-signature'] || '';

    if (!signature || !verifySignature(rawBody, signature, secret)) {
      console.warn('Invalid Creem webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    // 2. Parse payload
    const event = JSON.parse(rawBody.toString('utf8'));
    const eventType = event.eventType || '';
    const obj = event.object || {};
    const email = obj.customer?.email || '';
    const productId = obj.product?.id || '';

    console.log(`Creem subscription webhook: ${eventType}, email=${email}, product=${productId}`);

    // 3. Only process events for the Updates subscription product
    if (productId && productId !== UPDATES_PRODUCT_ID) {
      console.log(`Ignoring event — not the Updates product (got ${productId})`);
      return res.status(200).json({ message: 'Ignored — different product' });
    }

    if (!email) {
      console.warn('No customer email in webhook payload');
      return res.status(400).json({ error: 'No email in payload' });
    }

    // 4. Route by event type
    switch (eventType) {

      // ── New subscription or renewal payment ──
      case 'subscription.active':
      case 'subscription.paid': {
        console.log(`Granting paid access: ${email}`);

        // Ensure subscriber exists in Beehiiv
        const subscriber = await ensureSubscriber(email, pubId, apiKey);
        if (!subscriber || !subscriber.id) {
          console.error(`Could not find/create subscriber in Beehiiv: ${email}`);
          return res.status(500).json({ error: 'Beehiiv subscriber lookup failed' });
        }

        const subId = subscriber.id;
        console.log(`Beehiiv subscriber found: ${subId}`);

        // Add "paid_updates" tag
        const tagged = await addPaidTag(subId, pubId, apiKey);
        console.log(`Tag added: ${tagged}`);

        // Set custom field paid_status = active
        const fieldUpdated = await updateCustomField(subId, pubId, apiKey, 'paid_status', 'active');
        console.log(`Custom field updated: ${fieldUpdated}`);

        // Enroll into the paid-subscriber automation
        const enrolled = await enrollInPaidAutomation(email, pubId, apiKey);
        console.log(`Automation enrollment: ${enrolled}`);

        return res.status(200).json({
          message: 'OK',
          email,
          beehiiv_sub: subId,
          tagged,
          field_updated: fieldUpdated,
          automation_enrolled: enrolled,
        });
      }

      // ── Cancellation ──
      case 'subscription.canceled':
      case 'subscription.expired': {
        console.log(`Revoking paid access: ${email}`);

        const subscriber = await findSubscriberByEmail(email, pubId, apiKey);
        if (!subscriber || !subscriber.id) {
          console.log(`Subscriber not found in Beehiiv for cancellation: ${email}`);
          return res.status(200).json({ message: 'Subscriber not found, nothing to revoke' });
        }

        const subId = subscriber.id;

        // Update custom field paid_status = canceled
        // (Beehiiv API doesn't support tag removal, so we use the custom field for filtering)
        const fieldUpdated = await updateCustomField(subId, pubId, apiKey, 'paid_status', 'canceled');
        console.log(`Paid status set to canceled: ${fieldUpdated}`);

        return res.status(200).json({
          message: `${eventType} processed`,
          email,
          beehiiv_sub: subId,
          field_updated: fieldUpdated,
        });
      }

      // ── Scheduled cancel (user canceled but subscription runs until period end) ──
      case 'subscription.scheduled_cancel': {
        console.log(`Subscription scheduled to cancel: ${email}`);

        const subscriber = await findSubscriberByEmail(email, pubId, apiKey);
        if (subscriber && subscriber.id) {
          await updateCustomField(subscriber.id, pubId, apiKey, 'paid_status', 'canceling');
        }

        return res.status(200).json({ message: 'Scheduled cancel acknowledged', email });
      }

      // ── Past due (payment failed) ──
      case 'subscription.past_due': {
        console.log(`Subscription past due: ${email}`);

        const subscriber = await findSubscriberByEmail(email, pubId, apiKey);
        if (subscriber && subscriber.id) {
          await updateCustomField(subscriber.id, pubId, apiKey, 'paid_status', 'past_due');
        }

        return res.status(200).json({ message: 'Past due acknowledged', email });
      }

      default: {
        console.log(`Unhandled subscription event: ${eventType}`);
        return res.status(200).json({ message: `Event ${eventType} ignored` });
      }
    }

  } catch (err) {
    console.error('Creem subscription webhook error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
