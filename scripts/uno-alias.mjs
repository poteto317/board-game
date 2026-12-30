import path from 'node:path'
import {fileURLToPath} from 'node:url'

const defaultRootDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)))

function stripQueryHash(id) {
  return id.replace(/[?#].*$/, '')
}

function normalizeKey(filePath) {
  const normalized = path.resolve(filePath).replaceAll('\\', '/').replace(/\.(?:tsx|ts)$/, '')
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

export function resolveDisabledUnoBridge(source, importer, rootDir = defaultRootDir) {
  if (!importer || !source || source.startsWith('\0') || importer.startsWith('\0')) return null
  const cleanSource = stripQueryHash(source)
  const cleanImporter = stripQueryHash(importer)
  if (!cleanSource || (!cleanSource.startsWith('.') && !cleanSource.startsWith('@/') && !path.isAbsolute(cleanSource))) {
    return null
  }
  const candidate = cleanSource.startsWith('@/')
    ? path.resolve(rootDir, cleanSource.slice(2))
    : path.isAbsolute(cleanSource)
      ? path.resolve(cleanSource)
      : path.resolve(path.dirname(cleanImporter), cleanSource)
  const key = normalizeKey(candidate)
  const map = new Map([
    [normalizeKey(path.join(rootDir, 'app/uno/uiBridge')), path.resolve(rootDir, 'app/uno/uiBridge.disabled.tsx')],
    [normalizeKey(path.join(rootDir, 'lib/uno/clientBridge')), path.resolve(rootDir, 'lib/uno/clientBridge.disabled.ts')],
    [normalizeKey(path.join(rootDir, 'lib/uno/serverBridge')), path.resolve(rootDir, 'lib/uno/serverBridge.disabled.ts')]
  ])
  return map.get(key) ?? null
}

/** UNO source that a public bundle must never contain. */
export function isPrivateUnoModule(id, rootDir = defaultRootDir) {
  const file = path.relative(rootDir, stripQueryHash(id)).replaceAll('\\', '/')
  return /^(app|lib)\/uno\//.test(file) && !/\.disabled\.tsx?$/.test(file) && !['lib/uno/enabled.ts', 'lib/uno/exclusion.ts'].includes(file)
}

function refuse(id) {
  if (isPrivateUnoModule(id)) throw new Error(`${path.basename(id)} must not be part of a public build`)
}

// The bridges swap the known entry points; this stops any import around them.
export const unoModuleGuard = {
  esbuild: {
    name: 'banbiyori-uno-guard',
    setup(build) {
      build.onLoad({filter: /[\\/](app|lib)[\\/]uno[\\/]/}, args => { refuse(args.path) })
    }
  },
  vite: {
    name: 'banbiyori-uno-guard',
    transform(_code, id) { refuse(id) }
  }
}
