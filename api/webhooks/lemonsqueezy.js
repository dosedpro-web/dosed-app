/**
 * Vercel Serverless Function — LemonSqueezy Webhook Handler
 *
 * Receives order_created events from LemonSqueezy, verifies
 * the HMAC signature, and upserts the customer into Supabase.
 *
 * Environment variables required:
 *   LEMON_SQUEEZY_WEBHOOK_SECRET — HMAC signing secret from LemonSqueezy
 *   SUPABASE_URL — https://iymmuhvoebfkqtwzilkw.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY — service role key (server-side only)
 *
 * ZERO npm dependencies — uses only Node.js built-ins.
 */

const crypto = require('crypto');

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
 * Verify the LemonSqueezy HMAC-SHA256 signature.
 */
function verifySignature(rawBody, signature, secret) {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(rawBody);
  const digest = hmac.digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(digest, 'utf8'),
    Buffer.from(signature, 'utf8')
  );
}

/**
 * Determine the product tier from the product name.
 */
function determineTier(productName) {
  const name = (productName || '').toLowerCase();
  if (name.includes('pro')) return 'pro';
  if (name.includes('core')) return 'core';
  if (name.includes('update') || name.includes('subscription')) return 'subscription';
  // Default fallback
  return 'core';
}

/**
 * Upsert a customer record into Supabase via the REST API.
 * Uses the service_role key for admin-level access.
 */
async function upsertCustomer({ email, tier, orderId }) {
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
    ls_order_id: orderId,
    active: true,
  });

  // Upsert: if a row with the same email+tier exists, update it.
  // We use the Prefer header with resolution=merge-duplicates.
  // This requires a unique constraint on (email, tier) in Supabase,
  // but if not present, it will just insert.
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

  const secret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
  if (!secret) {
    console.error('LEMON_SQUEEZY_WEBHOOK_SECRET not set');
    return res.status(500).json({ error: 'Webhook secret not configured' });
  }

  try {
    // Read raw body
    const rawBody = await getRawBody(req);
    const signature = req.headers['x-signature'] || '';

    // Verify HMAC signature
    if (!signature || !verifySignature(rawBody, signature, secret)) {
      console.warn('Invalid webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    // Parse the payload
    const payload = JSON.parse(rawBody.toString('utf8'));
    const eventName = payload.meta?.event_name;

    console.log(`LemonSqueezy webhook received: ${eventName}`);

    // Only process order_created events
    if (eventName !== 'order_created') {
      return res.status(200).json({ message: `Event ${eventName} ignored` });
    }

    // Extract customer data
    const data = payload.data;
    const attributes = data?.attributes || {};
    const email = attributes.user_email || '';
    const orderId = String(data?.id || '');

    // Get product name from first order item or from the order itself
    const firstLineItem = attributes.first_order_item || {};
    const productName = firstLineItem.product_name || attributes.product_name || '';

    if (!email) {
      console.warn('No email found in webhook payload');
      return res.status(400).json({ error: 'No email in payload' });
    }

    const tier = determineTier(productName);

    console.log(`Processing order: email=${email}, tier=${tier}, orderId=${orderId}, product=${productName}`);

    // Upsert into Supabase
    await upsertCustomer({ email, tier, orderId });

    console.log(`Customer upserted: ${email} → ${tier}`);

    return res.status(200).json({ message: 'OK', tier, email });

  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
