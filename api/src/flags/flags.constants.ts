// Chaves de feature flag conhecidas pela plataforma. O efetivo do tenant é
// calculado sobre esta lista: override do tenant → default global → false.
export const KNOWN_FLAGS = [
  'map_dark',
  'map_satellite',
  'map_provider_maptiler',
  'adsb_traffic',
  'sisant_enrichment',
] as const;

export type KnownFlag = (typeof KNOWN_FLAGS)[number];
