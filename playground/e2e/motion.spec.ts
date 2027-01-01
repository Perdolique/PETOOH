import { controls, expect, test } from './coop'

test('skips a closing menu on Tab and separates hover from the selected format', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const examples = page.getByLabel('Examples', { exact: true })
  const commands = page.getByLabel('Commands', { exact: true })
  await examples.press('Enter')
  await expect(examples.locator('+ div')).toHaveCSS('opacity', '1')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(commands).toBeFocused()

  const hex = page.getByRole('group', { name: 'Input format' }).getByRole('button', { name: 'HEX' })
  const changes = await hex.evaluateHandle(node => {
    const colours: string[] = []
    node.addEventListener('transitionend', event => {
      if (event instanceof TransitionEvent && event.propertyName === 'background-color') {
        colours.push(getComputedStyle(node).backgroundColor)
      }
    })
    return colours
  })
  await hex.hover()
  await expect.poll(() => changes.evaluate(values => values.length)).toBe(1)
  await hex.click()
  await expect.poll(() => changes.evaluate(values => values.length)).toBe(2)
  const [hover, selected] = await changes.jsonValue()
  expect(hover).not.toBe(selected)
  await changes.dispose()
})

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`respects the motion setting when opening and closing menus and Share (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/')
    await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
    const { button } = controls(page)
    const files = page.getByLabel('File and sharing', { exact: true })
    const menu = files.locator('+ div')
    const dialog = page.getByRole('dialog', { name: 'Share program' })
    const changes: string[] = []
    await page.exposeFunction('trackTransition', (event: string) => changes.push(event))
    await page.evaluate(() => {
      const track = Reflect.get(window, 'trackTransition')
      document.addEventListener('transitionrun', event => {
        if (event.propertyName !== 'transform' || event.pseudoElement) return
        const target = event.target as HTMLElement
        if (target.matches('header details > div')) track('menu')
        if (target.matches('dialog')) track('share')
      })
    })
    await files.click()
    await expect(menu).toHaveCSS('opacity', '1')
    if (motion === 'no-preference') await expect.poll(() => changes).toEqual(['menu'])
    await button('Share…').click()
    await expect(dialog).toHaveCSS('opacity', '1')
    await expect(menu).toBeHidden()
    if (motion === 'no-preference') await expect.poll(() => changes).toContain('share')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(files).toBeFocused()
    if (motion === 'reduce') {
      expect(changes).toEqual([])
    } else {
      await expect.poll(() => changes.filter(event => event === 'menu').length).toBe(2)
      await expect.poll(() => changes.filter(event => event === 'share').length).toBe(2)
    }
  })
}
