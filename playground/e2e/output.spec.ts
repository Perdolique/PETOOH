import { readFileSync } from 'node:fs'
import { controls, expect, test } from './coop'
import { makeFragment } from '../src/share'

const echo = readFileSync('../tests/io/repeat.koko', 'utf8')
const portion = Buffer.alloc(1024 * 1024, 75)
portion[portion.length - 1] = 255

test('keeps whole characters and keyboard focus at page boundaries', async ({ page }) => {
  const { button, output } = controls(page)
  const chick = Buffer.from('🐓')
  const data = Buffer.concat([Buffer.alloc(8188, 65), chick, Buffer.of(128), Buffer.alloc(8188, 66), chick])
  const link = await makeFragment(echo, data)
  await page.goto('/' + link)
  await button('Run').click()
  await expect(button('Reset')).toBeVisible()
  await expect(output).toHaveText('🐓')
  const previous = button('Previous bytes')
  await previous.press('Enter')
  await expect(output).toHaveText('�' + 'B'.repeat(8188))
  await previous.press('Enter')
  await expect(output).toHaveText('A'.repeat(8188) + '🐓')
  await expect(previous).toBeFocused()
  await expect(previous).toBeDisabled()
  const next = button('Next bytes')
  await next.press('Enter')
  await next.press('Enter')
  await expect(next).toBeDisabled()
  await expect(next).toBeFocused()
})

test('finishes at exactly one MiB even with a non-text final byte', async ({ page }) => {
  const { button, format, output } = controls(page)
  const link = await makeFragment(echo, portion)
  await page.goto('/' + link)
  await format('Output', 'HEX')
  await button('Run').click()
  await expect(page.getByText('Done · 3,145,730 steps', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(button('Clear & resume')).toHaveCount(0)
  await expect(output).toHaveText(/4B FF$/u)
})

test('downloads two full portions in HEX mode and writes the last byte once', async ({ page }) => {
  const { button, format, code, output } = controls(page)
  const second = Buffer.from(portion)
  second[second.length - 1] = 254
  const data = Buffer.concat([portion, second, Buffer.of(65)])
  const link = await makeFragment(echo, data)
  await page.goto('/' + link)
  await format('Output', 'HEX')
  await button('Run').click()
  for (const { steps, cell, expected, ending } of [
    { steps: '3,145,730', cell: '75', expected: portion, ending: /4B FF$/u },
    { steps: '6,291,458', cell: '65', expected: second, ending: /4B FE$/u },
  ]) {
    const status = page.getByText(`Output full · ${steps} steps`, { exact: true })
    await expect(status).toBeVisible({ timeout: 15_000 })
    await expect(code.locator('.next')).toHaveText('Kukarek')
    await expect(page.getByText(`Cell 0 · ${cell}`, { exact: true })).toBeVisible()
    await expect(output).toHaveText(ending)
    await expect(button('Step')).toBeDisabled()
    const download = page.waitForEvent('download')
    await button('Download').click()
    const file = await download
    const saved = readFileSync(await file.path())
    expect(saved.equals(expected)).toBe(true)
    await expect(status).toBeVisible()
    await button('Clear & resume').click()
  }
  await expect(page.getByText('Done · 6,291,461 steps', { exact: true })).toBeVisible()
  await expect(output).toHaveText('41')
})
