import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { create, fourCorners, stats } from '../src/plan.ts'

await mkdir('.cache', { recursive: true })
const server = await preview({ preview: { port: 4137 } })
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(8000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const key = page.locator('.use-key')
  const saved = () => page.evaluate(() => localStorage.getItem('plotform-v1'))
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const initial = await saved()
  await button('Residential').click()
  await page.mouse.move(200, 600)
  await key.waitFor()
  assert.match(await key.innerText(), /Residential · 22,800 sq ft/)
  await page.screenshot({ path: '.cache/highlight.png' })
  await button('2D').click()
  await page.waitForTimeout(1300)
  // Sample unlabelled positions inside every lot type and both crossing roads.
  const sample = async () =>
    page.locator('.scene canvas:last-of-type').evaluate((c) => {
      const w = c.width,
        h = c.height
      const s = Math.min((w - 106) / 252, (h - 169) / (180 + 180 * 0.23))
      const context = c.getContext('2d')
      const points = [
        [15, 15],
        [153, 20],
        [72, 98],
        [232, 159],
        [210, 78],
        [138, 78],
        [218, 20],
        [35, 110],
        [246, 176],
      ]
      return points.map(([x, y]) =>
        Array.from(
          context.getImageData(
            Math.round(w / 2 + (x - 126) * s),
            Math.round(h * 0.485 + (y - 90) * s),
            1,
            1,
          ).data,
        ),
      )
    })
  for (const [name, indices] of [
    ['Residential', [0, 1, 2, 3]],
    ['Roads & parking', [4, 5, 6]],
    ['Green space', [7]],
    ['Unused land', [8]],
  ]) {
    if (name !== 'Residential') await button(name).click()
    assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.legend[aria-pressed=true]').count(), 1)
    await page.waitForTimeout(250)
    const pixels = await sample()
    assert.deepEqual(
      pixels.flatMap((v, i) => (v[3] > 120 ? [i] : [])),
      indices,
      name + JSON.stringify(pixels),
    )
    if (name === 'Roads & parking') assert.deepEqual(pixels[4], pixels[5])
    await page.screenshot({ path: '.cache/use-' + indices[0] + '.png' })
  }
  await button('Unused land').click()
  assert.equal(await key.count(), 0)
  await button('Green space on chart').click()
  await key.waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await key.count(), 0)
  await page.locator('.residential-count').click()
  await key.waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTitle('Clear land use highlight').tap()
  await page.getByTitle('Toggle sidebar').tap()
  await button('Green space').tap()
  await page.locator('.sidebar').waitFor({ state: 'hidden' })
  assert.match(await key.innerText(), /Green space/)
  await page.screenshot({ path: '.cache/use-phone.png' })
  await page.getByTitle('Clear land use highlight').tap()
  assert.equal(await saved(), initial)
  // Seven lots with opposite winding on the two sides of a manually placed road.
  await page.setViewportSize({ width: 1366, height: 768 })
  const estate = {
    name: 'Seven plots',
    land: [
      [0, 0],
      [440, 0],
      [450, 720],
      [-10, 720],
    ],
    items: [create('road', 220, 360, 720, 20, Math.PI / 2), create('park', 335, 648, 210, 144)],
  }
  for (let i = 0; i < 3; i++) {
    const z = i * 192
    estate.items.push(
      fourCorners(create('plot', 0, 0), [
        [230, z],
        [440 + z / 72, z],
        [440 + (z + 192) / 72, z + 192],
        [230, z + 192],
      ]),
    )
  }
  for (let i = 3; i >= 0; i--) {
    const z = i * 180
    estate.items.push(
      fourCorners(create('plot', 0, 0), [
        [-z / 72, z],
        [-(z + 180) / 72, z + 180],
        [210, z + 180],
        [210, z],
      ]),
    )
  }
  await page.evaluate((plan) => localStorage.setItem('plotform-v1', JSON.stringify(plan)), estate)
  await page.reload({ waitUntil: 'networkidle' })
  await button('2D').click()
  await button('Residential').click()
  await page.mouse.move(250, 460)
  await page.waitForTimeout(1400)
  await page.screenshot({ path: '.cache/seven.png' })
  const coverage = await page.locator('.scene canvas:last-of-type').evaluate((c, items) => {
    const ctx = c.getContext('2d')
    const scale = Math.min((c.width - 106) / 460, (c.height - 169) / (720 + 42))
    return items.map(({ x, z, k }) => {
      // Avoid the number label at the centre of each lot.
      const px = Math.round(c.width / 2 + (x - 220 + (k === 'plot' ? 50 : 0)) * scale)
      const py = Math.round(c.height * 0.485 + (z - 360) * scale)
      const [r, , b, a] = ctx.getImageData(px, py, 1, 1).data
      return b > 225 && r < 80 && a > 120
    })
  }, estate.items)
  assert.deepEqual(
    coverage,
    estate.items.map((t) => t.k === 'plot'),
  )
  assert.ok((await key.innerText()).includes(stats(estate).plots.toLocaleString('en-US')))
  await button('Roads & parking').click()
  await page.waitForTimeout(200)
  await button('Residential').click()
  await page.getByTitle('Measurement units').click()
  await page.getByLabel('Area', { exact: true }).selectOption('vaar')
  assert.match(await key.innerText(), /vaar/)
  assert.deepEqual(errors, [])
  console.log('Passed desktop and touch land use checks')
} finally {
  await browser.close()
  await server.close()
}
