// Which web addresses the model may use: http(s) only, and readPage opens only addresses in the reply's
// KnownAddresses (written out whole by the owner, or in a search result or page read this reply) and never a
// private or local host. Pure.

export function siteOf(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url)
    if (protocol !== "https:" && protocol !== "http:") return null
    return hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

const LOCAL_NAMES = /(^|\.)(localhost|local|internal|home\.arpa|lan)$/i

const PRIVATE_V4: [number, number, number][] = [
  [0, 0, 255],
  [10, 0, 255],
  [100, 64, 127],
  [127, 0, 255],
  [169, 254, 254],
  [172, 16, 31],
  [192, 168, 168],
]

function isPrivateV4(hostname: string) {
  const octets = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(hostname)
  if (octets === null) return false
  const [a, b] = [Number(octets[1]), Number(octets[2])]
  return (
    a >= 224 ||
    PRIVATE_V4.some(([x, from, to]) => a === x && b >= from && b <= to)
  )
}

export function refusalFor(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return "That isn't a web address."
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
    return "Only http and https pages can be read."
  if (url.length > 2048) return "That address is too long."
  if (parsed.username !== "" || parsed.password !== "")
    return "Addresses with a login in them can't be read."
  if (isPrivateHost(parsed.hostname))
    return "That address is on a private or local network, so it can't be read."
  return null
}

const isPrivateHost = (host: string) =>
  host.startsWith("[") ||
  !host.includes(".") ||
  LOCAL_NAMES.test(host) ||
  isPrivateV4(host)

export const UNSEEN_ADDRESS =
  "That address isn't in the chat, the search results or a page read for this reply, so it can't be read."

const ADDRESS_CHAR = /[\w\-.~:/?#[\]@!$&'()*+,;=%]/

const CLOSING = /^[.,;:!?'")\]]*$/

export function appearsIn(url: string, text: string): boolean {
  if (url === "") return false
  for (let at = text.indexOf(url); at !== -1; at = text.indexOf(url, at + 1)) {
    let end = at + url.length
    while (end < text.length && ADDRESS_CHAR.test(text.charAt(end))) end += 1
    if (CLOSING.test(text.slice(at + url.length, end))) return true
  }
  return false
}

export function writtenIn(url: string, text: string): boolean {
  if (appearsIn(url, text)) return true
  const bare = url.startsWith("https://") ? url.slice("https://".length) : ""
  return bare.includes(".") && appearsIn(bare, text)
}

export function knownAddresses(ownWords: string[]) {
  const texts: { text: string; site?: string }[] = ownWords.map((text) => ({
    text,
  }))
  return {
    add: (text: string, site?: string) => {
      texts.push({ text, site })
    },
    has: (url: string) =>
      texts.some(
        ({ text, site }) =>
          writtenIn(url, text) && (site === undefined || siteOf(url) === site)
      ),
  }
}

export type KnownAddresses = ReturnType<typeof knownAddresses>
