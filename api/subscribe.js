module.exports = async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email } = req.body || {};

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email required' });
  }

  const API_KEY = 'Hx0I9FZLkbJMVIz6sAKaSbs0zo4tnUyX8XJDbBTYMfzXLLh4ZU0tMEAyByXmoplc';
  const PUB_ID = 'pub_f6bbbcd4-7575-427a-9b02-fe68c20a7f9e';
  const AUTOMATION_ID = 'aut_17f4ff77-9dae-47c8-98dc-f7300790abfb';
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  };

  try {
    // Step 1: Create the subscription
    const subResponse = await fetch(
      `https://api.beehiiv.com/v2/publications/${PUB_ID}/subscriptions`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email,
          reactivate_existing: true,
          send_welcome_email: false,
          double_opt_override: 'off',
          utm_source: 'dosed.pro',
          utm_medium: 'website'
        })
      }
    );

    const subData = await subResponse.json();

    if (!subResponse.ok) {
      return res.status(subResponse.status).json({ error: subData.message || 'Subscription failed' });
    }

    // Step 2: Enroll into welcome sequence automation
    try {
      await fetch(
        `https://api.beehiiv.com/v2/publications/${PUB_ID}/automations/${AUTOMATION_ID}/journeys`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            email,
            double_opt_override: 'off'
          })
        }
      );
    } catch (e) {
      // Automation enrollment failed silently — subscriber is still added
    }

    return res.status(200).json({ success: true, id: subData.data?.id });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};
