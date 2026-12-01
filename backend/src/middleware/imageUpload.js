import express from 'express';
import { HttpError } from '../shared/errors.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Accept a raw image body (Content-Type: image/*) and expose it as req.image. */
export const imageUpload = [
  express.raw({ type: ALLOWED_TYPES, limit: MAX_IMAGE_BYTES }),
  (req, _res, next) => {
    const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
    if (!ALLOWED_TYPES.includes(contentType)) throw new HttpError(415, 'Upload a JPEG, PNG or WebP image');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new HttpError(400, 'The image is empty');
    req.image = { contentType, data: req.body };
    next();
  },
];
