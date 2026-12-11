#!/usr/bin/env node
/**
 * XWorkmate DSH Distribution Host Launcher.
 *
 * Invoked by Flutter's DshRuntimeSupervisor:
 *   node <runtimeDir>/dist/host.mjs --host 127.0.0.1 --port <port> --profile xworkmate-distro
 *
 * Responsibilities:
 * 1. Prepare $DSH_HOME/profiles/<profileName>/ from bundled profile assets,
 *    preserving user-edited cordis.patch.yml overrides on app upgrades.
 * 2. Link bundled profile/node_modules cleanly so DSH boots instantaneously
 *    without duplicating dependencies into $DSH_HOME.
 * 3. Spawn `@deepseek-ai/dsh` CLI with `--profile <name> --no-open --host <host> --port <port>`.
 */

import { spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RUNTIME_DIR = resolve(__dirname, '..')
const UNDECIDED_BUILD = 'set this to true or false'

function isTruthyEnvFlag(value) {
  if (typeof value !== 'string') {
    return false
  }
  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true'
}

export function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    host: process.env.DSH_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.DSH_PORT || '19387', 10),
    profile: process.env.DSH_PROFILE || 'xworkmate-distro',
    home: process.env.DSH_HOME?.trim() || '',
    safeMode: isTruthyEnvFlag(process.env.DSH_SAFE_MODE),
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = argv[i + 1]
    if (arg === '--host' && next) {
      opts.host = next
      i += 1
    } else if (arg === '--port' && next) {
      opts.port = Number.parseInt(next, 10)
      i += 1
    } else if (arg === '--profile' && next) {
      opts.profile = next
      i += 1
    } else if (arg === '--home' && next) {
      opts.home = next
      i += 1
    } else if (arg === '--safe-mode') {
      opts.safeMode = true
    }
  }

  if (!Number.isInteger(opts.port) || opts.port <= 0 || opts.port > 65535) {
    throw new Error(`Invalid port: ${opts.port}`)
  }
  return opts
}

export function buildDshSpawnArgs(opts, dshBin) {
  const effectiveProfile = opts.safeMode ? `${opts.profile}-safe` : opts.profile
  return [
    '--max-http-header-size=131072',
    dshBin,
    '--profile',
    effectiveProfile,
    '--no-open',
    '--host',
    opts.host,
    '--port',
    String(opts.port),
  ]
}

function ensureSymlink(target, linkPath) {
  try {
    const st = lstatSync(linkPath)
    if (st.isSymbolicLink() && readlinkSync(linkPath) === target) {
      return
    }
    rmSync(linkPath, { recursive: true, force: true })
  } catch {
    // Missing path, create below.
  }
  symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
}

function resolveWorkspaceSpecifier(pkgName, spec, bundledNodeModules) {
  if (typeof spec !== 'string' || !spec.startsWith('workspace:') || !bundledNodeModules) {
    return spec
  }
  const candidate = join(bundledNodeModules, ...pkgName.split('/'))
  if (!existsSync(candidate)) {
    return spec
  }
  const resolvedTarget = realpathSync(candidate).replaceAll('\\', '/')
  return `link:${resolvedTarget}`
}

function resolveDependencyMap(deps, bundledNodeModules) {
  const resolved = {}
  if (!deps || typeof deps !== 'object') {
    return resolved
  }
  for (const [key, val] of Object.entries(deps)) {
    resolved[key] = resolveWorkspaceSpecifier(key, val, bundledNodeModules)
  }
  return resolved
}

function buildBundledProfilePackageJson(bundledPkgPath, bundledNodeModules) {
  const bundledPkg = JSON.parse(readFileSync(bundledPkgPath, 'utf8'))
  const bundledDeps = resolveDependencyMap(bundledPkg.dependencies, bundledNodeModules)
  const bundledBundles = Array.isArray(bundledPkg?.dsh?.profile?.bundles)
    ? [...bundledPkg.dsh.profile.bundles]
    : []
  return { bundledPkg, bundledDeps, bundledBundles }
}

export function syncProfilePackageJson(
  bundledPkgPath,
  targetPkgPath,
  bundledNodeModules = join(dirname(bundledPkgPath), 'node_modules'),
) {
  const { bundledPkg, bundledDeps, bundledBundles } = buildBundledProfilePackageJson(
    bundledPkgPath,
    bundledNodeModules,
  )

  let existingPkg = null
  if (existsSync(targetPkgPath)) {
    try {
      existingPkg = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
    } catch {
      existingPkg = null
    }
  }

  const existingDeps = existingPkg?.dependencies && typeof existingPkg.dependencies === 'object'
    ? existingPkg.dependencies
    : {}
  const extraDeps = {}
  for (const [key, val] of Object.entries(existingDeps)) {
    if (!Object.hasOwn(bundledDeps, key)) {
      extraDeps[key] = resolveWorkspaceSpecifier(key, val, bundledNodeModules)
    }
  }

  const existingBundles = Array.isArray(existingPkg?.dsh?.profile?.bundles)
    ? existingPkg.dsh.profile.bundles
    : []
  const mergedBundles = [...bundledBundles]
  for (const b of existingBundles) {
    if (typeof b === 'string' && !mergedBundles.includes(b)) {
      mergedBundles.push(b)
    }
  }

  const mergedPkg = {
    ...bundledPkg,
    dependencies: {
      ...bundledDeps,
      ...extraDeps,
    },
    dsh: {
      ...(bundledPkg.dsh ?? {}),
      profile: {
        ...(bundledPkg.dsh?.profile ?? {}),
        bundles: mergedBundles,
      },
    },
  }
  writeFileSync(targetPkgPath, JSON.stringify(mergedPkg, null, 2) + '\n', 'utf8')
}

function parseYamlScalar(raw) {
  const trimmed = raw.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replaceAll('\\"', '"').replaceAll('\\\\', '\\')
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'")
  }
  return trimmed
}

function parseAllowBuildsEntry(line) {
  const match = /^([ \t]+)((?:"(?:[^"\\]|\\.)+"|'(?:[^']|'')+'|[^:\s][^:]*?))\s*:\s*(.*)$/.exec(line)
  if (!match) {
    return null
  }
  const indent = match[1]
  const key = parseYamlScalar(match[2])
  let rawValue = match[3].trim()
  if (!rawValue.startsWith('"') && !rawValue.startsWith("'")) {
    const commentIndex = rawValue.indexOf(' #')
    if (commentIndex !== -1) {
      rawValue = rawValue.slice(0, commentIndex).trim()
    }
  }
  const value = rawValue === 'true'
    ? true
    : rawValue === 'false'
      ? false
      : parseYamlScalar(rawValue)
  return { indent, key, value }
}

function formatAllowBuildsLine(key, value, indent = '  ') {
  const needsQuotes = /^[@!&#*?|>'"%@`\-]/.test(key) || /[:\s]/.test(key)
  const formattedKey = needsQuotes ? `'${key.replaceAll("'", "''")}'` : key
  return `${indent}${formattedKey}: ${value}`
}

function parseAllowBuildsBlock(text) {
  const lines = text.split(/\r?\n/)
  const entries = new Map()
  let inBlock = false
  for (const line of lines) {
    if (!inBlock) {
      if (/^allowBuilds:\s*(?:#.*)?$/.test(line)) {
        inBlock = true
      }
      continue
    }
    if (line.trim() === '' || /^\s+#/.test(line)) {
      continue
    }
    if (!/^[ \t]+/.test(line)) {
      break
    }
    const parsed = parseAllowBuildsEntry(line)
    if (parsed && typeof parsed.value === 'boolean') {
      entries.set(parsed.key, parsed.value)
    }
  }
  return entries
}

export function syncProfileAllowBuilds(sourceWorkspaceYamlPath, targetWorkspaceYamlPath) {
  if (!existsSync(sourceWorkspaceYamlPath)) {
    return
  }
  const bundledAllowBuilds = parseAllowBuildsBlock(readFileSync(sourceWorkspaceYamlPath, 'utf8'))
  if (bundledAllowBuilds.size === 0) {
    return
  }

  const renderBlock = () => [
    'allowBuilds:',
    ...[...bundledAllowBuilds.entries()].map(([key, val]) => formatAllowBuildsLine(key, val)),
  ]

  if (!existsSync(targetWorkspaceYamlPath)) {
    writeFileSync(targetWorkspaceYamlPath, renderBlock().join('\n') + '\n', 'utf8')
    return
  }

  const existingText = readFileSync(targetWorkspaceYamlPath, 'utf8')
  const trimmedExisting = existingText.trim()
  if (trimmedExisting === '' || trimmedExisting === '{}') {
    writeFileSync(targetWorkspaceYamlPath, renderBlock().join('\n') + '\n', 'utf8')
    return
  }

  const lines = existingText.replace(/\r?\n$/, '').split(/\r?\n/)
  const blockStart = lines.findIndex((line) => /^allowBuilds:\s*(?:#.*)?$/.test(line))

  if (blockStart === -1) {
    const nextText = `${lines.join('\n')}\n${renderBlock().join('\n')}\n`
    if (nextText !== existingText) {
      writeFileSync(targetWorkspaceYamlPath, nextText, 'utf8')
    }
    return
  }

  let blockEnd = blockStart + 1
  let blockIndent = '  '
  const existingKeys = new Map()
  while (blockEnd < lines.length) {
    const line = lines[blockEnd]
    if (line.trim() === '' || /^\s+#/.test(line)) {
      blockEnd += 1
      continue
    }
    if (!/^[ \t]+/.test(line)) {
      break
    }
    const parsed = parseAllowBuildsEntry(line)
    if (parsed) {
      blockIndent = parsed.indent
      existingKeys.set(parsed.key, { index: blockEnd, value: parsed.value })
    }
    blockEnd += 1
  }

  let insertPos = blockEnd
  while (insertPos > blockStart + 1 && lines[insertPos - 1].trim() === '') {
    insertPos -= 1
  }

  const additions = []
  for (const [key, allowed] of bundledAllowBuilds.entries()) {
    const existing = existingKeys.get(key)
    if (!existing) {
      additions.push(formatAllowBuildsLine(key, allowed, blockIndent))
    } else if (existing.value === UNDECIDED_BUILD) {
      lines[existing.index] = formatAllowBuildsLine(key, allowed, blockIndent)
    }
  }

  if (additions.length > 0) {
    lines.splice(insertPos, 0, ...additions)
  }

  const nextText = `${lines.join('\n')}\n`
  if (nextText !== existingText) {
    writeFileSync(targetWorkspaceYamlPath, nextText, 'utf8')
  }
}

export function syncProfileNodeModules(bundledNodeModules, targetNodeModules) {
  try {
    const st = lstatSync(targetNodeModules)
    if (st.isSymbolicLink()) {
      rmSync(targetNodeModules, { recursive: true, force: true })
    }
  } catch {
    // Missing directory, create below.
  }
  mkdirSync(targetNodeModules, { recursive: true })

  for (const entry of readdirSync(bundledNodeModules, { withFileTypes: true })) {
    const srcEntry = join(bundledNodeModules, entry.name)
    const dstEntry = join(targetNodeModules, entry.name)
    if (entry.name === '.bin' && entry.isDirectory()) {
      // Keep .bin as a real directory with copied shims so runtime installs
      // in $DSH_HOME never write back into the read-only bundled .app tree.
      try {
        const dstStat = lstatSync(dstEntry)
        if (dstStat.isSymbolicLink() || !dstStat.isDirectory()) {
          rmSync(dstEntry, { recursive: true, force: true })
        }
      } catch {
        // Missing .bin directory, create below.
      }
      mkdirSync(dstEntry, { recursive: true })
      for (const binEntry of readdirSync(srcEntry, { withFileTypes: true })) {
        if (binEntry.isDirectory()) {
          continue
        }
        const srcBin = join(srcEntry, binEntry.name)
        const dstBin = join(dstEntry, binEntry.name)
        let dstExists = false
        try {
          lstatSync(dstBin)
          dstExists = true
        } catch {
          dstExists = false
        }
        if (!dstExists && existsSync(srcBin)) {
          copyFileSync(srcBin, dstBin)
        }
      }
    } else if (entry.name.startsWith('@') && entry.isDirectory()) {
      try {
        const dstStat = lstatSync(dstEntry)
        if (dstStat.isSymbolicLink()) {
          rmSync(dstEntry, { recursive: true, force: true })
        }
      } catch {
        // Missing scope directory.
      }
      mkdirSync(dstEntry, { recursive: true })
      for (const scoped of readdirSync(srcEntry, { withFileTypes: true })) {
        ensureSymlink(join(srcEntry, scoped.name), join(dstEntry, scoped.name))
      }
    } else {
      ensureSymlink(srcEntry, dstEntry)
    }
  }
}

function resolveBundledProfilePaths(runtimeDir) {
  const bundledProfileDir = join(runtimeDir, 'profile')
  const bundledPkgJson = join(bundledProfileDir, 'package.json')
  const bundledCordisYml = join(bundledProfileDir, 'cordis.yml')
  const bundledPatchYml = join(bundledProfileDir, 'cordis.patch.yml')
  const bundledCompatJson = join(bundledProfileDir, 'compatibility.json')
  const bundledNodeModules = join(bundledProfileDir, 'node_modules')
  const bundledWorkspaceYaml = join(runtimeDir, 'pnpm-workspace.yaml')

  if (!existsSync(bundledPkgJson) || !existsSync(bundledNodeModules)) {
    throw new Error(`Bundled profile is incomplete under ${bundledProfileDir}`)
  }

  return {
    bundledProfileDir,
    bundledPkgJson,
    bundledCordisYml,
    bundledPatchYml,
    bundledCompatJson,
    bundledNodeModules,
    bundledWorkspaceYaml,
  }
}

export function ensureProfileBootReady(dshHome, profileName, runtimeDir = RUNTIME_DIR) {
  const {
    bundledPkgJson,
    bundledCordisYml,
    bundledPatchYml,
    bundledCompatJson,
    bundledNodeModules,
    bundledWorkspaceYaml,
  } = resolveBundledProfilePaths(runtimeDir)

  const targetProfileDir = join(dshHome, 'profiles', profileName)
  mkdirSync(targetProfileDir, { recursive: true })

  // Keep bundled dependency closure synchronized while preserving user-installed
  // optional plugins in package.json, node_modules, and cordis.patch.yml.
  syncProfilePackageJson(
    bundledPkgJson,
    join(targetProfileDir, 'package.json'),
    bundledNodeModules,
  )
  syncProfileAllowBuilds(
    bundledWorkspaceYaml,
    join(targetProfileDir, 'pnpm-workspace.yaml'),
  )
  if (existsSync(bundledCordisYml)) {
    copyFileSync(bundledCordisYml, join(targetProfileDir, 'cordis.yml'))
  }
  if (existsSync(bundledCompatJson)) {
    copyFileSync(bundledCompatJson, join(targetProfileDir, 'compatibility.json'))
  }
  const targetPatchYml = join(targetProfileDir, 'cordis.patch.yml')
  if (!existsSync(targetPatchYml) && existsSync(bundledPatchYml)) {
    copyFileSync(bundledPatchYml, targetPatchYml)
  }

  syncProfileNodeModules(bundledNodeModules, join(targetProfileDir, 'node_modules'))
  return targetProfileDir
}

export function ensureSafeModeProfile(dshHome, profileName, runtimeDir = RUNTIME_DIR) {
  const {
    bundledPkgJson,
    bundledCordisYml,
    bundledCompatJson,
    bundledNodeModules,
    bundledWorkspaceYaml,
  } = resolveBundledProfilePaths(runtimeDir)

  const safeProfileDir = join(dshHome, 'profiles', `${profileName}-safe`)
  mkdirSync(safeProfileDir, { recursive: true })

  const { bundledPkg, bundledDeps, bundledBundles } = buildBundledProfilePackageJson(
    bundledPkgJson,
    bundledNodeModules,
  )
  const safePkg = {
    ...bundledPkg,
    dependencies: bundledDeps,
    dsh: {
      ...(bundledPkg.dsh ?? {}),
      profile: {
        ...(bundledPkg.dsh?.profile ?? {}),
        bundles: bundledBundles,
      },
    },
  }
  writeFileSync(join(safeProfileDir, 'package.json'), JSON.stringify(safePkg, null, 2) + '\n', 'utf8')

  const safeWorkspaceYaml = join(safeProfileDir, 'pnpm-workspace.yaml')
  rmSync(safeWorkspaceYaml, { force: true })
  syncProfileAllowBuilds(bundledWorkspaceYaml, safeWorkspaceYaml)

  if (existsSync(bundledCordisYml)) {
    copyFileSync(bundledCordisYml, join(safeProfileDir, 'cordis.yml'))
  }
  if (existsSync(bundledCompatJson)) {
    copyFileSync(bundledCompatJson, join(safeProfileDir, 'compatibility.json'))
  }
  writeFileSync(join(safeProfileDir, 'cordis.patch.yml'), '[]\n', 'utf8')

  const safeNodeModules = join(safeProfileDir, 'node_modules')
  rmSync(safeNodeModules, { recursive: true, force: true })
  syncProfileNodeModules(bundledNodeModules, safeNodeModules)
  return safeProfileDir
}

function isDirectExecution() {
  if (!process.argv[1]) {
    return false
  }
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]))
  } catch {
    return false
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  const dshHome = opts.home || join(homedir(), '.xworkmate')
  mkdirSync(dshHome, { recursive: true })

  const profileDir = opts.safeMode
    ? ensureSafeModeProfile(dshHome, opts.profile)
    : ensureProfileBootReady(dshHome, opts.profile)
  const dshBin = join(RUNTIME_DIR, 'profile', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  if (!existsSync(dshBin)) {
    throw new Error(`Bundled @deepseek-ai/dsh CLI not found at ${dshBin}`)
  }

  const child = spawn(
    process.execPath,
    buildDshSpawnArgs(opts, dshBin),
    {
      cwd: profileDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        DSH_HOME: dshHome,
      },
    },
  )

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal)
    }
  }
  process.on('SIGINT', () => forwardSignal('SIGINT'))
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))

  child.on('error', (error) => {
    console.error(`[xworkmate-dsh-host] Failed to spawn dsh: ${error.message}`)
    process.exit(1)
  })
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 0)
  })
}

if (isDirectExecution()) {
  try {
    main()
  } catch (error) {
    console.error(`[xworkmate-dsh-host] ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
}
