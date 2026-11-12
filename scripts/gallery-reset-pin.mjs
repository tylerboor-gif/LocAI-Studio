#!/usr/bin/env node
// npm run gallery:reset-pin — removes the Gallery PIN on this Mac (v6.8.7.1 D6). Run it from the LocAI folder.
// The Gallery is a privacy screen, not encryption: removing the PIN shows the Gallery again after a reload.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGalleryPinStore, galleryPinFileFor } from './tai-store/gallery-pin.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = galleryPinFileFor(root);
const had = existsSync(file);
createGalleryPinStore({ file }).clear();
console.log(had ? 'Gallery PIN removed. Reload LocAI; the Gallery opens without a PIN until you set a new one.' : 'No Gallery PIN was set. Nothing changed.');
