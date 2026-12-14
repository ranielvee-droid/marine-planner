/** Routes of the ship certificates (the hub, Home and alerts link here). */
export const SHIP_CERTS_BASE = '/ship/certificates'
export const shipCertHref = (id: string): string => `${SHIP_CERTS_BASE}/${encodeURIComponent(id)}`
