// Where things are, and how the tools read, write and ask.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const file = (...parts) => path.join(ROOT, ...parts)
export const settings = (name) => file('src', 'settings', name)

export const readJson = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback)
export const writeJson = (p, value) => fs.writeFileSync(p, JSON.stringify(value, null, 2) + '\n')

export const canAsk = process.stdin.isTTY === true

export async function ask(question, fallback = '') {
  const lines = readline.createInterface({ input: process.stdin, output: process.stdout })
  const answer = (await lines.question(`${question}${fallback ? ` [${fallback}]` : ''} `)).trim()
  lines.close()
  return answer || fallback
}

export const yes = async (question) => /^y/i.test(await ask(`${question} (y/n)`))

const INSTALL = {
  'yt-dlp': { darwin: 'brew install yt-dlp', win32: 'winget install yt-dlp.yt-dlp', linux: 'pipx install yt-dlp' },
  ffmpeg: { darwin: 'brew install ffmpeg', win32: 'winget install Gyan.FFmpeg', linux: 'sudo apt install ffmpeg' },
  uv: { darwin: 'brew install uv', win32: 'winget install astral-sh.uv', linux: 'curl -LsSf https://astral.sh/uv/install.sh | sh' },
}

const answers = (command) => {
  try {
    execFileSync(command, [command === 'ffmpeg' ? '-version' : '--version'], { stdio: 'ignore' })
    return true
  } catch { return false }
}

/** The programs in `names` that are not installed, each with the line that installs it. */
export function missing(names) {
  return names
    .filter((name) => !answers(name))
    .map((name) => `${name} is missing. Install it with: ${INSTALL[name][process.platform] ?? INSTALL[name].linux}`)
}
