/**
 * Vercel Serverless Function — Creem Webhook Handler
 *
 * Receives checkout.completed and subscription events from Creem,
 * verifies the HMAC-SHA256 signature, and upserts the customer into Supabase.
 *
 * Environment variables required:
 *   CREEM_WEBHOOK_SECRET — Signing secret from Creem Developers > Webhooks
 *   SUPABASE_URL — https://iymmuhvoebfkqtwzilkw.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY — service role key (server-side only)
 *
 * ZERO npm dependencies — uses only Node.js built-ins.
 */

const crypto = require('crypto');

// Product ID → tier mapping (LIVE)
const PRODUCT_TIER_MAP = {
  'prod_5OqJEkjri4BgN4Xjl897gj': 'core',
  'prod_4kBGNiZbjnwfWPhBqpVvNt': 'pro',
  'prod_79rOOwcZkwiCx3dlEhilXV': 'subscription',
};

// Disable Vercel's default body parsing so we can read raw body for HMAC
module.exports.config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Read the raw request body as a Buffer.
 */
function getRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Verify the Creem HMAC-SHA256 signature.
 * Creem sends the signature in the 'creem-signature' header.
 */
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

/**
 * Determine the product tier from the product ID.
 */
function determineTier(productId) {
  if (PRODUCT_TIER_MAP[productId]) {
    return PRODUCT_TIER_MAP[productId];
  }
  // Fallback: try to guess from any product name if available
  return 'core';
}

/**
 * Upsert a customer record into Supabase via the REST API.
 * Uses the service_role key for admin-level access.
 */
async function upsertCustomer({ email, tier, orderId, customerId }) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars');
  }

  const restUrl = `${supabaseUrl}/rest/v1/customers`;

  const body = JSON.stringify({
    email: email,
    tier: tier,
    purchased_at: new Date().toISOString(),
    creem_order_id: orderId,
    creem_customer_id: customerId,
    active: true,
  });

  // Upsert: if a row with the same email+tier exists, update it.
  const response = await fetch(`${restUrl}?on_conflict=email,tier`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': serviceRoleKey,
      'Authorization': `Bearer ${serviceRoleKey}`,
      'Prefer': 'resolution=merge-duplicates',
    },
    body: body,
  });

  if (!response.ok) {
    const errText = await response.text();
    // If the on_conflict fails (no unique constraint), try a simple insert
    if (response.status === 400 || response.status === 409) {
      const insertResponse = await fetch(restUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': serviceRoleKey,
          'Authorization': `Bearer ${serviceRoleKey}`,
          'Prefer': 'return=minimal',
        },
        body: body,
      });
      if (!insertResponse.ok) {
        const insertErr = await insertResponse.text();
        throw new Error(`Supabase insert failed: ${insertResponse.status} ${insertErr}`);
      }
      return;
    }
    throw new Error(`Supabase upsert failed: ${response.status} ${errText}`);
  }
}

/**
 * Main handler.
 */
module.exports = async function handler(req, res) {
  // Only accept POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secret = process.env.CREEM_WEBHOOK_SECRET;
  if (!secret) {
    console.error('CREEM_WEBHOOK_SECRET not set');
    return res.status(500).json({ error: 'Webhook secret not configured' });
  }

  try {
    // Read raw body
    const rawBody = await getRawBody(req);
    const signature = req.headers['creem-signature'] || '';

    // Verify HMAC signature
    if (!signature || !verifySignature(rawBody, signature, secret)) {
      console.warn('Invalid Creem webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    // Parse the payload
    const event = JSON.parse(rawBody.toString('utf8'));
    const eventType = event.type || event.event_type || '';

    console.log(`Creem webhook received: ${eventType}`);

    // Handle different event types
    switch (eventType) {
      case 'checkout.completed': {
        const data = event.data || event;
        const email = data.customer?.email || data.email || '';
        const productId = data.product_id || data.product || '';
        const orderId = data.id || data.checkout_id || '';
        const customerId = data.customer_id || data.customer?.id || '';

        if (!email) {
          console.warn('No email found in checkout.completed payload');
          return res.status(400).json({ error: 'No email in payload' });
        }

        const tier = determineTier(productId);
        console.log(`Processing checkout: email=${email}, tier=${tier}, orderId=${orderId}, productId=${productId}`);

        await upsertCustomer({ email, tier, orderId, customerId });
        console.log(`Customer upserted: ${email} → ${tier}`);

        return res.status(200).json({ message: 'OK', tier, email });
      }

      case 'subscription.created':
      case 'subscription.renewed': {
        const data = event.data || event;
        const email = data.customer?.email || data.email || '';
        const customerId = data.customer_id || data.customer?.id || '';
        const subscriptionId = data.id || data.subscription_id || '';

        if (!email) {
          console.warn('No email found in subscription payload');
          return res.status(400).json({ error: 'No email in payload' });
        }

        console.log(`Subscription active: email=${email}, subscriptionId=${subscriptionId}`);

        await upsertCustomer({
          email,
          tier: 'subscription',
          orderId: subscriptionId,
          customerId,
        });

        return res.status(200).json({ message: 'OK', tier: 'subscription', email });
      }

      case 'subscription.canceled':
      case 'subscription.expired': {
        const data = event.data || event;
        const email = data.customer?.email || data.email || '';
        console.log(`Subscription ended: email=${email}, type=${eventType}`);
        // Optionally mark subscription as inactive in Supabase
        // For now, we just acknowledge it
        return res.status(200).json({ message: `${eventType} acknowledged` });
      }

      default: {
        console.log(`Unhandled event type: ${eventType}`);
        return res.status(200).json({ message: `Event ${eventType} ignored` });
      }
    }

  } catch (err) {
    console.error('Creem webhook error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
