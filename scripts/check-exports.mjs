// Fails when a module in src/lib, src/hooks or src/components exports a name that no other file
// (source or test) references, so dead exports cannot accumulate. Usage: node scripts/check-exports.mjs
import fs from 'node:fs'
import path from 'node:path'

const walk = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]))
const CODE = /\.(tsx?|mts|mjs)$/
const files = ['src', 'tests', 'e2e', 'scripts'].flatMap(walk).filter((file) => CODE.test(file))
const text = new Map(files.map((file) => [file, fs.readFileSync(file, 'utf8')]))
const modules = files.filter((file) => /^src\/(lib|hooks|components)\//.test(file.split(path.sep).join('/')))
const EXPORT = /export\s+(?:async\s+)?(?:const|function|class|type|interface)\s+(\w+)/g

const unused = modules.flatMap((file) =>
  [...text.get(file).matchAll(EXPORT)]
    .map((match) => match[1])
    .filter((name) => !files.some((other) => other !== file && new RegExp(`\\b${name}\\b`).test(text.get(other))))
    .map((name) => `${file}: ${name}`),
)
console.log(
  unused.length === 0 ? `No unused exports in ${modules.length} modules.` : `Unused exports:\n${unused.join('\n')}`,
)
process.exit(unused.length === 0 ? 0 : 1)
