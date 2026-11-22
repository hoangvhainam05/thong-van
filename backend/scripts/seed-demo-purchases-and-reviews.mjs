import 'dotenv/config';
import mysql from 'mysql2/promise';
import { randomBytes, scryptSync } from 'node:crypto';

const DEMO_EMAIL_DOMAIN = '@example.test';
const ACCOUNT_COUNT = 50;
const NAMES = [
  'Nguyễn Minh Anh', 'Trần Hoàng Nam', 'Lê Thu Hà', 'Phạm Quang Huy', 'Hoàng Ngọc Lan',
  'Phan Đức Long', 'Vũ Thảo My', 'Đặng Quốc Bảo', 'Bùi Khánh Linh', 'Đỗ Thành Đạt',
  'Hồ Gia Hân', 'Ngô Tuấn Kiệt', 'Dương Hải Yến', 'Lý Minh Khang', 'Mai Phương Thảo',
  'Cao Nhật Minh', 'Trịnh Bảo Ngọc', 'Đinh Anh Tú', 'Võ Thanh Tâm', 'Tạ Quỳnh Như',
  'Nguyễn Hoàng Phúc', 'Trần Mỹ Duyên', 'Lê Quốc Khánh', 'Phạm Ngọc Mai', 'Hoàng Anh Khoa',
  'Phan Thị Hồng', 'Vũ Đức Anh', 'Đặng Minh Châu', 'Bùi Thanh Phong', 'Đỗ Ngọc Ánh',
  'Hồ Nhật Nam', 'Ngô Bảo Trân', 'Dương Minh Quân', 'Lý Thuỳ Dương', 'Mai Quốc Việt',
  'Cao Thị Thanh', 'Trịnh Gia Bảo', 'Đinh Hoài An', 'Võ Minh Tâm', 'Tạ Thanh Thảo',
  'Nguyễn Khánh Vy', 'Trần Đức Mạnh', 'Lê Phương Uyên', 'Phạm Nhật Hào', 'Hoàng Thu Trang',
  'Phan Minh Tuấn', 'Vũ Ngọc Diệp', 'Đặng Thành Công', 'Bùi Hải Đăng', 'Đỗ Thùy Linh',
];

const OPENERS = [
  'Mình dùng được vài hôm rồi,',
  'Nhà mình mới nhận sản phẩm,',
  'Sau một thời gian ngắn sử dụng,',
  'Mình mua cho gia đình dùng và thấy',
  'Trải nghiệm ban đầu khá tốt,',
  'Sản phẩm dùng thực tế',
  'Mình khá hài lòng vì',
  'Đã lắp đặt và sử dụng thử,',
  'So với nhu cầu của nhà mình thì',
  'Nhận hàng xong dùng thử vài lần,',
];
const NOTES = {
  'tivi': [
    'hình ảnh rõ, màu sắc dễ nhìn và thao tác điều khiển khá đơn giản',
    'chất lượng hình ảnh tốt, xem phim buổi tối rất ổn',
    'màn hình sáng, tiếng nghe rõ và kết nối các thiết bị thuận tiện',
    'cài đặt ban đầu nhanh, các ứng dụng hoạt động mượt',
  ],
  'tu-lanh': [
    'tủ làm lạnh ổn định, các ngăn chứa sắp xếp khá tiện',
    'không gian bên trong rộng, máy chạy êm hơn chiếc cũ nhà mình',
    'ngăn mát và ngăn đông đều hoạt động tốt, nhiệt độ dễ chỉnh',
    'thiết kế gọn gàng, làm lạnh nhanh và không có mùi lạ',
  ],
  'may-giat': [
    'máy giặt sạch, vắt ổn và bảng điều khiển dễ làm quen',
    'máy chạy khá êm, có nhiều chương trình phù hợp đồ hằng ngày',
    'giặt đồ gia đình tốt, thao tác cài đặt không phức tạp',
    'lồng giặt rộng, máy vận hành ổn định trong mấy lần dùng đầu',
  ],
  'may-say': [
    'quần áo khô đều, máy chạy êm và thao tác khá dễ hiểu',
    'sấy nhanh, đồ lấy ra không bị quá nóng',
    'máy hoạt động ổn, phù hợp những hôm trời mưa',
    'các chế độ sấy dễ chọn, quần áo khô và ít nhăn',
  ],
  'dieu-hoa': [
    'làm mát nhanh, máy chạy ổn và tiếng ồn không đáng kể',
    'phòng mát khá nhanh, điều khiển dễ sử dụng',
    'máy vận hành êm, nhiệt độ trong phòng ổn định',
    'làm lạnh tốt, các chế độ cơ bản dễ điều chỉnh',
  ],
  'may-loc-nuoc': [
    'nước lọc trong, máy chạy ổn và hướng dẫn thay lõi khá rõ',
    'thiết kế gọn, lấy nước tiện và không khó sử dụng',
    'máy hoạt động bình thường, các vòi lấy nước dễ thao tác',
    'lắp đặt xong dùng ngay được, hướng dẫn bảo dưỡng dễ hiểu',
  ],
  'binh-nong-lanh': [
    'nước nóng nhanh, nhiệt độ ổn định và thao tác đơn giản',
    'bình hoạt động tốt, thợ lắp đặt gọn gàng',
    'làm nóng khá nhanh, dùng cho gia đình thấy tiện',
    'sản phẩm chạy ổn, phần hướng dẫn sử dụng dễ hiểu',
  ],
  'gia-dung': [
    'sử dụng đơn giản, hoạt động ổn định và đúng nhu cầu gia đình',
    'thiết kế chắc chắn, các chức năng cơ bản đều dễ dùng',
    'sản phẩm gọn, dùng thuận tiện và vệ sinh không mất nhiều thời gian',
    'chất lượng hoàn thiện tốt, dùng thử thấy hoạt động bình thường',
  ],
};
const CLOSERS = [
  'Đóng gói cẩn thận và giao đúng hẹn.',
  'Nhân viên giao hàng hướng dẫn khá rõ ràng.',
  'Hàng nguyên vẹn, lắp đặt gọn và sạch sẽ.',
  'Mọi thứ đúng như thông tin sản phẩm.',
  'Nhìn chung đáng tiền, hy vọng dùng bền.',
  'Khâu giao nhận ổn, mình chưa gặp vấn đề gì.',
  'Cửa hàng hỗ trợ nhanh khi mình hỏi cách dùng.',
  'Tạm thời rất ổn, phù hợp với nhu cầu nhà mình.',
  'Giao hàng cẩn thận, có kiểm tra trước khi bàn giao.',
  'Mình hài lòng với sản phẩm và cách phục vụ.',
];

function categoryNotes(category) {
  const normalized = String(category || '').toLowerCase();
  const key = Object.keys(NOTES).find((candidate) => normalized.includes(candidate));
  return NOTES[key || 'gia-dung'];
}

function makeComment(product, reviewerIndex, productIndex) {
  const seed = reviewerIndex * 7 + productIndex * 3;
  const details = categoryNotes(product.category);
  return `${OPENERS[seed % OPENERS.length]} ${details[(seed + product.id) % details.length]}. ${CLOSERS[(seed + product.id * 2) % CLOSERS.length]}`;
}

function makePasswordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}

function databaseConfig() {
  const raw = process.env.DATABASE_URL || '';
  if (raw) {
    const url = new URL(raw);
    const host = url.hostname;
    return {
      host,
      isAiven: host.endsWith('aivencloud.com'),
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      ...(url.searchParams.get('ssl-mode') === 'REQUIRED' || host.endsWith('aivencloud.com') ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }
  const host = process.env.DB_HOST || '127.0.0.1';
  return {
    host,
    isAiven: host.endsWith('aivencloud.com'),
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || 'thongvan',
    password: process.env.DB_PASSWORD || 'thongvan',
    database: process.env.DB_DATABASE || 'thongvan',
  };
}

if (process.env.ALLOW_DEMO_DATA_SEED !== 'YES') {
  throw new Error('Set ALLOW_DEMO_DATA_SEED=YES to confirm this demo-only database seed.');
}

const { isAiven, ...mysqlConfig } = databaseConfig();
if (!isAiven) throw new Error('Refusing to seed: the configured database host is not Aiven.');

const connection = await mysql.createConnection({ ...mysqlConfig, multipleStatements: false, timezone: 'Z', connectTimeout: 15000 });
try {
  const [[lock]] = await connection.query("SELECT GET_LOCK('thongvan_demo_purchase_review_seed', 10) AS acquired");
  if (Number(lock.acquired) !== 1) throw new Error('Could not acquire demo seed lock.');

  const [[existing]] = await connection.query(
    "SELECT (SELECT COUNT(*) FROM `user` WHERE email LIKE 'demo.reviewer%@example.test') AS users, (SELECT COUNT(*) FROM product_review r JOIN customer c ON c.id=r.customer_id WHERE c.email LIKE 'demo.reviewer%@example.test') AS reviews",
  );
  if (Number(existing.users) || Number(existing.reviews)) {
    throw new Error('Demo reviewer data already exists; refusing to create duplicates.');
  }

  const [[role]] = await connection.query("SELECT id FROM role WHERE code='CUSTOMER' LIMIT 1");
  if (!role) throw new Error('CUSTOMER role is missing.');
  const [products] = await connection.query(
    'SELECT id, name, category, price, warranty_months, maintenance_interval_months FROM product WHERE active=1 ORDER BY category, id',
  );
  if (!products.length) throw new Error('No active products are available to review.');

  const phonePrefix = '0998';
  const phones = NAMES.map((_, index) => `${phonePrefix}${String(index + 1).padStart(6, '0')}`);
  const [phoneConflicts] = await connection.query(
    `SELECT phone FROM \`user\` WHERE phone IN (${phones.map(() => '?').join(',')})`,
    phones,
  );
  if (phoneConflicts.length) throw new Error('Demo phone range already has accounts; no data was changed.');

  await connection.beginTransaction();
  const [settingsRows] = await connection.query('SELECT shipping_base_fee, free_ship_from FROM system_setting WHERE id=1 LIMIT 1');
  const shippingBaseFee = Number(settingsRows[0]?.shipping_base_fee || 0);
  const freeShipFrom = Number(settingsRows[0]?.free_ship_from || 0);
  const productBuckets = Array.from({ length: ACCOUNT_COUNT }, () => []);
  products.forEach((product, index) => productBuckets[index % ACCOUNT_COUNT].push(product));
  if (products.length && products.length < ACCOUNT_COUNT) {
    for (let index = products.length; index < ACCOUNT_COUNT; index += 1) {
      productBuckets[index].push(products[index % products.length]);
    }
  }
  const seededProducts = new Set();

  for (let index = 0; index < ACCOUNT_COUNT; index += 1) {
    const name = NAMES[index];
    const email = `demo.reviewer${String(index + 1).padStart(2, '0')}${DEMO_EMAIL_DOMAIN}`;
    const phone = phones[index];
    const customerResult = await connection.query(
      'INSERT INTO customer(name, phone, email) VALUES(?,?,?)',
      [name, phone, email],
    );
    const customerId = customerResult[0].insertId;
    await connection.query(
      'INSERT INTO `user` (name, phone, email, password_hash, role_id, customer_id, active) VALUES(?,?,?,?,?,?,1)',
      [name, phone, email, makePasswordHash('123123123'), role.id, customerId],
    );

    const purchased = productBuckets[index];
    if (!purchased.length) continue;
    const subtotal = purchased.reduce((sum, product) => sum + Number(product.price), 0);
    const shippingFee = freeShipFrom > 0 && subtotal >= freeShipFrom ? 0 : shippingBaseFee;
    const daysAgo = 14 + (index % 20);
    const createdAt = new Date(Date.now() - daysAgo * 86_400_000);
    const deliveredAt = new Date(createdAt.getTime() + 2 * 86_400_000);
    const deliveryDate = deliveredAt.toISOString().slice(0, 10);
    const sqlDateTime = (date) => date.toISOString().slice(0, 19).replace('T', ' ');
    const address = `Số ${12 + index}, đường ${['Nguyễn Trãi', 'Lê Lợi', 'Trần Hưng Đạo', 'Phan Chu Trinh', 'Điện Biên Phủ'][index % 5]}, Phường ${1 + (index % 10)}, Quận ${1 + (index % 12)}, TP. Hồ Chí Minh`;
    const [orderResult] = await connection.query(
      `INSERT INTO orders (code, customer_id, recipient_name, recipient_phone, address, delivery_date, total, subtotal, shipping_fee, delivery_type, payment_method, payment_status, source, status, note, client_request_id, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,'STANDARD','COD','PAID','WEB','DELIVERED',?,?,?,?)`,
      [`DEMO-${String(index + 1).padStart(6, '0')}`, customerId, name, phone, address, deliveryDate, subtotal + shippingFee, subtotal, shippingFee,
        'DEMO • Đơn thử nghiệm phục vụ trình diễn tính năng đánh giá sản phẩm.', `demo-review-order-${String(index + 1).padStart(3, '0')}`, sqlDateTime(createdAt), sqlDateTime(deliveredAt)],
    );
    const orderId = orderResult.insertId;

    const transitions = [
      [null, 'PENDING', 'Đơn demo được tạo.'],
      ['PENDING', 'CONFIRMED', 'Xác nhận đơn demo.'],
      ['CONFIRMED', 'READY', 'Đơn demo đã chuẩn bị xong.'],
      ['READY', 'OUT_FOR_DELIVERY', 'Đơn demo đang được giao.'],
      ['OUT_FOR_DELIVERY', 'DELIVERED', 'Đơn demo đã giao thành công.'],
    ];
    for (let step = 0; step < transitions.length; step += 1) {
      const [fromValue, toValue, note] = transitions[step];
      const eventAt = new Date(createdAt.getTime() + Math.floor((deliveredAt.getTime() - createdAt.getTime()) * step / (transitions.length - 1)));
      await connection.query(
        'INSERT INTO order_history(order_id,event_type,from_value,to_value,note,actor,created_at) VALUES(?,?,?,?,?,?,?)',
        [orderId, 'STATUS', fromValue, toValue, `DEMO • ${note}`, 'DEMO', sqlDateTime(eventAt)],
      );
    }
    await connection.query(
      'INSERT INTO order_history(order_id,event_type,from_value,to_value,note,actor,created_at) VALUES(?,?,?,?,?,?,?)',
      [orderId, 'PAYMENT', 'UNPAID', 'PAID', 'DEMO • Thanh toán COD giả lập cho dữ liệu trình diễn.', 'DEMO', sqlDateTime(deliveredAt)],
    );

    for (let productIndex = 0; productIndex < purchased.length; productIndex += 1) {
      const product = purchased[productIndex];
      await connection.query(
        'INSERT INTO order_item(order_id,product_id,quantity,unit_price,warranty_months_snapshot,maintenance_interval_months_snapshot) VALUES(?,?,1,?,?,?)',
        [orderId, product.id, product.price, product.warranty_months, product.maintenance_interval_months],
      );
      const rating = 3 + ((index + productIndex) % 3);
      await connection.query(
        'INSERT INTO product_review(product_id,order_id,customer_id,rating,comment,images,created_at) VALUES(?,?,?,?,?,?,?)',
        [product.id, orderId, customerId, rating, makeComment(product, index, productIndex), JSON.stringify([]), sqlDateTime(new Date(deliveredAt.getTime() + 86_400_000))],
      );
      seededProducts.add(product.id);
    }
  }

  for (const productId of seededProducts) {
    await connection.query(
      'UPDATE product SET rating=(SELECT ROUND(AVG(rating),1) FROM product_review WHERE product_id=?) WHERE id=?',
      [productId, productId],
    );
  }
  await connection.commit();
  console.log(JSON.stringify({ createdDemoAccounts: ACCOUNT_COUNT, deliveredDemoOrders: ACCOUNT_COUNT, demoReviews: productBuckets.reduce((sum, bucket) => sum + bucket.length, 0), coveredProducts: seededProducts.size, loginPassword: '123123123', emailPattern: 'demo.reviewerNN@example.test' }));
} catch (error) {
  try { await connection.rollback(); } catch {}
  console.error(error instanceof Error ? error.message : 'Demo data seed failed.');
  process.exitCode = 1;
} finally {
  await connection.query("SELECT RELEASE_LOCK('thongvan_demo_purchase_review_seed')").catch(() => {});
  await connection.end();
}
