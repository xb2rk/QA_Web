/** Bỏ dấu tiếng Việt (gồm đ/Đ) khỏi một chuỗi. */
export function stripDiacritics(value: string): string {
  return value
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** Chuẩn hóa chuỗi tìm kiếm: bỏ dấu, chữ thường, gộp khoảng trắng. */
export function normalizeSearchText(value: string): string {
  return stripDiacritics(value).trim().toLowerCase().replace(/\s+/g, ' ');
}
