/**
 * 路由准入自检（v1.14 起）。
 *
 * 背景：0.2.2 时 DSH 的 webServer 不做校验，插件曾用 connection.isAuthenticated()
 * 自己拦。0.3.0 删除了 isAuthenticated / writeUnauthorized，改成 webServer 在分发
 * 前触发 webserver/authorize 事件，由连接服务执行 Host+Origin 围栏与浏览器认证。
 *
 * 手写检查调用了已删除的 API，一旦检测不到就整段不注册路由，面板请求全部 404，
 * 表现为"绑定永远失败"。所以现在的规则是：**插件不手写准入，交回 DSH 原生围栏**。
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const ROOT = path.join(os.homedir(), '.dsh', 'plugins', 'dsh-ima')
const SRC = fs.readFileSync(path.join(ROOT, 'lib', 'index.js'), 'utf8')

let bad = 0
const check = (label, ok, detail) => {
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? '  ' + detail : ''}`)
  if (!ok) bad++
}

console.log('=== 1. 不再调用 0.3.0 已删除的 API ===')
// 注释里会提到旧 API 的名字做记录，只检查真实代码调用（带括号）
check('代码里不调用 conn.isAuthenticated', !/conn\.isAuthenticated\s*\(/.test(SRC))
check('代码里不调用 conn.writeUnauthorized', !/conn\.writeUnauthorized\s*\(/.test(SRC))
check('不再注入 connection 服务', !/inject\(\['webServer', 'connection'\]/.test(SRC))

console.log('\n=== 2. 只注入 webServer，路由照常注册 ===')
check('注入 webServer', /inject\(\['webServer'\]/.test(SRC))
check('注册 /api/ima 前缀路由', /kind:\s*'prefix',\s*path:\s*'\/api\/ima'/.test(SRC))
check('handler 开头解析 URL（不再被准入拦截）', /handler:\s*async\s*\(req,\s*res\)\s*=>\s*\{[\s\S]{0,260}new URL\(req\.url/.test(SRC))

console.log('\n=== 3. 不再因连接服务缺失而放弃注册（这是 404 的根因）===')
check('不存在「为安全起见不注册」的放弃逻辑', !/为安全起见不注册 \/api\/ima 路由/.test(SRC))
check('不存在「connection 服务不可用」的早退', !/connection 服务不可用/.test(SRC))

console.log('\n=== 4. 说明注释明确记录了交给 DSH 原生围栏 ===')
check('注释说明 webserver/authorize 由 DSH 执行', /webserver\/authorize/.test(SRC))

console.log(`\n${bad === 0 ? '全部通过' : bad + ' 项失败'}`)
process.exit(bad ? 1 : 0)
