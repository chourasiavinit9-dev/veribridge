import { EMERGENCY_NUMBERS } from '../../constants'
import type { FloorResult } from '../../core/adapter'
import type { Action } from '../../core/types'

interface CivicRule {
  reason: string
  pattern: RegExp
  /** A road accident with injured people: bystanders also get the Good Samaritan guidance. */
  roadInjury: boolean
}

/** Deterministic imminent-danger rules for civic and road reports (English). */
export const CIVIC_RULES: readonly CivicRule[] = [
  {
    reason: 'Report describes imminent danger to people',
    roadInjury: false,
    pattern: new RegExp(
      String.raw`\b(people (are )?trapped|building (has )?collaps\w*|gas leak|` +
        String.raw`(house|building|factory|shop) (is )?on fire|fire (has )?broke out|` +
        String.raw`drowning|flood ?water (is )?rising)\b`,
      'i',
    ),
  },
  {
    reason: 'Road accident with injured people',
    roadInjury: true,
    pattern: new RegExp(
      String.raw`\b(accident|crash\w*|collision|collided|overturned|skidded|` +
        String.raw`hit by|run over)\b[^.]{0,80}\b(injured|bleeding|unconscious|` +
        String.raw`not moving|trapped|hurt)\b|\b(injured|bleeding|unconscious)\b[^.]{0,80}\b(accident|` +
        String.raw`crash\w*|collision|collided|overturned)\b`,
      'i',
    ),
  },
  {
    reason: 'Possible heatstroke',
    roadInjury: false,
    pattern: /\b(heat ?stroke|collapsed in the heat|fainted in the (sun|heat))\b/i,
  },
]

const CALL_112: Action = {
  id: `floor-${EMERGENCY_NUMBERS.UNIFIED}`,
  kind: 'call',
  label: `Call ${EMERGENCY_NUMBERS.UNIFIED} now`,
  detail:
    `Unified emergency number. Ambulance: ${EMERGENCY_NUMBERS.AMBULANCE}. ` +
    `Fire: ${EMERGENCY_NUMBERS.FIRE}. Move to safety first if you can.`,
  verified: true,
  evidenceIds: [],
}

const GOOD_SAMARITAN: Action = {
  id: 'floor-good-samaritan',
  kind: 'do',
  label: 'You can help the injured without fear of legal trouble',
  detail:
    "India's Good Samaritan protection (Motor Vehicles Act, section 134A) protects people " +
    'who help road-accident victims in good faith. Do not move someone with a possible neck ' +
    'or back injury unless they are in danger.',
  verified: true,
  evidenceIds: [],
}

export function civicFloor(text: string): FloorResult {
  const matched = CIVIC_RULES.filter((rule) => rule.pattern.test(text))
  if (matched.length === 0) return { emergency: false, reasons: [], actions: [] }
  const roadInjury = matched.some((rule) => rule.roadInjury)
  return {
    emergency: true,
    reasons: matched.map((rule) => rule.reason),
    actions: roadInjury ? [CALL_112, GOOD_SAMARITAN] : [CALL_112],
  }
}
