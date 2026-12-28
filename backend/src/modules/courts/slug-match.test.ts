import { describe, it, expect } from '@jest/globals';
import { findUniqueSlugMatch } from './slug-match';

describe('findUniqueSlugMatch', () => {
  const slugs = [
    'flex-padel-комарова-плаза',
    'buenos-padel-тверь',
    'buenos-padel-вднх',
    'lunda-padel-речной',
    'padel-club',
  ];

  it('находит единственное продолжение устаревшего слага', () => {
    expect(findUniqueSlugMatch('flex-padel', slugs)).toBe('flex-padel-комарова-плаза');
    expect(findUniqueSlugMatch('flex-padel-', slugs)).toBe('flex-padel-комарова-плаза');
    expect(findUniqueSlugMatch('lunda-padel', slugs)).toBe('lunda-padel-речной');
  });

  it('не угадывает при неоднозначности', () => {
    // buenos-padel встречается дважды — редиректить некуда
    expect(findUniqueSlugMatch('buenos-padel', slugs)).toBeNull();
  });

  it('не редиректит уже корректный слаг сам на себя', () => {
    expect(findUniqueSlugMatch('padel-club', slugs)).toBe('padel-club');
  });

  it('возвращает null, если совпадений нет или запрос пустой', () => {
    expect(findUniqueSlugMatch('нет-такого', slugs)).toBeNull();
    expect(findUniqueSlugMatch('', slugs)).toBeNull();
    expect(findUniqueSlugMatch('-', slugs)).toBeNull();
  });
});
