// Encrypt a text file into stream/dont-forget.html.
//
//   node tools/encrypt_letter.mjs letter.txt [page.html]
//
// Asks for a password (hidden, typed twice). Writes the ciphertext and a block of
// stars the same shape as the letter into the page. The letter and password are never saved.
// Key: Argon2id (128 MiB, 4 passes). Cipher: AES-256-GCM. The Argon2 code is the copy
// already inlined in the page, so there is nothing to install.
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { webcrypto as c } from 'node:crypto'

const [letterFile, pageArg] = process.argv.slice(2)
if (!letterFile) { console.error('usage: node tools/encrypt_letter.mjs letter.txt [page.html]'); process.exit(1) }
const pageFile = pageArg || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'stream', 'dont-forget.html')
const WIDTH = 80, M = 131072, T = 4, P = 1   // WIDTH must match D.width in the page

const letter = fs.readFileSync(letterFile, 'utf8').replace(/\r\n/g, '\n').replace(/\s+$/, '')
let page = fs.readFileSync(pageFile, 'utf8')

// Argon2 from the page itself
const bundle = page.match(/<script>(\/\*!\n \* hash-wasm[\s\S]*?)<\/script>/)?.[1]
if (!bundle) throw new Error('hash-wasm bundle not found in the page')
const ctx = { WebAssembly, TextEncoder, TextDecoder, atob, btoa, console }
vm.runInNewContext(bundle, ctx)
const { argon2id } = ctx.hashwasm

// same wrap as the page, so the stars and the decrypted letter share one grid
function wrap(text, width) {
    return text.split('\n').map(paragraph => {
        const lines = []
        let line = ''
        for (const word of paragraph.match(/\S+\s*/g) || []) {
            if (line && line.length + word.length > width) { lines.push(line); line = '' }
            line += word
            while (line.length > width) { lines.push(line.slice(0, width)); line = line.slice(width) }
        }
        lines.push(line)
        return lines.join('\n')
    }).join('\n')
}

// hidden password prompt (reads a plain line when stdin is not a terminal)
function ask(prompt) {
    return new Promise(resolve => {
        if (!process.stdin.isTTY) {
            let buf = ''
            process.stdin.on('data', d => buf += d).on('end', () => resolve(buf.split('\n')[0]))
            return
        }
        let pw = ''
        process.stdout.write(prompt)
        process.stdin.setRawMode(true).resume().setEncoding('utf8')
        process.stdin.on('data', function onData(ch) {
            for (const k of ch) {
                if (k === '\r' || k === '\n') { process.stdin.setRawMode(false).pause().off('data', onData); process.stdout.write('\n'); return resolve(pw) }
                if (k === '\u0003') process.exit(1)
                if (k === '\u007f') pw = pw.slice(0, -1)
                else pw += k
            }
        })
    })
}

const pw = await ask('Password (16+ characters, 5+ random words): ')
if (process.stdin.isTTY && await ask('Again: ') !== pw) { console.error('Passwords differ. Nothing changed.'); process.exit(1) }
if (pw.length < 16) { console.error('Password too short. Nothing changed.'); process.exit(1) }

const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12))
const raw = await argon2id({ password: pw, salt, parallelism: P, iterations: T, memorySize: M, hashLength: 32, outputType: 'binary' })
const key = await c.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
const ct = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(letter)))
const check = new TextDecoder().decode(await c.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct))
if (check !== letter) throw new Error('round trip failed')

const b64 = u => Buffer.from(u).toString('base64')
const D = `const D = { salt: "${b64(salt)}", iv: "${b64(iv)}", ct: "${b64(ct)}", m: ${M}, t: ${T}, p: ${P}, width: ${WIDTH} }`
const stars = wrap(letter, WIDTH).replace(/[^\n]/g, '*')
page = page.replace(/const D = \{[^}]*\}/, () => D).replace(/(<pre id="out">)[\s\S]*?(<\/pre>)/, (_, a, b) => a + stars + b)
fs.writeFileSync(pageFile, page)
console.log(`${pageFile}: encrypted ${letter.length} characters, round trip OK`)
