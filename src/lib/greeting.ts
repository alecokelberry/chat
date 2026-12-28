// The new chat's heading: "Good morning, Alec" by the owner's clock, and the hour in a time zone. Pure; the zone's cookie is in time-zone.ts.

/** The greeting for an hour (0 to 23) in the owner's zone, or "Hi" when the hour isn't known; the first word of `name` follows, if there is one. */
export function greeting(hour: number | undefined, name: string) {
  const word =
    hour === undefined
      ? "Hi"
      : hour >= 5 && hour < 12
        ? "Good morning"
        : hour >= 12 && hour < 18
          ? "Good afternoon"
          : "Good evening"
  const first = name.trim().split(/\s+/)[0] ?? ""
  return first === "" ? word : `${word}, ${first}`
}

/** The hour (0 to 23) it is in `zone`, or undefined when there's no zone or it isn't a real one. */
export function hourIn(zone: string | undefined, now = new Date()) {
  if (zone === undefined) return undefined
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: zone,
    }).format(now)
    return Number(hour)
  } catch {
    return undefined
  }
}
