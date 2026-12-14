/**
 * Resolve the packages that ship with DSH itself.
 *
 * A locally installed bundle is linked (or copied) into the profile, not npm
 * installed: no dependency install runs for it, so a static
 * `import '@deepseek-ai/schemastery'` fails with ERR_MODULE_NOT_FOUND.
 * Those packages already exist inside the running Harness, so load an existing
 * copy instead of shipping a duplicate.
 *
 * The plugin is loaded without DSH_PROFILE_DIR/DSH_INSTALL_DIR in its process
 * environment, so anchors are derived from the filesystem as well as from
 * whatever environment is present:
 *   1. DSH_PROFILE_DIR / DSH_INSTALL_DIR when set;
 *   2. this package's own node_modules (a checkout that ran `pnpm install`);
 *   3. <DSH_HOME>/profiles/<profile>/node_modules for every profile that has one,
 *      where DSH_HOME is the environment value or `~/.dsh`;
 *   4. ancestors of this file (a plugin copied under a profile or a DSH tree).
 */
import { createRequire } from 'node:module'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'

const here = dirname(dirname(fileURLToPath(import.meta.url)))
const require = createRequire(import.meta.url)

/** Candidate `node_modules` owners, most specific first. */
function anchors() {
  const list = []
  const push = (value) => {
    if (typeof value !== 'string' || value === '' || list.includes(value)) return
    list.push(value)
  }
  const env = globalThis.process?.env ?? {}
  push(env.DSH_PROFILE_DIR)
  push(env.DSH_INSTALL_DIR)

  // This package's own install (a checkout with dependencies).
  push(here)
  push(resolve(here, 'node_modules'))

  // Every profile under the Harness home, so a plugin loaded from a checkout
  // still finds the composition that mounted it.
  // DSH_HOME when present, else the conventional ~/.dsh: the loader does not
  // expose its environment to the plugin, so the filesystem is the reliable source.
  const homes = []
  if (typeof env.DSH_HOME === 'string' && env.DSH_HOME !== '') homes.push(env.DSH_HOME)
  try { homes.push(join(homedir(), '.dsh')) } catch { /* no home directory */ }
  for (const home of homes) {
    const profilesDir = join(home, 'profiles')
    try {
      for (const name of readdirSync(profilesDir)) {
        const dir = join(profilesDir, name)
        if (existsSync(join(dir, 'node_modules'))) push(dir)
      }
    } catch { /* no readable profiles directory: keep the other anchors */ }
  }

  // Ancestors: a plugin copied to <profile>/node_modules/<pkg> resolves from
  // <profile>, and a DSH tree resolves from its own node_modules.
  let dir = here
  for (let depth = 0; depth < 6; depth += 1) {
    push(dir)
    if (existsSync(join(dir, 'node_modules'))) push(join(dir, 'node_modules'))
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return list
}

/**
 * Load one package from the first anchor that resolves it.
 * @param {string} specifier package name.
 * @returns {any} the loaded module namespace.
 */
export function loadBundled(specifier) {
  const failures = []
  for (const anchor of anchors()) {
    try {
      return require(require.resolve(specifier, { paths: [anchor] }))
    } catch (error) {
      failures.push(`${anchor}: ${error?.code ?? error?.message ?? error}`)
    }
  }
  throw new Error(
    `dsh-weather: cannot load "${specifier}" from the running DSH installation. ` +
    `Tried:\n  ${failures.join('\n  ')}`,
  )
}

/** ESM↔CJS interop: a package may expose its API on `default`. */
export function interop(mod) {
  return mod && typeof mod === 'object' && mod.default && typeof mod.default === 'object' ? mod.default : mod
}
