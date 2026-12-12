import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function isAtLeast(actual: number[], floor: number[]): boolean {
  const firstDifference = actual.findIndex((value, index) => value !== floor[index])
  return firstDifference < 0 || actual[firstDifference] > floor[firstDifference]
}

describe('security dependency lock', () => {
  it('keeps patched protocol, validation, HTTP and build dependencies in the frozen lockfile', () => {
    const lock = readFileSync('bun.lock', 'utf8')
    // Match every resolved package entry (including nested keys such as "parent/pkg")
    // by the resolved package spec "<name>@<major>.<minor>.<patch>".
    const resolved = new Map<string, number[][]>()
    for (const match of lock.matchAll(/^\s+"[^"]+": \["(@?[^"@\n]+)@(\d+)\.(\d+)\.(\d+)"/gm)) {
      const name = match[1]
      const version = [Number(match[2]), Number(match[3]), Number(match[4])]
      const existing = resolved.get(name) ?? []
      existing.push(version)
      resolved.set(name, existing)
    }

    const floors: Record<string, number[]> = {
      '@modelcontextprotocol/sdk': [1, 32, 0],
      '@hono/node-server': [2, 1, 11],
      hono: [4, 13, 23],
      zod: [4, 6, 6],
      'proxy-addr': [2, 0, 8],
      'body-parser': [2, 4, 0],
      'cross-spawn': [7, 1, 1],
      'fast-uri': [3, 1, 9],
      'ip-address': [10, 7, 4],
      qs: [6, 16, 1],
      '@vitest/mocker': [5, 0, 3],
      vite: [8, 3, 3],
      'source-map-js': [1, 2, 2]
    }

    for (const [name, floor] of Object.entries(floors)) {
      const entries = resolved.get(name)
      expect(entries, `${name} must exist in bun.lock`).toBeDefined()
      expect(entries!.length, `${name} must have at least one resolved entry`).toBeGreaterThan(0)
      for (const version of entries!) {
        expect(isAtLeast(version, floor), `${name}@${version.join('.')} must be >= ${floor.join('.')}`).toBe(true)
      }
    }
  })

  it('enforces a seven-day minimumReleaseAge catch-all rule in renovate.json', () => {
    const config = JSON.parse(readFileSync('renovate.json', 'utf8')) as {
      packageRules?: Array<{
        matchPackageNames?: string[]
        minimumReleaseAge?: string
      }>
    }

    const catchAllRule = config.packageRules?.find(
      (rule) =>
        Array.isArray(rule.matchPackageNames) &&
        rule.matchPackageNames.includes('*') &&
        rule.minimumReleaseAge === '7 days'
    )
    expect(catchAllRule).toBeDefined()
  })
})
