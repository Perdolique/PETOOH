import { readFileSync } from 'node:fs'
import { controls, expect, test } from './coop'

const suite = readFileSync('../tests/cases.txt', 'utf8').trim().split(/\r?\n/u)
const groups = Map.groupBy(suite, line => line.split('/')[0])

for (const [group, cases] of groups) {
  test(`PETOOH in the browser · ${group}`, async ({ page, expectedErrors }) => {
    const { button, code, input, output, open, format } = controls(page)
    await page.goto('/')
    await format('Input', 'HEX')
    await format('Output', 'HEX')
    const pane = page.getByRole('region', { name: 'Code' })
    for (const row of cases) {
      const [name, feed, expected, bytes] = row.split(' ')
      await test.step(name, async () => {
        const path = `../tests/${name}.koko`
        if (name === 'syntax/invalid-utf8') {
          const previous = await code.textContent()
          expectedErrors.push(/Could not open the program file/u)
          await page.locator('input[type=file]').setInputFiles(path)
          await expect(page.getByText('The file is not valid UTF-8.', { exact: true })).toBeVisible()
          expect(await code.textContent()).toBe(previous)
          await button('Dismiss').click()
          return
        }
        await open(path)
        if (expected === 'syntax') {
          await expect(pane.getByText(/^Syntax error · 0 steps$/u)).toBeVisible()
          await expect(button('Run')).toBeDisabled()
        } else {
          const value = feed === '-' ? '' : readFileSync('../tests/' + feed).toString('hex')
          await input.fill(value)
          await button('Run').click()
          const state = expected === 'runtime' ? /^Stopped · /u : /^Done · /u
          await expect(pane.getByText(state)).toBeVisible()
        }
        const value = await output.textContent()
        const actual = value?.replace(/\s/gu, '') || '-'
        expect(actual).toBe(bytes)
      })
    }
  })
}
