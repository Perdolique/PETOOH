import { test, expect, controls } from './coop'

test('fits a search result and the search controls above a syntax error on a small screen', async ({ page }) => {
  const { code, write } = controls(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const source = 'Ko\n'.repeat(20) + 'K'
  await write(source)
  await expect(page.getByText(/^Invalid command/u)).toBeVisible()
  await code.press('ControlOrMeta+f')
  const search = page.locator('.cm-search input[name=search]')
  await search.pressSequentially('Ko')
  await search.press('Enter')
  await expect(search).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.cm-search button[name=next]')).toBeInViewport({ ratio: 1 })
  await expect(code.locator('.cm-searchMatch-selected')).toBeInViewport({ ratio: 1 })
})

test('keeps the file menu and the last nest on a small screen', async ({ page }) => {
  const { button } = controls(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const name = 'rooster-and-chicks-and-eggs-and-the-moon.koko'
  const buffer = Buffer.from('Kudah'.repeat(65_535) + 'kO Kukarek')
  await page.locator('input[type=file]').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
  await expect(page.getByLabel('Examples', { exact: true })).toHaveText(name)
  await expect(page.getByLabel('File and sharing', { exact: true })).toBeInViewport({ ratio: 1 })
  await button('Run').click()
  await expect(page.getByText('Done · 65,537 steps', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('group', { name: 'Current cell 65535, 255' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

for (const viewport of [
  { width: 320, height: 568 }, { width: 390, height: 844 },
  { width: 720, height: 740 }, { width: 721, height: 740 }, { width: 1366, height: 820 },
]) {
  test(`keeps the active call, cell and four toe steps in view at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const { button, code, output } = controls(page)
    await page.goto('/')
    await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const view = page.getByRole('region', { name: 'Program output' })
    for (const area of [view, output]) {
      const art = await area.evaluate(node => [node.scrollHeight - node.clientHeight, node.scrollWidth - node.clientWidth])
      expect(art[0]).toBeLessThanOrEqual(1)
      expect(art[1]).toBeLessThanOrEqual(1)
    }
    await code.press('ControlOrMeta+End')
    const row = code.locator('.cm-line').filter({ hasText: /^Kudah Kudah Kudah KoKo Kukarek kudah kudah kudah kudah Kukarek$/u })
    await row.getByText('Kudah', { exact: true }).nth(2).click()
    await button('Run to cursor').click()
    await expect(page.getByText('At cursor · 1,200 steps', { exact: true })).toBeVisible()
    const step = button('Step')
    const buttonPosition = await step.boundingBox()
    for (const [label, command] of [
      ['Cell 6 · 45', 'Ko'], ['Cell 6 · 45 → 46', 'Ko'],
      ['Cell 6 · 46 → 47', 'Kukarek'], ['Cell 6 · 47', 'kudah'],
    ]) {
      await step.click()
      await expect(page.getByText(label, { exact: true })).toBeVisible()
      const next = code.locator('.next')
      await expect(next).toHaveText(command)
      await expect(next).toBeInViewport({ ratio: 0.95 })
      await expect(page.getByRole('group', { name: /Current cell 6/u })).toBeInViewport({ ratio: 1 })
      expect(await step.boundingBox()).toEqual(buttonPosition)
    }
    const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, scrollY])
    expect(overflow).toEqual([0, 0])
    expect(await output.textContent()).toMatch(/_\/$/u)
    const toe = await view.evaluate(node => {
      const text = node.querySelector('pre')!.firstChild!
      const range = document.createRange()
      range.setStart(text, text.textContent!.length - 1)
      range.setEndAfter(text)
      const glyph = range.getBoundingClientRect()
      const box = node.getBoundingClientRect()
      return [glyph.left - box.left, glyph.top - box.top, box.right - glyph.right, box.bottom - glyph.bottom]
    })
    expect(Math.min(...toe)).toBeGreaterThanOrEqual(-1)
    await button('Resume').click()
    await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
  })
}
