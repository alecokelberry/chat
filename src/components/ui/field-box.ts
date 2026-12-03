// The hairline look every form field shares: a 40px box with a 2px ring on focus and on an invalid field (DESIGN.md › Access › Focus). `ring` is for a field whose box is not the input itself (a group), where the input's own state shows through `has-`.
export const fieldBox =
  "h-10 rounded-item border border-border-strong bg-transparent field-text text-foreground outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-ring aria-invalid:ring-2 aria-invalid:ring-ring"

export const fieldGroupBox =
  "h-10 rounded-item border border-border-strong focus-within:border-ring focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-ring has-aria-invalid:ring-2 has-aria-invalid:ring-ring"
