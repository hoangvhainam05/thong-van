-- Thông số kỹ thuật có cấu trúc theo danh mục (xem backend/src/products/product-specs.ts).
-- NULL = chưa có dữ liệu. Giá trị chỉ do nhân viên nhập/duyệt, không do AI sinh.
ALTER TABLE product
  ADD COLUMN specifications JSON NULL AFTER description,
  ADD COLUMN specifications_source VARCHAR(255) NULL AFTER specifications;
