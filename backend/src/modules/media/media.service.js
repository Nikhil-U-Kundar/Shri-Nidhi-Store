import * as media from './media.repository.js';
import * as products from '../catalog/products.repository.js';
import { HttpError } from '../../shared/errors.js';

const QR_KEY = 'payment_qr';

export async function paymentQr() {
  const image = await media.findStoreImage(QR_KEY);
  if (!image) throw new HttpError(404, 'Payment QR has not been uploaded yet');
  return image;
}

export async function replacePaymentQr(image) {
  await media.saveStoreImage(QR_KEY, image);
}

export async function productImage(id) {
  const image = await media.findProductImage(id);
  if (!image) throw new HttpError(404, 'Image not found');
  return image;
}

export async function addProductImage(productId, image) {
  if (!(await products.findById(productId))) throw new HttpError(404, 'Product not found');
  const imageUrl = `/api/product-images/${await media.insertProductImage(productId, image)}`;
  await products.setImageUrl(productId, imageUrl);
  return imageUrl;
}
