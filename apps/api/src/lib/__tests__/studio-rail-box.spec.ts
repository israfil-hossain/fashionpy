import sharp from "sharp";
import {
  buildCutoutFromBuffer,
  collectStudioRailCutouts,
  readStudioRailBox,
  trimBoxFromBuffer,
} from "../studio-rail-box";

const makeCanvas = async (
  width: number,
  height: number,
  rect?: { left: number; top: number; width: number; height: number }
): Promise<Buffer> => {
  const canvas = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#ffffff",
    },
  });

  if (!rect) {
    return canvas.png().toBuffer();
  }

  const garment = await sharp({
    create: {
      width: rect.width,
      height: rect.height,
      channels: 3,
      background: "#c0392b",
    },
  })
    .png()
    .toBuffer();

  return canvas
    .composite([{ input: garment, left: rect.left, top: rect.top }])
    .png()
    .toBuffer();
};

describe("trimBoxFromBuffer", () => {
  it("returns the garment bounds as fractions of the photo", async () => {
    const buffer = await makeCanvas(400, 400, {
      left: 100,
      top: 50,
      width: 200,
      height: 300,
    });

    const box = await trimBoxFromBuffer(buffer);

    expect(box).not.toBeNull();
    expect(box!.x).toBeCloseTo(0.25, 1);
    expect(box!.y).toBeCloseTo(0.125, 1);
    expect(box!.w).toBeCloseTo(0.5, 1);
    expect(box!.h).toBeCloseTo(0.75, 1);
    expect(box!.ar).toBeCloseTo(2 / 3, 1);
  });

  it("keeps the garment aspect for a tall portrait crop", async () => {
    const buffer = await makeCanvas(1024, 1024, {
      left: 360,
      top: 60,
      width: 300,
      height: 900,
    });

    const box = await trimBoxFromBuffer(buffer);

    expect(box).not.toBeNull();
    expect(box!.ar).toBeCloseTo(1 / 3, 1);
    expect(box!.h).toBeGreaterThan(0.85);
    expect(box!.w).toBeLessThan(0.35);
  });

  it("returns null when the photo is only background", async () => {
    const buffer = await makeCanvas(256, 256);
    expect(await trimBoxFromBuffer(buffer)).toBeNull();
  });

  it("returns null instead of throwing on a broken buffer", async () => {
    expect(await trimBoxFromBuffer(Buffer.from("not an image"))).toBeNull();
  });
});

describe("readStudioRailBox", () => {
  it("accepts a stored box", () => {
    expect(readStudioRailBox({ x: 0.1, y: 0.2, w: 0.3, h: 0.6, ar: 0.5 })).toEqual({
      x: 0.1,
      y: 0.2,
      w: 0.3,
      h: 0.6,
      ar: 0.5,
    });
  });

  it("rejects malformed values", () => {
    expect(readStudioRailBox(null)).toBeNull();
    expect(readStudioRailBox({ x: 0, y: 0, w: 0, h: 1, ar: 1 })).toBeNull();
    expect(readStudioRailBox({ x: 0.5, y: 0, w: 0.8, h: 1, ar: 1 })).toBeNull();
    expect(readStudioRailBox({ x: "a", y: 0, w: 1, h: 1, ar: 1 })).toBeNull();
  });
});

describe("collectStudioRailBoxes", () => {
  it("keeps stored boxes and reports no change", async () => {
    const { collectStudioRailBoxes } = await import("../studio-rail-box");
    const url = "https://cdn.example.com/rail.png";
    const result = await collectStudioRailBoxes(
      { studio_rail_boxes: { [url]: { x: 0.1, y: 0.1, w: 0.2, h: 0.8, ar: 0.25 } } },
      [url]
    );
    expect(result.changed).toBe(false);
    expect(result.computed).toBe(0);
    expect(result.boxes[url]).toEqual({ x: 0.1, y: 0.1, w: 0.2, h: 0.8, ar: 0.25 });
  });

  it("does not report a change when a new image cannot be fetched", async () => {
    const { collectStudioRailBoxes } = await import("../studio-rail-box");
    const result = await collectStudioRailBoxes({}, [
      "http://127.0.0.1:9/unreachable.png",
    ]);
    expect(result.changed).toBe(false);
    expect(result.computed).toBe(1);
    expect(result.boxes).toEqual({});
  });

  it("drops boxes for images no longer selected", async () => {
    const { collectStudioRailBoxes } = await import("../studio-rail-box");
    const result = await collectStudioRailBoxes(
      {
        studio_rail_boxes: {
          "https://cdn.example.com/old.png": { x: 0, y: 0, w: 1, h: 1, ar: 1 },
        },
      },
      []
    );
    expect(result.changed).toBe(true);
    expect(result.boxes).toEqual({});
  });
});

describe("buildCutoutFromBuffer", () => {
  const solid = async (width: number, height: number, color: string) =>
    sharp({
      create: { width, height, channels: 3, background: color },
    })
      .png()
      .toBuffer();

  const alphaAt = async (buffer: Buffer, x: number, y: number) => {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    return data[(y * info.width + x) * info.channels + 3];
  };

  it("keys the backdrop to transparent and crops to the garment box", async () => {
    const base = await makeCanvas(400, 400, {
      left: 100,
      top: 50,
      width: 200,
      height: 300,
    });
    // Backdrop notch inside the garment's bounding box.
    const notch = await solid(80, 80, "#ffffff");
    const buffer = await sharp(base)
      .composite([{ input: notch, left: 100, top: 50 }])
      .png()
      .toBuffer();

    const cutout = await buildCutoutFromBuffer(buffer);

    expect(cutout).not.toBeNull();
    const metadata = await sharp(cutout!.buffer).metadata();
    expect(metadata.width).toBeGreaterThanOrEqual(195);
    expect(metadata.width).toBeLessThanOrEqual(205);
    expect(metadata.height).toBeGreaterThanOrEqual(295);
    expect(metadata.height).toBeLessThanOrEqual(305);
    // Garment centre stays opaque; the backdrop notch in the crop is clear.
    expect(await alphaAt(cutout!.buffer, 120, 180)).toBe(255);
    expect(await alphaAt(cutout!.buffer, 2, 2)).toBe(0);
  });

  it("keeps white enclosed by the garment opaque", async () => {
    const base = await makeCanvas(400, 400, {
      left: 100,
      top: 50,
      width: 200,
      height: 300,
    });
    const hole = await solid(60, 60, "#ffffff");
    const buffer = await sharp(base)
      .composite([{ input: hole, left: 170, top: 170 }])
      .png()
      .toBuffer();

    const cutout = await buildCutoutFromBuffer(buffer);

    expect(cutout).not.toBeNull();
    // Hole centre maps into the crop at (200-100, 200-50).
    expect(await alphaAt(cutout!.buffer, 100, 150)).toBe(255);
  });

  it("keeps a near-white garment body opaque", async () => {
    // Garment #e8e8e8 on #ffffff (diff 23): detected by the box scan
    // (tolerance 16) and above the cutout tolerance (16), so the flood
    // fill stops at the garment boundary and the interior stays opaque.
    const garment = await solid(200, 300, "#e8e8e8");
    const buffer = await sharp({
      create: { width: 400, height: 400, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: garment, left: 100, top: 50 }])
      .png()
      .toBuffer();

    const cutout = await buildCutoutFromBuffer(buffer);

    expect(cutout).not.toBeNull();
    expect(await alphaAt(cutout!.buffer, 100, 150)).toBe(255);
  });

  it("returns null when the border is not a solid backdrop", async () => {
    const right = await solid(200, 400, "#000000");
    const garment = await solid(100, 200, "#c0392b");
    const buffer = await sharp({
      create: { width: 400, height: 400, channels: 3, background: "#ffffff" },
    })
      .composite([
        { input: right, left: 200, top: 0 },
        { input: garment, left: 150, top: 100 },
      ])
      .png()
      .toBuffer();

    expect(await buildCutoutFromBuffer(buffer)).toBeNull();
  });

  it("returns null instead of throwing on a broken buffer", async () => {
    expect(await buildCutoutFromBuffer(Buffer.from("not an image"))).toBeNull();
  });
});

describe("collectStudioRailCutouts", () => {
  it("keeps stored cutouts and reports no change", async () => {
    const url = "https://cdn.example.com/rail.png";
    const result = await collectStudioRailCutouts(
      { studio_rail_cutouts: { [url]: "https://cdn.example.com/cut.webp" } },
      [url],
      async () => null
    );
    expect(result.changed).toBe(false);
    expect(result.computed).toBe(0);
    expect(result.cutouts[url]).toBe("https://cdn.example.com/cut.webp");
  });

  it("does not report a change when a new image cannot be fetched", async () => {
    const result = await collectStudioRailCutouts(
      {},
      ["http://127.0.0.1:9/unreachable.png"],
      async () => "https://cdn.example.com/unused.webp"
    );
    expect(result.changed).toBe(false);
    expect(result.computed).toBe(1);
    expect(result.cutouts).toEqual({});
  });
});

describe("railImageUrlsForProduct", () => {
  it("covers dedicated rail images, the thumbnail and up to four gallery images", async () => {
    const { railImageUrlsForProduct } = await import("../studio-rail-box");
    const urls = railImageUrlsForProduct({
      metadata: { studio_rail_thumbnail: "https://x/dedicated.png" },
      thumbnail: "https://x/thumb.png",
      images: [
        { url: "https://x/1.png" },
        { url: "https://x/2.png" },
        { url: "https://x/thumb.png" },
        { url: "https://x/3.png" },
        { url: "https://x/4.png" },
        { url: "https://x/5.png" },
      ],
    });

    expect(urls).toEqual([
      "https://x/dedicated.png",
      "https://x/thumb.png",
      "https://x/1.png",
      "https://x/2.png",
      "https://x/3.png",
      "https://x/4.png",
    ]);
  });

  it("returns nothing for a product without images", async () => {
    const { railImageUrlsForProduct } = await import("../studio-rail-box");
    expect(railImageUrlsForProduct({ metadata: {}, thumbnail: null })).toEqual([]);
  });
});
