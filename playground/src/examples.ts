import signature from '../../test.koko?raw'
import rooster from '../../examples/rooster.koko?raw'
import hello from '../../examples/hello-world.koko?raw'
import numbers from '../../examples/numbers.koko?raw'
import alphabet from '../../examples/alphabet.koko?raw'
import eggs from '../../examples/multiplication.koko?raw'
import nests from '../../examples/nested-loops.koko?raw'
import echo from '../../Haskell/test/echo.koko?raw'
import { normalise } from './bytes'

function example(label: string, name: string, source: string, input = '') {
  const code = normalise(source)
  const encoder = new TextEncoder()
  const bytes = encoder.encode(input)
  return { label, name, code, input: bytes }
}

export const portrait = example('Rooster', 'rooster.koko', rooster)

export const examples = [
  portrait,
  example('PETOOH', 'test.koko', signature),
  example('Hello World', 'hello-world.koko', hello),
  example('Numbers', 'numbers.koko', numbers),
  example('Alphabet', 'alphabet.koko', alphabet),
  example('Three hens, two eggs each', 'multiplication.koko', eggs),
  example('Nested loops', 'nested-loops.koko', nests),
  example('Echo', 'echo.koko', echo, 'A'),
]

export type Example = typeof portrait
