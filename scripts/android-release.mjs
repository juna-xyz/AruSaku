/**
 * Android release files.
 *
 *   node scripts/android-release.mjs build     signed APK and AAB in release/, checked
 *   node scripts/android-release.mjs publish   checks the files on GitHub Releases, then writes
 *                                              src/features/android/release.json
 *
 * The app only offers a download once `publish` has seen the real, public file.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const out = join(root, 'release')
const apk = `AruSaku-v${version}.apk`
const aab = `AruSaku-v${version}.aab`
const base = `https://github.com/juna-xyz/AruSaku/releases`

const java = process.env.JAVA_HOME ?? join(homedir(), 'Android/jdk')
const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Android/Sdk')
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk }
const tools = join(sdk, 'build-tools', readdirSync(join(sdk, 'build-tools')).sort().at(-1))

const run = (file, args, cwd = root) => execFileSync(file, args, { cwd, env, stdio: 'inherit' })
const read = (file, args) => execFileSync(file, args, { env, encoding: 'utf8', maxBuffer: 1e8 })
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const fail = (message) => {
  console.error(`GAGAL: ${message}`)
  process.exit(1)
}

/** Nothing the app does needs more than this; see docs/ANDROID.md. */
const PERMISSIONS = [
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'com.junaxyz.arusaku.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
]

/**
 * Phones only accept an update signed with the key they first saw. The fingerprint is public;
 * android-keystore.sh writes it here once.
 */
const pinned = join(root, 'android/release-certificate.sha256')

/** Everything that must be true of a public APK. Returns the lowest Android version it runs on. */
function inspect(file) {
  const signature = read(join(tools, 'apksigner'), ['verify', '--verbose', '--print-certs', file])
  if (!/Verified using v2 scheme.*true/.test(signature)) fail('tanda tangan v2 tidak ada')
  if (/CN=Android Debug/.test(signature)) fail('ditandatangani dengan kunci debug')
  const badging = read(join(tools, 'aapt2'), ['dump', 'badging', file])
  if (/application-debuggable/.test(badging)) fail('APK ini build debug')
  if (!badging.includes(`package: name='com.junaxyz.arusaku' `)) fail('ID aplikasi salah')
  if (!badging.includes(`versionName='${version}'`)) fail('versi tidak sama dengan package.json')
  const permissions = [...badging.matchAll(/uses-permission(?:-sdk-23)?: name='([^']+)'/g)].map((m) => m[1])
  const extra = permissions.filter((p) => !PERMISSIONS.includes(p))
  if (extra.length) fail(`izin yang tidak diharapkan: ${extra.join(', ')}`)
  const certificate = /certificate SHA-256 digest: (\w+)/.exec(signature)[1]
  const expected = existsSync(pinned) ? readFileSync(pinned, 'utf8').trim() : fail(`${pinned} belum ada`)
  if (certificate !== expected) fail(`kunci tanda tangan bukan milik AruSaku: ${certificate}`)
  console.log(`Sertifikat SHA-256: ${certificate}\nIzin: ${permissions.join(', ')}`)
  return Number(/(?:minSdkVersion|sdkVersion):'(\d+)'/.exec(badging)[1])
}

function build() {
  const keys = process.env.ARUSAKU_SIGNING ?? join(homedir(), '.config/arusaku/signing.properties')
  if (!existsSync(keys)) fail('kunci belum ada. Jalankan scripts/android-keystore.sh')
  run('npm', ['run', 'build:android'])
  run(
    './gradlew',
    ['--console=plain', 'lintRelease', 'assembleRelease', 'bundleRelease'],
    join(root, 'android'),
  )
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out)
  const built = join(root, 'android/app/build/outputs')
  copyFileSync(join(built, 'apk/release/app-release.apk'), join(out, apk))
  copyFileSync(join(built, 'bundle/release/app-release.aab'), join(out, aab))
  inspect(join(out, apk))
  // keytool prints the certificate of a signed archive, and says so when there is none.
  const signer = read(join(java, 'bin/keytool'), [
    '-J-Duser.language=en',
    '-printcert',
    '-jarfile',
    join(out, aab),
  ])
  const digest = /SHA256: ([\w:]+)/.exec(signer)?.[1].replaceAll(':', '').toLowerCase()
  if (digest !== readFileSync(pinned, 'utf8').trim()) fail('AAB tidak ditandatangani dengan kunci AruSaku')
  const sums = [apk, aab].map((name) => `${sha256(readFileSync(join(out, name)))}  ${name}\n`)
  writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join(''))
  console.log(`\n${sums.join('')}\nSiap di ${out}`)
}

async function publish() {
  const get = async (name) => {
    const response = await fetch(`${base}/download/v${version}/${name}`)
    if (!response.ok) fail(`${name}: HTTP ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  }
  const [file, sums] = await Promise.all([get(apk), get('SHA256SUMS.txt')])
  const sum = sha256(file)
  if (!sums.toString().includes(`${sum}  ${apk}`)) fail('SHA-256 tidak cocok dengan SHA256SUMS.txt')
  const copy = join(tmpdir(), `${process.pid}-${apk}`)
  writeFileSync(copy, file)
  const minSdk = inspect(copy)
  rmSync(copy)
  // Android's version numbers: https://apilevels.com. Only the ones Capacitor may still ask for.
  const minAndroid = { 26: 8, 27: 8, 28: 9, 29: 10, 30: 11 }[minSdk] ?? fail(`minSdk ${minSdk} tidak dikenal`)
  const release = {
    version,
    size: file.length,
    sha256: sum,
    minAndroid,
    apk: `${base}/download/v${version}/${apk}`,
    page: `${base}/tag/v${version}`,
  }
  writeFileSync(join(root, 'src/features/android/release.json'), `${JSON.stringify(release, null, 2)}\n`)
  console.log(release)
}

const command = { build, publish }[process.argv[2]]
if (!command) fail('pakai: android-release.mjs build | publish')
await command()
