'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Image from 'next/image';

import LocalizedClientLink from '@/components/molecules/LocalizedLink/LocalizedLink';
import { useCartContext } from '@/components/providers';
import { useCartDrawer } from '@/components/providers/Cart/drawer';
import { listOffers } from '@/lib/data/offers';
import {
  getBuyboxWinner,
  getOfferAmount,
  getOfferStock,
  getVariantOffers,
  rankOffers,
  type StoreOffer
} from '@/lib/helpers/buybox';
import { captureFlySource, flyToCartThen } from '@/lib/helpers/fly-to-cart';
import { convertToLocale } from '@/lib/helpers/money';
import { buildAnalyticsItem, trackEvent } from '@/lib/analytics/track';
import {
  buildOptionGroups,
  findVariantForSelection,
  isSizeGroup,
  selectionOfVariant
} from '@/lib/helpers/product-options';
import type { ProductArcItem, ProductArcKind } from '@/types/product-arc';

const mod = (a: number, n: number) => ((a % n) + n) % n;
const pad = (value: number) => String(value).padStart(2, '0');

const GLOWS = ['#e5eadb', '#f3e3de', '#ececec', '#f1e4df', '#e2e2e2', '#f1ffc4', '#dfe5ff'];

const titleLines = (title: string): string[] => {
  const lines: string[] = [];
  for (const word of title.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length <= 9) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
};

type ArcMetrics = { W: number; H: number; mobile: boolean; iw: number; stepX: number; mediaH: number };

export const ProductArcClient = ({
  kind,
  items,
  locale
}: {
  kind: ProductArcKind;
  items: ProductArcItem[];
  locale: string;
}) => {
  const { addToCart, isAddingItem } = useCartContext();
  const { openDrawer } = useCartDrawer();

  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const arcPathRef = useRef<SVGPathElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bagRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const metricsRef = useRef<ArcMetrics>({ W: 0, H: 0, mobile: false, iw: 300, stepX: 200, mediaH: 140 });
  const curRef = useRef(0);
  const targetRef = useRef(0);
  const activeRef = useRef(0);
  const movedRef = useRef(false);
  const inViewRef = useRef(true);
  const wheelDrag = useRef<{ id: number; x: number; target: number } | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, Record<string, string>>>({});
  const [offersByProduct, setOffersByProduct] = useState<Record<string, StoreOffer[]>>({});
  const [toast, setToast] = useState<string | null>(null);

  const count = items.length;
  const activeItem = items[activeIndex] ?? items[0];

  const sizeGroup = useMemo(() => {
    if (kind !== 'shoes') return undefined;
    return buildOptionGroups(activeItem?.variants).find(isSizeGroup);
  }, [kind, activeItem]);

  const defaultSelection = useCallback(
    (item: ProductArcItem): Record<string, string> => {
      const selection = selectionOfVariant(item.variants?.[0]);
      if (kind === 'shoes') {
        const group = buildOptionGroups(item.variants).find(isSizeGroup);
        if (group) delete selection[group.key];
      }
      return selection;
    },
    [kind]
  );

  const selectedValues = useMemo(
    () =>
      activeItem
        ? { ...defaultSelection(activeItem), ...(selections[activeItem.id] ?? {}) }
        : {},
    [activeItem, defaultSelection, selections]
  );

  const selectedVariant = activeItem
    ? findVariantForSelection(activeItem.variants, selectedValues)
    : undefined;

  const offers = activeItem ? offersByProduct[activeItem.id] : undefined;
  const winner = selectedVariant && offers ? getBuyboxWinner(getVariantOffers(offers, selectedVariant.id)) : undefined;
  const winnerAmount = winner ? getOfferAmount(winner) : null;
  const stock = winner ? getOfferStock(winner) : 0;

  const showToast = useCallback((text: string) => {
    setToast(text);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!activeItem || offersByProduct[activeItem.id]) return;
    let cancelled = false;
    listOffers({ productId: activeItem.id, countryCode: locale, limit: 50 }).then(({ offers: fetched }) => {
      if (!cancelled) {
        setOffersByProduct(previous => ({ ...previous, [activeItem.id]: fetched as StoreOffer[] }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeItem, locale, offersByProduct]);

  useEffect(() => {
    if (!activeItem || !offers?.length) return;
    const stored = selections[activeItem.id] ?? {};
    const sizeKey = sizeGroup?.key;
    if (sizeKey && stored[sizeKey]) return;
    const current = selectedVariant;
    if (!current || getVariantOffers(offers, current.id).length > 0) return;
    const best = rankOffers(offers)[0];
    const bestVariant = activeItem.variants?.find(variant => variant.id === best?.variant_id);
    if (!bestVariant) return;
    const next = selectionOfVariant(bestVariant);
    if (sizeKey) delete next[sizeKey];
    setSelections(previous => ({ ...previous, [activeItem.id]: next }));
    // Only re-default once per offers load for this product.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id, offers]);

  const pos = useCallback((o: number, metrics: ArcMetrics) => {
    const { W, H, mobile, stepX } = metrics;
    return {
      x: W * 0.5 + o * stepX,
      y: H * (mobile ? 0.4 : 0.44) - o * H * (mobile ? 0.045 : 0.085) + o * o * H * (mobile ? 0.008 : 0.011)
    };
  }, []);

  const resize = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const W = root.clientWidth;
    const H = root.clientHeight;
    const mobile = W <= 720;
    const iw = mobile ? Math.min(W * 0.52, 280) : Math.min(W * 0.3, 340);
    const stepX = mobile ? W * 0.36 : W * 0.19;
    // Rendered media height before arc scaling (CSS aspect ratios):
    // shoes 320/150 at full item width, watches 58% width at 4/5.
    const mediaH = kind === 'watch' ? iw * 0.58 * (5 / 4) : iw * (150 / 320);
    const metrics: ArcMetrics = { W, H, mobile, iw, stepX, mediaH };
    metricsRef.current = metrics;

    itemRefs.current.forEach(el => {
      if (el) el.style.width = `${iw}px`;
    });

    const arcSvg = arcPathRef.current?.ownerSVGElement;
    if (arcSvg) arcSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    let d = '';
    for (let o = -5; o <= 5.01; o += 0.25) {
      const p = pos(o, metrics);
      d += `${o === -5 ? 'M' : 'L'}${p.x.toFixed(1)} ${(p.y + iw * 0.2).toFixed(1)}`;
    }
    arcPathRef.current?.setAttribute('d', d);

    const centre = pos(0, metrics);
    const spot = spotRef.current;
    if (spot) {
      const sd = iw * 1.5;
      spot.style.width = `${sd}px`;
      spot.style.height = `${sd}px`;
      spot.style.transform = `translate(${centre.x - sd / 2}px,${centre.y - sd / 2}px)`;
    }
    const tag = tagRef.current;
    if (tag) {
      // Anchor the price tag just below the centred (focused) product:
      // the centre item renders at scale 1.38 (0.95× on mobile).
      const centreScale = 1.38 * (mobile ? 0.95 : 1);
      const productBottom = centre.y + (mediaH * centreScale) / 2;
      tag.style.left = `${centre.x}px`;
      tag.style.top = `${productBottom + 14}px`;
    }
    if (glowRef.current) glowRef.current.style.top = `${centre.y}px`;
  }, [kind, pos]);

  const goTo = useCallback(
    (index: number) => {
      const base = Math.round(targetRef.current);
      let delta = index - mod(base, count);
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      targetRef.current = base + delta;
    },
    [count]
  );

  useEffect(() => {
    resize();
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => resize());
    observer.observe(root);
    return () => observer.disconnect();
  }, [resize]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        inViewRef.current = entry.isIntersecting;
      });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (inViewRef.current && curRef.current !== targetRef.current) {
        curRef.current += (targetRef.current - curRef.current) * 0.085;
        if (Math.abs(targetRef.current - curRef.current) < 0.0005) {
          curRef.current = targetRef.current;
        }
      }
      if (inViewRef.current) {
        const metrics = metricsRef.current;
        const cur = curRef.current;
        items.forEach((_item, i) => {
          const el = itemRefs.current[i];
          if (!el) return;
          const o = mod(i - cur + count / 2, count) - count / 2;
          const a = Math.abs(o);
          const p = pos(o, metrics);
          const s = (1.38 / (1 + 0.95 * a)) * (metrics.mobile ? 0.95 : 1);
          let opacity = a <= 1 ? 1 - 0.45 * a : Math.max(0, 0.55 - (a - 1) * 0.2);
          opacity *= Math.max(0, Math.min(1, (3.4 - a) * 1.5));
          el.style.transform = `translate3d(${p.x - metrics.iw / 2}px,${p.y - metrics.mediaH / 2}px,0) scale(${s}) rotate(${-o * 2.5}deg)`;
          el.style.opacity = opacity.toFixed(3);
          el.style.zIndex = String(100 - Math.round(a * 10));
          el.style.pointerEvents = opacity < 0.1 ? 'none' : 'auto';
          el.style.visibility = opacity < 0.01 ? 'hidden' : 'visible';
        });
        if (wheelRef.current) wheelRef.current.style.backgroundPositionX = `${-cur * 40}px`;
        const tag = tagRef.current;
        if (tag) {
          const centre = pos(0, metrics);
          const centreScale = 1.38 * (metrics.mobile ? 0.95 : 1);
          const productBottom = centre.y + (metrics.mediaH * centreScale) / 2;
          tag.style.left = `${centre.x}px`;
          tag.style.top = `${productBottom + 14}px`;
        }
        const nextActive = mod(Math.round(cur), count);
        if (nextActive !== activeRef.current) {
          activeRef.current = nextActive;
          setActiveIndex(nextActive);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count, items, pos]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let down = false;
    let x0 = 0;
    let t0 = 0;

    const onDown = (e: PointerEvent) => {
      down = true;
      movedRef.current = false;
      x0 = e.clientX;
      t0 = targetRef.current;
      stage.classList.add('product-arc__stage--drag');
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - x0;
      if (!movedRef.current && Math.abs(dx) > 5) {
        movedRef.current = true;
      }
      if (movedRef.current) {
        targetRef.current = t0 - dx / Math.max(1, metricsRef.current.stepX);
      }
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      stage.classList.remove('product-arc__stage--drag');
      targetRef.current = Math.round(targetRef.current);
      setTimeout(() => {
        movedRef.current = false;
      }, 0);
    };

    stage.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      stage.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let snapTimer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      targetRef.current += e.deltaX / 220;
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        targetRef.current = Math.round(targetRef.current);
      }, 120);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      root.removeEventListener('wheel', onWheel);
      clearTimeout(snapTimer);
    };
  }, []);

  useEffect(() => {
    const glow = glowRef.current;
    if (glow) {
      glow.style.background = `radial-gradient(closest-side, ${GLOWS[activeIndex % GLOWS.length]}, transparent)`;
    }
    tagRef.current?.animate(
      [
        { transform: 'translate(-50%, 10px) scale(0.9)', opacity: 0 },
        { transform: 'translate(-50%, 0)', opacity: 1 }
      ],
      { duration: 500, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    );
  }, [activeIndex]);

  const selectValue = (key: string, value: string) => {
    if (!activeItem) return;
    setSelections(previous => ({
      ...previous,
      [activeItem.id]: {
        ...defaultSelection(activeItem),
        ...(previous[activeItem.id] ?? {}),
        [key]: value
      }
    }));
  };

  const handleAddToBag = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!activeItem) return;
    if (kind === 'shoes' && sizeGroup && !selectedValues[sizeGroup.key]) {
      panelRef.current?.animate(
        [{ transform: 'none' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }],
        { duration: 350 }
      );
      showToast('Pick a size first');
      return;
    }
    if (!offers) {
      showToast('Loading availability…');
      return;
    }
    if (!winner || !selectedVariant) {
      showToast('Not available for this option');
      return;
    }
    if (stock <= 0) {
      showToast('Out of stock for this option');
      return;
    }

    const amount = winnerAmount ?? 0;
    const subtotal = winner.calculated_price?.calculated_amount_without_tax ?? amount;

    const source = captureFlySource({
      imageUrl: activeItem.thumbnail,
      imageElement: itemRefs.current[activeIndex],
      fromElement: event.currentTarget
    });
    flyToCartThen(source, () => {
      bagRef.current?.animate([{ transform: 'none' }, { transform: 'scale(1.04)' }, { transform: 'none' }], {
        duration: 500
      });
      openDrawer();
    });

    trackEvent('add_to_cart', {
      currency: winner.calculated_price?.currency_code || 'bdt',
      value: amount,
      items: [
        buildAnalyticsItem({
          id: activeItem.id,
          name: activeItem.title,
          price: amount,
          quantity: 1,
          variant: selectedVariant.title || undefined
        })
      ]
    });

    void addToCart({
      offerId: winner.id,
      quantity: 1,
      countryCode: locale,
      optimisticItem: {
        currencyCode: winner.calculated_price?.currency_code || 'bdt',
        item: {
          thumbnail: activeItem.thumbnail || '',
          product_title: activeItem.title,
          quantity: 1,
          subtotal,
          total: amount,
          tax_total: amount - subtotal,
          variant_id: selectedVariant.id,
          product_id: activeItem.id,
          metadata: { offer_id: winner.id }
        }
      }
    })
      .then(() => showToast(`${activeItem.title} added to bag`))
      .catch(() => showToast('Could not add this item to the bag'));
  };

  if (!activeItem) return null;

  const optionGroups = buildOptionGroups(activeItem.variants);
  const swatchGroup = optionGroups.find(group => !isSizeGroup(group));
  const panelGroups =
    kind === 'watch' ? optionGroups : optionGroups.filter(group => !isSizeGroup(group) || !sizeGroup);
  const displayPrice =
    winnerAmount !== null && winner
      ? convertToLocale({
          amount: winnerAmount,
          currency_code: winner.calculated_price?.currency_code || 'bdt'
        })
      : activeItem.price;
  const displayOriginal =
    winnerAmount !== null && winner
      ? winner.calculated_price?.original_amount != null &&
        winner.calculated_price.original_amount !== winnerAmount
        ? convertToLocale({
            amount: winner.calculated_price.original_amount,
            currency_code: winner.calculated_price.currency_code || 'bdt'
          })
        : undefined
      : activeItem.originalPrice;
  const bagLabel = !offers
    ? 'ADD TO BAG'
    : !winner
      ? 'NOT AVAILABLE'
      : stock > 0
        ? 'ADD TO BAG'
        : 'OUT OF STOCK';

  const headingId = `product-arc-${kind}-heading`;

  return (
    <>
      <section
        ref={rootRef}
        className="product-arc"
        data-kind={kind}
        aria-label={kind === 'shoes' ? 'Featured shoes' : 'Featured watches'}
        aria-labelledby={headingId}
        onKeyDown={e => {
          if (e.key === 'ArrowRight') goTo(mod(Math.round(targetRef.current), count) + 1);
          if (e.key === 'ArrowLeft') goTo(mod(Math.round(targetRef.current), count) - 1);
        }}
      >
        <div ref={glowRef} className="product-arc__glow" aria-hidden="true" />
        <svg className="product-arc__arc" aria-hidden="true">
          <path ref={arcPathRef} d="" />
        </svg>

        <div className="product-arc__info">
          <div className="product-arc__count">
            {pad(activeIndex + 1)} / {pad(count)}
          </div>
          <h2 id={headingId} className="product-arc__title" aria-live="polite">
            {titleLines(activeItem.title).map((line, i) => (
              <span key={`${activeItem.id}-${i}`} className="product-arc__title-line">
                <span>{line}</span>
              </span>
            ))}
          </h2>
          {activeItem.handle && (
            <LocalizedClientLink href={`/products/${activeItem.handle}`} className="product-arc__more">
              View details →
            </LocalizedClientLink>
          )}
        </div>

        <div ref={stageRef} className="product-arc__stage">
          <div ref={spotRef} className="product-arc__spot" aria-hidden="true" />
          {items.map((item, i) => (
            <div
              key={item.id}
              ref={el => {
                itemRefs.current[i] = el;
              }}
              className={i === activeIndex ? 'product-arc__item product-arc__item--on' : 'product-arc__item'}
              onClick={() => {
                if (!movedRef.current) goTo(i);
              }}
              role="button"
              tabIndex={-1}
              aria-label={item.title}
            >
              <div className="product-arc__bob">
                {item.thumbnail && (
                  <div className={kind === 'watch' ? 'product-arc__media product-arc__media--watch' : 'product-arc__media'}>
                    <Image
                      src={decodeURIComponent(item.thumbnail)}
                      alt={item.title}
                      fill
                      sizes="(min-width: 768px) 30vw, 52vw"
                      className="product-arc__image"
                      priority={i === 0}
                      draggable={false}
                    />
                  </div>
                )}
              </div>
              <div className="product-arc__shadow" aria-hidden="true" />
            </div>
          ))}
        </div>

        <div ref={tagRef} className="product-arc__tag">
          <b>{displayPrice}</b>
          {displayOriginal && displayOriginal !== displayPrice && (
            <s className="product-arc__original">{displayOriginal}</s>
          )}
          {kind === 'shoes' && swatchGroup && (
            <div className="product-arc__swatches">
              {swatchGroup.values.map(value => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${swatchGroup.title}: ${value}`}
                  title={value}
                  className={
                    selectedValues[swatchGroup.key] === value
                      ? 'product-arc__swatch product-arc__swatch--sel'
                      : 'product-arc__swatch'
                  }
                  onClick={() => selectValue(swatchGroup.key, value)}
                />
              ))}
            </div>
          )}
        </div>

        <div ref={panelRef} className="product-arc__panel">
          {kind === 'shoes' && sizeGroup ? (
            <>
              <div className="product-arc__cap">{sizeGroup.title.toUpperCase()}</div>
              <div className="product-arc__grid" role="radiogroup" aria-label={sizeGroup.title}>
                {sizeGroup.values.map(value => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selectedValues[sizeGroup.key] === value}
                    className={
                      selectedValues[sizeGroup.key] === value
                        ? 'product-arc__size product-arc__size--sel'
                        : 'product-arc__size'
                    }
                    onClick={() => selectValue(sizeGroup.key, value)}
                  >
                    <span>{value}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            panelGroups.map(group => (
              <div key={group.key} className="product-arc__group">
                <div className="product-arc__cap">{group.title.toUpperCase()}</div>
                <div className="product-arc__pills" role="radiogroup" aria-label={group.title}>
                  {group.values.map(value => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selectedValues[group.key] === value}
                      className={
                        selectedValues[group.key] === value
                          ? 'product-arc__pill product-arc__pill--sel'
                          : 'product-arc__pill'
                      }
                      onClick={() => selectValue(group.key, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
          <button
            ref={bagRef}
            type="button"
            className="product-arc__bag"
            onClick={handleAddToBag}
            disabled={isAddingItem}
          >
            {isAddingItem ? 'ADDING…' : bagLabel}
          </button>
        </div>

        <div className="product-arc__rail">
          <div className="product-arc__dot" aria-hidden="true" />
          <div className="product-arc__rail-row">
            <span>01</span>
            <div
              ref={wheelRef}
              className="product-arc__wheel"
              tabIndex={0}
              role="slider"
              aria-label={kind === 'shoes' ? 'Browse shoes' : 'Browse watches'}
              aria-valuemin={1}
              aria-valuemax={count}
              aria-valuenow={activeIndex + 1}
              onPointerDown={e => {
                wheelDrag.current = { id: e.pointerId, x: e.clientX, target: targetRef.current };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={e => {
                if (wheelDrag.current?.id === e.pointerId) {
                  targetRef.current = wheelDrag.current.target - (e.clientX - wheelDrag.current.x) / 40;
                }
              }}
              onPointerUp={() => {
                wheelDrag.current = null;
                targetRef.current = Math.round(targetRef.current);
              }}
              onPointerCancel={() => {
                wheelDrag.current = null;
                targetRef.current = Math.round(targetRef.current);
              }}
            />
            <span>{pad(count)}</span>
          </div>
          <div className="product-arc__rail-label">DRAG THE WHEEL</div>
        </div>
      </section>

      <div className={toast ? 'product-arc__toast product-arc__toast--show' : 'product-arc__toast'} role="status">
        {toast}
      </div>
    </>
  );
};
