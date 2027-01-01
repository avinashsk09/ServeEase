const NotificationDelivery = require('../models/NotificationDelivery');

/**
 * Transactional Email adapter (Resend REST API via native fetch).
 * Configure RESEND_API_KEY and EMAIL_FROM in environment variables.
 */
async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'ServeEase <no-reply@serveease.app>';
  if (!apiKey) {
    return { status: 'skipped_unconfigured', providerMessageId: '', error: 'RESEND_API_KEY not set' };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  return { status: 'sent', providerMessageId: data.id || '', error: '' };
}

/**
 * Pluggable WhatsApp Business Cloud API adapter.
 * Configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable.
 */
async function sendWhatsApp({ to, message }) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    return { status: 'skipped_unconfigured', providerMessageId: '', error: 'WhatsApp credentials not set' };
  }

  const cleanPhone = String(to || '').replace(/[^\d]/g, '');
  if (!cleanPhone) {
    return { status: 'failed', providerMessageId: '', error: 'Invalid phone number' };
  }

  const res = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'text',
      text: { body: message },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`WhatsApp HTTP ${res.status}: ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const msgId = data.messages && data.messages[0] ? data.messages[0].id : '';
  return { status: 'sent', providerMessageId: msgId, error: '' };
}

/**
 * Idempotent delivery wrapper: records every event in NotificationDelivery
 * with a unique eventKey so retries never send duplicate notifications.
 */
async function dispatchOnce({ eventKey, bookingId, channel, eventType, recipient, sendFn }) {
  if (!recipient) return null;

  const existing = await NotificationDelivery.findOne({ eventKey }).lean();
  if (existing && (existing.status === 'sent' || existing.status === 'skipped_unconfigured')) {
    return existing;
  }

  let result;
  try {
    result = await sendFn();
  } catch (err) {
    result = { status: 'failed', providerMessageId: '', error: err.message };
  }

  try {
    return await NotificationDelivery.findOneAndUpdate(
      { eventKey },
      {
        $set: {
          booking: bookingId || null,
          channel,
          eventType,
          recipient,
          status: result.status,
          providerMessageId: result.providerMessageId || '',
          lastError: result.error || '',
        },
        $inc: { attempts: 1 },
      },
      { upsert: true, new: true }
    ).lean();
  } catch (err) {
    // Handle concurrent unique key race safely
    if (err && err.code === 11000) {
      return NotificationDelivery.findOne({ eventKey }).lean();
    }
    console.warn('[NotificationDelivery] Record error:', err.message);
    return null;
  }
}

async function dispatchBookingEvent({ booking, eventType, recipientEmail, recipientPhone, subject, message, invoiceUrl }) {
  const baseUrl = (process.env.APP_BASE_URL || 'https://online-service-booking-system.vercel.app').replace(/\/$/, '');
  const fullInvoiceUrl = invoiceUrl ? `${baseUrl}${invoiceUrl}` : `${baseUrl}/bookings/${booking._id}/invoice`;
  const textBody = `${message}\n\nBooking: ${booking.bookingNumber}\nStatus: ${booking.status}\nInvoice: ${fullInvoiceUrl}`;
  const htmlBody = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#0f172a;">ServeEase — ${subject}</h2>
      <p style="color:#334155;line-height:1.5;">${message}</p>
      <p style="color:#475569;font-size:14px;"><strong>Booking:</strong> ${booking.bookingNumber}<br/><strong>Status:</strong> ${booking.status}</p>
      <a href="${fullInvoiceUrl}" style="display:inline-block;margin-top:12px;background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">View Invoice &amp; Details</a>
    </div>
  `;

  const tasks = [];
  if (recipientEmail) {
    tasks.push(
      dispatchOnce({
        eventKey: `${booking._id}:${eventType}:email:${recipientEmail}`,
        bookingId: booking._id,
        channel: 'email',
        eventType,
        recipient: recipientEmail,
        sendFn: () => sendEmail({ to: recipientEmail, subject, html: htmlBody, text: textBody }),
      })
    );
  }
  if (recipientPhone) {
    tasks.push(
      dispatchOnce({
        eventKey: `${booking._id}:${eventType}:whatsapp:${recipientPhone}`,
        bookingId: booking._id,
        channel: 'whatsapp',
        eventType,
        recipient: recipientPhone,
        sendFn: () => sendWhatsApp({ to: recipientPhone, message: textBody }),
      })
    );
  }
  return Promise.allSettled(tasks);
}

module.exports = {
  sendEmail,
  sendWhatsApp,
  dispatchOnce,
  dispatchBookingEvent,
};
