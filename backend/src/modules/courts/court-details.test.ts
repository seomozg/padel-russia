import {
  buildDetailsUpdate,
  isPlaceholderAddress,
  isTemplateDescription,
  CourtDetailsRow,
} from './discovery/details';
import { PadelmeshClubDetails } from './discovery/padelmesh';

// Запись из БД в том виде, в каком её оставил discover-courts до переезда PadelMesh
const EMPTY_ROW: CourtDetailsRow = {
  name: 'Padel Park Pro',
  city: 'Череповец',
  address: 'Череповец, адрес не указан',
  phone: null,
  workingHours: 'понедельник: 08:00–00:00',
  description: 'Падел-клуб «Padel Park Pro» в городе Череповец.',
  amenities: [],
};

const DETAILS: PadelmeshClubDetails = {
  address: 'Череповец, Октябрьский проспект, 25А',
  phone: '+7 (820) 255-30-83',
  description: 'Padel Park Pro — падел-клуб с тремя кортами.',
  image: null,
  amenities: ['Душевые', 'Парковка'],
  workingHours: 'понедельник: 07:00–23:00',
};

describe('isPlaceholderAddress', () => {
  it('заглушка каталога и пустые значения — placeholder', () => {
    expect(isPlaceholderAddress('Череповец, адрес не указан')).toBe(true);
    expect(isPlaceholderAddress('')).toBe(true);
    expect(isPlaceholderAddress(null)).toBe(true);
    expect(isPlaceholderAddress('   ')).toBe(true);
  });

  it('реальный адрес — не placeholder', () => {
    expect(isPlaceholderAddress('Череповец, Октябрьский проспект, 25А')).toBe(false);
  });
});

describe('isTemplateDescription', () => {
  it('пустое описание и шаблон «Падел-клуб «X» в городе Y.» считаются пустыми', () => {
    expect(isTemplateDescription(null, 'Go Padel', 'Калуга')).toBe(true);
    expect(isTemplateDescription('Падел-клуб «Go Padel» в городе Калуга.', 'Go Padel', 'Калуга')).toBe(
      true
    );
  });

  it('живое описание не трогаем', () => {
    expect(isTemplateDescription('Клуб с 6 кортами.', 'Go Padel', 'Калуга')).toBe(false);
  });
});

describe('buildDetailsUpdate', () => {
  it('дополняет адрес, телефон, удобства и описание', () => {
    const update = buildDetailsUpdate(EMPTY_ROW, DETAILS);
    expect(update).toEqual({
      address: 'Череповец, Октябрьский проспект, 25А',
      phone: '+7 (820) 255-30-83',
      description: 'Padel Park Pro — падел-клуб с тремя кортами.',
      amenities: ['Душевые', 'Парковка'],
    });
  });

  it('заполняет часы, если в каталоге их не было', () => {
    const update = buildDetailsUpdate({ ...EMPTY_ROW, workingHours: null }, DETAILS);
    expect(update.workingHours).toBe('понедельник: 07:00–23:00');
  });

  it('не перетирает уже заполненные реальные данные', () => {
    const filled: CourtDetailsRow = {
      ...EMPTY_ROW,
      address: 'Череповец, Советский проспект, 1',
      phone: '+7 (820) 111-22-33',
      description: 'Реальное описание клуба.',
      amenities: ['Wi-Fi'],
      workingHours: 'понедельник: 09:00–22:00',
    };
    expect(buildDetailsUpdate(filled, DETAILS)).toEqual({});
  });

  it('пустые данные со страницы не затирают то, что уже есть', () => {
    const update = buildDetailsUpdate(EMPTY_ROW, {
      address: null,
      phone: null,
      description: null,
      image: null,
      amenities: [],
      workingHours: null,
    });
    expect(update).toEqual({});
  });

  it('часы из листинга не перезаписываются часами со страницы клуба', () => {
    const update = buildDetailsUpdate({ ...EMPTY_ROW, address: null }, DETAILS);
    expect(update.workingHours).toBeUndefined();
    expect(update.address).toBe(DETAILS.address);
  });
});
