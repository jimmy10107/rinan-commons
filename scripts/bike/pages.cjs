// Next applies basePath to its routes, but copies standalone files verbatim.
// Only rewrite the Pages export. Keep canonical URLs, data and vendors intact.
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve('out/bike')
const prefix = '/rinan-commons'
const scripts = new Set([
  'rider.js', 'city.js', 'city-map.js', 'lab.js', 'places.js', 'ready.js',
  'r05/nine.js', 'tools/app.js', 'team/ride.js'
])
for (const name of [...fs.readdirSync(root, { recursive: true }), '../cycling/index.html']) {
  if (!name.endsWith('.html') && !scripts.has(name)) continue
  const file = path.join(root, name)
  const source = fs.readFileSync(file, 'utf8')
  const output = source
    .replace(/(["'`])\/(?=(?:analytics|bike|cycling|images|explore|visit|about|stories|passport|activities|guide|faq|research|exhibition|plants|rental|copyright|favicon\.svg)(?:[/?#"'\x60]|$))/g, '$1' + prefix + '/')
    .replaceAll('href="/"', 'href="' + prefix + '/"')
    .replace('content="0; url=/bike"', 'content="0; url=' + prefix + '/bike/"')
  if (source !== output) fs.writeFileSync(file, output)
}

// 騎進日南暫時下架：匯出後移除頁面，原始檔保留。恢復時改成 true。
const PUBLISHED = false
if (!PUBLISHED) for (const name of ['bike', 'cycling']) fs.rmSync(path.resolve('out', name), { recursive: true, force: true })
