import { basename } from 'node:path'
import { test as base, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

interface Diagnostics {
  expectedErrors: RegExp[]
}

export const test = base.extend<Diagnostics>({
  expectedErrors: [async ({ page, browserName }, use) => {
    const expected: RegExp[] = []
    const issues: string[] = []
    page.on('pageerror', error => issues.push(error.message))
    page.on('console', message => {
      if (message.type() !== 'error' && message.type() !== 'warning') return
      const value = message.text()
      if (browserName === 'firefox' && message.type() === 'warning') {
        if (value.startsWith('[JavaScript Warning: "The execution of microtasks on this page was reordered')) return
        if (value.startsWith('[JavaScript Warning: "This site appears to use a scroll-linked positioning effect.')) return
      }
      const at = expected.findIndex(pattern => pattern.test(value))
      if (at >= 0) expected.splice(at, 1)
      else issues.push(value)
    })
    await use(expected)
    expect(issues).toEqual([])
    expect(expected).toEqual([])
  }, { auto: true }],
})

export { expect }

export function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const code = page.getByRole('textbox', { name: 'PETOOH source' })
  const input = page.getByRole('textbox', { name: 'Input', exact: true })
  const output = page.getByRole('region', { name: 'Program output' }).locator('pre')

  async function example(name: string) {
    await page.getByLabel('Examples', { exact: true }).click()
    await button(name).click()
    await expect(button('Run')).toBeEnabled()
  }

  async function write(source: string) {
    await code.focus()
    await code.press('ControlOrMeta+a')
    if (source) await page.keyboard.insertText(source)
    else await code.press('Backspace')
  }

  async function open(path: string) {
    await page.locator('input[type=file]').setInputFiles(path)
    const name = basename(path)
    await expect(page.getByLabel('Examples', { exact: true })).toHaveText(name)
  }

  async function format(panel: 'Input' | 'Output', mode: 'Text' | 'HEX') {
    const group = page.getByRole('group', { name: panel + ' format' })
    await group.getByRole('button', { name: mode }).click()
  }

  return { button, code, input, output, example, write, open, format }
}
