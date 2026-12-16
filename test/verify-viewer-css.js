/**
 * 验证 v1.15.0 的修复：
 *   1. client.js 不在初始化时用 undefined 注入 viewer.css
 *   2. 引擎加载完成后（onload）才注入
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const file = path.join(os.homedir(), '.dsh', 'plugins', 'dsh-ima', 'lib', 'client.js')
const c = fs.readFileSync(file, 'utf8')

let bad = 0
const check = (label, ok, detail) => {
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? '  ' + detail : ''}`)
  if (!ok) bad++
}

check('存在 injectViewerCss 函数', c.includes('function injectViewerCss'))
check('初始化时不再用 window.__DSH_IMA_VIEWER_CSS__ 直接注入', !c.includes("injectStyle('dsh-ima/viewer.css', window.__DSH_IMA_VIEWER_CSS__"))
check('onload 中调用 injectViewerCss', (c.match(/injectViewerCss\(\)/g) || []).length >= 2)
check('已有引擎时也补注入', c.includes('if (window.__DSH_IMA_VIEWER__) {\n        injectViewerCss()') || /window\.__DSH_IMA_VIEWER__\)\s*\{\s*injectViewerCss/.test(c))

try {
  new (require('vm').Script)(c)
  console.log('  OK   client.js 语法可编译')
} catch (e) {
  bad++
  console.log('  FAIL 语法:', e.message)
}

console.log(`\n${bad === 0 ? '全部通过' : bad + ' 项失败'}`)
process.exit(bad ? 1 : 0)
