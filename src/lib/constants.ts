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
export const MEDIA_KINDS = ['image', 'audio'] as const

export const LIMITS = {
  TEXT_CHARS: 6000,
  LIST_ITEMS: 20,
  /** Claims Gemini may extract from one forward. */
  CLAIMS: 5,
  SHORT_TEXT_CHARS: 200,
  /** Two attachments of up to 4 MB each, base64-encoded, plus text: well under Gemini's 20 MB inline request limit. */
  MAX_BODY_BYTES: 12 * 1024 * 1024,
  MEDIA_BYTES: 4 * 1024 * 1024,
  MEDIA_BASE64_CHARS: Math.ceil((4 * 1024 * 1024) / 3) * 4,
  RATE_LIMIT_PER_MINUTE: 20,
  RATE_WINDOW_MS: 60_000,
  /** Above this many tracked clients, idle ones are forgotten. */
  RATE_LIMIT_KEYS: 10_000,
  CACHE_ENTRIES: 100,
  CACHE_TTL_MS: 60 * 60 * 1000,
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

export const EMERGENCY_NUMBERS = { UNIFIED: '112', AMBULANCE: '108', POLICE: '100', FIRE: '101' } as const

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
