import {
  classifyStudioRailProduct,
  railFaceUrls,
  studioRailTabLabel,
} from "../studio-rail-coverage";

const box = (ar: number) => ({ x: 0.1, y: 0.05, w: 0.4, h: 0.85, ar });

describe("railFaceUrls", () => {
  it("prefers dedicated metadata images", () => {
    const faces = railFaceUrls({
      metadata: {
        studio_rail_thumbnail: "https://x/side.png",
        studio_rail_front_image: "https://x/front.png",
        studio_rail_back_image: "https://x/back.png",
      },
      thumbnail: "https://x/thumb.png",
      images: [{ url: "https://x/1.png" }],
    });
    expect(faces).toEqual({
      back: "https://x/side.png",
      front: "https://x/front.png",
      backView: "https://x/back.png",
    });
  });

  it("falls back to gallery images like the storefront", () => {
    const faces = railFaceUrls({
      metadata: {},
      thumbnail: "https://x/thumb.png",
      images: [{ url: "https://x/1.png" }, { url: "https://x/2.png" }],
    });
    expect(faces.back).toBe("https://x/thumb.png");
    expect(faces.front).toBe("https://x/1.png");
    expect(faces.backView).toBe("https://x/2.png");
  });

  it("returns nulls without any image", () => {
    expect(railFaceUrls({ metadata: {}, thumbnail: null })).toEqual({
      back: null,
      front: null,
      backView: null,
    });
  });
});

describe("classifyStudioRailProduct", () => {
  it("marks a fully dedicated product as dedicated", () => {
    const coverage = classifyStudioRailProduct({
      metadata: {
        studio_rail_thumbnail: "https://x/side.png",
        studio_rail_front_image: "https://x/front.png",
        studio_rail_back_image: "https://x/back.png",
        studio_rail_boxes: {
          "https://x/side.png": box(0.42),
          "https://x/front.png": box(0.46),
        },
        studio_rail_cutouts: {
          "https://x/side.png": "https://cdn/side.webp",
          "https://x/front.png": "https://cdn/front.webp",
        },
      },
      thumbnail: "https://x/thumb.png",
      images: [],
    });

    expect(coverage.status).toBe("dedicated");
    expect(coverage.back).toEqual({
      url: "https://x/side.png",
      dedicated: true,
      ar: 0.42,
      cutout: true,
    });
    expect(coverage.missing).toEqual([]);
  });

  it("marks a product with only gallery photos as gallery-fallback", () => {
    const coverage = classifyStudioRailProduct({
      metadata: {
        studio_rail_boxes: { "https://x/thumb.png": box(2.1) },
        studio_rail_cutouts: { "https://x/thumb.png": "https://cdn/t.webp" },
      },
      thumbnail: "https://x/thumb.png",
      images: [{ url: "https://x/1.png" }],
    });

    expect(coverage.status).toBe("gallery-fallback");
    expect(coverage.back.dedicated).toBe(false);
    expect(coverage.back.ar).toBe(2.1);
    expect(coverage.missing).toContain("dedicated side image");
    expect(coverage.missing).toContain("dedicated front image");
  });

  it("marks a half-assigned product as partial with the gaps listed", () => {
    const coverage = classifyStudioRailProduct({
      metadata: {
        studio_rail_thumbnail: "https://x/side.png",
        studio_rail_boxes: { "https://x/side.png": box(0.4) },
      },
      thumbnail: "https://x/thumb.png",
      images: [{ url: "https://x/1.png" }],
    });

    expect(coverage.status).toBe("partial");
    expect(coverage.missing).toContain("dedicated front image");
    expect(coverage.missing).toContain("side cutout");
    expect(coverage.missing).not.toContain("dedicated side image");
  });
});

describe("studioRailTabLabel", () => {
  const borka = {
    id: "cat_borka",
    handle: "borka-abaya",
    name: "Borka & Abaya",
    metadata: { show_in_studio_rail: true },
  };
  const women = { id: "cat_women", handle: "women", name: "Women" };
  const dresses = {
    id: "cat_dresses",
    handle: "dresses",
    name: "Dresses",
    parent_category_id: "cat_borka",
  };

  it("uses the flagged ancestor as the tab", () => {
    expect(studioRailTabLabel([dresses], [borka, dresses])).toBe(
      "Borka & Abaya"
    );
  });

  it("uses legacy Men/Women/Baby matches", () => {
    expect(studioRailTabLabel([women], [women])).toBe("women");
  });

  it("falls back to the product category name", () => {
    expect(
      studioRailTabLabel(
        [{ id: "c1", handle: "shoes", name: "Shoes" }],
        []
      )
    ).toBe("Shoes");
    expect(studioRailTabLabel([], [])).toBe("uncategorised");
  });
});
