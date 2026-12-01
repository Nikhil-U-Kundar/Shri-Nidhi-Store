import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import * as catalog from './catalog.service.js';

const router = Router();
const owner = [requireAuth, requireAdmin];

router.get('/categories', async (_req, res) => {
  res.json({ categories: await catalog.listCategories() });
});

router.get('/products', async (req, res) => {
  const products = await catalog.listProducts({
    q: String(req.query.q || '').trim(),
    category: String(req.query.category || '').trim(),
    visibleOnly: String(req.query.visible || '') === 'true',
    lowStock: String(req.query.lowStock || '') === 'true',
  });
  res.json({ products });
});

router.get('/admin/catalog/summary', owner, async (_req, res) => {
  res.json(await catalog.summary());
});

router.post('/admin/products', owner, async (req, res) => {
  res.status(201).json({ product: await catalog.createProduct(req.body) });
});

router.patch('/admin/products/:id', owner, async (req, res) => {
  res.json({ product: await catalog.updateProduct(req.params.id, req.body) });
});

router.post('/admin/products/:id/stock', owner, async (req, res) => {
  res.json({ product: await catalog.adjustStock(req.params.id, req.body, req.user.id) });
});

router.get('/admin/products/:id/stock-logs', owner, async (req, res) => {
  res.json({ logs: await catalog.stockLogs(req.params.id) });
});

router.delete('/admin/products/:id', owner, async (req, res) => {
  await catalog.deleteProduct(req.params.id);
  res.json({ ok: true });
});

export default router;
