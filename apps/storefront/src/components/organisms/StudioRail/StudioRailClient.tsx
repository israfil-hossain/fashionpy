'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import useEmblaCarousel from 'embla-carousel-react';
import Image from 'next/image';

import LocalizedClientLink from '@/components/molecules/LocalizedLink/LocalizedLink';
import { ArrowLeftIcon, ArrowRightIcon } from '@/icons';
import type { StudioRailBox, StudioRailGroup, StudioRailItem } from '@/types/studio-rail';

import { StudioRailQuickView, prefetchStudioRailOffers } from './StudioRailQuickView';

const RAIL_SIZES = '(min-width: 1024px) 26vw, (min-width: 768px) 36vw, 55vw';

const FaceImage = ({
  src,
  alt,
  box,
  priority,
  cutout,
  onAspect,
  onLoad
}: {
  src: string;
  alt: string;
  box?: StudioRailBox;
  priority?: boolean;
  /** Already cropped to the garment box with a transparent backdrop. */
  cutout?: boolean;
  /** Reports the photo's own aspect; used to size unmeasured fallbacks. */
  onAspect?: (ar: number) => void;
  /** Fires once this face's photo has loaded (fade-in / sway gating). */
  onLoad?: () => void;
}) => {
  const className = cutout
    ? 'studio-rail__image studio-rail__image--cutout'
    : 'studio-rail__image';
  if (!box) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        draggable={false}
        sizes={RAIL_SIZES}
        quality={85}
        className={className}
        priority={priority}
        onLoad={event => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) {
            onAspect?.(naturalWidth / naturalHeight);
          }
          onLoad?.();
        }}
      />
    );
  }

  // The slot is already the garment's own aspect at the shared rail height,
  // so the frame fills it and the photo inside is shifted to show exactly
  // the measured garment bounds — no crop, no distortion. A cutout arrives
  // already cropped, so its box is the full frame.
  return (
    <span className="studio-rail__trim">
      <Image
        src={src}
        alt={alt}
        width={1000}
        height={1000}
        draggable={false}
        sizes={RAIL_SIZES}
        quality={85}
        className={className}
        onLoad={onLoad}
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
  const [measuredBackAr, setMeasuredBackAr] = useState<number | null>(null);
  const [measuredFrontAr, setMeasuredFrontAr] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Mobile turn is single-surface: rotate to edge-on, swap the face's
  // image, rotate back. Phase 1 = turning away, 2 = returning.
  const [turnPhase, setTurnPhase] = useState<0 | 1 | 2>(0);
  const [showFront, setShowFront] = useState(false);
  const showFrontRef = useRef(false);

  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px)').matches) return;
    if (expanded === showFrontRef.current) return;

    const swap = () => {
      showFrontRef.current = !showFrontRef.current;
      setShowFront(showFrontRef.current);
      setTurnPhase(2);
    };
    setTurnPhase(1);
    const swapTimer = window.setTimeout(swap, 240);
    const doneTimer = window.setTimeout(() => setTurnPhase(0), 480);
    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(doneTimer);
    };
  }, [expanded]);

  const box = item.thumbnailBox;
  const frontBox = item.frontBox;
  const backAr = box?.ar ?? measuredBackAr;
  const frontAr = frontBox?.ar ?? measuredFrontAr;
  const activeAr = showFront ? frontAr : backAr;
  // Slots are sized by the resting side view when the front view is a
  // transparent cutout: the turned front renders full-size over the
  // neighbours' empty space instead of reserving blank width in every
  // slot. Without a front cutout, slot keeps reserving the wider face.
  const maxAr = backAr && frontAr ? Math.max(backAr, frontAr) : (backAr ?? frontAr ?? null);
  const thumbnailCutout = item.thumbnailCutout
    ? decodeURIComponent(item.thumbnailCutout)
    : null;
  const frontCutout = item.frontCutout
    ? decodeURIComponent(item.frontCutout)
    : null;
  const slotAr = frontCutout ? (backAr ?? maxAr) : maxAr;
  const style = {
    '--sway-delay': `${(index % 5) * -1.7}s`,
    '--sway-duration': `${7 + (index % 3) * 1.2}s`,
    '--sway-rest': `${index % 2 === 0 ? '-0.4deg' : '0.3deg'}`,
    ...(backAr ? { '--trim-ar': backAr } : {}),
    ...(frontAr ? { '--trim-ar-front': frontAr } : {}),
    ...(activeAr ? { '--active-ar': activeAr } : {}),
    ...(slotAr ? { '--slot-ar': slotAr } : {})
  } as React.CSSProperties;

  const thumbnail = decodeURIComponent(item.thumbnail as string);
  const front = item.frontImage ? decodeURIComponent(item.frontImage) : null;
  // Cutouts are pre-cropped to the garment box server-side, so they render
  // as a full-frame box at the measured aspect with no backdrop to blend.
  const backSrc = thumbnailCutout ?? thumbnail;
  const backBox =
    thumbnailCutout && box ? { x: 0, y: 0, w: 1, h: 1, ar: box.ar } : box;
  const frontSrc = front ? (frontCutout ?? front) : null;
  const frontRenderBox =
    frontCutout && frontBox ? { x: 0, y: 0, w: 1, h: 1, ar: frontBox.ar } : frontBox;
  // The one visible surface: side view normally, front view after a
  // mobile turn (desktop always renders both faces for the hover flip).
  const showingFront = showFront && !!front;
  const activeSrc = showingFront ? (frontSrc as string) : backSrc;
  const activeBox = showingFront ? frontRenderBox : backBox;
  const activeCutout = showingFront ? !!frontCutout : !!thumbnailCutout;
  const activeOnAspect = showingFront
    ? frontBox
      ? undefined
      : setMeasuredFrontAr
    : box
      ? undefined
      : setMeasuredBackAr;

  return (
    <li
      className="studio-rail__slide"
      data-selected={selected ? 'true' : undefined}
      data-expanded={expanded ? 'true' : undefined}
      data-loaded={loaded ? 'true' : undefined}
      data-cutout={frontCutout ? 'true' : undefined}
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
          // Touch screens have no hover: first tap turns the garment to
          // its front view, tapping it again opens the quick view. A
          // moved/long press is a scroll or carousel drag, not a tap,
          // and must neither turn nor open anything.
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
            <div
              className="studio-rail__garment"
              data-turn={turnPhase}
            >
              <span className="studio-rail__face studio-rail__face--back">
                <FaceImage
                  src={activeSrc}
                  alt={item.title}
                  box={activeBox}
                  priority={index < 6}
                  cutout={activeCutout}
                  onAspect={activeOnAspect}
                  onLoad={() => setLoaded(true)}
                />
              </span>
              {front && (
                <span
                  className="studio-rail__face studio-rail__face--front"
                  aria-hidden="true"
                >
                  <FaceImage
                    src={frontSrc as string}
                    alt={item.title}
                    box={frontRenderBox}
                    cutout={!!frontCutout}
                    onAspect={frontBox ? undefined : setMeasuredFrontAr}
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
  const barRef = useRef<SVGSVGElement | null>(null);
  const barMainRef = useRef<SVGPathElement | null>(null);
  const barHiRef = useRef<SVGPathElement | null>(null);

  const group = groups.find(candidate => candidate.key === active) ?? groups[0];

  useEffect(() => {
    if (!emblaApi) return;

    const viewport = emblaApi.rootNode();
    const stage = barRef.current?.parentElement;

    // The hanging rail sags: each slide drops by the curve height at its
    // own centre so garment tops stay on the bar while scrolling.
    let lastSag = -1;
    const syncCurve = () => {
      if (!stage || !barRef.current || !barMainRef.current || !barHiRef.current) return;
      const sag =
        parseFloat(getComputedStyle(stage).getPropertyValue('--rail-sag')) || 28;
      if (Math.abs(sag - lastSag) < 0.5) return;
      lastSag = sag;
      barRef.current.setAttribute('viewBox', `0 0 1000 ${sag + 36}`);
      barMainRef.current.setAttribute('d', `M-10 12 Q500 ${12 + sag * 2} 1010 12`);
      barHiRef.current.setAttribute('d', `M-10 9 Q500 ${9 + sag * 2} 1010 9`);
    };

    const applyDrops = () => {
      syncCurve();
      const sag = lastSag > 0 ? lastSag : 28;
      const vp = viewport.getBoundingClientRect();
      const width = vp.width || 1;
      const slides = emblaApi.slideNodes();
      const centers = slides.map(slide => {
        const rect = slide.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });
      slides.forEach((slide, i) => {
        const t = Math.min(1, Math.max(0, (centers[i] - vp.left) / width));
        slide.style.setProperty('--drop', `${(sag * 4 * t * (1 - t)).toFixed(1)}px`);
      });
    };

    let raf = 0;
    const scheduleDrops = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        applyDrops();
      });
    };

    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    const onReInit = () => {
      onSelect();
      scheduleDrops();
    };

    let lastProgress = emblaApi.scrollProgress();
    const onScroll = () => {
      const progress = emblaApi.scrollProgress();
      const delta = progress - lastProgress;
      lastProgress = progress;
      const tilt = Math.max(-4, Math.min(4, delta * 120));
      viewport.style.setProperty('--rail-tilt', `${tilt.toFixed(2)}deg`);
      scheduleDrops();
    };
    const onSettle = () => {
      viewport.style.setProperty('--rail-tilt', '0deg');
      scheduleDrops();
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName === 'flex-basis') scheduleDrops();
    };
    viewport.addEventListener('transitionend', onTransitionEnd);

    const resizeObserver = new ResizeObserver(() => scheduleDrops());
    resizeObserver.observe(viewport);

    onSelect();
    scheduleDrops();
    emblaApi
      .on('select', onSelect)
      .on('reInit', onReInit)
      .on('scroll', onScroll)
      .on('settle', onSettle);

    return () => {
      emblaApi
        .off('select', onSelect)
        .off('reInit', onReInit)
        .off('scroll', onScroll)
        .off('settle', onSettle);
      viewport.removeEventListener('transitionend', onTransitionEnd);
      resizeObserver.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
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
        <svg
          ref={barRef}
          className="studio-rail__bar"
          viewBox="0 0 1000 64"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            ref={barMainRef}
            className="studio-rail__bar-main"
            d="M-10 12 Q500 68 1010 12"
            vectorEffect="non-scaling-stroke"
          />
          <path
            ref={barHiRef}
            className="studio-rail__bar-hi"
            d="M-10 9 Q500 65 1010 9"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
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
