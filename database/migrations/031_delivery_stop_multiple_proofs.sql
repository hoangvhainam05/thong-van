CREATE TABLE delivery_stop_proof (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  stop_id          INT NOT NULL,
  proof_public_id  VARCHAR(255) NOT NULL,
  proof_format     VARCHAR(10) NOT NULL,
  uploaded_by      INT NULL,
  uploaded_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stop_proof_public_id (proof_public_id),
  INDEX idx_stop_proof_stop (stop_id, id),
  CONSTRAINT fk_stop_proof_stop FOREIGN KEY (stop_id) REFERENCES delivery_stop(id) ON DELETE CASCADE,
  CONSTRAINT fk_delivery_stop_proof_user FOREIGN KEY (uploaded_by) REFERENCES `user`(id) ON DELETE SET NULL
);

INSERT INTO delivery_stop_proof (stop_id, proof_public_id, proof_format, uploaded_by, uploaded_at)
SELECT id, proof_public_id, proof_format, proof_uploaded_by, proof_uploaded_at
FROM delivery_stop
WHERE proof_public_id IS NOT NULL AND proof_format IS NOT NULL;
