const test = require('node:test');
const assert = require('node:assert/strict');
const { isTrustedMediaRequest } = require('./mediaPermissions.cjs');

const trustedOrigin = 'https://web-school-izrk.onrender.com';
const validRequest = {
  isMainFrame: true,
  mediaTypes: ['video'],
  requestingUrl: `${trustedOrigin}/students`,
  securityOrigin: trustedOrigin,
};

test('allows an explicit media request only from the trusted main frame', () => {
  assert.equal(isTrustedMediaRequest('media', validRequest, validRequest.requestingUrl, trustedOrigin), true);
});

test('rejects iframe, untrusted-origin, unsupported and malformed requests', () => {
  assert.equal(isTrustedMediaRequest('media', { ...validRequest, isMainFrame: false }, validRequest.requestingUrl, trustedOrigin), false);
  assert.equal(isTrustedMediaRequest('media', { ...validRequest, securityOrigin: 'null' }, validRequest.requestingUrl, trustedOrigin), false);
  assert.equal(isTrustedMediaRequest('display-capture', validRequest, validRequest.requestingUrl, trustedOrigin), false);
  assert.equal(isTrustedMediaRequest('media', { ...validRequest, mediaTypes: ['unknown'] }, validRequest.requestingUrl, trustedOrigin), false);
  assert.equal(isTrustedMediaRequest('media', validRequest, 'file:///offline.html', trustedOrigin), false);
});
