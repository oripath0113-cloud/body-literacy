import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function skipUnchangedFiles(): Plugin {
  const hashes = new Map<string, string>()
  const hashFile = (file: string) => createHash('sha1').update(readFileSync(file)).digest('hex')
  const rememberTree = (dir: string) => {
    let entries: ReturnType<typeof readdirSync>
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) rememberTree(full)
      else if (entry.isFile()) {
        try {
          hashes.set(path.resolve(full), hashFile(full))
        } catch {
          /* 읽지 못하는 파일은 그냥 둡니다. */
        }
      }
    }
  }
  return {
    name: 'skip-unchanged-files',
    configureServer(server) {
      rememberTree(server.config.root)
      const watcher = server.watcher
      const emit = watcher.emit.bind(watcher)
      watcher.emit = ((event: string, file?: unknown, ...rest: unknown[]) => {
        if (event === 'change' && typeof file === 'string') {
          const key = path.resolve(file)
          try {
            if (!statSync(key).isFile()) return emit(event, file, ...rest)
            const next = hashFile(key)
            const prev = hashes.get(key)
            hashes.set(key, next)
            if (prev === next) return false
          } catch {
            return emit(event, file, ...rest)
          }
        }
        return emit(event, file, ...rest)
      }) as typeof watcher.emit
    },
  }
}

function publishAdminPassword(): Plugin {
  return {
    name: 'publish-admin-password',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/__publish-admin-password' || req.method !== 'POST') return next()
        const chunks: Buffer[] = []
        req.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
        req.on('end', () => {
          let password = ''
          try {
            password = String(JSON.parse(Buffer.concat(chunks).toString('utf8')).password || '').trim()
          } catch {
            password = ''
          }
          if (password.length < 8) {
            res.statusCode = 400
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ error: '비밀번호는 8자 이상으로 해 주세요.' }))
            return
          }
          const hash = createHash('sha256').update(password).digest('hex')
          writeFileSync(path.resolve('public/admin-gate.json'), `${JSON.stringify({ hash }, null, 2)}\n`)
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: true }))
        })
      })
    },
  }
}

const port = 5173

function listenOnIpv6Localhost(): Plugin {
  let bridge: net.Server | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const start = () => {
    if (timer) clearTimeout(timer)
    bridge?.close()
    const next = net.createServer((socket) => {
      const upstream = net.connect({ host: '127.0.0.1', port })
      socket.pipe(upstream)
      upstream.pipe(socket)
      const close = () => {
        socket.destroy()
        upstream.destroy()
      }
      socket.on('error', close)
      upstream.on('error', close)
    })
    next.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        timer = setTimeout(start, 250)
        return
      }
      next.close()
    })
    bridge = next
    next.listen(port, '::1')
  }
  return {
    name: 'listen-on-ipv6-localhost',
    configureServer(server) {
      start()
      server.httpServer?.once('close', () => {
        if (timer) clearTimeout(timer)
        bridge?.close()
        bridge = undefined
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), listenOnIpv6Localhost(), skipUnchangedFiles(), publishAdminPassword()],
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
    watch: {
      ignored: ['**/vite.config.ts', '**/tsconfig.json', '**/package.json', '**/package-lock.json', '**/server/**'],
      awaitWriteFinish: {
        stabilityThreshold: 250,
        pollInterval: 50,
      },
    },
  },
})
