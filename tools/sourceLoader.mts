// Lets Node load the app's TypeScript sources for the live smoke test: resolves the '@/' alias and extensionless
// imports, and replaces the build-time `server-only` marker with an empty module.
import { registerHooks } from 'node:module'

const SOURCE_ROOT = new URL('../src/', import.meta.url)
const hasFileExtension = (specifier: string): boolean => /\.(m?[jt]s|json)$/.test(specifier)

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true }
    if (context.parentURL?.includes('/node_modules/')) return nextResolve(specifier, context)
    const target = specifier.startsWith('@/') ? new URL(specifier.slice(2), SOURCE_ROOT).href : specifier
    const isOwnCode = target.startsWith('.') || target.startsWith('file:')
    return nextResolve(isOwnCode && !hasFileExtension(target) ? `${target}.ts` : target, context)
  },
})
