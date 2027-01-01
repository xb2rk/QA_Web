const FALLBACK_CODE = 'PROJECT';
const MAX_INITIALS = 6;
const MAX_UNIQUE_ATTEMPTS = 1000;

function stripDiacritics(value: string): string {
  return value
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/**
 * Sinh mã dự án từ tên: bỏ dấu, viết hoa, lấy chữ đầu của mỗi từ
 * (một từ duy nhất thì lấy tối đa 6 ký tự đầu). Hàm thuần, không đọc
 * DB hay đồng hồ hệ thống.
 */
export function generateProjectCode(name: string): string {
  const words = stripDiacritics(name)
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((word) => word.length > 0);

  if (words.length === 0) return FALLBACK_CODE;
  if (words.length === 1) return words[0]!.slice(0, MAX_INITIALS);
  return words
    .slice(0, MAX_INITIALS)
    .map((word) => word[0]!)
    .join('');
}

/**
 * Sinh mã chưa trùng bằng hậu tố số tăng dần (-2, -3, ...).
 * `exists` do tầng ứng dụng cung cấp (truy vấn DB trong transaction).
 */
export async function resolveUniqueProjectCode(
  name: string,
  exists: (code: string) => Promise<boolean>,
): Promise<string> {
  const base = generateProjectCode(name);
  let candidate = base;
  for (let attempt = 2; attempt <= MAX_UNIQUE_ATTEMPTS; attempt += 1) {
    if (!(await exists(candidate))) return candidate;
    candidate = `${base}-${attempt}`;
  }
  throw new Error(`Không sinh được mã dự án duy nhất cho tên: ${name}`);
}
