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

  try {
    const response = await fetch(
      'https://api.beehiiv.com/v2/publications/pub_f6bbbcd4-7575-427a-9b02-fe68c20a7f9e/subscriptions',
      {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer Hx0I9FZLkbJMVIz6sAKaSbs0zo4tnUyX8XJDbBTYMfzXLLh4ZU0tMEAyByXmoplc',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          reactivate_existing: true,
          send_welcome_email: true,
          utm_source: 'dosed.pro',
          utm_medium: 'website'
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.message || 'Subscription failed' });
    }

    return res.status(200).json({ success: true, id: data.data?.id });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};