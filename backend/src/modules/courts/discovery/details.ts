// Заполнение пустых деталей уже существующего клуба (адрес, телефон, часы,
// удобства, описание) данными со страницы каталога.
//
// Нужно из-за переезда PadelMesh на новый домен: у записей, добавленных до
// переезда, в БД осталась заглушка «<город>, адрес не указан». Правило одно:
// пустое/заглушку заполняем, реальные данные каталога не перетираем.
// Чистые функции — покрыты court-details.test.ts.
import { generatedDescription } from './candidate';
import { PadelmeshClubDetails } from './padelmesh';

/** Заглушка, которую ставит candidateToCourtData, когда адреса нет. */
export const ADDRESS_PLACEHOLDER = /адрес не указан/i;

export interface CourtDetailsRow {
  name: string;
  city: string;
  address: string | null;
  phone: string | null;
  workingHours: string | null;
  description: string | null;
  amenities: unknown;
}

/** Поля, которые можно дополнить со страницы клуба. */
export interface CourtDetailsUpdate {
  address?: string;
  phone?: string;
  workingHours?: string;
  amenities?: string[];
  description?: string;
}

export function isPlaceholderAddress(address: string | null | undefined): boolean {
  const value = (address || '').trim();
  return !value || ADDRESS_PLACEHOLDER.test(value);
}

/** Описание пустое или это сгенерированный шаблон «Падел-клуб «X» в городе Y.» */
export function isTemplateDescription(
  description: string | null | undefined,
  name: string,
  city: string
): boolean {
  const value = (description || '').trim();
  return !value || value === generatedDescription(name, city);
}

function isEmptyList(value: unknown): boolean {
  if (!Array.isArray(value)) return true;
  return value.length === 0;
}

/**
 * Какие поля дополнить по данным детальной страницы.
 * Возвращает только реальные изменения: пустым значением не затираем.
 */
export function buildDetailsUpdate(
  row: CourtDetailsRow,
  details: PadelmeshClubDetails
): CourtDetailsUpdate {
  const update: CourtDetailsUpdate = {};

  if (details.address && isPlaceholderAddress(row.address)) {
    update.address = details.address;
  }
  if (details.phone && !(row.phone || '').trim()) {
    update.phone = details.phone;
  }
  if (details.workingHours && !(row.workingHours || '').trim()) {
    update.workingHours = details.workingHours;
  }
  if (details.amenities.length > 0 && isEmptyList(row.amenities)) {
    update.amenities = details.amenities;
  }
  if (details.description && isTemplateDescription(row.description, row.name, row.city)) {
    update.description = details.description;
  }

  return update;
}
