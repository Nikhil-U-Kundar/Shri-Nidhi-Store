/** A failure with the HTTP status the client should see. Services throw it; the error handler answers. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const UNREACHABLE = ['EACCES', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNRESET'];

export const isDbDown = (err) => UNREACHABLE.includes(err?.code);

export function dbErrorMessage(err) {
  const code = err?.code || '';
  if (isDbDown(err) || code === '57P01') {
    return 'Database connection failed. PostgreSQL is not reachable from this server.';
  }
  if (code === '28P01' || code === '28000') {
    return 'Database login failed. Check the database user and password.';
  }
  if (code === '3D000') {
    return 'Database not found on the server.';
  }
  return err?.message || 'Database error';
}
