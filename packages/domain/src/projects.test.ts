import { describe, expect, it } from 'vitest';
import { generateProjectCode, resolveUniqueProjectCode } from './projects.js';

describe('generateProjectCode', () => {
  it('takes the initial letters of each word', () => {
    expect(generateProjectCode('Aether Quest')).toBe('AQ');
    expect(generateProjectCode('QA Web V2')).toBe('QWV');
    expect(generateProjectCode('Nguyễn Văn An')).toBe('NVA');
  });

  it('strips Vietnamese diacritics', () => {
    expect(generateProjectCode('Dự án Đột Phá')).toBe('DADP');
  });

  it('truncates a single word to six characters', () => {
    expect(generateProjectCode('Valorant')).toBe('VALORA');
  });

  it('falls back to PROJECT for empty or symbol-only names', () => {
    expect(generateProjectCode('')).toBe('PROJECT');
    expect(generateProjectCode('   ---   ')).toBe('PROJECT');
  });

  it('caps multi-word initials at six letters', () => {
    expect(generateProjectCode('One Two Three Four Five Six Seven')).toBe('OTTFFS');
  });
});

describe('resolveUniqueProjectCode', () => {
  it('returns the generated code when it is free', async () => {
    await expect(resolveUniqueProjectCode('Aether Quest', async () => false)).resolves.toBe('AQ');
  });

  it('appends a numeric suffix until the code is free', async () => {
    const taken = new Set(['AQ', 'AQ-2']);
    await expect(
      resolveUniqueProjectCode('Aether Quest', async (code) => taken.has(code)),
    ).resolves.toBe('AQ-3');
  });
});
