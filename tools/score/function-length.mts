// Heuristic function-length scan used by the Code Quality checks. It finds lines that start a function
// (a `function` declaration, an arrow function assigned to a variable, or an indented method) and counts
// lines to the matching closing brace.
import type { Context } from './context.mts'

const LONG_FUNCTION_LINES = 25
const FUNCTION_DECLARATION = /^\s*(export\s+)?(default\s+)?(async\s+)?function\b[^(]*\(/
const MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'async', 'readonly'])
const CONTROL = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return'])
const WORD_CHAR = /[\w$]/
const strip = (l: string): string => l.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')

/** The identifier at the start of `text` (letters, digits, `_`, `$`), or '' if there is none. */
function leadingWord(text: string): string {
  let end = 0
  while (end < text.length && WORD_CHAR.test(text.charAt(end))) end++
  return text.slice(0, end)
}

/** `text` without a leading `word` that is followed by whitespace, or undefined when it does not start so. */
function afterKeyword(text: string, word: string): string | undefined {
  if (!text.startsWith(word) || !/^\s/.test(text.slice(word.length))) return undefined
  return text.slice(word.length).trimStart()
}

/** After the parameter list: an optional `: Type`, then `=>`, then `{`. */
function arrowBody(rest: string): boolean {
  let text = rest.trimStart()
  if (text.startsWith(':')) {
    const typeEnd = [...text.slice(1)].findIndex((ch) => ch === '=' || ch === '{')
    if (typeEnd < 1) return false
    text = text.slice(typeEnd + 1)
  }
  return text.startsWith('=>') && text.slice(2).trimStart().startsWith('{')
}

/** `(params)` or a single identifier, then the arrow body. */
function paramsThenArrow(text: string): boolean {
  if (text.startsWith('(')) {
    const close = text.indexOf(')')
    return close !== -1 && arrowBody(text.slice(close + 1))
  }
  const word = leadingWord(text)
  return word !== '' && arrowBody(text.slice(word.length))
}

/** `[export] const|let|var name [: Type] = [async] (params) [: Type] => {` */
function startsArrowFunction(line: string): boolean {
  const trimmed = line.trimStart()
  const declaration = afterKeyword(trimmed, 'export') ?? trimmed
  const afterDeclare = ['const', 'let', 'var'].map((keyword) => afterKeyword(declaration, keyword)).find(Boolean)
  const name = afterDeclare ? leadingWord(afterDeclare) : ''
  if (!afterDeclare || name === '') return false
  const rest = afterDeclare.slice(name.length).trimStart()
  const equals = rest.indexOf('=')
  const typePart = rest.slice(0, equals)
  if (equals === -1 || (typePart !== '' && !(typePart.startsWith(':') && typePart.length > 1))) return false
  const value = rest.slice(equals + 1).trimStart()
  const withoutAsync = value.startsWith('async') ? [value.slice('async'.length).trimStart()] : []
  return [value, ...withoutAsync].some(paramsThenArrow)
}

/** `name (params) [: Type] {` at the end of the line; returns the name. */
function methodTail(text: string): string | undefined {
  const name = leadingWord(text)
  const afterName = text.slice(name.length).trimStart()
  const close = afterName.indexOf(')')
  if (name === '' || !afterName.startsWith('(') || close === -1) return undefined
  const rest = afterName.slice(close + 1).trimStart()
  if (rest === '{') return name
  const firstBrace = rest.indexOf('{')
  return rest.startsWith(':') && firstBrace > 1 && firstBrace === rest.length - 1 ? name : undefined
}

/** An indented `[modifiers] name(params) [: Type] {` line; returns the method name. */
function methodName(line: string): string | undefined {
  if (!/^\s/.test(line)) return undefined
  const words = line.trim()
  if (!words.endsWith('{')) return undefined
  const candidates = [words]
  for (let next = candidates.at(-1) ?? ''; MODIFIERS.has(leadingWord(next)); next = candidates.at(-1) ?? '') {
    const afterModifier = afterKeyword(next, leadingWord(next))
    if (afterModifier === undefined) break
    candidates.push(afterModifier)
  }
  return candidates
    .reverse()
    .map(methodTail)
    .find((name) => name !== undefined)
}

function startsFunction(line: string): boolean {
  if (FUNCTION_DECLARATION.test(line) || startsArrowFunction(line)) return true
  const name = methodName(line)
  return name !== undefined && !CONTROL.has(name)
}

/** Lines from the function's first line to its closing brace, or 0 if it never closes. */
function functionLength(lines: readonly string[], start: number): number {
  let depth = 0
  let started = false
  for (let j = start; j < lines.length; j++) {
    for (const ch of strip(lines[j] ?? '')) {
      if (ch === '{') {
        depth++
        started = true
      } else if (ch === '}') depth--
    }
    if (started && depth <= 0) return j - start + 1
  }
  return 0
}

export function longFunctions(ctx: Context): Array<{ at: string; len: number }> {
  const longFns: Array<{ at: string; len: number }> = []
  for (const f of ctx.appCode) {
    const lines = ctx.read(f).split('\n')
    lines.forEach((line, i) => {
      if (!startsFunction(line)) return
      const len = functionLength(lines, i)
      if (len > LONG_FUNCTION_LINES) longFns.push({ at: `${f}:${i + 1}`, len })
    })
  }
  return longFns.sort((a, b) => b.len - a.len)
}
