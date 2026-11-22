CREATE TABLE product_review (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  product_id  INT NOT NULL,
  order_id    INT NOT NULL,
  customer_id INT NOT NULL,
  rating      TINYINT NOT NULL,
  comment     TEXT NULL,
  images      JSON NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_product_review_product FOREIGN KEY (product_id) REFERENCES product(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_review_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_review_customer FOREIGN KEY (customer_id) REFERENCES customer(id) ON DELETE CASCADE,
  CONSTRAINT chk_product_review_rating CHECK (rating BETWEEN 1 AND 5),
  UNIQUE KEY uq_product_review_order_product (order_id, product_id),
  INDEX idx_product_review_product_date (product_id, created_at)
);
