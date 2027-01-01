const crypto = require('crypto');

/**
 * Generates weak ETag headers on safe GET HTML/JSON responses and returns
 * 304 Not Modified when the client's If-None-Match header matches.
 * Applies only to public cacheable responses (never personalized authenticated pages).
 */
function publicEtag(req, res, next) {
  if (req.method !== 'GET' || (req.session && req.session.userId)) {
    return next();
  }

  const origSend = res.send.bind(res);
  res.send = function sendWithEtag(body) {
    if (res.statusCode === 200 && body && (typeof body === 'string' || Buffer.isBuffer(body))) {
      const hash = crypto.createHash('sha1').update(body).digest('base64url');
      const etag = `W/"${hash}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');

      const incoming = req.get('if-none-match');
      if (incoming && incoming === etag) {
        return res.status(304).end();
      }
    }
    return origSend(body);
  };

  return next();
}

module.exports = publicEtag;
