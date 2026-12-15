export interface FlyToCartSource {
  imageUrl: string;
  rect: { top: number; left: number; width: number; height: number };
}

interface CaptureFlySourceOptions {
  imageUrl?: string | null;
  /** Explicit product image (element or a container holding one). */
  imageElement?: Element | null;
  /** Clicked button — used to locate the nearest product image and as fallback rect. */
  fromElement?: HTMLElement | null;
}

const SCOPE_SELECTOR =
  '[data-testid="offer-card"], .studio-qv__panel, .studio-rail__slide';

const decode = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

/**
 * Snapshots the product image + its on-screen rect. Call this synchronously
 * in the click handler, before any close/unmount removes the source from
 * the DOM — the returned rect is plain numbers, so it stays valid after.
 */
export function captureFlySource({
  imageUrl,
  imageElement,
  fromElement
}: CaptureFlySourceOptions = {}): FlyToCartSource | null {
  let img: HTMLImageElement | null =
    imageElement instanceof HTMLImageElement
      ? imageElement
      : imageElement?.querySelector?.("img") ?? null;

  if (!img && fromElement) {
    const scope = fromElement.closest(SCOPE_SELECTOR) as HTMLElement | null;
    img = scope?.querySelector("img") ?? null;
  }

  const src = img?.currentSrc || img?.src || imageUrl || "";
  const rectSource = img ?? fromElement;
  const rect = rectSource?.getBoundingClientRect();

  if (!rect || rect.width === 0 || rect.height === 0) return null;
  if (!src && !img) return null;

  return {
    imageUrl: decode(src || imageUrl || ""),
    rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
  };
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Animates a clone of the product image from `source` into the header cart
 * button, then pulses the button. Resolves immediately when the animation
 * can't run (no bag target, reduced motion, no WAAPI) so callers can simply
 * chain the drawer opening off the returned promise.
 */
export function flyToCart(source: FlyToCartSource | null): Promise<void> {
  if (!source?.imageUrl || typeof document === "undefined") {
    return Promise.resolve();
  }
  if (prefersReducedMotion()) return Promise.resolve();

  const target = document.querySelector<HTMLElement>(
    '[data-testid="header-cart-button"]'
  );
  const targetRect = target?.getBoundingClientRect();
  if (!target || !targetRect || targetRect.width === 0) {
    return Promise.resolve();
  }

  const { rect } = source;
  const size = Math.min(Math.max(rect.width, 48), 240);
  const startLeft = rect.left + rect.width / 2 - size / 2;
  const startTop = rect.top + rect.height / 2 - size / 2;
  const dx =
    targetRect.left + targetRect.width / 2 - (startLeft + size / 2);
  const dy =
    targetRect.top + targetRect.height / 2 - (startTop + size / 2);

  const clone = document.createElement("img");
  clone.src = source.imageUrl;
  clone.alt = "";
  clone.setAttribute("aria-hidden", "true");
  clone.style.cssText = [
    "position:fixed",
    `left:${startLeft}px`,
    `top:${startTop}px`,
    `width:${size}px`,
    `height:${size}px`,
    "object-fit:cover",
    "border-radius:12px",
    "box-shadow:0 12px 32px rgba(0,0,0,0.28)",
    "pointer-events:none",
    "z-index:9999",
    "margin:0"
  ].join(";");

  document.body.appendChild(clone);

  return new Promise<void>(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safety);
      clone.remove();
      target.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.25)" },
          { transform: "scale(1)" }
        ],
        { duration: 300, easing: "ease-out" }
      );
      resolve();
    };

    const animation = clone.animate(
      [
        {
          transform: "translate(0px, 0px) scale(1) rotate(0deg)",
          opacity: 1,
          borderRadius: "12px"
        },
        {
          transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(0.45) rotate(6deg)`,
          opacity: 1,
          borderRadius: "24px",
          offset: 0.55
        },
        {
          transform: `translate(${dx}px, ${dy}px) scale(0.08) rotate(0deg)`,
          opacity: 0.25,
          borderRadius: "50%"
        }
      ],
      { duration: 650, easing: "cubic-bezier(.22,.8,.24,1)", fill: "forwards" }
    );

    animation.onfinish = finish;
    animation.oncancel = finish;
    const safety = window.setTimeout(finish, 950);
  });
}

/** Runs `callback` when the fly animation lands (or immediately-ish as a fallback). */
export function flyToCartThen(
  source: FlyToCartSource | null,
  callback: () => void
): void {
  let called = false;
  const run = () => {
    if (called) return;
    called = true;
    callback();
  };
  void flyToCart(source).then(run);
  window.setTimeout(run, 950);
}
