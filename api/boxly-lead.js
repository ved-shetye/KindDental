// api/boxly-lead.js
// Handler to connect Kind Dental waitlist to Boxly AI CRM

const BOXLY_API_KEY = process.env.BOXLY_API_KEY || 'yR740EWndhA-AjcZfqrZZeB2L67fDG9Buy6zZqKYTNs';
const BOXLY_SUBMIT_URL = 'https://api.boxly.ai/api/api_channel/api/v1/submit_enquiry/';

/**
 * Sanitizes and formats phone numbers into strict E.164 (+[country code][number])
 * Boxly strictly rejects any phone number that contains spaces, dashes, or lacks E.164 country code.
 */
function sanitizeE164(phone) {
  if (!phone) return null;
  const raw = String(phone).trim();
  // Remove all spaces, dashes, parentheses, dots
  const stripped = raw.replace(/[\s\-\(\)\.]/g, '');

  if (stripped.startsWith('+')) {
    const clean = '+' + stripped.slice(1).replace(/\D/g, '');
    if (/^\+[1-9]\d{6,14}$/.test(clean)) return clean;
  }

  const numericOnly = stripped.replace(/\D/g, '');

  // UK local number starting with 0 (e.g. 07xxx or 01xxx or 02xxx)
  if (numericOnly.startsWith('0')) {
    const ukNumber = '+44' + numericOnly.slice(1);
    if (/^\+[1-9]\d{6,14}$/.test(ukNumber)) return ukNumber;
  }

  // UK number starting with 44 without +
  if (numericOnly.startsWith('44') && numericOnly.length >= 11) {
    const ukNumber = '+' + numericOnly;
    if (/^\+[1-9]\d{6,14}$/.test(ukNumber)) return ukNumber;
  }

  // Any other international number with 7-15 digits
  if (numericOnly.length >= 7 && numericOnly.length <= 15) {
    const standard = '+' + numericOnly;
    if (/^\+[1-9]\d{6,14}$/.test(standard)) return standard;
  }

  return null;
}

export default async function handler(req, res) {
  // CORS Headers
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
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    body = body || {};

    const { name, email, mobile, spot, agree_marketing } = body;

    if (!name || (!email && !mobile)) {
      return res.status(400).json({
        success: false,
        error: 'Name and at least Email or Mobile are required.'
      });
    }

    const cleanName = String(name).trim();
    const cleanEmail = email ? String(email).trim() : null;
    const rawMobile = mobile ? String(mobile).trim() : '';
    const cleanPhone = sanitizeE164(rawMobile);

    console.log(`[Boxly] Processing waitlist lead: "${cleanName}" | Email: "${cleanEmail}" | Mobile: "${rawMobile}" -> E.164: "${cleanPhone}"`);

    // Helper to send to Boxly API
    async function submitToBoxly(includePhone) {
      const payload = {
        lead: {
          full_name: cleanName,
          first_name: cleanName.split(' ')[0],
          last_name: cleanName.split(' ').slice(1).join(' ') || undefined,
          email: cleanEmail || undefined,
          phone: includePhone ? (cleanPhone || undefined) : undefined,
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
- Lead Name: ${cleanName}
- Email: ${cleanEmail || 'N/A'}
- Mobile: ${rawMobile || 'N/A'} (E.164: ${cleanPhone || 'N/A'})
- Spot Reserved: ${spot ? `SPOT #${String(spot).padStart(3, '0')}` : 'Founder Pass'}
- STAGE: New Inquiry
- LEAD SOURCE: Website
- Marketing Opt-in: ${agree_marketing ? 'Yes' : 'No'}
- Claimed Offer: 50% Off Teeth Whitening + Complimentary Annual Membership (£45 value) + Early Priority Booking`
          }
        ]
      };

      const resp = await fetch(BOXLY_SUBMIT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': BOXLY_API_KEY
        },
        body: JSON.stringify(payload)
      });

      const data = await resp.json().catch(() => ({}));
      return { ok: resp.ok, status: resp.status, data };
    }

    // Attempt 1: submit with cleaned phone if valid
    let result = await submitToBoxly(!!cleanPhone);

    // If Boxly rejected specifically due to phone format error and we have email, retry without phone field
    if (!result.ok && cleanEmail && JSON.stringify(result.data).toLowerCase().includes('phone')) {
      console.warn('[Boxly] Phone rejected by Boxly, retrying with email-only lead record...');
      result = await submitToBoxly(false);
    }

    if (!result.ok) {
      console.error('[Boxly] Error response from Boxly API:', result.status, result.data);
      return res.status(result.status).json({
        success: false,
        error: result.data,
        message: 'Boxly rejected the lead submission'
      });
    }

    console.log('[Boxly] Successfully created lead in Boxly CRM. ID:', result.data.id);
    return res.status(200).json({
      success: true,
      lead_id: result.data.id,
      message: 'Lead successfully submitted to Boxly CRM'
    });
  } catch (error) {
    console.error('[Boxly] Exception handling submission:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
