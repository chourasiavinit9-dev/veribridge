/**
 * Fails when a relative link in a tracked Markdown file points at a file or heading that does not exist.
 * Web links are not fetched (CI has no reason to depend on other sites); they only have to use https.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

interface Link {
  file: string
  line: number
  target: string
}

/** Absolute path, so the check never runs whatever `git` happens to be first on PATH. */
const GIT = '/usr/bin/git'

const markdownFiles = (): string[] =>
  execFileSync(GIT, ['ls-files', '*.md'], { encoding: 'utf8' }).split('\n').filter(Boolean)

/** Every `[text](target)` on one line, read with plain string search. */
function linksOnLine(text: string): string[] {
  const targets: string[] = []
  let from = text.indexOf('](')
  while (from !== -1) {
    const end = text.indexOf(')', from + 2)
    if (end === -1) break
    targets.push(text.slice(from + 2, end).trim())
    from = text.indexOf('](', end)
  }
  return targets
}

/** Lines outside fenced code blocks, with their 1-based numbers. */
function proseLines(content: string): Array<[number, string]> {
  let fenced = false
  return content.split('\n').flatMap((text, index): Array<[number, string]> => {
    if (text.trimStart().startsWith('```')) {
      fenced = !fenced
      return []
    }
    return fenced ? [] : [[index + 1, text]]
  })
}

function collectLinks(file: string): Link[] {
  return proseLines(readFileSync(file, 'utf8')).flatMap(([line, text]) =>
    linksOnLine(text).map((target) => ({ file, line, target })),
  )
}

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens. */
function slug(heading: string): string {
  const kept = [...heading.toLowerCase()].filter((char) => /[\p{L}\p{N} _-]/u.test(char)).join('')
  return kept.trim().replaceAll(' ', '-')
}

function anchorsOf(file: string): Set<string> {
  const headings = proseLines(readFileSync(file, 'utf8'))
    .map(([, text]) => text)
    .filter((text) => text.startsWith('#'))
  return new Set(headings.map((text) => slug(text.replace(/^#+/, ''))))
}

function problem(link: Link): string | undefined {
  const { file, target } = link
  if (target.startsWith('https://') || target.startsWith('mailto:')) return undefined
  if (target.startsWith('http://')) return 'uses http instead of https'
  const [relative = '', anchor] = target.split('#')
  const resolved = relative === '' ? file : path.join(path.dirname(file), relative)
  if (!existsSync(resolved)) return `missing file ${resolved}`
  if (anchor === undefined || !resolved.endsWith('.md')) return undefined
  return anchorsOf(resolved).has(anchor) ? undefined : `missing heading #${anchor} in ${resolved}`
}

const files = markdownFiles()
const links = files.flatMap(collectLinks)
const broken = links.flatMap((link) => {
  const reason = problem(link)
  return reason === undefined ? [] : [`${link.file}:${link.line} ${link.target} (${reason})`]
})
for (const line of broken) console.error(line)
console.log(`${links.length} links in ${files.length} Markdown files, ${broken.length} broken.`)
process.exitCode = broken.length === 0 ? 0 : 1
