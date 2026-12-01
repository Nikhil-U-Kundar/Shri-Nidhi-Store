// Local dev servers can start on any port (Vite moves to 5174 etc. when 5173 is busy).
const LOCAL_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function corsOptions() {
  const allowed = [
    process.env.FRONTEND_URL,
    'http://localhost:5173',
    'https://shri-nidhi-store.vercel.app',
  ].filter(Boolean);

  return {
    origin(origin, callback) {
      callback(null, !origin || allowed.includes(origin) || LOCAL_DEV_ORIGIN.test(origin));
    },
    credentials: true,
  };
}
