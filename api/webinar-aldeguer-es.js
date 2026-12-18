// Registro webinar Dr. Xavier Aldeguer 2026-12-23 14:00 (Madrid) · VERSION EN CASTELLANO
// Copia de api/webinar-aldeguer.js. Mismo Zoom, workflow de GHL propio (correos en castellano).
//
// Flux:
// 1. Rep dades del formulari de la landing.
// 2. Registra la persona a Zoom i obte join_url individual.
// 3. Envia dades + font + join_url a GoHighLevel (webhook).
//
// Variables d'entorn (Vercel):
//   GHL_WEBHOOK_WEBINAR_ALDEGUER_ES_URL (webhook del workflow de GHL en castellano)
//   ZOOM_MEETING_ID_ALDEGUER_ES        (reunión en castellano, 14:00)
//   ZOOM_ACCOUNT_ID / ZOOM_CLIENT_ID / ZOOM_CLIENT_SECRET (les mateixes del webinar Xevi)

const CAMPAIGN = 'webinar_aldeguer_microbiota_es_20261223';
const PREFIX = 'webinar-aldeguer';

const SOURCE_MAP = {
  landing: { label: 'Landing AM Biota', utm_source: 'ambiota_landing', utm_medium: 'web', utm_content: 'landing_form', tag: `${PREFIX}-src-landing` },
  meta: { label: 'Anuncis Meta', utm_source: 'meta', utm_medium: 'paid_social', utm_content: 'meta_ads', tag: `${PREFIX}-src-meta` },
  insta: { label: 'Instagram organic', utm_source: 'instagram', utm_medium: 'social', utm_content: 'bio_link', tag: `${PREFIX}-src-insta` },
  linkedin: { label: 'LinkedIn', utm_source: 'linkedin', utm_medium: 'social', utm_content: 'post', tag: `${PREFIX}-src-linkedin` },
  email: { label: 'Correu a la base', utm_source: 'ghl_email', utm_medium: 'email', utm_content: 'invitacio', tag: `${PREFIX}-src-email` },
  whatsapp: { label: 'WhatsApp', utm_source: 'whatsapp', utm_medium: 'direct', utm_content: 'whatsapp_share', tag: `${PREFIX}-src-whatsapp` },
  xavier: { label: 'Contactes Dr. Aldeguer', utm_source: 'xavier_aldeguer', utm_medium: 'direct', utm_content: 'ponent_share', tag: `${PREFIX}-src-xavier` },
  equip: { label: 'Contactes equip AM Biota', utm_source: 'ambiota_team', utm_medium: 'direct', utm_content: 'team_contacts', tag: `${PREFIX}-src-equip` },
  academy: { label: 'AM Biota Academy', utm_source: 'ambiota_academy', utm_medium: 'community', utm_content: 'skool_academy', tag: `${PREFIX}-src-academy` },
  eli: { label: 'Enllac Eli', utm_source: 'eli', utm_medium: 'direct', utm_content: 'eli_share', tag: `${PREFIX}-src-eli` },
  marta: { label: 'Enllac Marta', utm_source: 'marta', utm_medium: 'direct', utm_content: 'marta_share', tag: `${PREFIX}-src-marta` },
  general: { label: 'Enllac general', utm_source: 'general', utm_medium: 'direct', utm_content: 'general_share', tag: `${PREFIX}-src-general` },
};

function normalizeSource(value) {
  const key = String(value || 'landing').toLowerCase();
  if (SOURCE_MAP[key]) return key;
  const found = Object.entries(SOURCE_MAP).find(([, config]) => config.utm_source === key);
  return found ? found[0] : 'landing';
}

function buildTags(sourceKey, extraTags, payload) {
  return [...new Set([
    `${PREFIX}-20261223-registrat`,
    'microbiota',
    'idioma-es',
    payload && payload.es_professional_salut ? 'lead-professional' : 'lead-particular',
    payload && payload.consentiment_newsletter ? 'newsletter-optin' : '',
    SOURCE_MAP[sourceKey].tag,
    ...(Array.isArray(extraTags) ? extraTags : []),
  ].filter(Boolean))];
}

function requireEnv(name) {
  const value = process.env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

async function getZoomAccessToken() {
  const accountId = requireEnv('ZOOM_ACCOUNT_ID');
  const clientId = requireEnv('ZOOM_CLIENT_ID');
  const clientSecret = requireEnv('ZOOM_CLIENT_SECRET');

  if (!accountId || !clientId || !clientSecret) {
    return { configured: false, missing: ['ZOOM_ACCOUNT_ID', 'ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET'].filter((name) => !requireEnv(name)) };
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenUrl = `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`;

  const tokenRes = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  const tokenData = await tokenRes.json().catch(() => ({}));

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(`Zoom OAuth error ${tokenRes.status}: ${JSON.stringify(tokenData)}`);
  }

  return { configured: true, accessToken: tokenData.access_token };
}

async function findExistingZoomRegistrant(accessToken, meetingId, email) {
  const encodedMeetingId = encodeURIComponent(meetingId);
  let nextPageToken = '';

  for (let page = 0; page < 5; page += 1) {
    const url = new URL(`https://api.zoom.us/v2/meetings/${encodedMeetingId}/registrants`);
    url.searchParams.set('status', 'approved');
    url.searchParams.set('page_size', '300');
    if (nextPageToken) url.searchParams.set('next_page_token', nextPageToken);

    const listRes = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!listRes.ok) return null;

    const listData = await listRes.json().catch(() => ({}));
    const registrants = Array.isArray(listData.registrants) ? listData.registrants : [];
    const match = registrants.find((item) => String(item.email || '').toLowerCase() === String(email || '').toLowerCase());
    if (match) return match;

    nextPageToken = listData.next_page_token || '';
    if (!nextPageToken) break;
  }

  return null;
}

async function registerZoomRegistrant(payload) {
  const meetingId = requireEnv('ZOOM_MEETING_ID_ALDEGUER_ES');
  const tokenResult = await getZoomAccessToken();

  if (!meetingId || !tokenResult.configured) {
    return {
      configured: false,
      missing: [
        ...(!meetingId ? ['ZOOM_MEETING_ID_ALDEGUER_ES'] : []),
        ...(tokenResult.missing || []),
      ],
    };
  }

  const encodedMeetingId = encodeURIComponent(meetingId);
  const body = {
    email: payload.email,
    first_name: payload.first_name || payload.email,
    last_name: payload.last_name || '',
    org: payload.organization || 'AM Biota',
    job_title: [payload.professio, payload.especialitat].filter(Boolean).join(' · '),
    comments: [
      payload.es_professional_salut ? 'Profesional de la salud' : 'Publico general',
      payload.source_label ? `Fuente: ${payload.source_label}` : '',
    ].filter(Boolean).join('\n'),
  };

  const zoomRes = await fetch(`https://api.zoom.us/v2/meetings/${encodedMeetingId}/registrants`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenResult.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const zoomData = await zoomRes.json().catch(() => ({}));

  if (zoomRes.ok) {
    return {
      configured: true,
      success: true,
      meeting_id: meetingId,
      registrant_id: zoomData.registrant_id || zoomData.id || '',
      join_url: zoomData.join_url || '',
      start_time: zoomData.start_time || '',
      status: zoomData.status || 'created',
      raw_status: zoomRes.status,
    };
  }

  const message = JSON.stringify(zoomData).toLowerCase();
  if (zoomRes.status === 409 || message.includes('already') || message.includes('registrant exists')) {
    const existing = await findExistingZoomRegistrant(tokenResult.accessToken, meetingId, payload.email);
    if (existing) {
      return {
        configured: true,
        success: true,
        duplicate: true,
        meeting_id: meetingId,
        registrant_id: existing.id || existing.registrant_id || '',
        join_url: existing.join_url || '',
        status: existing.status || 'existing',
        raw_status: zoomRes.status,
      };
    }
  }

  throw new Error(`Zoom registrant error ${zoomRes.status}: ${JSON.stringify(zoomData)}`);
}

async function sendToGhl(cleanPayload) {
  const webhookUrl = requireEnv('GHL_WEBHOOK_WEBINAR_ALDEGUER_ES_URL');

  if (!webhookUrl) {
    console.warn('[webinar-aldeguer-es] GHL_WEBHOOK_WEBINAR_ALDEGUER_ES_URL no configurat');
    return { configured: false };
  }

  const ghlRes = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleanPayload),
  });

  if (!ghlRes.ok) {
    throw new Error(`GHL webhook error ${ghlRes.status}`);
  }

  return { configured: true };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const payload = req.body || {};
  const sourceKey = normalizeSource(payload.source_key || payload.src || payload.utm_source);
  const sourceConfig = SOURCE_MAP[sourceKey];

  if (!payload.email || !payload.first_name) {
    return res.status(400).json({ success: false, error: 'Faltan nombre y email' });
  }

  const basePayload = {
    ...payload,
    event_name: payload.event_name || CAMPAIGN,
    event_type: 'webinar_registration',
    source_page: payload.source_page || 'webinar-aldeguer-es',
    source_key: sourceKey,
    source_label: sourceConfig.label,
    utm_source: payload.utm_source || sourceConfig.utm_source,
    utm_medium: payload.utm_medium || sourceConfig.utm_medium,
    utm_campaign: payload.utm_campaign || CAMPAIGN,
    utm_content: payload.utm_content || sourceConfig.utm_content,
    registered_at: payload.registered_at || new Date().toISOString(),
    tags: buildTags(sourceKey, payload.tags, payload),
  };

  const allowMissingGhl = process.env.ALLOW_WEBINAR_PREVIEW_WITHOUT_GHL === 'true';
  if (!requireEnv('GHL_WEBHOOK_WEBINAR_ALDEGUER_ES_URL') && !allowMissingGhl) {
    return res.status(503).json({
      success: false,
      error: 'GHL not configured',
      zoom_configured: 'not_checked',
      message: 'Falta configurar GHL. No se pueden aceptar registros reales sin CRM, emails y tracking comercial.',
    });
  }

  let zoomResult;
  try {
    zoomResult = await registerZoomRegistrant(basePayload);
  } catch (error) {
    console.error('[webinar-aldeguer-es] zoom error:', error.message);
    return res.status(502).json({
      success: false,
      error: 'Zoom registration error',
      detail: error.message,
    });
  }

  const cleanPayload = {
    ...basePayload,
    zoom_configured: Boolean(zoomResult.configured),
    zoom_meeting_id: zoomResult.meeting_id || requireEnv('ZOOM_MEETING_ID_ALDEGUER_ES') || '',
    zoom_registrant_id: zoomResult.registrant_id || '',
    zoom_join_url: zoomResult.join_url || '',
    zoom_registration_status: zoomResult.status || (zoomResult.configured ? 'created' : 'pending_configuration'),
    zoom_duplicate: Boolean(zoomResult.duplicate),
    zoom_missing_env: zoomResult.missing || [],
  };

  const allowIncompleteZoom = process.env.ALLOW_WEBINAR_PREVIEW_WITHOUT_ZOOM === 'true';
  if (!zoomResult.configured && !allowIncompleteZoom) {
    return res.status(503).json({
      success: false,
      error: 'Zoom not configured',
      zoom_configured: false,
      zoom_missing_env: zoomResult.missing || [],
      message: 'Faltan credenciales de Zoom. No se pueden aceptar registros reales sin link individual.',
    });
  }

  let ghlResult;
  try {
    ghlResult = await sendToGhl(cleanPayload);
  } catch (error) {
    console.error('[webinar-aldeguer-es] GHL error:', error.message);
    return res.status(502).json({
      success: false,
      error: 'GHL webhook error',
      zoom: zoomResult,
    });
  }

  if (!ghlResult.configured && !allowMissingGhl) {
    return res.status(503).json({
      success: false,
      error: 'GHL not configured',
      zoom_configured: Boolean(zoomResult.configured),
      zoom_registration_status: cleanPayload.zoom_registration_status,
      message: 'Falta configurar GHL. No se pueden aceptar registros reales sin CRM, emails y tracking comercial.',
    });
  }

  return res.status(200).json({
    success: true,
    ghl_configured: Boolean(ghlResult.configured),
    zoom_configured: Boolean(zoomResult.configured),
    zoom_missing_env: zoomResult.missing || [],
    zoom_join_url: zoomResult.join_url || '',
    zoom_registration_status: cleanPayload.zoom_registration_status,
    source_key: sourceKey,
    tags: cleanPayload.tags,
  });
};
