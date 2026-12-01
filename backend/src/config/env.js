/** Settings read from the environment. Functions, so values are read after dotenv has loaded. */
export const jwtSecret = () => process.env.JWT_SECRET || 'shri_nidhi_store_secret';
export const port = () => process.env.PORT || 5000;
export const shopOwnerName = () => process.env.SHOP_OWNER_NAME || 'Mallika';
export const shopOwnerPhone = () => process.env.SHOP_OWNER_PHONE || '8970128830';

/** Razorpay keys. Online payment stays off until both the key id and secret are set. */
export const razorpay = () => ({
  keyId: process.env.RAZORPAY_KEY_ID || '',
  keySecret: process.env.RAZORPAY_KEY_SECRET || '',
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
});
