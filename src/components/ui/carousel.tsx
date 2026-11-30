// Carousel: ui-sdk's carousel, where native scroll snap pages the slides under the finger (the Library's image viewer). The viewport hides its scrollbar.
import type * as React from "react"
import {
  Carousel as CarouselPrimitive,
  CarouselContent as CarouselContentPrimitive,
  CarouselItem as CarouselItemPrimitive,
  CarouselNext as CarouselNextPrimitive,
  CarouselPrevious as CarouselPreviousPrimitive,
  CarouselViewport as CarouselViewportPrimitive,
} from "@ui-sdk/react/carousel"

import { cn } from "@/lib/utils"

function Carousel(props: React.ComponentProps<typeof CarouselPrimitive>) {
  return <CarouselPrimitive {...props} />
}

function CarouselViewport({
  className,
  ...props
}: React.ComponentProps<typeof CarouselViewportPrimitive>) {
  return (
    <CarouselViewportPrimitive
      className={cn("scrollbar-none", className)}
      {...props}
    />
  )
}

function CarouselContent(
  props: React.ComponentProps<typeof CarouselContentPrimitive>
) {
  return <CarouselContentPrimitive {...props} />
}

function CarouselItem(
  props: React.ComponentProps<typeof CarouselItemPrimitive>
) {
  return <CarouselItemPrimitive {...props} />
}

function CarouselPrevious(
  props: React.ComponentProps<typeof CarouselPreviousPrimitive>
) {
  return <CarouselPreviousPrimitive {...props} />
}

function CarouselNext(
  props: React.ComponentProps<typeof CarouselNextPrimitive>
) {
  return <CarouselNextPrimitive {...props} />
}

export {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
}
