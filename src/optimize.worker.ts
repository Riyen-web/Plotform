import { optimize, type Request, type Options } from './optimize'
self.onmessage = ({ data }: { data: { request: Request; options: Options } }) => {
  try {
    self.postMessage({ result: optimize(data.request, data.options) })
  } catch (error) {
    self.postMessage({ error: (error as Error).message })
  }
}
