import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.cache', { recursive: true })
const server = process.env.APP_URL ? null : await preview({ preview: { port: 4144 } })
const b = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
p.setDefaultTimeout(7000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const field = (name) => p.getByLabel(name, { exact: true })
const shot = async (name) => {
  await p.waitForTimeout(450)
  await p.screenshot({ path: '.cache/' + name + '.png' })
}
const items = () => p.evaluate(() => JSON.parse(localStorage.getItem('plotform-v1')).items)
const choose = async (title) => {
  await click('Items')
  await p.locator('.item-list button').filter({ hasText: title }).first().click()
  await p.waitForTimeout(360)
}
try {
  await p.goto(process.env.APP_URL || server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)

  await click('Greenfield Estate')
  await click('New rectangular site')
  await click('Create site')
  await click('Start manually')
  await click('2D')
  await p.waitForTimeout(1400)
  const loc = await p.locator('.scene').boundingBox()
  const x = loc.x + loc.width / 2,
    y = loc.y + loc.height * 0.485
  await click('Plot')
  for (const [dx, dy] of [
    [-220, -142],
    [-52, -125],
    [-24, 97],
  ])
    await p.mouse.click(x + dx, y + dy)
  await p.mouse.move(x - 250, y + 141)
  await shot('corners-draw')
  await click('Undo corner')
  await p.mouse.click(x - 24, y + 97)
  await p.mouse.click(x - 250, y + 141)
  await shot('corners-edit')
  const polygon = (o) =>
    o.shape.map(([u, v]) => [
      o.x + u * o.w * Math.cos(o.a) - v * o.d * Math.sin(o.a),
      o.z + u * o.w * Math.sin(o.a) + v * o.d * Math.cos(o.a),
    ])
  const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const drag = async (name, dx, dy) => {
    const { x, y, width, height } = await btn(name).boundingBox()
    const a = x + width / 2,
      b = y + height / 2
    await p.mouse.move(a, b)
    await p.mouse.down()
    await p.mouse.move(a + dx, b + dy, { steps: 4 })
    await p.mouse.up()
    await p.waitForTimeout(360)
  }
  let prev = polygon((await items())[0])
  for (const [i, letter] of [...'ABCD'].entries()) {
    await drag('Drag corner ' + letter, 13, 10)
    const now = polygon((await items())[0])
    for (let j = 0; j < 4; j++)
      assert.ok(j === i ? length(prev[j], now[j]) > 1 : length(prev[j], now[j]) < 0.00001)
    prev = now
  }
  await click('A')
  await click('Nudge clockwise')
  await click('Apply changes')
  await p.waitForTimeout(450)
  const rotated = polygon((await items())[0])
  assert.ok(length(prev[0], rotated[0]) < 0.00001)
  assert.ok(Math.abs(Math.max(...prev.map((v, i) => length(v, rotated[i]))) * 12 - 1) < 0.00001)
  await drag('Drag to rotate', 25, 4)
  const turn = polygon((await items())[0])
  assert.ok(length(turn[0], rotated[0]) > 1)
  await click('Row house')
  for (const [dx, dy] of [
    [32, -150],
    [206, -160],
    [250, 145],
    [57, 129],
  ])
    await p.mouse.click(x + dx, y + dy)
  await shot('custom-home')
  await field('House design').selectOption('villa')
  await click('Flip front')
  await field('Boundary wall & entrance').check()
  await click('Apply changes')
  await p.waitForTimeout(300)
  const all = await items()
  assert.ok(all[1].villa && all[1].reverse && all[1].wall)
  assert.equal(all.length, 2)
  assert.equal(all[1].k, 'house')
  assert.equal(all[1].shape.length, 4)
  await click('3D')
  await p.waitForTimeout(1200)
  await shot('custom-home-3d')
  await p.getByTitle('Lighting and presentation').click()
  await field('Lighting').selectOption('Golden hour')
  await click('Client view')
  await shot('client')
  await field('Camera target').selectOption({ index: 0 })
  await shot('client-site')
  await field('Client lighting').selectOption('Overcast')
  const [png] = await Promise.all([p.waitForEvent('download'), p.getByTitle('Save clean image').click()])
  await png.saveAs('.cache/clean.png')
  await click('Return to studio')
  await p.reload({ waitUntil: 'networkidle' })
  assert.deepEqual(await items(), all)
  assert.deepEqual(errors, [])
  console.log('Corner tracing, independent ABCD edits and rotation passed')
} catch (e) {
  await shot('corner-failure')
  console.error(errors)
  throw e
} finally {
  await b.close()
  await server?.close()
}
