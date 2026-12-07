// Heuristic function-length scan used by the Code Quality checks.
const LONG_FUNCTION_LINES = 25
const FN_START = [
  /^\s*(export\s+)?(default\s+)?(async\s+)?function\b[^(]*\(/,
  /^\s*(export\s+)?(const|let|var)\s+[\w$]+\s*(:[^=]+)?=\s*(async\s*)?(\([^)]*\)|[\w$]+)\s*(:[^={]+)?=>\s*\{/,
  /^\s+(?:(?:public|private|protected|static|async|readonly)\s+)*([\w$]+)\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
]
const CONTROL = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return'])
const strip = (l) => l.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')

function startsFunction(line) {
  const m = FN_START.map((r) => line.match(r)).find(Boolean)
  return Boolean(m) && !(m[1] && CONTROL.has(m[1]))
}

/** Lines from the function's first line to its closing brace, or 0 if it never closes. */
function functionLength(lines, start) {
  let depth = 0
  let started = false
  for (let j = start; j < lines.length; j++) {
    for (const ch of strip(lines[j])) {
      if (ch === '{') {
        depth++
        started = true
      } else if (ch === '}') depth--
    }
    if (started && depth <= 0) return j - start + 1
  }
  return 0
}

export function longFunctions(ctx) {
  const longFns = []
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
