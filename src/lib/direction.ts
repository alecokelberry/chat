// Which way a piece of text runs, by its first strong letter (what dir="auto" does), so CSS can match the result: `:dir(rtl)` is rewritten to a list of :lang()s for the browsers Tailwind targets, which never match an Arabic title in an English page.
const RTL_LETTER =
  /\p{Script=Arabic}|\p{Script=Hebrew}|\p{Script=Syriac}|\p{Script=Thaana}|\p{Script=Nko}/u

export function textDirection(text: string): "ltr" | "rtl" {
  const first = /\p{L}/u.exec(text)?.[0]
  return RTL_LETTER.test(first ?? "") ? "rtl" : "ltr"
}
