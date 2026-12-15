/** 定位 dsh/package.json 节点并打印 offset/size，验证读取偏移 */
const fs = require('fs')

const ASAR = 'D:\\Program Files (x86)\\dsh\\resources\\app.asar'
const fd = fs.openSync(ASAR, 'r')
const head = Buffer.alloc(16)
fs.readSync(fd, head, 0, 16, 0)

const jsonLen = head.readUInt32LE(12)
const jsonStart = 16
const base = 4 + head.readUInt32LE(4)

const buf = Buffer.alloc(jsonLen)
fs.readSync(fd, buf, 0, jsonLen, jsonStart)
const J = JSON.parse(buf.toString('utf8').replace(/\0+$/, ''))

const pkgNode = J.files.dsh.files['package.json']
console.log('=== dsh/package.json 节点 ===')
console.log('  offset:', pkgNode.offset, ' size:', pkgNode.size, ' offset类型:', typeof pkgNode.offset)

console.log('\n=== 用 base 读取 ===')
console.log('  base =', base)

// 尝试几种偏移
const CANDIDATES = [
  ['base + offset', base + Number(pkgNode.offset)],
  ['base + offset - 4', base + Number(pkgNode.offset) - 4],
  ['16 + jsonLen(pickle) + offset', 4 + head.readUInt32LE(4) + Number(pkgNode.offset)],
]

for (const [label, pos] of CANDIDATES) {
  const b = Buffer.alloc(pkgNode.size)
  fs.readSync(fd, b, 0, pkgNode.size, pos)
  const t = b.toString('utf8')
  console.log(`\n  [${label}] pos=${pos}`)
  console.log(`    前 50: ${JSON.stringify(t.slice(0, 50))}`)
  try { const j = JSON.parse(t); console.log(`    OK version=${j.version}`) } catch (e) { console.log(`    失败`) }
}
fs.closeSync(fd)