/**
 * 准入契约单测：验证 /api/ima 的路由「一定注册」，并且两种宿主形态下都 fail-closed。
 *
 * 背景：DSH 0.2.3-alpha.4 起 connection 服务移除了 isAuthenticated/writeUnauthorized，
 * 准入改由 WebRoute.auth 在 dispatch 之前完成。插件因此必须：
 *   - 旧宿主（有 isAuthenticated）：沿用插件自查 + 自己写 401
 *   - 新宿主（无该入口）：在 register 上声明 auth: 'required'，handler 靠第三参 peer 兜底
 *   - 任何情况都不能「干脆不注册路由」：否则请求落到宿主兜底 404 text/plain，
 *     浏览器侧 r.json() 只会抛 `Unexpected token 'o', "not found" is not valid JSON`
 *
 * 本脚本不启动 DSH，直接读仓库里的 lib/index.js 做静态断言，再用等价实现跑行为用例。
 * 用法：node test/verify-auth-guard.js
 */
const fs = require('fs')
const path = require('path')

const SRC = path.join(__dirname, '..', 'lib', 'index.js')
const src = fs.readFileSync(SRC, 'utf8')

let bad = 0
const check = (label, ok, detail) => {
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? '  ' + detail : ''}`)
  if (!ok) bad++
}

console.log('=== 1. 路由永远注册（不再因为缺旧入口而整段 return）===')
check('仍然同时注入 webServer 与 connection', src.includes("inject(['webServer', 'connection']"))
check('删掉了「为安全起见不注册路由」的早退', !src.includes('为安全起见不注册 /api/ima 路由'))
check('注册前缀路由', src.includes("path: '/api/ima'"))
check('按能力二选一：legacyGate', src.includes('const legacyGate ='))
check("新宿主声明 auth: 'required'", src.includes("auth: legacyGate ? undefined : 'required'"))

console.log('\n=== 2. 两种形态都 fail-closed ===')
check('旧宿主仍调 conn.isAuthenticated(req)', src.includes('conn.isAuthenticated(req)'))
check('旧宿主未通过仍调 conn.writeUnauthorized', src.includes('conn.writeUnauthorized(req, res)'))
check('handler 接收第三参 peer', /handler:\s*async\s*\(req,\s*res,\s*peer\)/.test(src))
check("没有 peer 时自己写 401", src.includes("else if (!peer)"))
check('401 响应体是 unauthorized', src.includes("res.end('unauthorized')"))

console.log('\n=== 3. 顺序：准入在业务逻辑之前 ===')
const handlerStart = src.indexOf("path: '/api/ima'")
const peerFallback = src.indexOf('else if (!peer)')
const actionParse = src.indexOf('const fn = routes[action]')
check('peer 兜底出现在 handler 里', handlerStart > 0 && peerFallback > handlerStart)
check('peer 兜底早于查路由表并调用路由函数', peerFallback > 0 && actionParse > 0 && peerFallback < actionParse,
  `peer@${peerFallback} < dispatch@${actionParse}`)

console.log('\n=== 4. 行为验证（等价实现）===')
// 与 lib/index.js 里那段等价的准入逻辑，两种形态各跑一遍。
function makeHandler(legacy) {
  return async (req, res, peer) => {
    if (legacy) {
      let authed = false
      try { authed = legacy.isAuthenticated(req) } catch (e) { authed = false }
      if (!authed) {
        try { legacy.writeUnauthorized(req, res) } catch (e) {
          res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' })
          res.end('unauthorized')
        }
        return 'blocked'
      }
      return 'passed'
    }
    if (!peer) {
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('unauthorized')
      return 'blocked'
    }
    return 'passed'
  }
}

function makeRes() {
  const r = { status: null, ended: false, body: null }
  r.writeHead = (code, headers) => { r.status = code; r.headers = headers }
  r.end = (b) => { r.ended = true; r.body = b }
  return r
}

;(async () => {
  // A：旧宿主，未准入
  const resA = makeRes()
  let wroteUnauthorized = false
  const legacyA = {
    isAuthenticated: () => false,
    writeUnauthorized: (req, res) => { wroteUnauthorized = true; res.writeHead(401); res.end() },
  }
  check('旧宿主未准入 → blocked', (await makeHandler(legacyA)({}, resA)) === 'blocked')
  check('旧宿主未准入 → 走了 writeUnauthorized', wroteUnauthorized)
  check('旧宿主未准入 → 401', resA.status === 401)

  // B：旧宿主，已准入
  const legacyB = { isAuthenticated: () => true, writeUnauthorized: () => {} }
  check('旧宿主已准入 → passed', (await makeHandler(legacyB)({}, makeRes())) === 'passed')

  // C：旧宿主 isAuthenticated 抛错 → 视为未准入
  const resC = makeRes()
  const legacyC = {
    isAuthenticated: () => { throw new Error('boom') },
    writeUnauthorized: (req, res) => { res.writeHead(401); res.end() },
  }
  check('旧宿主抛错 → blocked（fail-closed）', (await makeHandler(legacyC)({}, resC)) === 'blocked')
  check('旧宿主抛错 → 401', resC.status === 401)

  // D：新宿主，宿主没给 peer（准入规则没生效）
  const resD = makeRes()
  check('新宿主无 peer → blocked', (await makeHandler(null)({}, resD)) === 'blocked')
  check('新宿主无 peer → 401', resD.status === 401)
  check('新宿主无 peer → 响应体 unauthorized', resD.body === 'unauthorized')

  // E：新宿主，宿主已准入
  check('新宿主有 peer → passed', (await makeHandler(null)({}, makeRes(), { principal: {} })) === 'passed')

  console.log(`\n${bad === 0 ? '全部通过' : bad + ' 项失败'}`)
  process.exit(bad ? 1 : 0)
})()
