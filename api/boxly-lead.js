// api/boxly-lead.js
// Vercel Serverless Function to connect Kind Dental waitlist to Boxly AI CRM

const BOXLY_API_KEY = process.env.BOXLY_API_KEY || 'yR740EWndhA-AjcZfqrZZeB2L67fDG9Buy6zZqKYTNs';
const BOXLY_SUBMIT_URL = 'https://api.boxly.ai/api/api_channel/api/v1/submit_enquiry/';

export default async function handler(req, res) {
  // Set CORS headers so it can be called safely
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { name, email, mobile, spot, agree_marketing } = body;

    if (!name || (!email && !mobile)) {
      return res.status(400).json({ error: 'Name and at least Email or Mobile are required.' });
    }

    // Format phone to E.164 if UK mobile (e.g., 07xxx -> +447xxx)
    let formattedPhone = (mobile || '').trim();
    if (formattedPhone.startsWith('07')) {
      formattedPhone = '+44' + formattedPhone.slice(1);
    } else if (formattedPhone.startsWith('447')) {
      formattedPhone = '+' + formattedPhone;
    }

    // Build payload matching Boxly CRM API Channel schema
    const boxlyPayload = {
      lead: {
        full_name: name.trim(),
        first_name: name.trim().split(' ')[0],
        last_name: name.trim().split(' ').slice(1).join(' ') || undefined,
        email: email ? email.trim() : undefined,
        phone: formattedPhone || undefined,
        stage: 'New Inquiry',
        lead_source: 'Website',
        source: 'Website',
        status: 'New Inquiry',
        tags: ['Founder Waitlist', 'Website Lead']
      },
      stage: 'New Inquiry',
      lead_source: 'Website',
      notes: [
        {
          description: `Kind Dental Founder Waitlist Registration:
- Lead Name: ${name.trim()}
- Email: ${email ? email.trim() : 'N/A'}
- Mobile: ${formattedPhone || 'N/A'}
- Spot Reserved: ${spot ? `SPOT #${String(spot).padStart(3, '0')}` : 'Founder Pass'}
- STAGE: New Inquiry
- LEAD SOURCE: Website
- Marketing Opt-in: ${agree_marketing ? 'Yes' : 'No'}
- Claimed Offer: 50% Off Teeth Whitening + Complimentary Annual Membership (£45 value) + Early Priority Booking`
        }
      ]
    };

    // Forward to Boxly CRM
    const boxlyResponse = await fetch(BOXLY_SUBMIT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': BOXLY_API_KEY
      },
      body: JSON.stringify(boxlyPayload)
    });

    const responseData = await boxlyResponse.json().catch(() => ({}));

    if (!boxlyResponse.ok) {
      console.error('Boxly API error:', boxlyResponse.status, responseData);
      return res.status(boxlyResponse.status).json({
        success: false,
        error: responseData,
        message: 'Boxly returned an error'
      });
    }

    return res.status(200).json({
      success: true,
      lead_id: responseData.id,
      message: 'Lead successfully submitted to Boxly CRM'
    });
  } catch (error) {
    console.error('Error processing Boxly lead submission:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
