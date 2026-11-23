// Đề xuất thông số kỹ thuật từ TÊN sản phẩm cho các sản phẩm chưa có thông số.
// Mặc định chỉ đọc và in đề xuất. Thêm --apply để ghi (chỉ vào sản phẩm có specifications IS NULL),
// kèm nguồn "Tách từ tên sản phẩm — cần kiểm tra" để nhân viên rà lại trong trang quản trị.
//   npm run specs:suggest            # xem trước
//   npm run specs:suggest -- --apply # ghi vào database
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { suggestSpecsFromName } from '../src/products/spec-name-parser';
import { specificationRows } from '../src/products/product-specs';

const SOURCE = 'Tách từ tên sản phẩm — cần kiểm tra';
const apply = process.argv.includes('--apply');

async function main() {
  const connection = process.env.DATABASE_URL
    ? await mysql.createConnection(process.env.DATABASE_URL)
    : await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USERNAME || 'thongvan', password: process.env.DB_PASSWORD || 'thongvan', database: process.env.DB_DATABASE || 'thongvan',
    });
  try {
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      'SELECT id, sku, name, category FROM product WHERE specifications IS NULL ORDER BY category, id',
    );
    const suggestions = rows
      .map((row) => ({ ...row, specs: suggestSpecsFromName(row.category, row.name) }))
      .filter((row) => row.specs);
    for (const row of suggestions) {
      const summary = specificationRows(row.category, row.specs).map((spec) => `${spec.label}: ${spec.display}`).join(' · ');
      console.log(`${row.sku || row.id}\t${row.name}\n\t→ ${summary}`);
    }
    console.log(`\n${suggestions.length}/${rows.length} sản phẩm chưa có thông số có thể tách được từ tên.`);
    if (!apply) {
      console.log('Chưa ghi gì. Chạy lại với --apply để lưu đề xuất (nguồn được đánh dấu "cần kiểm tra").');
      return;
    }
    let updated = 0;
    for (const row of suggestions) {
      const [result] = await connection.query<mysql.ResultSetHeader>(
        'UPDATE product SET specifications = ?, specifications_source = ? WHERE id = ? AND specifications IS NULL',
        [JSON.stringify(row.specs), SOURCE, row.id],
      );
      updated += result.affectedRows;
    }
    console.log(`Đã lưu thông số cho ${updated} sản phẩm.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => { console.error(error.message || error); process.exit(1); });
