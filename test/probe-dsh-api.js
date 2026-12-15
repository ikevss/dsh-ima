/**
 * 正确解析 asar 头（新版格式）：先探测 header 的正确偏移。
 */
const fs = require('fs')

const ASAR = 'D:\\Program Files (x86)\\dsh\\resources\\app.asar'
const fd = fs.openSync(ASAR, 'r')
const head = Buffer.alloc(16)
fs.readSync(fd, head, 0, 16, 0)

// 标准 asar: [0:4]=4, [4:8]=header pickle 大小, [8:12]=json 字符串大小
const a = head.readUInt32LE(0)
const b = head.readUInt32LE(4)
const c = head.readUInt32LE(8)
const d = head.readUInt32LE(12)
console.log(`头字段: [0]=${a} [4]=${b} [8]=${c} [12]=${d}`)

// header pickle 从 offset 4 开始算长度 b；其中前 8 字节是 4 + jsonLen
const pickleStart = 4
const jsonLen = head.readUInt32LE(12)
console.log(`jsonLen 猜测: ${jsonLen}`)

// json 数据从 offset 12 开始？试算
const jsonStart = 16
const buf = Buffer.alloc(jsonLen)
fs.readSync(fd, buf, 0, jsonLen, jsonStart)
let txt = buf.toString('utf8').replace(/\0+$/, '')
console.log(`读到前 60 字符: ${JSON.stringify(txt.slice(0, 60))}`)

let J = null
try {
  J = JSON.parse(txt)
  console.log('解析成功')
} catch (e) {
  console.log('解析失败:', e.message.slice(0, 80))
}

if (J) {
  const base = 4 + head.readUInt32LE(4)
  console.log(`文件数据基址: ${base}`)
  function find(segs) {
    let x = J
    for (const s of segs) { if (!x.files || !x.files[s]) return null; x = x.files[s] }
    return x
  }
  function read(node) {
    if (!node || node.files || node.offset === undefined) return null
    const b2 = Buffer.alloc(node.size)
    fs.readSync(fd, b2, 0, node.size, base + Number(node.offset))
    return b2.toString('utf8')
  }
  const pkg = find(['dsh', 'package.json'])
  console.log('\n=== DSH 版本 ===')
  console.log('  ' + JSON.parse(read(pkg)).version)

  console.log('\n=== 插件依赖的服务包 ===')
  for (const name of ['dsh-client-connection', 'dsh-host-webserver', 'dsh-tools', 'dsh-client-locale', 'dsh-host-frontend-static', 'dsh-client-ui-sidebar']) {
    const n = find(['dsh', 'node_modules', '@deepseek-ai', name, 'package.json'])
    console.log(n ? `  OK   ${name}  ${JSON.parse(read(n)).version}` : `  ★缺失 ${name}`)
  }

  console.log('\n=== 关键 API ===')
  const ws = read(find(['dsh', 'node_modules', '@deepseek-ai', 'dsh-host-webserver', 'lib', 'index.js']))
  if (ws) {
    console.log('  webServer.register(route):', /register\(route\)/.test(ws))
    console.log('  按 route.kind 分表:', /route\.kind/.test(ws))
  }
  const conn = read(find(['dsh', 'node_modules', '@deepseek-ai', 'dsh-client-connection', 'lib', 'index.js']))
  if (conn) {
    console.log('  connection.isAuthenticated:', /isAuthenticated\(/.test(conn))
    console.log('  connection.writeUnauthorized:', /writeUnauthorized\(/.test(conn))
  }
  const side = read(find(['dsh', 'node_modules', '@deepseek-ai', 'dsh-client-ui-sidebar', 'lib', 'client.js']))
  if (side) console.log('  sidebar.panellist 出现:', (side.match(/sidebar\.panellist/g) || []).length, '次')
}
fs.closeSync(fd)