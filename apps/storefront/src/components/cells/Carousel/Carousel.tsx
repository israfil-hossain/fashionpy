"use client"

import useEmblaCarousel from "embla-carousel-react"

import { Indicator } from '@/components/atoms/Indicator/Indicator';
import { ArrowLeftIcon, ArrowRightIcon } from "@/icons"
import { useCallback, useEffect, useState } from "react"
import { EmblaCarouselType } from "embla-carousel"
import tailwindConfig from "../../../../tailwind.config"

export const CustomCarousel = ({
  variant = "light",
  items,
  align = "start",
}: {
  variant?: "light" | "dark"
  items: React.ReactNode[]
  align?: "center" | "start" | "end"
}) => {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: true,
    align,
    dragFree: true,
  })

  const [selectedIndex, setSelectedIndex] = useState(0)
  const [canScroll, setCanScroll] = useState(false)

  const maxStep = items.length

  const onSelect = useCallback((emblaApi: EmblaCarouselType) => {
    setSelectedIndex(emblaApi.selectedScrollSnap())
    setCanScroll(emblaApi.canScrollPrev() || emblaApi.canScrollNext())
  }, [])

  useEffect(() => {
    if (!emblaApi) return

    onSelect(emblaApi)
    emblaApi.on("reInit", onSelect).on("select", onSelect)
  }, [emblaApi, onSelect])

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi])
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi])

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        scrollPrev()
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        scrollNext()
      }
    },
    [scrollPrev, scrollNext]
  )

  const arrowColor = {
    light: tailwindConfig.theme.extend.colors.primary,
    dark: tailwindConfig.theme.extend.colors.tertiary,
  }

  return (
    <div className="embla relative w-full">
      <div
        className="embla__viewport overflow-hidden rounded-xs w-full cursor-grab active:cursor-grabbing"
        ref={emblaRef}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Products carousel"
        onKeyDown={onKeyDown}
      >
        <div className="embla__container flex gap-4 select-none sm:gap-6">
          {items.map((slide, index) => (
            <div key={index} className="shrink-0">
              {slide}
            </div>
          ))}
        </div>
      </div>

      {canScroll && items.length > 1 && (
        <div className="flex justify-between items-center mt-4">
          <div className="w-1/2">
            <Indicator
              variant={variant}
              maxStep={maxStep}
              step={selectedIndex + 1}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous items"
              onClick={scrollPrev}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white shadow-sm transition hover:bg-gray-50"
            >
              <ArrowLeftIcon color={arrowColor[variant]} />
            </button>
            <button
              type="button"
              aria-label="Next items"
              onClick={scrollNext}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white shadow-sm transition hover:bg-gray-50"
            >
              <ArrowRightIcon color={arrowColor[variant]} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
