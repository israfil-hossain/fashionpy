const COMMON_RULES = `Rules for the single image:
- Output exactly one image containing one single view.
- Portrait 1:2 image, 1024x2048 or larger, with a solid pure white (#FFFFFF) background. No alpha channel, no transparency, no checkerboard. The storefront rail renders portrait images at full height; square or landscape crops look small and are not used at full size.
- Only the garment and its hanger are visible against the white background. Nothing else is behind them.
- The garment fills about 85% of the frame height with even margins.
- Keep the exact colors, print, embroidery and design of the reference garment. Realistic fabric texture, soft even studio light, sharp edges.
- Keep the whole garment uncropped and unchanged.`

export const STUDIO_RAIL_IMAGE_PROMPTS = [
  {
    key: "side",
    title: "90-degree side image",
    prompt: `Create one standard Studio Rail hanging image of the garment in the reference photo.

View: exactly 90 degrees from straight-on - a true side profile with no part of the front visible. The garment hangs naturally with a relaxed drape.

Hardware: a plain wooden hanger with a straight top edge and a thin metal rod rising perfectly vertically from its center to the very top of the image. The rod is a straight line - no curved hook, no loop, no bend.

${COMMON_RULES}`,
  },
  {
    key: "front",
    title: "Front image",
    prompt: `Create one standard Studio Rail front image of the garment in the reference photo.

View: straight-on front, garment flat and facing the camera, centered, showing the full front print and pockets.

Hardware: the same plain wooden hanger with a straight top edge and a thin metal rod rising perfectly vertically from its center to the very top of the image. The rod is a straight line - no curved hook, no loop, no bend.

${COMMON_RULES}`,
  },
  {
    key: "back",
    title: "Back image",
    prompt: `Create one standard Studio Rail back image of the garment in the reference photo.

View: straight-on back, garment flat and centered, showing the entire back panel and seams.

Hardware: the same plain wooden hanger with a straight top edge and a thin metal rod rising perfectly vertically from its center to the very top of the image. The rod is a straight line - no curved hook, no loop, no bend.

${COMMON_RULES}`,
  },
] as const

export const STUDIO_RAIL_PROMPT_STEPS = [
  {
    title: "Generate",
    body:
      "Use the 90-degree, front and back prompts one at a time with the product photo. Generate three separate images with a solid white background - never one image containing all three views.",
  },
  {
    title: "Download",
    body:
      "Open each image in an image editor. Confirm the background is solid pure white (#FFFFFF) with no transparency, checkerboard or other colors. If it is not, regenerate that image.",
  },
  {
    title: "Upload",
    body: "Upload the three PNG files to Product media on the product.",
  },
  {
    title: "Assign",
    body:
      "Turn on Show in studio rail, then select: thumbnail = 90-degree side, front image = front, back image = back. Click Save.",
  },
  {
    title: "Check",
    body:
      "Open the storefront studio rail on desktop and mobile to confirm the rod is straight, the background is solid white and the garment hangs on the steel bar.",
  },
]
