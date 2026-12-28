// The hairline look every form field shares: a 40px box with a 2px ring on focus and on an invalid field (DESIGN.md › Access › Focus).
export const fieldBox =
  "h-10 rounded-item border border-border-strong bg-transparent field-text text-foreground outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-ring aria-invalid:ring-2 aria-invalid:ring-ring"

// A filled search field (Library's and Settings'): a 36px row holding an icon, an Input and perhaps a clear button.
export const searchFill =
  "flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary text-muted-foreground focus-within:ring-2 focus-within:ring-ring [&>svg]:size-4 [&>svg]:shrink-0"
