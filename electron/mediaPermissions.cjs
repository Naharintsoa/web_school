function isTrustedMediaRequest(permission, details, currentUrl, trustedOrigin) {
  if (permission !== 'media' ||
      details?.isMainFrame !== true ||
      !Array.isArray(details.mediaTypes) ||
      details.mediaTypes.length === 0 ||
      details.mediaTypes.some(type => type !== 'video' && type !== 'audio')) return false;

  try {
    return new URL(details.requestingUrl).origin === trustedOrigin &&
      new URL(details.securityOrigin).origin === trustedOrigin &&
      new URL(currentUrl).origin === trustedOrigin;
  } catch {
    return false;
  }
}

module.exports = { isTrustedMediaRequest };
