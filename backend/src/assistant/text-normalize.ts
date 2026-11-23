// Chuẩn hoá tiếng Việt để khớp tên/model/SKU: bỏ dấu, chữ thường, gộp khoảng trắng.
// Dùng chung cho tìm kiếm sản phẩm của trợ lý tư vấn; không phụ thuộc database.

export function normalizeText(value: string | null | undefined): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Bỏ mọi ký tự không phải chữ/số: "NR-BX471 GPKV" → "nrbx471gpkv". */
export function compactCode(value: string | null | undefined): string {
  return normalizeText(value).replace(/ /g, '');
}

export function tokenize(value: string | null | undefined): string[] {
  const text = normalizeText(value);
  return text ? text.split(' ') : [];
}

/** Token giống mã model: có cả chữ lẫn số, đủ dài để không trùng ngẫu nhiên. */
export function isModelLike(token: string): boolean {
  return token.length >= 5 && /[a-z]/.test(token) && /\d/.test(token);
}

/**
 * Các mã model ứng viên trong một chuỗi, gồm cả mã bị tách bởi dấu gạch/khoảng trắng
 * ("NR-BX471GPKV" → "nrbx471gpkv"). Ghép tối đa 3 token liền kề.
 */
export function modelCodes(value: string | null | undefined): string[] {
  const tokens = tokenize(value);
  const codes = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    let joined = '';
    let hasCodePart = false;
    for (let j = i; j < Math.min(tokens.length, i + 3); j++) {
      joined += tokens[j];
      // Chỉ ghép khi có ít nhất một mảnh thật sự là mã (≥4 ký tự, có số), tránh "tivi lg 4k" → "tivilg4k".
      hasCodePart ||= tokens[j].length >= 4 && /\d/.test(tokens[j]) && /[a-z]/.test(tokens[j]);
      if (isModelLike(joined) && (j === i || hasCodePart)) codes.add(joined);
    }
  }
  return [...codes];
}

/** Khoảng cách Levenshtein có ngưỡng; trả về max+1 khi vượt ngưỡng để dừng sớm. */
export function boundedEditDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      rowMin = Math.min(rowMin, current[j]);
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

/** Lỗi gõ nhẹ cho phép: 1 ký tự với từ 4–7 ký tự, 2 ký tự với từ dài hơn. */
export function typoTolerance(token: string): number {
  if (token.length < 4) return 0;
  return token.length >= 8 ? 2 : 1;
}

export function fuzzyTokenMatch(queryToken: string, candidate: string): boolean {
  if (queryToken === candidate) return true;
  const tolerance = typoTolerance(queryToken);
  return tolerance > 0 && boundedEditDistance(queryToken, candidate, tolerance) <= tolerance;
}

// Từ đệm trong câu hỏi, không mang thông tin về sản phẩm.
export const QUERY_STOPWORDS = new Set([
  'shop', 'cua', 'hang', 'cuahang', 'co', 'khong', 'ko', 'k', 'nao', 'loai', 'mau', 'mua', 'ban', 'toi', 'minh',
  'em', 'anh', 'chi', 'can', 'tim', 'xem', 'cho', 'hoi', 'giup', 'voi', 'nhe', 'a', 'ah', 'vay', 'the', 'la', 'gi',
  'con', 'nay', 'kia', 'do', 'duoc', 'muon', 've', 'thong', 'tin', 'gia', 'bao', 'nhieu', 'oi', 'di', 'nen', 'chon',
  'mot', 'cai', 'chiec', 'san', 'pham',
]);
