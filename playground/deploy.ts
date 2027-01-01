import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import * as v from 'valibot'

const worker = 'petooh-playground'
const cli = 'node_modules/cf/bin/cf'
const versions = v.array(v.object({
  id: v.pipe(v.string(), v.uuid()),
  annotations: v.nullish(v.object({ 'workers/tag': v.nullish(v.string()) })),
}))

function currentMaster() {
  const ref = 'repos/Perdolique/PETOOH/git/ref/heads/master'
  const args = ['api', ref, '--jq', '.object.sha']
  const result = execFileSync('gh', args, { encoding: 'utf8' })
  const sha = result.trim()
  if (!sha) throw new Error('Could not read the latest commit on master.')
  return sha
}

function upload() {
  const tag = randomUUID()
  const create = [cli, 'workers', 'versions', 'create', '--prebuilt', '--tag', tag]
  execFileSync(process.execPath, create, { stdio: 'inherit' })
  const list = [cli, 'workers', 'versions', 'list', '--worker', worker]
  const result = execFileSync(process.execPath, list, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  const data: unknown = JSON.parse(result)
  const recent = v.parse(versions, data)
  const uploaded = recent.filter(version => version.annotations?.['workers/tag'] === tag)
  if (uploaded.length !== 1) throw new Error('Expected exactly one new version of the rooster. Traffic is unchanged.')
  return uploaded[0].id
}

export function publish(commit: string) {
  const before = currentMaster()
  if (before !== commit) return false
  const version = upload()
  const traffic = JSON.stringify([{ version_id: version, percentage: 100 }])
  const deploy = [cli, 'workers', 'deployments', 'create', '--worker', worker, '--strategy', 'percentage', '--versions', traffic]
  const after = currentMaster()
  if (after !== commit) return false
  execFileSync(process.execPath, deploy, { stdio: 'inherit' })
  return true
}

if (import.meta.main) {
  const { GITHUB_SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env
  if (!GITHUB_SHA || !GITHUB_OUTPUT || !GITHUB_STEP_SUMMARY) throw new Error('Run this release from GitHub Actions.')
  const published = publish(GITHUB_SHA)
  if (published) appendFileSync(GITHUB_OUTPUT, 'published=true\n')
  else {
    const message = `A newer chick is on master. Skipping ${GITHUB_SHA}.\n`
    appendFileSync(GITHUB_STEP_SUMMARY, message)
  }
}
