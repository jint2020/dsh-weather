/**
 * 打一个可安装的发布包：只收运行时需要的文件，输出到 dist/。
 * 产出一个 tarball，供 GitHub Release 作为附件；安装方解压后即可作为本地目录插件安装。
 */
import { mkdir, rm, cp, readFile, writeFile, stat } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const dist = join(root, 'dist')

/** 随插件分发的相对路径（目录整体复制）。 */
const INCLUDE = ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'package.json', 'README.md', 'lib', 'locale', 'docs/DETAIL.md', 'docs/DETAIL.en.md']

async function main() {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const version = pkg.version
  await rm(dist, { recursive: true, force: true })
  await mkdir(dist, { recursive: true })

  const staged = join(dist, 'package')
  await mkdir(staged, { recursive: true })
  for (const entry of INCLUDE) {
    const from = join(root, entry)
    try { await stat(from) } catch { console.warn(`skip missing ${entry}`); continue }
    await cp(from, join(staged, entry), { recursive: true })
  }

  // 插件自包含：DSH 已提供 schemastery / dsh-tools，安装方无需执行 npm install。
  const tarball = `${pkg.name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`
  await run('tar', ['-czf', join(dist, tarball), '-C', staged, '.'])
  const size = (await stat(join(dist, tarball))).size
  console.log(`packed ${tarball} (${(size / 1024).toFixed(1)} KiB)`)

  // 打包清单，便于 CI 与安装方核对内容。
  await writeFile(join(dist, 'MANIFEST.txt'), `${pkg.name} ${version}\nfiles:\n${INCLUDE.map((e) => `  ${e}`).join('\n')}\n`, 'utf8')
  console.log(`dist ready at ${dist}`)
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
