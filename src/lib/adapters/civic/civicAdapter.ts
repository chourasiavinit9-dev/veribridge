// Wires the civic adapter from its schema, rules, verification and plan.

import 'server-only'

import { defineAdapter } from '@/lib/core/adapterContract'

import { buildCivicPlan } from './buildCivicPlan'
import { CivicExtractSchema } from './civicExtractSchema'
import { CIVIC_GATES, civicFloor } from './civicRules'
import { verifyCivicReport } from './verifyCivicReport'

/** Wires the civic adapter together from its schema, rules, verification and plan modules. */
export const civicAdapter = defineAdapter({
  id: 'civic',
  label: 'Disaster, traffic, weather or news report',
  description:
    'Reports, road incidents, weather emergencies and forwarded news become a checked claim, ' +
    'safety advice and a ready-to-review CAP alert or Open311 request. Nothing is sent ' +
    'automatically.',
  placeholder: 'e.g. Truck overturned on NH48 near Manesar toll, two people injured, traffic stuck for 3 km',
  extractionSchema: CivicExtractSchema,
  extractionInstructions:
    'Classify the report (use "traffic" for jams and blocked roads, "heat" for extreme heat, ' +
    '"rumor" for forwarded claims) and extract its location, severity and checkable claims. ' +
    'Never invent a location.',
  gateQuestions: CIVIC_GATES,
  floor: civicFloor,
  verify: verifyCivicReport,
  plan: buildCivicPlan,
})
