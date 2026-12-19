import rawData from '../portfolio.json' with { type: 'json' }
import { validate } from '../scripts/validate.ts'
import type { PortfolioData } from '../src/data.ts'

validate(rawData)
// Use the schema even when a JSON array is empty and TypeScript infers never[].
export const data: PortfolioData = rawData
