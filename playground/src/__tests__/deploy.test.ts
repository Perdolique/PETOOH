import { beforeEach, expect, test, vi } from 'vitest'
import { publish } from '../../deploy'

const cli = vi.hoisted(() => vi.fn())
vi.mock(import('node:child_process'), () => ({ execFileSync: cli }))

const worker = 'petooh-playground'
const own = '28c94ac5-2dda-46f8-b01b-d60112d278a3'
const other = 'd1742a6a-c75a-474b-95bf-a391121660bc'
const head = 'a'.repeat(40)
const newer = 'b'.repeat(40)
const deployments: string[][] = []
let uploaded: string[]
let master: string
let moveDuringUpload: boolean
let failUpload: boolean

beforeEach(() => {
  deployments.length = 0
  master = head
  moveDuringUpload = false
  failUpload = false
  uploaded = [own]
  let tag: string
  cli.mockReset()
  cli.mockImplementation((command: string, args: string[]) => {
    if (command === 'gh') {
      expect(args).toEqual(['api', 'repos/Perdolique/PETOOH/git/ref/heads/master', '--jq', '.object.sha'])
      return master
    }
    const [, product, resource, action, ...flags] = args
    expect(product).toBe('workers')
    if (resource === 'versions' && action === 'create') {
      if (failUpload) throw new Error('Upload failed')
      expect(flags).toEqual(['--prebuilt', '--tag', expect.any(String)])
      tag = flags[2]
      if (moveDuringUpload) master = newer
      return
    }
    if (resource === 'versions' && action === 'list') {
      expect(flags).toEqual(['--worker', worker])
      const versions = uploaded.map(id => ({ id, annotations: { 'workers/tag': tag } }))
      return JSON.stringify([{ id: other, annotations: { 'workers/tag': 'another chick' } }, ...versions])
    }
    expect([resource, action]).toEqual(['deployments', 'create'])
    deployments.push(flags)
  })
})

test('only the version from this upload gets traffic, even if a different one is newer', () => {
  const published = publish(head)
  expect(published).toBe(true)
  const traffic = JSON.stringify([{ version_id: own, percentage: 100 }])
  expect(deployments).toEqual([['--worker', worker, '--strategy', 'percentage', '--versions', traffic]])
})

test('skips a build that was already stale before upload', () => {
  master = newer
  const published = publish(head)
  expect(published).toBe(false)
  expect(cli).toHaveBeenCalledTimes(1)
  expect(deployments).toEqual([])
})

test('keeps traffic unchanged if master moves during upload', () => {
  moveDuringUpload = true
  const published = publish(head)
  expect(published).toBe(false)
  expect(deployments).toEqual([])
})

test.each([
  { reason: 'failed upload', ids: [own], fail: true, error: /Upload failed/u },
  { reason: 'missing tag', ids: [], fail: false, error: /exactly one/u },
  { reason: 'duplicate tag', ids: [own, other], fail: false, error: /exactly one/u },
  { reason: 'invalid version', ids: ['broken'], fail: false, error: /UUID/u },
])('keeps traffic unchanged on $reason', ({ ids, fail, error }) => {
  uploaded = ids
  failUpload = fail
  expect(() => publish(head)).toThrow(error)
  expect(deployments).toEqual([])
})
