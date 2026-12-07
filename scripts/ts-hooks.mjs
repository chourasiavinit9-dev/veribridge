// Lets Node load the app's TypeScript sources for the live smoke test: resolves extensionless
// relative imports and replaces the build-time `server-only` marker with an empty module.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true }
    const fromDependency = context.parentURL?.includes('/node_modules/')
    if (fromDependency || !specifier.startsWith('.') || /\.(m?[jt]s|json)$/.test(specifier))
      return nextResolve(specifier, context)
    try {
      return nextResolve(`${specifier}.ts`, context)
    } catch {
      return nextResolve(`${specifier}/index.ts`, context)
    }
  },
})
