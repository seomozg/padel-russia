import {
  canonicalHoursFromListing,
  canonicalHoursFromSchema,
  candidateToCourtData,
  cityFromMeta,
  dedupeCandidate,
  formatPadelmeshAddress,
  generatedDescription,
  inferType,
  looksLikeCity,
  mapAmenities,
  normalizePadelmeshUrl,
  normalizePhone,
  parseFederationAddresses,
  parseMyachmyachCity,
  parseMyachmyachClub,
  parsePadelmeshClub,
  parsePadelmeshListing,
  refineCity,
  resolveImageUrl,
  slugify,
  uniqueSlug,
  CourtCandidate,
  ExistingCourt,
} from './court-discovery';

// Фикстуры — вырезаны из реальных страниц (29.09.2026)
const PADELMESH_LISTING_HTML = `
<ul>
  <li data-balloon-tags="[&quot;6 кортов&quot;,&quot;Крытый&quot;]" data-city="Ярославль"
      data-club-url="/ru/ru/yaroslavl/clubs/go-padel-live" data-filter-court_types="indoor"
      data-filter-working_hours="{&quot;Mon&quot;:&quot;08:00-00:00&quot;,&quot;Tue&quot;:&quot;08:00-00:00&quot;,&quot;Wed&quot;:&quot;08:00-00:00&quot;,&quot;Thu&quot;:&quot;08:00-00:00&quot;,&quot;Fri&quot;:&quot;08:00-00:00&quot;,&quot;Sat&quot;:&quot;08:00-00:00&quot;,&quot;Sun&quot;:&quot;08:00-00:00&quot;}"
      data-latitude="57.64815592" data-longitude="39.85141644" data-name="Go Padel"
      data-photo-url="https://images.padelmesh.com/uploads/club_photos/22106/file/small/google-maps-image__1_.jpg">
    <div class="club">Go Padel</div>
  </li>
  <li data-city="Самара" data-club-url="/ru/ru/samara/clubs/pulse-padel"
      data-filter-court_types="indoor,outdoor" data-latitude="53.19" data-longitude="50.10"
      data-name="Pulse Padel" data-balloon-tags="[&quot;3 корта&quot;]"></li>
</ul>`;

const PADELMESH_CLUB_HTML = `
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
  {"@type":"SportsActivityLocation","name":"Go Padel",
   "description":"Go Padel — падел-клуб с 6 панорамными кортами.",
   "image":["https://images.padelmesh.com/uploads/club_photos/22106/file/large/x.jpg"],
   "address":{"@type":"PostalAddress","streetAddress":"пр. Октября, 78, г. Ярославль","addressLocality":"Ярославль","addressCountry":"RU"},
   "telephone":"+7 485 259 30 83",
   "amenityFeature":[
     {"@type":"LocationFeatureSpecification","name":"Душ","value":true},
     {"@type":"LocationFeatureSpecification","name":"Бесплатная парковка","value":true},
     {"@type":"LocationFeatureSpecification","name":"Прокат инвентаря","value":true}],
   "openingHoursSpecification":[
     {"@type":"OpeningHoursSpecification","dayOfWeek":"https://schema.org/Monday","opens":"08:00","closes":"00:00"},
     {"@type":"OpeningHoursSpecification","dayOfWeek":"https://schema.org/Saturday","opens":"09:00","closes":"18:00"}]},
  {"@type":"BreadcrumbList","name":"Главная"}
]}
</script>`;

const MYACHMYACH_CITY_HTML = `
<div class="clubs-grid" id="clubs-grid">
  <div class="club-card">
    <a href="/club-padelsquash" class="club-logo-link" aria-label="Padel&Squashclub">
      <img class="club-logo" src="assets/logos/padelsquash.jpg" alt="">
    </a>
    <div class="club-info">
      <a href="/club-padelsquash" class="club-name-link">
        <div class="club-name">Padel&Squashclub</div>
      </a>
      <div class="club-meta">Свердловская область, Екатеринбург</div>
    </div>
  </div>
</div>`;

const MYACHMYACH_CLUB_HTML = `
<script type="application/ld+json">
{"@context":"https://schema.org","@type":["SportsClub","SportsActivityLocation"],
 "name":"Padel&Squashclub",
 "address":{"@type":"PostalAddress","addressLocality":"Екатеринбург","addressCountry":"RU",
            "streetAddress":"Свердловская область, Екатеринбург, улица Тверитина, 45"},
 "telephone":"+79090000916",
 "url":"https://padel.myachmyach.ru/club-padelsquash"}
</script>
<img class="club-logo" src="assets/logos/padelsquash.jpg" alt="Логотип">`;

const FEDERATION_HTML = `
<div class="t849__wrapper">
  <div class="t849__header"><button type="button">
    <span class="t849__title">Санкт-Петербург - ШАНС АРЕНА</span></button></div>
  <div class="t849__content"><div class="t849__textwrapper">
    <img class="t849__img" src="https://static.tildacdn.com/-/empty/img.jpg" data-original="https://static.tildacdn.com/tild6237/img_5089.jpg">
    <div class="t849__text"><strong>Адрес:</strong><br />ул. Грибалёвой, д.9, к.2 <br /> Телефон: 8 (812) 777-11-77<br /><br /><strong>Контактное лицо:</strong><br />---<br /><br /><strong>Описание:</strong><br />ШАНС АРЕНА Корт для игры в Падел.</div>
  </div></div>
</div>
<div class="t849__wrapper">
  <div class="t849__header"><button type="button">
    <span class="t849__title">Мурманск</span></button></div>
  <div class="t849__content"><div class="t849__textwrapper">
    <div class="t849__text"><strong>Адрес:</strong><br />г. Мурманск ул. Ленина 111 <br /> Телефон: +7 911 307 79 44</div>
  </div></div>
</div>`;

describe('parsePadelmeshListing', () => {
  it('парсит data-атрибуты карточек (координаты, часы, тип, фото)', () => {
    const items = parsePadelmeshListing(PADELMESH_LISTING_HTML);
    expect(items).toHaveLength(2);

    const goPadel = items[0];
    expect(goPadel.name).toBe('Go Padel');
    expect(goPadel.city).toBe('Ярославль');
    expect(goPadel.sourceUrl).toBe('https://padelmesh.ru/yaroslavl/clubs/go-padel-live');
    expect(goPadel.coordinates).toEqual({ lat: 57.64815592, lng: 39.85141644 });
    expect(goPadel.type).toBe('indoor');
    expect(goPadel.courtsCount).toBe(6);
    expect(goPadel.workingHours).toBe(
      'понедельник: 08:00–00:00, вторник: 08:00–00:00, среда: 08:00–00:00, четверг: 08:00–00:00, пятница: 08:00–00:00, суббота: 08:00–00:00, воскресенье: 08:00–00:00'
    );
    expect(goPadel.image).toContain('/large/');
  });

  it('«indoor,outdoor» → mixed', () => {
    const items = parsePadelmeshListing(PADELMESH_LISTING_HTML);
    expect(items[1].type).toBe('mixed');
    expect(items[1].workingHours).toBeNull();
  });
});

describe('parsePadelmeshClub (JSON-LD)', () => {
  it('извлекает адрес, телефон, описание, удобства и часы', () => {
    const details = parsePadelmeshClub(PADELMESH_CLUB_HTML);
    expect(details).toBeTruthy();
    expect(details!.address).toBe('Ярославль, пр. Октября, 78');
    expect(details!.phone).toBe('+7 (485) 259-30-83');
    expect(details!.description).toContain('6 панорамными кортами');
    expect(details!.image).toContain('/large/');
    expect(details!.amenities).toEqual(['Душевые', 'Парковка', 'Прокат ракеток']);
    expect(details!.workingHours).toBe('понедельник: 08:00–00:00, суббота: 09:00–18:00');
  });

  it('возвращает null без JSON-LD', () => {
    expect(parsePadelmeshClub('<html><body>нет данных</body></html>')).toBeNull();
  });
});

describe('normalizePadelmeshUrl (переезд каталога на padelmesh.ru)', () => {
  it('переписывает старый домен на актуальный', () => {
    expect(normalizePadelmeshUrl('https://padelmesh.com/moscow/clubs/papa-padel')).toBe(
      'https://padelmesh.ru/moscow/clubs/papa-padel'
    );
    expect(normalizePadelmeshUrl('https://www.padelmesh.com/tula/clubs/lunda-padel-tula')).toBe(
      'https://padelmesh.ru/tula/clubs/lunda-padel-tula'
    );
  });

  it('резолвит относительные пути и снимает легаси-локаль /ru/ru/', () => {
    expect(normalizePadelmeshUrl('/yaroslavl/clubs/go-padel-live')).toBe(
      'https://padelmesh.ru/yaroslavl/clubs/go-padel-live'
    );
    expect(normalizePadelmeshUrl('/ru/ru/yaroslavl/clubs/go-padel-live')).toBe(
      'https://padelmesh.ru/yaroslavl/clubs/go-padel-live'
    );
  });

  it('снимает хвостовой слэш и query-хвост, не портит чужие домены', () => {
    expect(normalizePadelmeshUrl('https://padelmesh.ru/moscow/clubs/x/?ref=1')).toBe(
      'https://padelmesh.ru/moscow/clubs/x'
    );
    expect(normalizePadelmeshUrl('https://padel.myachmyach.ru/club-padelsquash')).toBe(
      'https://padel.myachmyach.ru/club-padelsquash'
    );
    expect(normalizePadelmeshUrl(null)).toBeNull();
    expect(normalizePadelmeshUrl('   ')).toBeNull();
  });
});

describe('formatPadelmeshAddress', () => {
  it('ставит город первым сегментом и убирает дубль города из улицы', () => {
    expect(formatPadelmeshAddress('Фестивальная 2А, Москва', 'Москва')).toBe('Москва, Фестивальная 2А');
    expect(formatPadelmeshAddress('пр. Октября, 78, г. Ярославль', 'Ярославль')).toBe(
      'Ярославль, пр. Октября, 78'
    );
    expect(formatPadelmeshAddress('наб. Дрейера, 50, Тула', 'Тула')).toBe('Тула, наб. Дрейера, 50');
  });

  it('оставляет улицу как есть, если город не указан', () => {
    expect(formatPadelmeshAddress('ул. Коровники, 45', '')).toBe('ул. Коровники, 45');
    expect(formatPadelmeshAddress('', 'Суздаль')).toBe('Суздаль');
    expect(formatPadelmeshAddress('', '')).toBeNull();
  });
});

describe('generatedDescription', () => {
  it('шаблон описания совпадает с описанием-заглушкой из candidateToCourtData', () => {
    expect(generatedDescription('Go Padel', 'Калуга')).toBe('Падел-клуб «Go Padel» в городе Калуга.');
  });
});

describe('parseMyachmyachCity / parseMyachmyachClub', () => {
  it('карточки городской страницы (включая логотип)', () => {
    const cards = parseMyachmyachCity(MYACHMYACH_CITY_HTML);
    expect(cards).toHaveLength(1);
    expect(cards[0].name).toBe('Padel&Squashclub');
    expect(cards[0].url).toBe('https://padel.myachmyach.ru/club-padelsquash');
    expect(cityFromMeta(cards[0].meta)).toBe('Екатеринбург');
    // логотип есть только на городской карточке — берём его отсюда
    expect(cards[0].logo).toBe('https://padel.myachmyach.ru/assets/logos/padelsquash.jpg');
  });

  it('JSON-LD клуба + логотип по абсолютному URL', () => {
    const details = parseMyachmyachClub(MYACHMYACH_CLUB_HTML);
    expect(details).toBeTruthy();
    expect(details!.name).toBe('Padel&Squashclub');
    expect(details!.city).toBe('Екатеринбург');
    expect(details!.address).toContain('Тверитина, 45');
    expect(details!.phone).toBe('+7 (909) 000-09-16');
    expect(details!.image).toBe('https://padel.myachmyach.ru/assets/logos/padelsquash.jpg');
  });
});

describe('parseFederationAddresses', () => {
  it('разбирает «Город - Название»: адрес, телефон, описание, фото', () => {
    const entries = parseFederationAddresses(FEDERATION_HTML);
    expect(entries).toHaveLength(2);

    const chance = entries[0];
    expect(chance.city).toBe('Санкт-Петербург');
    expect(chance.name).toBe('ШАНС АРЕНА');
    expect(chance.address).toBe('ул. Грибалёвой, д.9, к.2');
    expect(chance.phone).toBe('+7 (812) 777-11-77');
    expect(chance.description).toContain('ШАНС АРЕНА');
    expect(chance.image).toBe('https://static.tildacdn.com/tild6237/img_5089.jpg');
  });

  it('заголовок без названия клуба → name = null', () => {
    const entries = parseFederationAddresses(FEDERATION_HTML);
    expect(entries[1].city).toBe('Мурманск');
    expect(entries[1].name).toBeNull();
    expect(entries[1].address).toBe('г. Мурманск ул. Ленина 111');
  });
});

describe('конвертеры значений', () => {
  it('normalizePhone: 11 цифр через 8 → +7 (XXX) XXX-XX-XX', () => {
    expect(normalizePhone('8 (812) 777-11-77')).toBe('+7 (812) 777-11-77');
    expect(normalizePhone('+79090000916')).toBe('+7 (909) 000-09-16');
    expect(normalizePhone('  +7 911 307 79 44 ')).toBe('+7 (911) 307-79-44');
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('нет телефона')).toBe('нет телефона');
  });

  it('canonicalHoursFromListing: битый JSON → null, Closed пропускается', () => {
    expect(canonicalHoursFromListing('не json')).toBeNull();
    expect(canonicalHoursFromListing(null)).toBeNull();
    expect(canonicalHoursFromListing('{"Mon":"Closed","Tue":"10:00-22:00"}')).toBe(
      'вторник: 10:00–22:00'
    );
  });

  it('canonicalHoursFromSchema: URL дней недели и списки дней', () => {
    expect(
      canonicalHoursFromSchema([
        { dayOfWeek: 'https://schema.org/Monday', opens: '08:00', closes: '00:00' },
        {
          dayOfWeek: ['https://schema.org/Saturday', 'https://schema.org/Sunday'],
          opens: '09:00',
          closes: '18:00',
        },
      ])
    ).toBe('понедельник: 08:00–00:00, суббота: 09:00–18:00, воскресенье: 09:00–18:00');
  });

  it('mapAmenities маппит на значения из БД', () => {
    expect(
      mapAmenities([{ name: 'Душ' }, { name: 'Бесплатная парковка' }, { name: 'Бар' }])
    ).toEqual(['Душевые', 'Парковка', 'Кафе']);
  });

  it('inferType и slugify', () => {
    expect(inferType('indoor')).toBe('indoor');
    expect(inferType('outdoor')).toBe('outdoor');
    expect(inferType('indoor,outdoor')).toBe('mixed');
    expect(inferType(null)).toBe('mixed');
    expect(slugify('Падел Клуб «WIN WIN»')).toBe('падел-клуб-win-win');
  });
});

describe('dedupeCandidate', () => {
  const existing: ExistingCourt[] = [
    {
      slug: 'go-padel',
      name: 'Go Padel',
      city: 'Ярославль',
      sourceUrl: 'https://padelmesh.com/ru/ru/yaroslavl/clubs/go-padel-live',
      coordinates: { lat: 57.64815592, lng: 39.85141644 },
    },
    {
      slug: 'padel-friends',
      name: 'Padel Friends Лужники',
      city: 'Москва',
      sourceUrl: null,
      coordinates: { lat: 55.7155, lng: 37.5575 },
    },
  ];

  const base: CourtCandidate = {
    source: 'padelmesh',
    sourceUrl: 'https://padelmesh.com/ru/ru/x/clubs/y',
    name: 'Другой клуб',
    city: 'Ярославль',
    address: null,
    coordinates: { lat: 57.6, lng: 39.8 },
    type: 'mixed',
    phone: null,
    workingHours: null,
    description: null,
    image: null,
    amenities: [],
    courtsCount: null,
  };

  it('совпадение sourceUrl → duplicate', () => {
    const result = dedupeCandidate(existing, {
      ...base,
      sourceUrl: 'https://padelmesh.com/ru/ru/yaroslavl/clubs/go-padel-live',
      name: 'Совсем другое имя',
    });
    expect(result).toMatchObject({ status: 'duplicate', reason: 'sourceUrl' });
  });

  it('название+город (включая вхождение) → duplicate', () => {
    expect(dedupeCandidate(existing, { ...base, name: 'Go Padel', city: 'Ярославль' }).reason).toBe(
      'nameCity'
    );
    expect(
      dedupeCandidate(existing, { ...base, name: 'Padel Friends', city: 'Москва' }).reason
    ).toBe('nameCity');
  });

  it('координаты ближе 200 м → duplicate по nearCoords', () => {
    const result = dedupeCandidate(existing, {
      ...base,
      name: 'Совсем другое название',
      city: 'Ярославль',
      coordinates: { lat: 57.6487, lng: 39.8514 },
    });
    expect(result).toMatchObject({ status: 'duplicate', reason: 'nearCoords' });
  });

  it('разные данные → new', () => {
    const result = dedupeCandidate(existing, {
      ...base,
      name: 'Совсем другое название',
      city: 'Казань',
      coordinates: { lat: 55.79, lng: 49.18 },
    });
    expect(result.status).toBe('new');
  });

  it('совпадение значимого токена → duplicate (Территория Сквоша vs Территория. Сквош & Падел)', () => {
    const withTerritory: ExistingCourt[] = [
      {
        slug: 'территория-сквош-падел',
        name: 'Территория. Сквош & Падел',
        city: 'Екатеринбург',
        sourceUrl: null,
        coordinates: { lat: 56.83, lng: 60.6 },
      },
    ];
    const result = dedupeCandidate(withTerritory, {
      ...base,
      name: 'Территория Сквоша',
      city: 'Екатеринбург',
      coordinates: { lat: 56.91, lng: 60.61 }, // другая площадка, ~4 км — по токену ловим
    });
    expect(result).toMatchObject({ status: 'duplicate', reason: 'nameCity' });
  });

  it('разные клубы с одним общим словом < 8 символов не считаются дублем', () => {
    const pair: ExistingCourt[] = [
      { slug: 'rocket-ufa', name: 'Rocket Padel Уфа', city: 'Уфа', sourceUrl: null, coordinates: null },
    ];
    expect(dedupeCandidate(pair, { ...base, name: 'Rocket Padel Кемерово', city: 'Уфа' }).status).toBe(
      'new'
    );
  });
});

describe('refineCity / looksLikeCity', () => {
  it('мусорный city берётся из адреса', () => {
    expect(refineCity('Венецианская улица', 'Краснодар, Венецианская улица, 1')).toBe('Краснодар');
    expect(refineCity('Падел Владивосток', 'Владивосток, Приморский край, Владивосток, 3-я Поселковая улица, 20')).toBe(
      'Владивосток'
    );
  });

  it('пропускает региональные сегменты адреса', () => {
    expect(
      refineCity('проспект Космонавтов', 'Свердловская область, Екатеринбург, улица Тверитина, 45')
    ).toBe('Екатеринбург');
    expect(
      refineCity('улица Жасминовая', 'Московская область, Апрелевка, Жасминовая улица, 11')
    ).toBe('Апрелевка');
  });

  it('корректный город не меняется', () => {
    expect(refineCity('Санкт-Петербург', 'некий адрес')).toBe('Санкт-Петербург');
    expect(looksLikeCity('Нижний Новгород')).toBe(true);
    expect(looksLikeCity('3-я Мытищинская улица')).toBe(false);
    expect(looksLikeCity('Padel Club')).toBe(false);
  });
});

describe('resolveImageUrl', () => {
  const BASE = 'https://padelmesh.com';

  it('абсолютный URL — как есть', () => {
    expect(resolveImageUrl('https://images.padelmesh.com/a/b.jpg', BASE)).toBe(
      'https://images.padelmesh.com/a/b.jpg'
    );
  });

  it('корневой относительный путь → абсолютный (причина «Invalid URL»)', () => {
    expect(resolveImageUrl('/assets/clubs/photo.jpg', BASE)).toBe(
      'https://padelmesh.com/assets/clubs/photo.jpg'
    );
  });

  it('путь без слэша и протокол-относительный', () => {
    expect(resolveImageUrl('assets/logos/x.jpg', 'https://padel.myachmyach.ru')).toBe(
      'https://padel.myachmyach.ru/assets/logos/x.jpg'
    );
    expect(resolveImageUrl('//images.padelmesh.com/a.jpg', BASE)).toBe(
      'https://images.padelmesh.com/a.jpg'
    );
  });

  it('заглушка каталога, data-url и мусор → null', () => {
    expect(resolveImageUrl('/assets/clubs/club-placeholder-abc.webp', BASE)).toBeNull();
    expect(resolveImageUrl('data:image/png;base64,xxx', BASE)).toBeNull();
    expect(resolveImageUrl('', BASE)).toBeNull();
    expect(resolveImageUrl(null, BASE)).toBeNull();
    expect(resolveImageUrl('http://', BASE)).toBeNull();
  });
});

describe('фото в листинге PadelMesh (fallback на логотип)', () => {
  const html = `
  <ul>
    <li data-name="Без фото" data-city="Омск" data-club-url="/ru/ru/omsk/clubs/no-photo"
        data-latitude="54.99" data-longitude="73.39"
        data-photo-url="/assets/clubs/club-placeholder-00f37277.webp"
        data-pin-image="https://images.padelmesh.com/companies/42/logo/medium/pin.jpg"></li>
    <li data-name="Протокол" data-city="Омск" data-club-url="/ru/ru/omsk/clubs/proto"
        data-latitude="54.98" data-longitude="73.38"
        data-photo-url="//images.padelmesh.com/uploads/club_photos/1/file/small/x.jpg"></li>
  </ul>`;

  it('заглушка каталога заменяется логотипом-пином', () => {
    const items = parsePadelmeshListing(html);
    expect(items[0].image).toBe('https://images.padelmesh.com/companies/42/logo/medium/pin.jpg');
  });

  it('протокол-относительное фото становится абсолютным и переводится в large', () => {
    const items = parsePadelmeshListing(html);
    expect(items[1].image).toBe('https://images.padelmesh.com/uploads/club_photos/1/file/large/x.jpg');
  });
});

describe('candidateToCourtData', () => {
  it('запись в формате каталога: prices=[], slug уникален, описание-шаблон', () => {
    const used = new Set<string>(['go-padel']);
    const candidate: CourtCandidate = {
      source: 'padelmesh',
      sourceUrl: 'https://padelmesh.com/ru/ru/kl/clubs/go-padel-2',
      name: 'Go Padel',
      city: 'Калуга',
      address: 'ул. Ленина, 1',
      coordinates: { lat: 54.5, lng: 36.2 },
      type: 'indoor',
      phone: '+7 (484) 111-22-33',
      workingHours: 'понедельник: 09:00–22:00',
      description: null,
      image: null,
      amenities: ['Парковка'],
      courtsCount: 4,
    };

    const data = candidateToCourtData(candidate, {
      imagePath: '/images/court-placeholder.svg',
      usedSlugs: used,
    });

    expect(data.slug).toBe('go-padel-2');
    expect(data.prices).toEqual([]);
    expect(data.rating).toBe(0);
    expect(data.image).toBe('/images/court-placeholder.svg');
    expect(data.courtsCount).toBe(4);
    expect(data.source).toBe('padelmesh');
    expect(data.description).toBe('Падел-клуб «Go Padel» в городе Калуга.');

    const second = candidateToCourtData(candidate, {
      imagePath: '/images/court-placeholder.svg',
      usedSlugs: used,
    });
    // base занят → суффиксы идут по базе: go-padel-2 уже взят → go-padel-3
    expect(second.slug).toBe('go-padel-3');
    expect(uniqueSlug('go-padel', used)).toBe('go-padel-4');
  });
});