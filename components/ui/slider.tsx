"use client"

import * as React from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"

import { cn } from "@/lib/utils"

function Slider({
  className,
  ...props
}: SliderPrimitive.Root.Props<number | readonly number[]>) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("relative flex w-full touch-none select-none items-center py-2", className)}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full items-center">
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
          <SliderPrimitive.Indicator className="absolute h-full bg-blue-600 dark:bg-[#0052ff]" />
        </SliderPrimitive.Track>
        <SliderThumbs />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

function SliderThumbs() {
  return (
    <>
      <SliderPrimitive.Thumb
        index={0}
        className="block size-5 shrink-0 rounded-full border-2 border-blue-600 bg-background shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 dark:border-[#0052ff]"
      />
      <SliderPrimitive.Thumb
        index={1}
        className="block size-5 shrink-0 rounded-full border-2 border-blue-600 bg-background shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 dark:border-[#0052ff]"
      />
    </>
  )
}

export { Slider }
