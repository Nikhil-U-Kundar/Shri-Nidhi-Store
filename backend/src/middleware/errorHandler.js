import { HttpError, dbErrorMessage, isDbDown } from '../shared/errors.js';

/** The one place failures become responses. Express 5 forwards rejected async handlers here. */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }
  console.error(err);
  return res.status(isDbDown(err) ? 503 : 500).json({ message: dbErrorMessage(err) });
}
