export default () => ({
  port: Number.parseInt(process.env.PORT || '8000', 10),
  app: {
    publicUrl: process.env.PUBLIC_APP_URL || process.env.PAYOS_FRONTEND_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'),
  },
  database: {
    url: process.env.DATABASE_URL,
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.DB_PORT || '3306', 10),
    username: process.env.DB_USERNAME || 'thongvan',
    password: process.env.DB_PASSWORD || 'thongvan',
    name: process.env.DB_DATABASE || 'thongvan',
  },
  assistant: {
    // Trợ lý AI chỉ bật khi có khóa; nếu không, /api/assistant/chat chạy chế độ tra cứu database.
    enabled: process.env.ASSISTANT_AI_ENABLED !== 'false' && Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    model: process.env.ASSISTANT_MODEL || 'claude-opus-5-5',
    effort: ['low', 'medium', 'high'].includes(process.env.ASSISTANT_EFFORT || '') ? process.env.ASSISTANT_EFFORT : 'low',
  },
  warranty: { contact: process.env.WARRANTY_CONTACT || '' },
  shipping: {
    fee: Number.parseInt(process.env.SHIPPING_FEE || '150000', 10),
    freeFrom: Number.parseInt(process.env.FREE_SHIP_FROM || '5000000', 10),
  },
  payment: {
    bankName: process.env.BANK_NAME || '',
    accountName: process.env.BANK_ACCOUNT_NAME || '',
    accountNumber: process.env.BANK_ACCOUNT_NUMBER || '',
    transferContentPrefix: process.env.BANK_TRANSFER_CONTENT_PREFIX || 'THONGVAN',
  },
  payos: { clientId: process.env.PAYOS_CLIENT_ID || '', apiKey: process.env.PAYOS_API_KEY || '', checksumKey: process.env.PAYOS_CHECKSUM_KEY || '', frontendUrl: process.env.PAYOS_FRONTEND_URL || '' },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    productsFolder: process.env.CLOUDINARY_PRODUCTS_FOLDER || 'thong-van/products',
  },
  corsOrigins: process.env.CORS_ORIGINS === '*'
    ? true
    : (process.env.CORS_ORIGINS || 'http://localhost:3000')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
  optimization: {
    orsApiKey: process.env.ORS_API_KEY || '',
    dayStart: process.env.DELIVERY_DAY_START || '08:00',
    dayEnd: process.env.DELIVERY_DAY_END || '18:00',
    avgSpeedKmh: Number.parseFloat(process.env.AVG_SPEED_KMH || '30'),
    roadFactor: Number.parseFloat(process.env.ROAD_FACTOR || '1.35'),
    weightKm: Number.parseFloat(process.env.WEIGHT_KM || '1.0'),
    weightTime: Number.parseFloat(process.env.WEIGHT_TIME || '0.5'),
  },
});
