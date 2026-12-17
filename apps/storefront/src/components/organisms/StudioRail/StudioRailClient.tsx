'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import useEmblaCarousel from 'embla-carousel-react';
import Image from 'next/image';

import LocalizedClientLink from '@/components/molecules/LocalizedLink/LocalizedLink';
import { ArrowLeftIcon, ArrowRightIcon } from '@/icons';
import type { StudioRailBox, StudioRailGroup, StudioRailItem } from '@/types/studio-rail';

import { StudioRailQuickView, prefetchStudioRailOffers } from './StudioRailQuickView';

const RAIL_SIZES = '(min-width: 768px) 34vw, 120vw';

const FaceImage = ({
  src,
  alt,
  box,
  priority,
  ariaHidden
}: {
  src: string;
  alt: string;
  box?: StudioRailBox;
  priority?: boolean;
  ariaHidden?: boolean;
}) => {
  if (!box) {
    return (
      <Image
        src={src}
        alt={alt}
        aria-hidden={ariaHidden ? 'true' : undefined}
        fill
        draggable={false}
        sizes={RAIL_SIZES}
        quality={85}
        className="studio-rail__image"
        priority={priority}
      />
    );
  }

  // Render the photo scaled so only the garment's measured bounds fill the
  // trim frame; the frame itself is sized to the column, so nothing spills
  // into a neighbouring product.
  return (
    <span
      className="studio-rail__trim"
      style={
        {
          '--trim-ar': box.ar,
          '--trim-x': box.x,
          '--trim-y': box.y,
          '--trim-w': box.w,
          '--trim-h': box.h
        } as React.CSSProperties
      }
    >
      <Image
        src={src}
        alt={alt}
        aria-hidden={ariaHidden ? 'true' : undefined}
        width={1000}
        height={1000}
        draggable={false}
        sizes={RAIL_SIZES}
        quality={85}
        className="studio-rail__image"
        style={{
          position: 'absolute',
          width: `${100 / box.w}%`,
          height: `${100 / box.h}%`,
          left: `${(-100 * box.x) / box.w}%`,
          top: `${(-100 * box.y) / box.h}%`,
          maxWidth: 'none',
          objectFit: 'fill'
        }}
        priority={priority}
      />
    </span>
  );
};

const RailItem = ({
  item,
  index,
  selected,
  expanded,
  locale,
  onOpen,
  onToggleExpand
}: {
  item: StudioRailItem;
  index: number;
  selected: boolean;
  expanded: boolean;
  locale: string;
  onOpen: (item: StudioRailItem, index: number) => void;
  onToggleExpand: (index: number) => void;
}) => {
  const downRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const style = {
    '--sway-delay': `${(index % 5) * -1.7}s`,
    '--sway-duration': `${7 + (index % 3) * 1.2}s`,
    '--sway-rest': `${index % 2 === 0 ? '-0.4deg' : '0.3deg'}`
  } as React.CSSProperties;

  const thumbnail = decodeURIComponent(item.thumbnail as string);
  const front = item.frontImage ? decodeURIComponent(item.frontImage) : null;
  const showFrontOnHover = Boolean(front && front !== thumbnail);

  return (
    <li
      className="studio-rail__slide"
      data-selected={selected ? 'true' : undefined}
      data-expanded={expanded ? 'true' : undefined}
      data-has-front={showFrontOnHover ? 'true' : undefined}
      style={style}
    >
      <LocalizedClientLink
        href={`/products/${item.handle}`}
        draggable={false}
        className="studio-rail__link"
        aria-label={`View ${item.title}`}
        onMouseEnter={() => {
          void prefetchStudioRailOffers(item.id, locale);
        }}
        onFocus={() => {
          void prefetchStudioRailOffers(item.id, locale);
        }}
        onPointerDown={(event: React.PointerEvent<HTMLAnchorElement>) => {
          downRef.current = { x: event.clientX, y: event.clientY, t: Date.now() };
        }}
        onClick={event => {
          // Left click opens the quick view; modified/middle clicks keep the
          // native link behaviour (new tab, download, …).
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          ) {
            return;
          }
          // Narrow/touch screens have no hover: first tap expands the
          // garment to its front view, tapping it again opens quick view.
          // A moved/long press is a scroll or carousel drag, not a tap.
          if (window.matchMedia('(max-width: 767px)').matches) {
            const down = downRef.current;
            const moved =
              !down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8 || Date.now() - down.t > 500;
            if (moved) return;
            event.preventDefault();
            void prefetchStudioRailOffers(item.id, locale);
            if (expanded) {
              onOpen(item, index);
            } else {
              onToggleExpand(index);
            }
            return;
          }
          event.preventDefault();
          onOpen(item, index);
        }}
      >
        <div className="studio-rail__tilt">
          <div className="studio-rail__sway">
            <div className="studio-rail__garment">
              <span className="studio-rail__face studio-rail__face--back">
                <FaceImage
                  src={thumbnail}
                  alt={item.title}
                  box={item.thumbnailBox}
                  priority={index < 6}
                />
              </span>
              {showFrontOnHover && (
                <span className="studio-rail__face studio-rail__face--front">
                  <FaceImage
                    src={front as string}
                    alt=""
                    box={item.frontBox}
                    ariaHidden
                  />
                </span>
              )}
            </div>
          </div>
          <div
            className="studio-rail__shadow"
            aria-hidden="true"
          />
        </div>
        <div
          className="studio-rail__caption"
          data-selected={selected ? 'true' : undefined}
        >
          {(item.price || item.originalPrice) && (
            <p className="studio-rail__caption-price">
              {item.price && <span>{item.price}</span>}
              {item.price && item.originalPrice && item.originalPrice !== item.price && (
                <s className="studio-rail__caption-original">{item.originalPrice}</s>
              )}
            </p>
          )}
          <span className="studio-rail__caption-cta">Shop now</span>
        </div>
      </LocalizedClientLink>
    </li>
  );
};

export const StudioRailClient = ({
  groups,
  activeKey,
  locale
}: {
  groups: StudioRailGroup[];
  activeKey?: string;
  locale: string;
}) => {
  const initialKey =
    activeKey && groups.some(group => group.key === activeKey) ? activeKey : groups[0].key;

  const [active, setActive] = useState(initialKey);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [quickView, setQuickView] = useState<{ item: StudioRailItem; index: number } | null>(
    null
  );
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    loop: true,
    dragFree: true,
    containScroll: false
  });

  const group = groups.find(candidate => candidate.key === active) ?? groups[0];

  useEffect(() => {
    if (!emblaApi) return;

    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());

    let lastProgress = emblaApi.scrollProgress();
    const onScroll = () => {
      const progress = emblaApi.scrollProgress();
      const delta = progress - lastProgress;
      lastProgress = progress;
      const tilt = Math.max(-4, Math.min(4, delta * 120));
      emblaApi.rootNode().style.setProperty('--rail-tilt', `${tilt.toFixed(2)}deg`);
    };
    const onSettle = () => {
      emblaApi.rootNode().style.setProperty('--rail-tilt', '0deg');
    };

    onSelect();
    emblaApi
      .on('select', onSelect)
      .on('reInit', onSelect)
      .on('scroll', onScroll)
      .on('settle', onSettle);

    return () => {
      emblaApi
        .off('select', onSelect)
        .off('reInit', onSelect)
        .off('scroll', onScroll)
        .off('settle', onSettle);
    };
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    // Tab switches swap the slide set; without a re-init Embla keeps the
    // previous tab's snap list and the new arrivals cannot be scrolled to.
    emblaApi.reInit();
    emblaApi.scrollTo(0, true);
    setSelectedIndex(0);
    setExpandedIndex(null);
    emblaApi.rootNode().style.setProperty('--rail-tilt', '0deg');
  }, [emblaApi, active, group.items.length]);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);
  const closeQuickView = useCallback(() => setQuickView(null), []);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        scrollPrev();
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        scrollNext();
      }
      if (event.key === 'Escape') {
        setExpandedIndex(null);
      }
    },
    [scrollPrev, scrollNext]
  );

  const onViewportPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest('.studio-rail__slide')) {
      setExpandedIndex(null);
    }
  }, []);

  const onToggleExpand = useCallback((index: number) => {
    setExpandedIndex(index);
  }, []);

  return (
    <section
      className="studio-rail"
      aria-labelledby="studio-rail-heading"
      onPointerDown={onViewportPointerDown}
    >
      <div className="studio-rail__header">
        <div className="studio-rail__intro">
          <h2
            id="studio-rail-heading"
            className="heading-lg uppercase"
          >
            Studio Rail
          </h2>
          <p className="studio-rail__subline">
            Fresh off the rack &mdash; curated looks, one rail at a time
          </p>
        </div>
        <div
          className="studio-rail__tabs"
          role="tablist"
          aria-label="Clothing categories"
        >
          {groups.map(candidate => {
            const isActive = candidate.key === active;
            return (
              <button
                key={candidate.key}
                type="button"
                role="tab"
                id={`studio-rail-tab-${candidate.key}`}
                aria-selected={isActive}
                aria-controls={`studio-rail-panel-${candidate.key}`}
                onClick={() => setActive(candidate.key)}
                className="studio-rail__tab"
                data-active={isActive ? 'true' : undefined}
              >
                {candidate.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="studio-rail__stage"
        role="tabpanel"
        id={`studio-rail-panel-${group.key}`}
        aria-labelledby={`studio-rail-tab-${group.key}`}
      >
        <div className="studio-rail__bar" aria-hidden="true" />
        <div
          className="studio-rail__viewport"
          ref={emblaRef}
          role="region"
          aria-roledescription="carousel"
          aria-label={`${group.label} studio rail`}
          tabIndex={0}
          onKeyDown={onKeyDown}
        >
          <ul className="embla__container studio-rail__track">
            {group.items.map((item, index) => (
              <RailItem
                key={item.id}
                item={item}
                index={index}
                selected={index === selectedIndex}
                expanded={index === expandedIndex}
                locale={locale}
                onToggleExpand={onToggleExpand}
                onOpen={(openedItem, openedIndex) =>
                  setQuickView({ item: openedItem, index: openedIndex })
                }
              />
            ))}
          </ul>
        </div>

        <button
          type="button"
          className="studio-rail__arrow studio-rail__arrow--prev"
          onClick={scrollPrev}
          aria-label="Previous items"
        >
          <ArrowLeftIcon size={20} />
        </button>
        <button
          type="button"
          className="studio-rail__arrow studio-rail__arrow--next"
          onClick={scrollNext}
          aria-label="Next items"
        >
          <ArrowRightIcon size={20} />
        </button>
      </div>

      {quickView && (
        <StudioRailQuickView
          item={quickView.item}
          index={quickView.index}
          total={group.items.length}
          locale={locale}
          onClose={closeQuickView}
        />
      )}
    </section>
  );
};
