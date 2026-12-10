/**
 * 契约同步检查：仓库里的 lib/index.js 是否满足准入契约；
 * 若本机装了 ik-dsh-ima（~/.dsh/profiles/&lt;name&gt;/node_modules/ik-dsh-ima），顺带对比安装件是否同步。
 *
 * 安装目录不存在时标记 SKIP 而不是 FAIL —— 这是「本机自查」的延伸，不是发布门槛。
 * 用法：node test/check-sync.js
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const SRC = path.join(__dirname, '..', 'lib', 'index.js')
const srcTxt = fs.readFileSync(SRC, 'utf8')

// 新契约：路由一定注册 + 两种准入形态并存
const marks = [
  ['注入 webServer 与 connection', /inject\(\['webServer', 'connection'\]/],
  ['前缀路由 /api/ima', /path: '\/api\/ima'/],
  ['按能力二选一 legacyGate', /const legacyGate =/],
  ["新宿主 auth: 'required'", /auth: legacyGate \? undefined : 'required'/],
  ['旧宿主 isAuthenticated 自查', /conn\.isAuthenticated\(req\)/],
  ['旧宿主 writeUnauthorized', /conn\.writeUnauthorized\(req, res\)/],
  ['handler 第三参 peer', /handler:\s*async\s*\(req,\s*res,\s*peer\)/],
  ['无 peer 兜底 401', /else if \(!peer\)/],
]

const check = (label, txt) => {
  const miss = marks.filter(([n, re]) => !re.test(txt)).map(([n]) => n)
  console.log(`  ${miss.length === 0 ? 'OK  ' : 'FAIL'} ${label}`)
  if (miss.length) console.log(`        缺少: ${miss.join(', ')}`)
  return miss.length === 0
}

console.log('=== 源码 ===')
let allOk = check('lib/index.js（仓库源码）', srcTxt)
if (srcTxt.includes('为安全起见不注册 /api/ima 路由')) {
  console.log('  FAIL 仍存在「不注册路由」早退')
  allOk = false
}

console.log('\n=== 本机安装件（缺失则 SKIP）===')
const profilesDir = path.join(os.homedir(), '.dsh', 'profiles')
let checked = 0
if (fs.existsSync(profilesDir)) {
  for (const p of fs.readdirSync(profilesDir)) {
    const f = path.join(profilesDir, p, 'node_modules', 'ik-dsh-ima', 'lib', 'index.js')
    if (!fs.existsSync(f)) continue
    checked++
    allOk = check(`${p}`, fs.readFileSync(f, 'utf8')) && allOk
  }
}
if (checked === 0) console.log('  SKIP 未发现已安装的 ik-dsh-ima，跳过安装件对比')

console.log(`\n${allOk ? '契约一致' : '存在不一致项'}`)
process.exit(allOk ? 0 : 1)
