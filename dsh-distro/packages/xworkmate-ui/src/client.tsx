import { apply as applyBrand } from './brand/client.js'
import { apply as applyLayout } from './layout/client.js'
import { apply as applyHome } from './home/client.js'

export const inject = ['slots', 'locale', 'layout', 'theme']

export function apply(ctx: unknown): void {
  applyBrand(ctx as Parameters<typeof applyBrand>[0])
  applyLayout(ctx as Parameters<typeof applyLayout>[0])
  applyHome(ctx as Parameters<typeof applyHome>[0])
}
