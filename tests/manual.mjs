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
  const initial = await items()
  await choose('Row house 01')
  await shot('home-edit')
  await click('Edit width')
  await p.waitForTimeout(200)
  assert.ok(await field('Width').evaluate((i) => i === document.activeElement))
  await p.keyboard.type('26.5')
  await click('Edit depth')
  await p.waitForTimeout(140)
  assert.ok(await field('Depth').evaluate((i) => i === document.activeElement))
  await p.keyboard.type('54')
  await click('A')
  await shot('home-draft')
  await click('Apply changes')
  await p.waitForTimeout(360)
  const updated = await items()
  assert.equal(updated[2].w, 26.5)
  assert.equal(updated[2].d, 54)
  assert.equal(updated[2].x - 26.5 / 2, 6)
  assert.equal(updated[2].z - 54 / 2, 6)
  assert.deepEqual(
    updated.filter((_, i) => i !== 2),
    initial.filter((_, i) => i !== 2),
  )
  await choose('Plot P01')
  await field('Width').fill('45')
  assert.ok(await btn('Apply changes').isDisabled())
  await shot('size-conflict')
  await field('Width').fill('22.5')
  await field('Depth').fill('35')
  await field('Depth').press('Enter')
  await p.waitForTimeout(360)
  const plots = await items()
  assert.equal(plots[9].w, 22.5)
  assert.equal(plots[9].d, 35)
  assert.deepEqual(
    plots.filter((_, i) => i !== 9),
    updated.filter((_, i) => i !== 9),
  )
  await shot('plot-edit')
  await p.reload({ waitUntil: 'networkidle' })
  assert.deepEqual(await items(), plots)
  await click('Items')
  await field('Find item').fill('P0')
  await shot('item-list')
  await p.keyboard.press('Escape')
  await click('Greenfield Estate')
  await click('New rectangular site')
  await click('Create site')
  await click('Start manually')
  await click('2D')
  await p.waitForTimeout(1300)
  const loc = await p.locator('.scene').boundingBox()
  const x = loc.x + loc.width / 2,
    y = loc.y + loc.height * 0.485
  await click('Plot')
  await click('By size')
  await p.mouse.move(x - 200, y - 60)
  await p.mouse.down()
  await p.mouse.move(x - 100, y + 60, { steps: 4 })
  await p.mouse.up()
  await p.waitForTimeout(300)
  const first = await items()
  assert.equal(first.length, 1)
  assert.ok(Math.abs(first[0].w / first[0].d - 100 / 120) < 0.001)
  await click('Row house')
  await click('By size')
  await field('Width').fill('36')
  await field('Depth').fill('48')
  await p.mouse.click(x + 150, y)
  await shot('manual-size')
  const second = await items()
  assert.equal(second.length, 2)
  assert.equal(second[1].w, 36)
  assert.equal(second[1].d, 48)
  assert.deepEqual(first[0], second[0])
  await p.mouse.click(x - 150, y)
  await shot('mixed')
  assert.equal(await field('Width').inputValue(), String(+first[0].w.toFixed(4)))
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('size-mobile')
  await click('Edit width')
  await shot('mobile-editor')
  await field('Width').fill('20')
  await click('Apply changes')
  await p.waitForTimeout(350)
  assert.equal((await items())[0].w, 20)
  assert.deepEqual((await items())[1], second[1])
  assert.deepEqual(errors, [])
  console.log('Manual item sizing passed')
} catch (e) {
  await shot('size-failure')
  console.error(errors)
  throw e
} finally {
  await b.close()
  await server?.close()
}
