import { solve, shapes, type Task } from './solve'
self.onmessage = ({ data }: { data: Task & { sweep: boolean } }) => {
  try {
    const list = data.sweep ? shapes(data) : [data.w]
    for (let i = 0; i < list.length; i++) {
      const w = list[i],
        result = solve({ ...data, w, d: (data.w * data.d) / w })
      self.postMessage({ result, i, total: list.length })
    }
    self.postMessage({ done: true })
  } catch (err) {
    self.postMessage({ error: (err as Error).message })
  }
}
