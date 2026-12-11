import assert from 'node:assert/strict'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  buildDshSpawnArgs,
  ensureProfileBootReady,
  ensureSafeModeProfile,
  parseArgs,
  syncProfileAllowBuilds,
  syncProfileNodeModules,
  syncProfilePackageJson,
} from '../dist/host.mjs'

function createTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix))
}

function createFakeRuntime(rootDir) {
  const runtimeDir = join(rootDir, 'dsh-runtime')
  const bundledProfileDir = join(runtimeDir, 'profile')
  const bundledNodeModules = join(bundledProfileDir, 'node_modules')
  const pkgBrandDir = join(runtimeDir, 'packages', 'xworkmate-ui')
  const pkgAccountDir = join(runtimeDir, 'packages', 'dsh-xworkmate-account')

  mkdirSync(pkgBrandDir, { recursive: true })
  mkdirSync(pkgAccountDir, { recursive: true })
  mkdirSync(join(bundledNodeModules, '@ai-workspace-lab'), { recursive: true })
  mkdirSync(join(bundledNodeModules, '@deepseek-ai', 'dsh'), { recursive: true })
  mkdirSync(join(bundledNodeModules, '.bin'), { recursive: true })
  writeFileSync(join(bundledNodeModules, '.bin', 'dsh'), '#!/usr/bin/env sh\necho dsh\n', {
    mode: 0o755,
  })

  writeFileSync(
    join(pkgBrandDir, 'package.json'),
    JSON.stringify({ name: '@ai-workspace-lab/xworkmate-ui', version: '1.2.0' }, null, 2),
  )
  writeFileSync(
    join(pkgAccountDir, 'package.json'),
    JSON.stringify({ name: '@ai-workspace-lab/dsh-xworkmate-account', version: '0.1.0' }, null, 2),
  )

  symlinkSync(
    pkgBrandDir,
    join(bundledNodeModules, '@ai-workspace-lab', 'xworkmate-ui'),
    'dir',
  )
  symlinkSync(
    pkgAccountDir,
    join(bundledNodeModules, '@ai-workspace-lab', 'dsh-xworkmate-account'),
    'dir',
  )

  writeFileSync(
    join(bundledProfileDir, 'package.json'),
    JSON.stringify(
      {
        name: 'xworkmate-distro-profile',
        private: true,
        dependencies: {
          '@deepseek-ai/dsh': '0.2.2-rc.5',
          '@ai-workspace-lab/xworkmate-ui': 'workspace:*',
          '@ai-workspace-lab/dsh-xworkmate-account': 'workspace:*',
        },
        dsh: {
          profile: {
            bundles: [
              '@ai-workspace-lab/xworkmate-ui',
              '@ai-workspace-lab/dsh-xworkmate-account',
            ],
          },
        },
      },
      null,
      2,
    ),
  )
  writeFileSync(join(bundledProfileDir, 'cordis.yml'), '[]\n')
  writeFileSync(join(bundledProfileDir, 'cordis.patch.yml'), '[]\n')
  writeFileSync(join(bundledProfileDir, 'compatibility.json'), '{}\n')
  writeFileSync(
    join(runtimeDir, 'pnpm-workspace.yaml'),
    [
      'packages:',
      '  - "packages/*"',
      '  - "profile"',
      '',
      'allowBuilds:',
      '  "@deepseek-ai/dsh-subprocess-local": true',
      '  esbuild: true',
      '  koffi: true',
      '  node-pty: true',
      '  protobufjs: false',
      '',
    ].join('\n'),
  )

  return {
    runtimeDir,
    bundledProfileDir,
    bundledNodeModules,
    pkgBrandDir,
    pkgAccountDir,
  }
}

test('syncProfilePackageJson rewrites workspace:* specs to link:<realpath> on fresh profile', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { bundledProfileDir, bundledNodeModules, pkgBrandDir, pkgAccountDir } =
      createFakeRuntime(root)
    const targetPkgPath = join(root, 'target-profile', 'package.json')
    mkdirSync(join(root, 'target-profile'), { recursive: true })

    syncProfilePackageJson(
      join(bundledProfileDir, 'package.json'),
      targetPkgPath,
      bundledNodeModules,
    )

    const written = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
    assert.equal(written.dependencies['@deepseek-ai/dsh'], '0.2.2-rc.5')
    assert.equal(
      written.dependencies['@ai-workspace-lab/xworkmate-ui'],
      `link:${realpathSync(pkgBrandDir).replaceAll('\\', '/')}`,
    )
    assert.equal(
      written.dependencies['@ai-workspace-lab/dsh-xworkmate-account'],
      `link:${realpathSync(pkgAccountDir).replaceAll('\\', '/')}`,
    )
    for (const [name, spec] of Object.entries(written.dependencies)) {
      assert.ok(
        !String(spec).startsWith('workspace:'),
        `Expected no workspace: specifier for ${name}, got ${spec}`,
      )
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncProfilePackageJson preserves user plugins and refreshes bundled link paths', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { bundledProfileDir, bundledNodeModules, pkgBrandDir, pkgAccountDir } =
      createFakeRuntime(root)
    const targetDir = join(root, 'target-profile')
    mkdirSync(targetDir, { recursive: true })
    const targetPkgPath = join(targetDir, 'package.json')

    writeFileSync(
      targetPkgPath,
      JSON.stringify(
        {
          name: 'xworkmate-distro-profile',
          private: true,
          dependencies: {
            '@deepseek-ai/dsh': '0.2.2-rc.5',
            '@ai-workspace-lab/xworkmate-ui': 'workspace:*',
            '@ai-workspace-lab/dsh-xworkmate-account': 'link:/old/location/dsh-xworkmate-account',
            'dsh-mobile-plugin': '0.5.159',
          },
          dsh: {
            profile: {
              bundles: [
                '@ai-workspace-lab/xworkmate-ui',
                'dsh-mobile-plugin',
              ],
            },
          },
        },
        null,
        2,
      ),
    )

    syncProfilePackageJson(
      join(bundledProfileDir, 'package.json'),
      targetPkgPath,
      bundledNodeModules,
    )

    const written = JSON.parse(readFileSync(targetPkgPath, 'utf8'))
    assert.equal(written.dependencies['dsh-mobile-plugin'], '0.5.159')
    assert.equal(
      written.dependencies['@ai-workspace-lab/xworkmate-ui'],
      `link:${realpathSync(pkgBrandDir).replaceAll('\\', '/')}`,
    )
    assert.equal(
      written.dependencies['@ai-workspace-lab/dsh-xworkmate-account'],
      `link:${realpathSync(pkgAccountDir).replaceAll('\\', '/')}`,
    )
    assert.ok(written.dsh.profile.bundles.includes('dsh-mobile-plugin'))
    assert.ok(written.dsh.profile.bundles.includes('@ai-workspace-lab/dsh-xworkmate-account'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncProfileAllowBuilds seeds bundled build approvals and preserves user settings', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { runtimeDir } = createFakeRuntime(root)
    const sourceYaml = join(runtimeDir, 'pnpm-workspace.yaml')
    const targetYaml = join(root, 'target-profile', 'pnpm-workspace.yaml')
    mkdirSync(join(root, 'target-profile'), { recursive: true })

    // 1. Fresh profile: creates allowBuilds without copying monorepo packages list.
    syncProfileAllowBuilds(sourceYaml, targetYaml)
    assert.ok(existsSync(targetYaml))
    const freshText = readFileSync(targetYaml, 'utf8')
    assert.ok(!freshText.includes('packages:'), 'must not copy monorepo packages: list into profile')
    assert.match(freshText, /["']?@deepseek-ai\/dsh-subprocess-local["']?:\s*true/)
    assert.match(freshText, /node-pty:\s*true/)
    assert.match(freshText, /protobufjs:\s*false/)

    // 2. Existing profile with user decision + undecided bundled build + minimumReleaseAgeExclude.
    writeFileSync(
      targetYaml,
      [
        'allowBuilds:',
        "  '@deepseek-ai/dsh-subprocess-local': set this to true or false",
        '  koffi: false',
        '  custom-plugin-native: true',
        'minimumReleaseAgeExclude:',
        '  - dsh-mobile-plugin@0.5.159',
        '',
      ].join('\n'),
    )

    syncProfileAllowBuilds(sourceYaml, targetYaml)
    const mergedText = readFileSync(targetYaml, 'utf8')
    assert.match(mergedText, /["']?@deepseek-ai\/dsh-subprocess-local["']?:\s*true/)
    assert.match(mergedText, /koffi:\s*false/, 'must preserve explicit user false decision')
    assert.match(mergedText, /custom-plugin-native:\s*true/, 'must preserve user-added allowBuilds')
    assert.match(mergedText, /node-pty:\s*true/, 'must seed missing bundled allowBuilds')
    assert.match(mergedText, /minimumReleaseAgeExclude:\n\s+- dsh-mobile-plugin@0\.5\.159/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('ensureProfileBootReady prepares runnable profile without workspace:* specifiers', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { runtimeDir } = createFakeRuntime(root)
    const dshHome = join(root, 'dsh-home')

    const profileDir = ensureProfileBootReady(dshHome, 'xworkmate-distro', runtimeDir)
    const pkg = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8'))
    assert.ok(pkg.dependencies['@ai-workspace-lab/xworkmate-ui'].startsWith('link:'))
    assert.ok(existsSync(join(profileDir, 'pnpm-workspace.yaml')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncProfileNodeModules creates real .bin dir and replaces existing .bin symlink without mutating bundled .bin', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { bundledNodeModules } = createFakeRuntime(root)
    const targetNodeModules = join(root, 'target-profile', 'node_modules')
    mkdirSync(targetNodeModules, { recursive: true })

    // Legacy symlinked .bin pointing back into bundledNodeModules/.bin.
    const bundledBinDir = join(bundledNodeModules, '.bin')
    const targetBinDir = join(targetNodeModules, '.bin')
    symlinkSync(bundledBinDir, targetBinDir, 'dir')
    assert.ok(lstatSync(targetBinDir).isSymbolicLink())

    syncProfileNodeModules(bundledNodeModules, targetNodeModules)

    const targetBinStat = lstatSync(targetBinDir)
    assert.ok(targetBinStat.isDirectory(), '.bin must be a real directory')
    assert.ok(!targetBinStat.isSymbolicLink(), '.bin must never be a symlink')
    assert.ok(existsSync(join(targetBinDir, 'dsh')), 'bundled shim must be copied into target .bin')
    assert.ok(!lstatSync(join(targetBinDir, 'dsh')).isSymbolicLink())

    // Writing a user-installed shim in target .bin must not write back to bundledNodeModules/.bin.
    writeFileSync(join(targetBinDir, 'user-plugin-cli'), '#!/usr/bin/env sh\n', { mode: 0o755 })
    assert.ok(!existsSync(join(bundledBinDir, 'user-plugin-cli')))

    // Re-syncing preserves existing user shim in .bin.
    syncProfileNodeModules(bundledNodeModules, targetNodeModules)
    assert.ok(existsSync(join(targetBinDir, 'user-plugin-cli')))
    assert.ok(existsSync(join(targetBinDir, 'dsh')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('parseArgs supports --safe-mode and DSH_SAFE_MODE env, and buildDshSpawnArgs configures safe mode and header size', () => {
  const prevSafeMode = process.env.DSH_SAFE_MODE
  try {
    delete process.env.DSH_SAFE_MODE
    const normalOpts = parseArgs(['--host', '127.0.0.1', '--port', '19387', '--profile', 'xworkmate-distro'])
    assert.equal(normalOpts.safeMode, false)

    const cliSafeOpts = parseArgs(['--profile', 'xworkmate-distro', '--safe-mode'])
    assert.equal(cliSafeOpts.safeMode, true)

    process.env.DSH_SAFE_MODE = '1'
    assert.equal(parseArgs([]).safeMode, true)

    process.env.DSH_SAFE_MODE = 'true'
    assert.equal(parseArgs([]).safeMode, true)

    process.env.DSH_SAFE_MODE = '0'
    assert.equal(parseArgs([]).safeMode, false)

    const dshBin = '/app/profile/node_modules/@deepseek-ai/dsh/lib/bin.js'
    const normalArgs = buildDshSpawnArgs(normalOpts, dshBin)
    assert.deepEqual(normalArgs, [
      '--max-http-header-size=131072',
      dshBin,
      '--profile',
      'xworkmate-distro',
      '--no-open',
      '--host',
      '127.0.0.1',
      '--port',
      '19387',
    ])

    const safeArgs = buildDshSpawnArgs(cliSafeOpts, dshBin)
    assert.deepEqual(safeArgs, [
      '--max-http-header-size=131072',
      dshBin,
      '--profile',
      'xworkmate-distro-safe',
      '--no-open',
      '--host',
      '127.0.0.1',
      '--port',
      '19387',
    ])
  } finally {
    if (prevSafeMode === undefined) {
      delete process.env.DSH_SAFE_MODE
    } else {
      process.env.DSH_SAFE_MODE = prevSafeMode
    }
  }
})

test('ensureSafeModeProfile creates isolated safe profile with empty cordis.patch.yml without touching regular profile', () => {
  const root = createTempDir('xworkmate-host-test-')
  try {
    const { runtimeDir, pkgBrandDir } = createFakeRuntime(root)
    const dshHome = join(root, 'dsh-home')
    const regularProfileDir = join(dshHome, 'profiles', 'xworkmate-distro')
    mkdirSync(regularProfileDir, { recursive: true })

    const customPkgJson = JSON.stringify({
      name: 'xworkmate-distro-profile',
      dependencies: {
        'broken-user-plugin': '1.0.0',
      },
    })
    const customPatchYml = '- insert:\n    - id: broken-plugin\n'
    writeFileSync(join(regularProfileDir, 'package.json'), customPkgJson, 'utf8')
    writeFileSync(join(regularProfileDir, 'cordis.patch.yml'), customPatchYml, 'utf8')
    writeFileSync(join(regularProfileDir, 'user-notes.txt'), 'keep-me', 'utf8')

    // Pre-populate stale files in -safe to verify safe mode resets to bundled-only state.
    const preSafeDir = join(dshHome, 'profiles', 'xworkmate-distro-safe')
    mkdirSync(preSafeDir, { recursive: true })
    writeFileSync(join(preSafeDir, 'cordis.patch.yml'), '- stale: true\n', 'utf8')

    const safeProfileDir = ensureSafeModeProfile(dshHome, 'xworkmate-distro', runtimeDir)
    assert.equal(safeProfileDir, preSafeDir)

    // Safe profile has only bundled dependencies with rewritten link: paths and empty cordis.patch.yml.
    const safePkg = JSON.parse(readFileSync(join(safeProfileDir, 'package.json'), 'utf8'))
    assert.equal(
      safePkg.dependencies['@ai-workspace-lab/xworkmate-ui'],
      `link:${realpathSync(pkgBrandDir).replaceAll('\\', '/')}`,
    )
    assert.equal(safePkg.dependencies['broken-user-plugin'], undefined)
    assert.equal(readFileSync(join(safeProfileDir, 'cordis.yml'), 'utf8'), '[]\n')
    assert.equal(readFileSync(join(safeProfileDir, 'compatibility.json'), 'utf8'), '{}\n')
    assert.equal(readFileSync(join(safeProfileDir, 'cordis.patch.yml'), 'utf8'), '[]\n')

    const safeBinStat = lstatSync(join(safeProfileDir, 'node_modules', '.bin'))
    assert.ok(safeBinStat.isDirectory() && !safeBinStat.isSymbolicLink())
    assert.ok(existsSync(join(safeProfileDir, 'node_modules', '.bin', 'dsh')))

    // User's regular profile remains 100% untouched.
    assert.equal(readFileSync(join(regularProfileDir, 'package.json'), 'utf8'), customPkgJson)
    assert.equal(readFileSync(join(regularProfileDir, 'cordis.patch.yml'), 'utf8'), customPatchYml)
    assert.equal(readFileSync(join(regularProfileDir, 'user-notes.txt'), 'utf8'), 'keep-me')
    assert.ok(!existsSync(join(regularProfileDir, 'node_modules')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
