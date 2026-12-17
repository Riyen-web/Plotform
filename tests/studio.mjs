import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
await mkdir('.cache', { recursive: true })
const server = process.env.APP_URL ? null : await preview({ preview: { port: 4133 } })
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(25000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 180))
  })
  const wait = (ms) => page.waitForTimeout(ms)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  await page.goto(process.env.APP_URL || server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await wait(800)
  assert.ok(await page.locator('.brand img').evaluate((img) => img.naturalWidth > 0))
  await page.screenshot({ path: '.cache/final.png' })
  const model = async () => page.evaluate(() => JSON.parse(localStorage.getItem('plotform-v1')))
  assert.equal((await model()).items.length, 19)
  for (const name of [
    'Blender scene · GLB',
    '3D model · GLB',
    'CAD drawing · DXF',
    'Project file · JSON',
    'Site schedule · CSV',
    'Studio image · PNG',
  ]) {
    await click('Export')
    const [d] = await Promise.all([page.waitForEvent('download'), click(name)])
    console.log(d.suggestedFilename())
    await d.saveAs('.cache/' + d.suggestedFilename())
  }
  await click('Analysis')
  await page.getByLabel('Vacant land / sq ft').fill('20')
  assert.match(await page.locator('.balance').innerText(), /240,000/)
  await click('Alternatives')
  await click('Save alternative')
  await btn('Open').waitFor()
  await click('Feasibility')
  for (const [name, value] of Object.entries({
    'Build / house': 140000,
    'Build / flat': 55000,
    'Roads & parking / sq ft': 9,
    'Landscaping / sq ft': 5,
    'Land purchase': 450000,
    'Sale / house': 285000,
    'Sale / flat': 95000,
    'Other costs': 90000,
    'Contingency (%)': 8,
  }))
    await page.getByLabel(name, { exact: true }).fill(String(value))
  await click('Client report')
  await page.getByLabel('Prepared for').fill('Demonstration only · Illustrative rates')
  await page.getByLabel('Prepared by').fill('Plotform')
  await wait(350)
  await page.pdf({ path: '.cache/demo.pdf', printBackground: true, preferCSSPageSize: true })
  await page.getByTitle('Close review').click()
  await click('Greenfield Estate')
  await click('New rectangular site')
  await click('Create site')
  await click('Start manually')
  await click('2D')
  await wait(1200)
  let loc = await page.locator('.scene').boundingBox()
  const x = loc.x + loc.width / 2,
    y = loc.y + loc.height * 0.485
  await click('Plot')
  await click('By size')
  await page.mouse.click(x, y)
  await wait(350)
  assert.equal((await model()).items.length, 1)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 140, y, { steps: 5 })
  await page.mouse.up()
  await wait(350)
  assert.ok((await model()).items[0].x > 120)
  await page.keyboard.press('Control+z')
  await wait(350)
  assert.ok(Math.abs((await model()).items[0].x - 100) < 1)
  await page.keyboard.press('Control+Shift+z')
  await wait(250)
  assert.ok((await model()).items[0].x > 120)
  await click('Road')
  await page.mouse.click(x - 240, y - 135)
  await page.mouse.click(x + 240, y - 135)
  await wait(350)
  assert.equal((await model()).items[1].k, 'road')
  await page.keyboard.press('Escape')
  await page.getByLabel('Replace vacant plots').uncheck()
  await page.getByLabel('Require road frontage').check()
  await click('Generate plots')
  await click('Apply layout')
  await wait(500)
  assert.ok((await model()).items.length > 2)
  await click('3D')
  await wait(500)
  await page.locator('input[type="file"]').setInputFiles('.cache/Greenfield Estate.json')
  await wait(900)
  assert.equal((await model()).items.length, 19)
  // A new unbuilt parcel should export only its surface, sides and base.
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.evaluate(() =>
    localStorage.setItem(
      'plotform-v1',
      JSON.stringify({
        land: [
          [0, 0],
          [448, -74],
          [522, 653],
          [66, 710],
        ],
        items: [],
        name: 'Boundary check',
      }),
    ),
  )
  await page.reload({ waitUntil: 'networkidle' })
  await wait(800)
  await page.mouse.move(510, 370)
  await page.mouse.down()
  await page.mouse.move(594, 550, { steps: 3 })
  await page.mouse.up()
  await page.screenshot({ path: '.cache/parcel.png' })
  await click('Export')
  const [dl] = await Promise.all([page.waitForEvent('download'), click('Blender scene · GLB')])
  await dl.saveAs('.cache/empty.glb')
  const bin = await readFile('.cache/empty.glb')
  const glb = JSON.parse(bin.subarray(20, 20 + bin.readUInt32LE(12)).toString())
  assert.equal(glb.meshes.length, 6)
  assert.ok(glb.nodes.find((n) => n.name === 'Parcel'))
  await click('Road')
  await page.mouse.move(810, 500)
  await wait(500)
  assert.equal((await model()).items.length, 0)
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: '.cache/road.png' })
  // Click within a few pixels of each projected guide end on the irregular test parcel.
  await page.mouse.click(422, 445)
  await page.mouse.move(677, 384)
  await page.screenshot({ path: '.cache/magnet.png' })
  await page.mouse.click(677, 384)
  await wait(320)
  const snapped = await model()
  assert.equal(snapped.items.length, 1)
  assert.ok(Math.abs(snapped.items[0].w - 456.147969) < 0.00001)
  await page.keyboard.press('Control+z')
  await wait(350)
  await click('Road')
  await page.getByLabel('Split direction').selectOption({ index: 1 })
  await page.getByLabel('Road width', { exact: true }).fill('24')
  await click('Place suggested road')
  await wait(400)
  const placed = await model()
  assert.equal(placed.items.length, 1)
  assert.equal(placed.items[0].d, 24)
  assert.equal(placed.items[0].k, 'road')
  const sides = await page.locator('.road-options b').allInnerTexts()
  assert.equal(sides.length, 2)
  assert.equal(sides[0], sides[1])
  await page.keyboard.press('Control+z')
  await wait(320)
  assert.equal((await model()).items.length, 0)
  await page.getByTitle('Measurement units').click()
  await page.getByLabel('Area', { exact: true }).selectOption('vaar')
  await page.getByLabel('Length', { exact: true }).selectOption('m')
  await page.getByTitle('Measurement units').click()
  await click('Target area')
  await page.getByLabel('Target area', { exact: true }).fill('150')
  await page.getByLabel('Frontage', { exact: true }).fill('10')
  await click('Compare')
  await page.locator('.fit-row.is-picked').waitFor()
  await page.locator('.spin').waitFor({ state: 'hidden' })
  assert.match(await page.getByRole('dialog').innerText(), /150 vaar/)
  await page.screenshot({ path: '.cache/compare.png' })
  await click('Apply layout')
  await wait(500)
  const packed = await model()
  assert.ok(
    packed.items.length > 200 &&
      packed.items.every((t) => t.k === 'plot' && Math.abs(t.w * t.d - 1350) < 1e-6),
  )
  assert.deepEqual(errors, [])
  console.log('Passed studio smoke tests')
} finally {
  await browser.close()
  await server?.close()
}
