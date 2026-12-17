import sharp from "sharp";
import {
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
