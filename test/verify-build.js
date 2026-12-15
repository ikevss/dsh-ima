/**
 * 构建产物自检：确认内联的图标模块和组件代码都正确落进了 lib/client.js。
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const f = path.join(os.homedir(), '.dsh', 'plugins', 'dsh-ima', 'lib', 'client.js')
const txt = fs.readFileSync(f, 'utf8')

const checks = [
  // client.js 必须小：预览引擎已拆到 viewer.js，client 只剩界面逻辑。
  // 8.7MB 的 client 在 DSH 0.3.0 下加载失败过，所以这条是硬约束。
  ['client.js 小于 1MB（引擎已拆出）', txt.length < 1024 * 1024, `实际 ${(txt.length / 1024).toFixed(0)} KB`],
  ['__ModuleLoader__ 存在', txt.includes('__ModuleLoader__')],
  ['图标数据（folder-open）', txt.includes('"folder-open"')],
  ['图标数据（database-outline）', txt.includes('"database-outline"')],
  ['ICON_SYMBOLS 定义', txt.includes('var ICON_SYMBOLS')],
  ['iconSvg 函数', txt.includes('function iconSvg')],
  ['DSH_ICONS 别名', txt.includes('var DSH_ICONS')],
  ['DshIcon 组件', txt.includes('function DshIcon')],
  ['预览引擎按需加载', txt.includes('ensureViewer')],
  ['指向 /api/ima/viewer.js', txt.includes('/viewer.js')],
  ['旧的 macOS 渐变图标已移除', !txt.includes('Big Sur 风格')],
  ['旧的 TYPE_STYLE 已移除', !txt.includes('var TYPE_STYLE')],
  ['旧的 icoSvg 已移除', !txt.includes('function icoSvg')],
  ['未残留 require 语句', !txt.includes("require('./dsh-icons')")],
  ['槽位注入 sidebar.panellist', txt.includes('sidebar.panellist')],
  ['exports.apply', txt.includes('exports.apply = apply')],
  ['exports.inject', txt.includes('exports.inject = inject')],
]

let pass = 0, fail = 0
for (const [label, ok] of checks) {
  console.log(`${ok ? '  OK  ' : '  FAIL'} ${label}`)
  ok ? pass++ : fail++
}
console.log(`\n通过 ${pass} / ${checks.length}，失败 ${fail}`)
process.exit(fail ? 1 : 0)
