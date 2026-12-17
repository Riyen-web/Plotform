import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { access } from '../src/metrics.ts'
import { study } from '../src/analysis.ts'
await mkdir('.cache', { recursive: true })
const server = await preview({ preview: { port: 4152 } })
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('plotform-v1')))
  const shot = async (f) => {
    await page.waitForTimeout(350)
    await page.screenshot({ path: '.cache/' + f + '.png' })
  }
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await click('Optimize')
  await shot('opt-before')
  await click('Generate options')
  await page.getByRole('alert').waitFor()
  await page.keyboard.press('Escape')
  const source = {
    name: 'West Avenue',
    land: [
      [0, 0],
      [180, 0],
      [180, 190],
      [0, 190],
    ],
    items: [],
  }
  await page.evaluate((p) => localStorage.setItem('plotform-v1', JSON.stringify(p)), source)
  await page.reload({ waitUntil: 'networkidle' })
  await click('Generate plots')
  await click('Optimize land use')
  const field = (name) => page.locator('.optimizer').getByLabel(name, { exact: true })
  await field('Currency').selectOption('INR')
  for (const [label, amount] of Object.entries({
    'Total land cost': 12000000,
    'Plot sale rate / sq ft': 1500,
    'Roads & parking / sq ft': 250,
    'Landscaping / sq ft': 110,
    'Other costs': 1200000,
    'Contingency (%)': 10,
  })) {
    await field(label).fill(String(amount))
  }
  await shot('opt-pricing')
  await click('Generate options')
  await btn('Most plots').waitFor()
  await shot('opt-result')
  const map = () => page.locator('.opt-map svg.mini-plan').innerHTML()
  const before = await map()
  const profit = () => page.locator('.opt-profit strong').innerText()
  const base = await profit()
  await btn('Shared garden').hover()
  await shot('opt-garden')
  assert.notEqual(await profit(), base)
  assert.notEqual(await map(), before)
  await btn('Shared parking').focus()
  assert.equal(await btn('Shared parking').getAttribute('aria-pressed'), 'true')
  await click('Show original')
  assert.equal(await btn('Apply proposal').isDisabled(), true)
  await click('Show proposal')
  await page.setViewportSize({ width: 390, height: 844 })
  await btn('Shared parking').tap()
  await shot('opt-mobile')
  await btn('Shared garden').tap()
  assert.equal(await btn('Shared garden').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await saved(), source)
  const estimated = await profit()
  await click('Apply proposal')
  await page.waitForTimeout(500)
  const applied = await saved()
  assert.ok(applied.items.some((t) => t.k === 'park'))
  assert.ok([...access(applied).values()].every((m) => m.ok))
  assert.equal(
    estimated,
    study(applied).balance.toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }),
  )
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(350)
  assert.deepEqual(await saved(), source)
  await page.setViewportSize({ width: 1366, height: 768 })
  await click('West Avenue')
  await click('New rectangular site')
  await click('Create site')
  await field('Plot width').fill('30')
  await field('Plot depth').fill('40')
  await field('Minimum gardens').fill('2')
  await field('Parking spaces needed').fill('10')
  await field('Currency').selectOption('INR')
  await field('Price per standard plot').fill('1800000')
  await field('Total land cost').fill('9500000')
  await field('Landscaping / sq ft').fill('70')
  await field('Roads & parking / sq ft').fill('185')
  await field('Other costs').fill('900000')
  await field('Contingency (%)').fill('7')
  await shot('start-brief')
  await click('Generate options')
  await btn('Most plots').waitFor()
  await btn('Highest profit').hover()
  await shot('start-results')
  await click('Apply proposal')
  await page.waitForTimeout(550)
  const started = await saved()
  assert.equal(started.assumptions.plotRate, 1500)
  assert.equal(started.items.filter((t) => t.k === 'park').length, 2)
  assert.equal(study(started).parking, 10)
  assert.ok([...access(started).values()].every((t) => t.ok))
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await shot('start-plan')
  // Exercise map selection with a survey file and no remote tile dependency.
  await page.route(/^https:\/\//, (route) => route.abort())
  await click('Map')
  await page.locator('input[accept*=".geojson"]').setInputFiles({
    name: 'Map site.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('latitude,longitude\n23.001,72\n23.001,72.001\n23,72.001\n23,72'),
  })
  await click('Create 3D site')
  await page.getByText('Plan your site').waitFor()
  await field('Compare areas only').check()
  await click('Generate options')
  await btn('Most plots').waitFor()
  await click('Apply proposal')
  await page.waitForTimeout(400)
  const mapped = await saved()
  assert.equal(mapped.geo.length, 4)
  assert.ok(mapped.items.some((t) => t.k === 'road'))
  assert.ok([...access(mapped).values()].every((c) => c.ok))
  assert.deepEqual(errors, [])
  console.log('Passed optimizer pricing, hover, keyboard, mobile, apply and undo checks')
} finally {
  await browser.close()
  await server.close()
}
