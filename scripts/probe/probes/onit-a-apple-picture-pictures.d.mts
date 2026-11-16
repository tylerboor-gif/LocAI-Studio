export interface TestPicture { readonly id: string; readonly label: string; readonly question: string; readonly expected: readonly RegExp[] }
export const PICTURE_SIZE: number;
export const PICTURES: readonly TestPicture[];
export function answerHits(picture: TestPicture, text: unknown): boolean;
export function encodePalettePng(px: Uint8Array, width: number, height: number, palette: number[][]): Uint8Array;
export function pngOf(id: string): Uint8Array;
export function base64Of(bytes: Uint8Array): string;
export function pictureImage(id: string): { base64: string; mime: 'image/png' };
