// Local demonstration only. For public hosting serve dist/ from a managed HTTPS origin.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { execFile } from 'node:child_process'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.hdr': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
}
const server = createServer(async (req, res) => {
  const route = req.url.split('?')[0]
  const name = route === '/' ? 'index.html' : route.slice(1)
  try {
    if (!/^(assets\/)?[\w.-]+$/.test(name) || !Object.hasOwn(types, extname(name))) throw Error()
    const data = await readFile(new URL('./dist/' + name, import.meta.url))
    res.writeHead(200, { 'Content-Type': types[extname(name)], 'Cache-Control': 'no-cache' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('File unavailable')
  }
})
server.on('error', (error) => {
  console.error(error.message)
  process.exitCode = 1
})
server.listen(4177, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:4177/'
  console.log('Plotform is running at ' + url + '\nClose this window or press Ctrl+C to stop.')
  if (process.argv.includes('--open') && process.platform === 'win32')
    execFile('explorer.exe', [url], () => {})
})
