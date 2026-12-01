#!/usr/bin/env node
/**
 * Verification gate for the XWorkmate DSH distribution.
 *
 * Checks:
 * 1. distro.manifest.json and profile/package.json structure & parity.
 * 2. Every defaultPlugin has `enabled === true` and valid `distroPackageDir`
 *    under `dsh-distro/` containing a valid `package.json`.
 * 3. Zero machine-local `file:` or `link:` dependency specifiers across manifest,
 *    root, profile, and workspace packages.
 * 4. All `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` dependencies match
 *    `distro.manifest.json -> kernel.dshVersion`.
 * 5. Valid JSON/YAML for profile files and every bundle in `dsh.profile.bundles`,
 *    plus `node_modules` resolution for every bundle.
 * 6. `dsh --profile <profileName> --dump-config` under an isolated temp `DSH_HOME`
 *    exits 0 with no incompatibility or skipped-bundle diagnostics.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DISTRO_ROOT = resolve(__dirname, '..')
const PROFILE_DIR = join(DISTRO_ROOT, 'profile')
const PACKAGES_DIR = join(DISTRO_ROOT, 'packages')

const JsExpr = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  resolve: (data) => typeof data === 'string',
  construct: (data) => ({ __jsExpr: data }),
})
const CORDIS_YAML_SCHEMA = yaml.JSON_SCHEMA.extend(JsExpr)

function readJson(filePath, label = filePath) {
  const raw = readFileSync(filePath, 'utf8')
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function parseCordisYaml(filePath, label = filePath) {
  const raw = readFileSync(filePath, 'utf8')
  try {
    return yaml.load(raw, { schema: CORDIS_YAML_SCHEMA, filename: filePath })
  } catch (error) {
    throw new Error(`Invalid Cordis YAML in ${label}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function assertNoLocalSpecifiers(manifest, label) {
  const sections = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
  for (const section of sections) {
    const deps = manifest[section]
    if (!deps || typeof deps !== 'object') continue
    for (const [pkgName, spec] of Object.entries(deps)) {
      if (typeof spec !== 'string') continue
      if (spec.startsWith('file:') || spec.startsWith('link:')) {
        throw new Error(`${label} ${section}[${JSON.stringify(pkgName)}] uses forbidden local specifier ${JSON.stringify(spec)}`)
      }
    }
  }
}

function isDshKernelPackage(pkgName) {
  return pkgName === '@deepseek-ai/dsh' || pkgName.startsWith('@deepseek-ai/dsh-')
}

function assertKernelVersions(deps, expectedVersion, label) {
  if (!deps || typeof deps !== 'object') return
  for (const [pkgName, spec] of Object.entries(deps)) {
    if (!isDshKernelPackage(pkgName)) continue
    if (spec !== expectedVersion) {
      throw new Error(
        `${label} dependency ${JSON.stringify(pkgName)} has version ${JSON.stringify(spec)}; expected ${JSON.stringify(expectedVersion)}`,
      )
    }
  }
}

function resolveFromProfile(specifier) {
  const requireFromProfile = createRequire(join(PROFILE_DIR, 'package.json'))
  return requireFromProfile.resolve(specifier)
}

function main() {
  const manifestPath = join(DISTRO_ROOT, 'distro.manifest.json')
  const profilePkgPath = join(PROFILE_DIR, 'package.json')
  const rootPkgPath = join(DISTRO_ROOT, 'package.json')

  const manifest = readJson(manifestPath, 'distro.manifest.json')
  const profilePkg = readJson(profilePkgPath, 'profile/package.json')
  const rootPkg = readJson(rootPkgPath, 'package.json')

  const dshVersion = manifest?.kernel?.dshVersion
  assert.equal(typeof dshVersion, 'string', 'distro.manifest.json kernel.dshVersion must be a string')
  assert.ok(dshVersion.length > 0, 'distro.manifest.json kernel.dshVersion must be non-empty')

  const profileName = manifest?.kernel?.profileName || 'xworkmate-distro'

  // 1. No file: or link: references in manifest, root, profile, or workspace packages;
  //    validate defaultPlugins enabled flag and distroPackageDir existence.
  for (const plugin of manifest.defaultPlugins ?? []) {
    if (typeof plugin.version === 'string' && (plugin.version.startsWith('file:') || plugin.version.startsWith('link:'))) {
      throw new Error(`distro.manifest.json defaultPlugins[${plugin.name}] uses forbidden version ${plugin.version}`)
    }
    if (typeof plugin.source === 'string' && (plugin.source.startsWith('file:') || plugin.source.startsWith('link:'))) {
      throw new Error(`distro.manifest.json defaultPlugins[${plugin.name}] uses forbidden source ${plugin.source}`)
    }
    assert.equal(
      plugin.builtIn,
      true,
      `distro.manifest.json defaultPlugins[${JSON.stringify(plugin.name)}] must have builtIn === true`,
    )
    assert.equal(
      plugin.enabled,
      true,
      `distro.manifest.json defaultPlugins[${JSON.stringify(plugin.name)}] must have enabled === true`,
    )
    assert.equal(
      plugin.userToggleable,
      true,
      `distro.manifest.json defaultPlugins[${JSON.stringify(plugin.name)}] must have userToggleable === true`,
    )
    assert.equal(
      plugin.removable,
      false,
      `distro.manifest.json defaultPlugins[${JSON.stringify(plugin.name)}] must have removable === false`,
    )
    assert.equal(
      typeof plugin.distroPackageDir,
      'string',
      `distro.manifest.json defaultPlugins[${JSON.stringify(plugin.name)}] must declare distroPackageDir`,
    )
    const pkgDir = resolve(DISTRO_ROOT, plugin.distroPackageDir)
    assert.ok(
      pkgDir.startsWith(DISTRO_ROOT + '/'),
      `distroPackageDir ${JSON.stringify(plugin.distroPackageDir)} must stay under dsh-distro/`,
    )
    const pkgManifestPath = join(pkgDir, 'package.json')
    assert.ok(
      existsSync(pkgManifestPath),
      `Missing package.json for defaultPlugin ${JSON.stringify(plugin.name)} at ${pkgManifestPath}`,
    )
    readJson(pkgManifestPath, `${plugin.distroPackageDir}/package.json`)
  }
  assertNoLocalSpecifiers(rootPkg, 'package.json')
  assertNoLocalSpecifiers(profilePkg, 'profile/package.json')

  const workspacePackages = existsSync(PACKAGES_DIR)
    ? readdirSync(PACKAGES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : []
  for (const pkgDirName of workspacePackages) {
    const pkgDirPath = join(PACKAGES_DIR, pkgDirName)
    const pkgJsonPath = join(pkgDirPath, 'package.json')
    if (!existsSync(pkgJsonPath)) continue
    const pkgJson = readJson(pkgJsonPath, `packages/${pkgDirName}/package.json`)
    assertNoLocalSpecifiers(pkgJson, `packages/${pkgDirName}/package.json`)
    assertKernelVersions(pkgJson.dependencies, dshVersion, `packages/${pkgDirName}/package.json`)

    if (pkgJson?.dsh?.client !== undefined) {
      const clientExport = pkgJson.exports?.['./client']
      const relClientPath = typeof clientExport === 'string' ? clientExport : clientExport?.default
      assert.ok(
        typeof relClientPath === 'string' && relClientPath.length > 0,
        `packages/${pkgDirName}/package.json declares dsh.client but is missing exports["./client"]`,
      )
      const clientBundlePath = resolve(pkgDirPath, relClientPath)
      assert.ok(
        existsSync(clientBundlePath),
        `packages/${pkgDirName} declares dsh.client but built client bundle is missing at ${clientBundlePath}`,
      )
      const clientBundleSource = readFileSync(clientBundlePath, 'utf8')
      assert.ok(
        clientBundleSource.includes('window.__ModuleLoader__.load('),
        `packages/${pkgDirName} client bundle (${relClientPath}) must wrap exports with window.__ModuleLoader__.load(`,
      )
    }
  }

  // 2. Assert all @deepseek-ai/dsh* versions in profile/package.json match kernel.dshVersion.
  assertKernelVersions(profilePkg.dependencies, dshVersion, 'profile/package.json')

  // 3. Validate profile YAML & compatibility files.
  const cordisYml = parseCordisYaml(join(PROFILE_DIR, 'cordis.yml'), 'profile/cordis.yml')
  assert.ok(Array.isArray(cordisYml), 'profile/cordis.yml must parse to a YAML array')

  const cordisPatchYml = parseCordisYaml(join(PROFILE_DIR, 'cordis.patch.yml'), 'profile/cordis.patch.yml')
  assert.ok(Array.isArray(cordisPatchYml), 'profile/cordis.patch.yml must parse to a YAML array')

  const compatPath = join(PROFILE_DIR, 'compatibility.json')
  if (existsSync(compatPath)) {
    const compat = readJson(compatPath, 'profile/compatibility.json')
    assert.equal(typeof compat, 'object', 'profile/compatibility.json must be an object')
    assert.ok(compat !== null && !Array.isArray(compat), 'profile/compatibility.json must be a key/value map')
  }

  // 4. Verify all manifest plugins appear in profile dependencies / bundles and every bundle resolves cleanly.
  const bundles = profilePkg?.dsh?.profile?.bundles
  assert.ok(Array.isArray(bundles) && bundles.length > 0, 'profile/package.json dsh.profile.bundles must be a non-empty array')

  for (const plugin of manifest.defaultPlugins ?? []) {
    assert.ok(
      Object.hasOwn(profilePkg.dependencies ?? {}, plugin.name),
      `profile/package.json dependencies is missing manifest defaultPlugin ${JSON.stringify(plugin.name)}`,
    )
    if (plugin.bundleLayer !== false) {
      assert.ok(
        bundles.includes(plugin.name),
        `profile/package.json dsh.profile.bundles is missing manifest defaultPlugin ${JSON.stringify(plugin.name)}`,
      )
    } else {
      assert.ok(
        !bundles.includes(plugin.name),
        `profile/package.json dsh.profile.bundles should not double-mount bundleLayer=false plugin ${JSON.stringify(plugin.name)}`,
      )
    }
  }
  for (const pluginName of manifest.distroPlugins ?? []) {
    assert.ok(
      bundles.includes(pluginName),
      `profile/package.json dsh.profile.bundles is missing manifest distroPlugin ${JSON.stringify(pluginName)}`,
    )
  }

  const profileNodeModules = join(PROFILE_DIR, 'node_modules')
  if (!existsSync(profileNodeModules)) {
    throw new Error(`Missing ${profileNodeModules}. Run \`pnpm install\` in dsh-distro before running verify-distro.`)
  }

  for (const bundleName of bundles) {
    let bundlePkgPath
    try {
      bundlePkgPath = resolveFromProfile(`${bundleName}/package.json`)
    } catch (error) {
      throw new Error(
        `Bundle ${JSON.stringify(bundleName)} could not be resolved from profile/node_modules: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    const bundleDir = dirname(bundlePkgPath)
    const bundlePkg = readJson(bundlePkgPath, `${bundleName}/package.json`)
    if (isDshKernelPackage(bundleName) && bundlePkg.version !== dshVersion) {
      throw new Error(
        `Resolved bundle ${bundleName} version ${bundlePkg.version} !== kernel.dshVersion ${dshVersion}`,
      )
    }
    const patchDecl = bundlePkg?.dsh?.bundle?.patch
    assert.ok(
      typeof patchDecl === 'string' || (Array.isArray(patchDecl) && patchDecl.every((p) => typeof p === 'string')),
      `Bundle ${JSON.stringify(bundleName)} is missing valid dsh.bundle.patch in ${bundlePkgPath}`,
    )
    const patchFiles = typeof patchDecl === 'string' ? [patchDecl] : patchDecl
    for (const relPatch of patchFiles) {
      const absPatch = join(bundleDir, relPatch)
      if (!existsSync(absPatch)) {
        throw new Error(`Bundle ${JSON.stringify(bundleName)} declared patch file does not exist: ${absPatch}`)
      }
      const parsedPatch = parseCordisYaml(absPatch, `${bundleName}/${relPatch}`)
      assert.ok(
        Array.isArray(parsedPatch),
        `Bundle ${JSON.stringify(bundleName)} patch ${relPatch} must parse to a YAML array`,
      )
    }
  }

  // 5. Run `dsh --profile <profileName> --dump-config` in an isolated temp DSH_HOME.
  const dshPkgPath = resolveFromProfile('@deepseek-ai/dsh/package.json')
  const dshPkg = readJson(dshPkgPath, '@deepseek-ai/dsh/package.json')
  assert.equal(dshPkg.version, dshVersion, `Resolved @deepseek-ai/dsh version ${dshPkg.version} !== ${dshVersion}`)
  const dshBinRel = typeof dshPkg.bin === 'string' ? dshPkg.bin : dshPkg.bin?.dsh
  assert.ok(typeof dshBinRel === 'string' && dshBinRel.length > 0, '@deepseek-ai/dsh package.json missing bin.dsh')
  const dshBinPath = join(dirname(dshPkgPath), dshBinRel)

  const tempHome = mkdtempSync(join(tmpdir(), 'xworkmate-dsh-verify-'))
  try {
    const tempProfileDir = join(tempHome, 'profiles', profileName)
    mkdirSync(tempProfileDir, { recursive: true })
    copyFileSync(profilePkgPath, join(tempProfileDir, 'package.json'))
    copyFileSync(join(PROFILE_DIR, 'cordis.yml'), join(tempProfileDir, 'cordis.yml'))
    copyFileSync(join(PROFILE_DIR, 'cordis.patch.yml'), join(tempProfileDir, 'cordis.patch.yml'))
    if (existsSync(compatPath)) {
      copyFileSync(compatPath, join(tempProfileDir, 'compatibility.json'))
    }
    symlinkSync(profileNodeModules, join(tempProfileDir, 'node_modules'), 'dir')

    const result = spawnSync(process.execPath, [dshBinPath, '--profile', profileName, '--dump-config'], {
      cwd: PROFILE_DIR,
      env: { ...process.env, DSH_HOME: tempHome },
      encoding: 'utf8',
    })

    if (result.error) {
      throw result.error
    }
    if (result.status !== 0) {
      throw new Error(
        `dsh --profile ${profileName} --dump-config exited with status ${result.status}\nstderr:\n${result.stderr}\nstdout:\n${result.stdout}`,
      )
    }
    assert.ok(result.stdout.trim().length > 0, 'dsh --dump-config produced empty stdout')

    const stderrLines = (result.stderr ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    const unexpectedDiagnostics = stderrLines.filter((line) => {
      // @deepseek-ai/dsh-cua-bundle is darwin-only by manifest; ignore expected non-darwin platform skip.
      if (process.platform !== 'darwin' && line.includes('"@deepseek-ai/dsh-cua-bundle"') && line.includes('platform')) {
        return false
      }
      return true
    })

    if (unexpectedDiagnostics.length > 0) {
      throw new Error(
        `dsh --dump-config emitted unexpected diagnostics:\n${unexpectedDiagnostics.join('\n')}`,
      )
    }

    const dumpDoc = yaml.load(result.stdout, { schema: CORDIS_YAML_SCHEMA })
    assert.ok(Array.isArray(dumpDoc) && dumpDoc.length > 0, 'dsh --dump-config output did not parse to a non-empty entry array')

    console.log(
      `[verify-distro] PASS: ${bundles.length} bundles verified, @deepseek-ai/dsh@${dshVersion}, dump-config rendered ${dumpDoc.length} entries.`,
    )
  } finally {
    rmSync(tempHome, { recursive: true, force: true })
  }
}

main()
