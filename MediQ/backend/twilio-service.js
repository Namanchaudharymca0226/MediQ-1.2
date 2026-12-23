/**
 * Twilio / WhatsApp messaging helper for MediQ.
 * Reads credentials exclusively from environment variables (.env via dotenv).
 */

function formatWhatsAppFrom(rawFrom) {
  const value = String(rawFrom || 'whatsapp:+17372508034').trim();
  if (value.startsWith('whatsapp:')) return value;
  const digits = value.replace(/\D/g, '');
  return `whatsapp:+${digits}`;
}

function formatWhatsAppTo(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) {
    throw new Error('A valid recipient phone number is required.');
  }

  // Handle duplicate 91 prefix (e.g. 91919760542350 -> 919760542350)
  while (digits.length === 14 && digits.startsWith('9191')) {
    digits = digits.slice(2);
  }
  // Strip leading 0 on 11-digit local numbers (e.g. 09760542350 -> 9760542350)
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  // Convert 10-digit Indian mobile numbers to +91
  if (digits.length === 10) {
    return `whatsapp:+91${digits}`;
  }
  return `whatsapp:+${digits}`;
}

function getTwilioConfig() {
  const accountSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const whatsappFrom = formatWhatsAppFrom(process.env.TWILIO_WHATSAPP_FROM);
  const contentSid = String(process.env.TWILIO_CONTENT_SID || '').trim();

  return {
    accountSid,
    authToken,
    whatsappFrom,
    contentSid,
    isConfigured: Boolean(accountSid && authToken)
  };
}

async function sendWhatsAppMessage(toPhone, body, tokenCode = '', appointmentDate = '', appointmentTime = '') {
  const { accountSid, authToken, whatsappFrom, contentSid, isConfigured } = getTwilioConfig();
  if (!isConfigured) {
    throw new Error('Twilio credentials are missing. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in backend/.env.');
  }

  const formattedTo = formatWhatsAppTo(toPhone);
  console.log('Attempting WhatsApp send', {
    from: whatsappFrom,
    to: formattedTo,
    token: tokenCode || 'N/A'
  });

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const params = new URLSearchParams({
    From: whatsappFrom,
    To: formattedTo
  });
  if (contentSid) {
    params.set('ContentSid', contentSid);
    params.set('ContentVariables', JSON.stringify({
      '1': appointmentDate,
      '2': appointmentTime
    }));
  } else {
    params.set('Body', String(body || ''));
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params.toString()
  });

  const rawText = await response.text();
  let parsed = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch (_) {}

  if (!response.ok) {
    const err = new Error(parsed?.message || `Twilio API error (${response.status}): ${rawText}`);
    err.code = parsed?.code || response.status;
    err.moreInfo = parsed?.more_info || parsed?.moreInfo || '';
    console.error('Twilio WhatsApp send failed:', {
      code: err.code,
      message: err.message,
      moreInfo: err.moreInfo
    });
    throw err;
  }

  console.log(`WhatsApp sent successfully! SID: ${parsed?.sid || 'unknown'}`);
  return parsed;
}

module.exports = {
  getTwilioConfig,
  formatWhatsAppTo,
  formatWhatsAppFrom,
  sendWhatsAppMessage
};
