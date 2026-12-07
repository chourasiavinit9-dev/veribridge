// Fails when a module in src/lib, src/hooks or src/components exports a name that no other file
// (source, test or tool) references, so dead exports cannot accumulate. Usage: node tools/check-exports.mts
import fs from 'node:fs'
import path from 'node:path'

const SEARCHED = ['src', 'tests', 'e2e', 'tools']
const CODE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.mjs']
const MODULE_FOLDERS = ['src/lib/', 'src/hooks/', 'src/components/']
const EXPORT = /export\s+(?:async\s+)?(?:const|function|class|type|interface)\s+(\w+)/g

function walk(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]))
}

const files = SEARCHED.flatMap(walk).filter((file) => CODE_EXTENSIONS.some((extension) => file.endsWith(extension)))
const text = new Map(files.map((file): [string, string] => [file, fs.readFileSync(file, 'utf8')]))
const modules = files.filter((file) =>
  MODULE_FOLDERS.some((folder) => file.split(path.sep).join('/').startsWith(folder)),
)

const usedElsewhere = (name: string, owner: string): boolean =>
  files.some((other) => other !== owner && new RegExp(`\\b${name}\\b`).test(text.get(other) ?? ''))

const unused = modules.flatMap((file) =>
  [...(text.get(file) ?? '').matchAll(EXPORT)]
    .map((match) => match[1] ?? '')
    .filter((name) => !usedElsewhere(name, file))
    .map((name) => `${file}: ${name}`),
)
console.log(
  unused.length === 0 ? `No unused exports in ${modules.length} modules.` : `Unused exports:\n${unused.join('\n')}`,
)
process.exit(unused.length === 0 ? 0 : 1)
