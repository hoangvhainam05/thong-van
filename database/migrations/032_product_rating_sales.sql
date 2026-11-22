-- Persist storefront rating and purchase-count demo values for existing products.
ALTER TABLE product
  ADD COLUMN rating DECIMAL(2,1) NOT NULL DEFAULT 0,
  ADD COLUMN sold INT NOT NULL DEFAULT 0;

UPDATE product
SET rating = 3.0 + MOD(CRC32(CONCAT('thongvan-rating-', id)), 21) / 10,
    sold = 1 + MOD(CRC32(CONCAT('thongvan-sold-', id)), 99);
