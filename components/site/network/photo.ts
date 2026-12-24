/** Photo lue par le navigateur, cadrée en 4 × 5 : quatre octets par pixel. */
export type Photo = { width: number; height: number; pixels: Uint8ClampedArray };

export const PHOTO_WIDTH = 640;
export const PHOTO_HEIGHT = 800;
