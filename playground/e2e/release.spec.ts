import { readFileSync } from 'node:fs'
import { controls, expect, test } from './coop'
import { makeFragment } from '../src/share'

const readme = readFileSync('../README.md', 'utf8').replaceAll('\r\n', '\n')
const portrait = readme.split('```text\n')[1].split('\n```')[0]
const echo = readFileSync('../Haskell/test/echo.koko', 'utf8')

test('serves the checked build, draws the rooster and debugs a shared echo', async ({ request, page }) => {
  const assets = '.cloudflare/output/v1/workers/default/assets'
  const built = readFileSync(assets + '/index.html', 'utf8').trim()
  const icon = readFileSync(assets + '/rooster.svg')
  await expect(async () => {
    const response = await request.get('/', { timeout: 5000 })
    expect(response.ok()).toBe(true)
    const html = await response.text()
    expect(html.trim()).toBe(built)
    const image = await request.get('/rooster.svg', { timeout: 5000 })
    expect(image.ok()).toBe(true)
    const data = await image.body()
    expect(data.equals(icon)).toBe(true)
  }, 'Wait for the checked assets').toPass({ timeout: 15_000 })
  const { button, code, input, output, format } = controls(page)
  await page.goto('/')
  await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
  const drawing = await output.textContent()
  expect(drawing).toBe(portrait)
  const bytes = Uint8Array.of(65)
  const hash = await makeFragment(echo, bytes)
  const path = '/' + hash
  await page.goto(path)
  await expect(input).toHaveValue('A')
  await expect(output).toBeEmpty()
  await code.getByText('Kukarek', { exact: true }).click()
  await button('Set breakpoint').click()
  await button('Run').click()
  await expect(page.getByText('Breakpoint · 1 step', { exact: true })).toBeVisible()
  await expect(output).toBeEmpty()
  await format('Output', 'HEX')
  await button('Resume').click()
  await expect(output).toHaveText('41')
  await page.reload()
  await expect(input).toHaveValue('A')
  await expect(output).toBeEmpty()
})
