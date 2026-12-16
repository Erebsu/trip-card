import "server-only";

/**
 * Server-only map secrets. Never import this file from Client Components.
 * Values are read lazily so `next build` works without secrets.
 */
export function mapServerEnv() {
  return {
    amapJsSecurityCode: process.env.AMAP_JS_SECURITY_CODE?.trim() || null,
    amapWebServiceKey: process.env.AMAP_WEB_SERVICE_KEY?.trim() || null,
    routingProvider: process.env.ROUTING_PROVIDER?.trim() || null,
    routingApiKey: process.env.ROUTING_API_KEY?.trim() || null,
  };
}
