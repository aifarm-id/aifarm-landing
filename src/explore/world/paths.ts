/** Finding a way round things, on a grid that is only measured where needed. */

export type Spot = { x: number; z: number }

const CELL = 0.5
const SPAN = 4096
const HALF = SPAN / 2
const STEPS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
]

const keyOf = (i: number, k: number) => (i + HALF) * SPAN + (k + HALF)

/** The cheapest entry first; a plain binary heap. */
class Queue {
  private items: { key: number; cost: number }[] = []

  get size() {
    return this.items.length
  }

  push(key: number, cost: number) {
    const { items } = this
    let at = items.push({ key, cost }) - 1
    while (at > 0) {
      const up = (at - 1) >> 1
      if (items[up].cost <= items[at].cost) break
      ;[items[up], items[at]] = [items[at], items[up]]
      at = up
    }
  }

  pop() {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (!last || !items.length) return top.key
    items[0] = last
    let at = 0
    for (;;) {
      let least = at
      for (const child of [at * 2 + 1, at * 2 + 2])
        if (child < items.length && items[child].cost < items[least].cost)
          least = child
      if (least === at) return top.key
      ;[items[least], items[at]] = [items[at], items[least]]
      at = least
    }
  }
}

/**
 * `free` says whether there is room to stand somewhere. Things here never move,
 * so each square is measured once and remembered.
 */
export function createPathfinder(free: (x: number, z: number) => boolean) {
  const known = new Map<number, boolean>()
  const open = (i: number, k: number) => {
    const key = keyOf(i, k)
    let answer = known.get(key)
    if (answer === undefined)
      known.set(key, (answer = free(i * CELL, k * CELL)))
    return answer
  }
  /** The nearest open square to somewhere that may be hard up against a post. */
  const near = ({ x, z }: Spot): [number, number] | null => {
    const ci = Math.round(x / CELL)
    const ck = Math.round(z / CELL)
    for (let ring = 0; ring < 4; ring++)
      for (let i = -ring; i <= ring; i++)
        for (let k = -ring; k <= ring; k++)
          if (
            Math.max(Math.abs(i), Math.abs(k)) === ring &&
            open(ci + i, ck + k)
          )
            return [ci + i, ck + k]
    return null
  }
  const clear = (a: Spot, b: Spot) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.16)
    for (let i = 1; i < steps; i++)
      if (
        !free(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)
      )
        return false
    return true
  }

  return {
    clear,
    /** Corners to walk between, ending at `to`; null if there is no way. */
    find(from: Spot, to: Spot): Spot[] | null {
      if (clear(from, to)) return [to]
      const start = near(from)
      const end = near(to)
      if (!start || !end) return null
      const goal = keyOf(...end)
      const guess = (i: number, k: number) => Math.hypot(i - end[0], k - end[1])
      const cost = new Map([[keyOf(...start), 0]])
      const cameFrom = new Map<number, number>()
      const queue = new Queue()
      queue.push(keyOf(...start), guess(...start))
      let looked = 0
      while (queue.size && looked++ < 9000) {
        const here = queue.pop()
        if (here === goal) break
        const i = Math.floor(here / SPAN) - HALF
        const k = (here % SPAN) - HALF
        const soFar = cost.get(here) ?? 0
        for (const [di, dk, length] of STEPS) {
          if (!open(i + di, k + dk)) continue
          // No squeezing diagonally between two posts.
          if (di && dk && !(open(i + di, k) && open(i, k + dk))) continue
          const next = keyOf(i + di, k + dk)
          const total = soFar + length
          if (total >= (cost.get(next) ?? Infinity)) continue
          cost.set(next, total)
          cameFrom.set(next, here)
          queue.push(next, total + guess(i + di, k + dk))
        }
      }
      if (!cameFrom.has(goal)) return null
      const squares: Spot[] = [to]
      for (let key: number | undefined = goal; key; key = cameFrom.get(key))
        squares.push({
          x: (Math.floor(key / SPAN) - HALF) * CELL,
          z: ((key % SPAN) - HALF) * CELL,
        })
      squares.reverse()
      // Pull the string tight: skip corners for as long as the way is clear.
      const route: Spot[] = []
      const last = squares.length - 1
      let here = from
      for (let i = 0; i <= last;) {
        for (let stride = 8; stride; stride >>= 1)
          while (i + stride <= last && clear(here, squares[i + stride]))
            i += stride
        route.push((here = squares[i++]))
      }
      return route
    },
  }
}
