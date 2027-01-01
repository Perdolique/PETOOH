import { controls, expect, test } from './coop'
import { makeFragment } from '../src/share'

test('a failed read cannot overwrite an existing draft with the rooster', async ({ page, expectedErrors }) => {
  const { example, input, output } = controls(page)
  await page.goto('/')
  await example('Echo')
  await input.fill('B')
  const block = await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (key) {
      const request = get.call(this, key)
      if (key === 'current') this.transaction.abort()
      return request
    }
  })
  expectedErrors.push(/Could not open the draft/u)
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Draft storage is unavailable')
  await block.dispose()
  await page.reload()
  await expect(input).toHaveValue('B')
  await expect(output).toBeEmpty()
})

test('reports a delayed save failure after an invalid import until the next save', async ({ page, expectedErrors }) => {
  const { button, example, input, code } = controls(page)
  await page.goto('/')
  await example('Echo')
  const failure = await page.evaluateHandle(() => {
    const aborted = Promise.withResolvers<void>()
    const gate = Promise.withResolvers<void>()
    const commit = IDBTransaction.prototype.commit
    IDBTransaction.prototype.commit = function () {
      IDBTransaction.prototype.commit = commit
      const report = this.onabort
      this.onabort = async event => {
        aborted.resolve()
        await gate.promise
        report?.call(this, event)
      }
      this.abort()
    }
    return { aborted: aborted.promise, release: gate.resolve }
  })
  expectedErrors.push(/Could not save the draft/u)
  await input.press('End')
  await input.press('b')
  await failure.evaluate(state => state.aborted)
  const file = page.locator('input[type=file]')
  const egg = { name: 'egg.txt', mimeType: 'text/plain', buffer: Buffer.of(65) }
  await file.setInputFiles(egg)
  const alert = page.getByRole('alert')
  await expect(alert).toHaveText('Choose a .koko file.')
  await failure.evaluate(state => state.release())
  await failure.dispose()
  await button('Dismiss').press('Enter')
  await expect(alert).toContainText('Could not save your draft')
  await input.fill('C')
  await expect(alert).toHaveCount(0)
  await page.reload()
  await expect(input).toHaveValue('C')
  await file.setInputFiles(egg)
  await button('Dismiss').press('Enter')
  await expect(code).toBeFocused()
})

test('a view change in a stale tab leaves a newer program intact', async ({ page, context }) => {
  const { example, input, code, format } = controls(page)
  await page.goto('/')
  await example('Echo')
  await input.fill('B')
  const second = await context.newPage()
  const hash = await makeFragment('KoKo', Uint8Array.of(65))
  await second.goto('/' + hash)
  await expect(controls(second).input).toHaveValue('A')
  await second.close()
  await format('Input', 'HEX')
  await expect(input).toHaveValue('42')
  await page.reload()
  await expect(code).toHaveText('KoKo')
  await format('Input', 'Text')
  await expect(input).toHaveValue('A')
})

test('closes Share on an incoming link and asks about input again', async ({ page }) => {
  const { button, input } = controls(page)
  const files = page.getByLabel('File and sharing', { exact: true })
  const include = page.getByLabel('Include input')
  await page.goto('/')
  await files.click()
  await button('Share…').click()
  await include.check()
  const hash = await makeFragment('KoKo', Uint8Array.of(75))
  await page.goto('/' + hash)
  await expect(input).toHaveValue('K')
  await expect(page.getByRole('dialog')).toBeHidden()
  await files.click()
  await button('Share…').click()
  await expect(include).not.toBeChecked()
})

function holdFirstRead() {
  const read = Response.prototype.arrayBuffer
  Response.prototype.arrayBuffer = async function () {
    Response.prototype.arrayBuffer = read
    const data = await read.call(this)
    await new Promise<void>(resolve => Reflect.set(window, 'releaseFirst', resolve))
    return data
  }
}

function finishRead() {
  Reflect.get(window, 'releaseFirst')()
  return new Promise<number>(resolve => requestAnimationFrame(resolve))
}

test('a second link can open while the first visit is still reading the original one', async ({ page }) => {
  const { code, input, output } = controls(page)
  await page.addInitScript(holdFirstRead)
  const previous = await makeFragment('Ko')
  const next = await makeFragment('kukarek Kukarek', Uint8Array.of(75))
  await page.goto('/' + previous)
  await expect.poll(() => page.evaluate(() => Reflect.has(window, 'releaseFirst'))).toBe(true)
  await page.goto('/' + next)
  await expect(input).toHaveValue('K')
  await page.evaluate(finishRead)
  await expect(page).toHaveURL(/\/$/u)
  await expect(code).toHaveText('kukarek Kukarek')
  await expect(output).toBeEmpty()
  await page.reload()
  await expect(input).toHaveValue('K')
})

test('editing during a slow import cancels the link even after reload', async ({ page }) => {
  const { example, input, code } = controls(page)
  await page.goto('/')
  await example('Echo')
  await page.evaluate(holdFirstRead)
  const hash = await makeFragment('KoKo', Uint8Array.of(75))
  await page.goto('/' + hash)
  await expect.poll(() => page.evaluate(() => Reflect.has(window, 'releaseFirst'))).toBe(true)
  await input.fill('B')
  await page.evaluate(finishRead)
  await expect(page).toHaveURL(/\/$/u)
  await expect(input).toHaveValue('B')
  await expect(code).toHaveText('kukarek Kukarek')
  await page.reload()
  await expect(input).toHaveValue('B')
  await expect(code).toHaveText('kukarek Kukarek')
})

test('opens shared code when draft storage is blocked and warns about unsaved edits', async ({ page, expectedErrors }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Storage blocked', 'SecurityError') },
    })
  })
  const { button, input, output } = controls(page)
  const hash = await makeFragment('kukarek Kukarek', Uint8Array.of(65))
  expectedErrors.push(/Could not open the draft/u)
  await page.goto('/' + hash)
  await expect(input).toHaveValue('A')
  await expect(page.getByRole('alert')).toContainText('Draft storage is unavailable')
  await button('Dismiss').click()
  await input.fill('K')
  await button('Run').click()
  await expect(output).toHaveText('K')
})

test('loads incomplete and empty programs safely, even if a later link is cut short', async ({ page, browserName, expectedErrors }) => {
  const { code, input, output, button, write } = controls(page)
  const unfinished = await makeFragment('Kukarek Kud', Uint8Array.of(75))
  await page.goto('/' + unfinished)
  await expect(code).toHaveText('Kukarek Kud')
  await expect(input).toHaveValue('K')
  await expect(output).toBeEmpty()
  await expect(button('Run')).toBeDisabled()
  await write('KoKo')
  await input.fill('A')
  const cut = unfinished.slice(0, -2)
  expectedErrors.push(/Could not read the program link/u)
  if (browserName === 'firefox') expectedErrors.push(/The input is ended without reaching the stream end/u)
  await page.goto('/' + cut)
  await expect(page.getByRole('alert')).toContainText('Your draft is unchanged')
  await expect(code).toHaveText('KoKo')
  await expect(input).toHaveValue('A')
  const empty = await makeFragment('')
  await page.goto('/' + empty)
  await expect(code).toHaveText('')
  await expect(input).toHaveValue('')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page).toHaveURL(/\/$/u)
  await page.reload()
  await expect(code).toHaveText('')
  await expect(output).toBeEmpty()
})
