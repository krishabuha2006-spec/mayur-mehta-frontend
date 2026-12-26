export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

function isAllowedOrigin(origin, hostHeader) {
  if (!origin) return false;
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (configured.includes(origin) || DEFAULT_ALLOWED_ORIGINS.includes(origin)) {
    return true;
  }
  if (hostHeader) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === hostHeader) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export default async function handler(req, res) {
  const requestOrigin = req.headers.origin;
  const originAllowed = isAllowedOrigin(requestOrigin, req.headers.host);

  // 1. CORS Preflight (restricted to allowed / same-host origins)
  if (req.method === 'OPTIONS') {
    if (originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id, Idempotency-Key, Pragma, Cache-Control, x-vendor-company-id, x-vendor-link-id');
    return res.status(originAllowed || !requestOrigin ? 200 : 403).end();
  }

  // 2. Resolve target URL
  const { path } = req.query;
  const targetPath = Array.isArray(path) ? path.join('/') : (path || '');

  // Extract query string excluding internal proxy params
  const queryParams = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query || {})) {
    if (key !== 'path') {
      if (Array.isArray(value)) {
        value.forEach((v) => queryParams.append(key, v));
      } else {
        queryParams.append(key, value);
      }
    }
  }
  const queryString = queryParams.toString() ? '?' + queryParams.toString() : '';
  const backendBase = (process.env.BACKEND_API_URL || 'https://mmdesign.nexallianceit.com').replace(/\/+$/, '');
  const targetUrl = `${backendBase}/api/${targetPath}${queryString}`;

  try {
    // 3. Prepare headers
    const forwardHeaders = { ...req.headers };
    delete forwardHeaders.host;
    delete forwardHeaders.connection;
    delete forwardHeaders['content-length'];

    const upstreamOrigin =
      process.env.UPSTREAM_ALLOWED_ORIGIN ||
      (originAllowed ? requestOrigin : `https://${req.headers.host || 'localhost'}`);
    forwardHeaders.origin = upstreamOrigin;
    forwardHeaders.referer = `${upstreamOrigin}/`;

    const options = {
      method: req.method,
      headers: forwardHeaders
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.body !== undefined) {
        if (typeof req.body === 'object' && !(req.body instanceof Buffer)) {
          options.body = JSON.stringify(req.body);
          if (!forwardHeaders['content-type']) {
            forwardHeaders['content-type'] = 'application/json';
          }
        } else {
          options.body = req.body;
        }
      } else {
        const rawBuf = await readRawBody(req);
        if (rawBuf.length > 0) {
          options.body = rawBuf;
          options.duplex = 'half';
        }
      }
    }

    const backendRes = await fetch(targetUrl, options);
    const data = Buffer.from(await backendRes.arrayBuffer());

    // Forward Set-Cookie headers properly
    const rawSetCookies = backendRes.headers.getSetCookie
      ? backendRes.headers.getSetCookie()
      : backendRes.headers.get('set-cookie');

    if (rawSetCookies) {
      res.setHeader('set-cookie', rawSetCookies);
    }

    res.status(backendRes.status);
    const contentType = backendRes.headers.get('content-type') || 'application/json';
    res.setHeader('content-type', contentType);
    const contentDisposition = backendRes.headers.get('content-disposition');
    if (contentDisposition) {
      res.setHeader('content-disposition', contentDisposition);
    }
    return res.send(data);
  } catch (err) {
    return res.status(502).json({
      success: false,
      message: 'Proxy Error: ' + err.message
    });
  }
}
