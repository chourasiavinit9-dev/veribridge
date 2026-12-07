import 'server-only'

import { defineAdapter } from '../../core/adapter'
import { civicFloor } from './emergency'
import { verifyCivic } from './evidence'
import { CIVIC_GATES } from './gates'
import { planCivic } from './plan'
import { CivicExtractSchema } from './schema'

/** Wires the civic adapter together; each part lives in its own file beside this one. */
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
  verify: verifyCivic,
  plan: planCivic,
})
