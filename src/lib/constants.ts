// Every enum, limit, threshold and error code in one place.

/** Single source of truth for enums, limits, thresholds and error codes. */

export const ADAPTER_IDS = ['clinical', 'civic'] as const
export const PLAN_STATUSES = ['emergency', 'act', 'review', 'degraded'] as const
export const ACTION_KINDS = ['call', 'go', 'do', 'avoid', 'verify', 'share', 'report'] as const
export const LEDGER_SOURCES = ['rule', 'ai', 'lookup', 'gate', 'system'] as const
export const SEVERITIES = ['contraindicated', 'major', 'moderate', 'minor'] as const
export const INCIDENT_KINDS = [
  'flood',
  'fire',
  'earthquake',
  'accident',
  'traffic',
  'heat',
  'outage',
  'pothole',
  'rumor',
  'other',
] as const
/** The two attachment kinds: a photo and a voice note. */
export type MediaKind = 'image' | 'audio'
/** Confidence gates the adapters ask; the circuit breaker treats injection and the reliability gates specially. */
export const GATE_NAMES = ['urgent', 'complete', 'injection', 'credible', 'actionable'] as const
/** What a piece of evidence is about; behaviour keys off this, never off ids or titles. */
export const EVIDENCE_KINDS = ['interaction', 'air-quality', 'weather', 'earthquake', 'fact-check'] as const

/** 1024 × 1024 bytes. */
const MEBIBYTE = 1_048_576
/** Largest photo or voice note, in megabytes as people see it. */
const MEDIA_MB = 4
/** Two attachments of up to 4 MB each, base64-encoded, plus text: well under Gemini's 20 MB inline request limit. */
const MAX_BODY_MB = 12
/** Base64 turns every 3 bytes into 4 characters. */
const BASE64_BYTES_PER_GROUP = 3
const BASE64_CHARS_PER_GROUP = 4

export const LIMITS = {
  TEXT_CHARS: 6000,
  MEDIA_MB,
  LIST_ITEMS: 20,
  /** Claims Gemini may extract from one forward. */
  CLAIMS: 5,
  /** Claims actually looked up per forward, and fact-check results requested per claim. */
  FACT_CHECK_CLAIMS: 3,
  FACT_CHECK_RESULTS: 3,
  MAX_AGE_YEARS: 120,
  /** Resources in one FHIR handoff bundle. */
  BUNDLE_ENTRIES: 60,
  SHORT_TEXT_CHARS: 200,
  MAX_BODY_BYTES: MAX_BODY_MB * MEBIBYTE,
  MEDIA_BYTES: MEDIA_MB * MEBIBYTE,
  MEDIA_BASE64_CHARS: Math.ceil((MEDIA_MB * MEBIBYTE) / BASE64_BYTES_PER_GROUP) * BASE64_CHARS_PER_GROUP,
  /** Base64 characters read to detect a file's type from its first bytes (18 bytes). */
  MEDIA_SNIFF_BASE64_CHARS: 24,
  RATE_LIMIT_PER_MINUTE: 20,
  RATE_WINDOW_MS: 60_000,
  /** Above this many tracked clients, idle ones are forgotten. */
  RATE_LIMIT_KEYS: 10_000,
  CACHE_ENTRIES: 100,
  /** One hour. */
  CACHE_TTL_MS: 3_600_000,
  /** Per attempt. */
  AI_TIMEOUT_MS: 15_000,
  /** Across every retry and fallback model, so a result (and the emergency floor) is never held longer. */
  AI_TOTAL_TIMEOUT_MS: 45_000,
  AI_RETRY_BACKOFF_MS: 500,
  LOOKUP_TIMEOUT_MS: 6_000,
  QR_MAX_BYTES: 2_300,
  /** Upper bounds for POST /api/packet/verify inputs. */
  PACKET_CHARS: 4_000,
  PUBLIC_KEY_CHARS: 400,
  LOCATION_TIMEOUT_MS: 10_000,
  LOCATION_MAX_AGE_MS: 300_000,
} as const

/** Earthquake corroboration: USGS events within this distance of the report count as nearby. */
export const EARTHQUAKE = { NEARBY_KM: 500, EARTH_RADIUS_KM: 6371 } as const

/** Valid coordinate ranges, shared by the request schema and the form. */
export const COORDINATES = { LAT_MIN: -90, LAT_MAX: 90, LON_MIN: -180, LON_MAX: 180 } as const

/** Decimal places kept: about 100 m for public-data lookups, about 10 m for the device position. */
export const COORDINATE_DECIMALS = { LOOKUP: 3, DEVICE: 4 } as const

/** Hex characters kept from a sha256 hash for short identifiers. */
export const ID_HEX_CHARS = { PACKET_KEY: 8, CAP_ALERT: 16 } as const

export const HTTP_STATUS = {
  BAD_REQUEST: 400,
  REQUEST_TIMEOUT: 408,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const

/** Confidence Circuit Breaker: a gate answer below this confidence forces human review. */
export const GATE_CONFIDENCE_THRESHOLD = 0.7
/** P(true) above this on the injection gate marks the input as hostile. */
export const INJECTION_PROBABILITY_THRESHOLD = 0.5

/** IMD thresholds (India Meteorological Department). */
export const WEATHER_THRESHOLDS = {
  /** Heavy rain: 64.5 mm or more in a day. */
  HEAVY_RAIN_MM: 64.5,
  /** Plains baseline for heat-wave consideration. */
  HOT_PLAINS_C: 40,
  /** Heat wave by actual maximum temperature (plains). */
  HEAT_WAVE_C: 45,
} as const

export const MODELS = {
  EXTRACTOR_DEFAULT: 'gemini-3.8-flash',
  EXTRACTOR_FALLBACK: 'gemini-3.5-flash-lite',
  DECISION_DEFAULT: 'gemini-decision-1',
  DECISION_API_VERSION: 'v1beta',
} as const

/** Indian helplines: 112 unified emergency, 108 ambulance, 101 fire, 14416 Tele-MANAS mental health support. */
export const EMERGENCY_NUMBERS = { UNIFIED: '112', AMBULANCE: '108', FIRE: '101', TELE_MANAS: '14416' } as const

/** Brand colours needed outside CSS (SVG fill, web manifest, browser theme); they match src/styles/tokens.css. */
export const BRAND_COLORS = { LIME: '#d4f13f', BLUE: '#2b3de0', PAPER: '#f4f6ee' } as const

export const API_ERRORS = {
  VALIDATION: 'validation_failed',
  BAD_JSON: 'invalid_json',
  RATE_LIMITED: 'rate_limited',
  PAYLOAD_TOO_LARGE: 'payload_too_large',
  UNSUPPORTED_MEDIA_TYPE: 'unsupported_media_type',
  UNKNOWN_ADAPTER: 'unknown_adapter',
  INTERNAL: 'internal_error',
} as const

export const DISCLAIMER =
  'VeriBridge is a decision aid, not a doctor, pharmacist or emergency service. In danger, ' +
  'call the emergency number first.'
