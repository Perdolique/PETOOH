import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { Reply, Request } from '../src/protocol'
import { test, expect, controls } from './coop'

const readme = readFileSync('../README.md', 'utf8').replaceAll('\r\n', '\n')
const portrait = readme.split('```text\n')[1].split('\n```')[0]

async function holdFirstReply(page: Page, type: Reply['type']) {
  await page.addInitScript(kind => {
    window.Worker = class extends Worker {
      override postMessage(message: Request) {
        if (message.type === 'run' && !Reflect.has(window, 'firstRun')) {
          Reflect.set(window, 'firstRun', { speed: message.speed, intro: message.intro })
        }
        super.postMessage(message)
      }

      constructor(...options: ConstructorParameters<typeof Worker>) {
        super(...options)
        const hold = (event: MessageEvent<Reply>) => {
          const data = event.data
          if (data.type !== kind || (data.type === 'frame' && !data.frame.output.length)) return
          event.stopImmediatePropagation()
          this.removeEventListener('message', hold, true)
          Reflect.set(window, 'releaseReply', () => this.dispatchEvent(new MessageEvent('message', { data })))
        }
        this.addEventListener('message', hold, true)
      }
    }
  }, type)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => Reflect.has(window, 'releaseReply'))).toBe(true)
  return () => page.evaluate(() => Reflect.get(window, 'releaseReply')())
}

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`draws the rooster on a clean visit only (${motion})`, async ({ page }) => {
    const { output, input } = controls(page)
    await page.emulateMedia({ reducedMotion: motion })
    await page.addInitScript(length => {
      const progress = new MutationObserver(() => {
        const pre = document.querySelector('[aria-label="Program output"] pre')
        const bytes = pre?.textContent.length ?? 0
        if (bytes > 0 && bytes < length) {
          Reflect.set(window, 'partialPortrait', true)
          progress.disconnect()
        }
      })
      progress.observe(document, { subtree: true, childList: true, characterData: true })
    }, portrait.length)
    await page.goto('/')
    const pane = page.getByRole('region', { name: 'Code' })
    await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
    const animated = await page.evaluate(() => Reflect.has(window, 'partialPortrait'))
    expect(animated).toBe(motion === 'no-preference')
    expect(await output.textContent()).toBe(portrait)
    await page.reload()
    await expect(pane.getByText('Ready · 0 steps', { exact: true })).toBeVisible()
    await expect(output).toBeEmpty()
    await expect(input).toHaveValue('')
  })
}

test('honours the chosen speed while the first program is still being checked', async ({ page }) => {
  const release = await holdFirstReply(page, 'analysis')
  const { button } = controls(page)
  await page.getByLabel('Commands per second').selectOption('1')
  await release()
  const first = await page.evaluate(() => Reflect.get(window, 'firstRun'))
  expect(first).toEqual({ speed: 1, intro: false })
  await expect(page.getByText(/^Running · [1-9][\d,]* steps?$/u)).toBeVisible()
  await button('Pause').click()
  await expect(page.getByText(/^Paused · [1-9][\d,]* steps?$/u)).toBeVisible()
})

test('ignores a delayed piece of the portrait after an edit and a new run', async ({ page }) => {
  const release = await holdFirstReply(page, 'frame')
  const { button, output, write, input } = controls(page)
  await write('kukarek Kukarek')
  await input.fill('K')
  await button('Run').click()
  await expect(output).toHaveText('K')
  await release()
  await expect(page.getByText('Done · 2 steps', { exact: true })).toBeVisible()
  await expect(output).toHaveText('K')
})

test('loads the eight real programs and resets input on selection', async ({ page }) => {
  const { button, example, input, output, code } = controls(page)
  await page.goto('/')
  await expect(page.getByText('Done · 1,223 steps', { exact: true })).toBeVisible()
  expect(await output.textContent()).toBe(portrait)
  for (const [label, expected] of [
    ['Echo', 'A'], ['Rooster', portrait], ['PETOOH', 'PETOOH'], ['Hello World', 'Hello, World!'],
    ['Numbers', '0123456789'], ['Alphabet', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['Nested loops', '(o)(o)(o)\n(o)(o)(o)\n'], ['Three hens, two eggs each', '6'],
  ]) {
    await example(label)
    const feed = label === 'Echo' ? 'A' : ''
    await expect(input).toHaveValue(feed)
    await button('Run').click()
    await expect.poll(() => output.textContent()).toBe(expected)
  }
  await code.press('ControlOrMeta+Home')
  await page.keyboard.insertText('Ko')
  await button('Run').click()
  await expect(output).toHaveText('8')
  await example('Three hens, two eggs each')
  await button('Run').click()
  await expect(output).toHaveText('6')
})
