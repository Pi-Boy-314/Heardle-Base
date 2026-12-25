// Deezer's public API: who the artist is, what they released, and the 30-second previews.

export async function deezer(path) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const reply = await fetch(`https://api.deezer.com/${path}`, { signal: AbortSignal.timeout(20000) })
      .then((r) => r.json()).catch(() => null)
    if (reply && !reply.error) return reply
    if (reply?.error && reply.error.code !== 4) return null // 4 = too many requests: wait and retry
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error(`Deezer did not answer for ${path}. Check the internet connection and try again.`)
}

/** Every item of a list, following Deezer's pages. */
export async function deezerList(path) {
  const all = []
  for (let next = path; next;) {
    const page = await deezer(next)
    all.push(...(page?.data ?? []))
    next = page?.next?.replace('https://api.deezer.com/', '')
  }
  return all
}

export async function each(items, fn, workers = 4) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]) }
  }))
  return out
}
