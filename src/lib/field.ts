// Reads one field of a value saved or sent as data, unchecked: each caller checks the type it needs.
export const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null && key in value
    ? Reflect.get(value, key)
    : undefined
