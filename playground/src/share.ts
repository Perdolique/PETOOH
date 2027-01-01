import * as v from 'valibot'
import { normalise } from './bytes'

const snapshot = v.strictObject({ code: v.string(), input: v.optional(v.string()) })
const prefix = '#v1.'

function encode(bytes: Uint8Array) {
  const chunkSize = 8192
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  const base64 = btoa(binary)
  const url = base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
  return url
}

function decode(value: string) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(base64)
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  const encoded = encode(bytes)
  if (encoded !== value) throw new Error('Invalid byte encoding')
  return bytes
}

export async function makeFragment(code: string, input?: Uint8Array) {
  const feed = input && encode(input)
  const text = JSON.stringify({ code, input: feed })
  const blob = new Blob([text])
  const gzip = new CompressionStream('gzip')
  const compressed = blob.stream().pipeThrough(gzip)
  const body = await new Response(compressed).arrayBuffer()
  const bytes = new Uint8Array(body)
  const data = encode(bytes)
  return prefix + data
}

export async function readFragment(hash: string) {
  if (!hash.startsWith(prefix)) throw new Error('Unknown link format')
  const data = hash.slice(prefix.length)
  const bytes = decode(data)
  const blob = new Blob([bytes])
  const gzip = new DecompressionStream('gzip')
  const stream = blob.stream().pipeThrough(gzip)
  const body = await new Response(stream).arrayBuffer()
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(body)
  const value: unknown = JSON.parse(raw)
  const { code, input } = v.parse(snapshot, value)
  const source = normalise(code)
  const feed = input === undefined ? new Uint8Array() : decode(input)
  return { code: source, input: feed }
}
