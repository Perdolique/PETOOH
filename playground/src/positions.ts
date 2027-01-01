export function atOrAfter(ranges: Uint32Array, position: number) {
  let lo = 0
  let hi = ranges.length / 2
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (ranges[2 * mid + 1] <= position) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function commandAt(ranges: Uint32Array, position: number) {
  const index = atOrAfter(ranges, position)
  if (ranges[2 * index] <= position) return index
  if (ranges[2 * index - 1] === position) return index - 1
  return -1
}

export type Breakpoints = Map<number, string>

export function validPoints(ranges: Uint32Array, points: Breakpoints, source: string, error?: number) {
  const kept: Breakpoints = new Map()
  for (const [offset, label] of points) {
    const index = atOrAfter(ranges, offset)
    const start = ranges[index * 2]
    const end = ranges[index * 2 + 1]
    if (start === undefined && error !== undefined && offset >= error) kept.set(offset, label)
    else if (start === offset) {
      const current = source.slice(start, end)
      if (current === label) kept.set(offset, label)
    }
  }
  return kept
}

export function pointIndices(ranges: Uint32Array, points: Breakpoints) {
  const indices: number[] = []
  for (const point of points.keys()) {
    const index = atOrAfter(ranges, point)
    if (ranges[2 * index] === point) indices.push(index)
  }
  return indices
}
