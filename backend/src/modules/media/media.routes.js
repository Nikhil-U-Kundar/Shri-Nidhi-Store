import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import { imageUpload } from '../../middleware/imageUpload.js';
import * as media from './media.service.js';

const router = Router();
const owner = [requireAuth, requireAdmin];

function sendImage(res, image, cacheControl) {
  res.set('Content-Type', image.content_type);
  res.set('Cache-Control', cacheControl);
  res.send(image.data);
}

/** Public: the store's UPI payment QR code, shown to customers on their khata page. */
router.get('/store/payment-qr', async (_req, res) => {
  sendImage(res, await media.paymentQr(), 'public, max-age=300');
});

router.post('/admin/store/payment-qr', owner, imageUpload, async (req, res) => {
  await media.replacePaymentQr(req.image);
  res.status(201).json({ ok: true, url: '/api/store/payment-qr' });
});

/** Public: stored product photos never change, so browsers can cache them for good. */
router.get('/product-images/:id', async (req, res) => {
  sendImage(res, await media.productImage(req.params.id), 'public, max-age=31536000, immutable');
});

router.post('/admin/products/:id/image', owner, imageUpload, async (req, res) => {
  res.status(201).json({ imageUrl: await media.addProductImage(req.params.id, req.image) });
});

export default router;
