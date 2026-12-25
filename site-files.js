// Everything about the site that is made from src/settings: the head of the page, the theme's colors,
// the web app manifest, robots.txt and sitemap.xml. Nobody edits HTML to change them.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Where the song data and settings are. HEARDLE_DATA points a build at another folder, such as tests/demo. */
export const dataDir = process.env.HEARDLE_DATA ? path.resolve(process.env.HEARDLE_DATA)
  : fileURLToPath(new URL('./src/settings', import.meta.url))
export const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'))

const light = (hex) => [1, 3, 5].reduce((sum, i, n) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255
  return sum + (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][n]
}, 0)

function colors(where, theme, more = {}) {
  const darkPage = light(theme.page) < light(theme.text)
  const vars = {
    page: theme.page, filled: theme.filled, border: theme.line, text: theme.text, quiet: theme.quiet,
    main: theme.accent, 'on-main': theme.accentInk, wrong: theme.wrong, 'wrong-light': darkPage ? '#ff8a80' : theme.wrong,
    outline: darkPage ? theme.page : theme.quiet, ...more,
  }
  return `${where}{${Object.entries(vars).map(([key, value]) => `--${key}:${value}`).join(';')};color-scheme:${darkPage ? 'dark' : 'light'}}`
}

/** The theme as CSS variables; base.css makes the rest from these. Its "light" colors are for devices and players that prefer them. */
export const themeCss = (theme, name) => colors(':root', theme, { 'title-size': name.length > 12 ? '16px' : '18px' })
  + (theme.light ? colors(':root.light', { ...theme, ...theme.light }) : '')

/** Puts the light colors on before the first paint, so that the page never flashes dark. prefs.js does the same afterwards. */
const early = (theme) => `var l;try{l=(JSON.parse(localStorage.getItem('prefs'))||{}).look}catch(e){}if(l=='light'||l!='dark'&&matchMedia('(prefers-color-scheme: light)').matches){`
  + `document.documentElement.classList.add('light');document.querySelector('meta[name=theme-color]').content='${theme.light.page}'}`

/** The words the page, its share card and the installed app are known by. */
export function about({ 'heardle-name': name, 'site-url': url }) {
  const title = name ? `${name} Heardle` : 'Heardle', songs = name ? `${name} songs` : 'songs'
  return {
    title, short: name ? `${name.split(' ')[0]} Heardle` : title,
    description: `Guess ${songs} from short clips. A Heardle-style music guessing game.`,
    url: url && url.replace(/\/?$/, '/'),
  }
}

function headTags(settings, theme) {
  const { title, short, description, url } = about(settings)
  const meta = (key, value, content) => ({ tag: 'meta', attrs: { [key]: value, content } })
  const shared = url ? [
    { tag: 'link', attrs: { rel: 'canonical', href: url } },
    meta('property', 'og:url', url), meta('property', 'og:image', `${url}share.png`),
    meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'),
    meta('name', 'twitter:card', 'summary_large_image'), meta('name', 'twitter:image', `${url}share.png`),
  ] : []
  return [
    { tag: 'title', children: title },
    meta('name', 'description', description), meta('name', 'theme-color', theme.page),
    meta('name', 'apple-mobile-web-app-title', short),
    meta('property', 'og:type', 'website'), meta('property', 'og:title', title),
    meta('property', 'og:description', description), meta('property', 'og:site_name', title),
    ...shared,
    { tag: 'style', children: themeCss(theme, settings['heardle-name']) },
    ...(theme.light ? [{ tag: 'script', children: early(theme) }] : []),
  ]
}

/** The small files beside the page, by name. */
export function extraFiles(settings, theme) {
  const { title, short, url } = about(settings)
  const icon = (size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })
  return {
    'site.webmanifest': JSON.stringify({ name: title, short_name: short, start_url: '/', display: 'standalone',
      background_color: theme.page, theme_color: theme.page, icons: [icon(180), icon(512)] }, null, 2),
    'robots.txt': `User-agent: *\nAllow: /\n${url ? `Sitemap: ${url}sitemap.xml\n` : ''}`,
    ...(url && { 'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url}</loc></url>\n</urlset>\n` }),
  }
}

const TYPES = { webmanifest: 'application/manifest+json', txt: 'text/plain', xml: 'application/xml' }

export const siteFiles = () => {
  const settings = read('settings.json'), theme = read('theme.json'), files = extraFiles(settings, theme)
  return {
    name: 'heardle-site-files',
    transformIndexHtml: () => headTags(settings, theme).map((tag) => ({ ...tag, injectTo: 'head' })),
    configureServer(server) {
      for (const [name, body] of Object.entries(files)) {
        server.middlewares.use(`/${name}`, (_, res) => res.setHeader('Content-Type', TYPES[name.split('.').pop()]).end(body))
      }
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}
