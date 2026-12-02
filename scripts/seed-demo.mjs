#!/usr/bin/env node
// Seeds 26 synthetic, clearly-marked demo items (is_demo = 1) into a LOCAL or DEMO database.
// Usage: node scripts/seed-demo.mjs --local | --env demo
// Refuses production: the real school database must never contain fake inventory.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const local = args.includes('--local');
const envIdx = args.indexOf('--env');
const env = envIdx >= 0 ? args[envIdx + 1] : undefined;
if (env === 'production' || (!local && env !== 'demo')) {
  process.stderr.write('Refusing: use --local or --env demo. Demo data is never written to production.\n');
  process.exit(1);
}

// [title_ru, title_kk, category, color, location, keywords, description]
const ITEMS = [
  ['Синий рюкзак с брелоком', 'Кілт салғышы бар көк рюкзак', 'backpack', 'blue', 'corridor', 'рюкзак портфель брелок', 'Тканевый рюкзак, два отделения.'],
  ['Чёрный рюкзак', 'Қара рюкзак', 'backpack', 'black', 'gym', 'рюкзак сумка', 'Спортивный рюкзак без надписей.'],
  ['Розовая сумка для сменки', 'Ауыстыратын аяқ киімге арналған қызғылт сөмке', 'backpack', 'pink', 'locker_room', 'сумка сменка мешок', 'Мешок на завязках.'],
  ['Бутылка для воды, зелёная', 'Жасыл су бөтелкесі', 'bottle', 'green', 'gym', 'бутылка вода спорт', 'Пластиковая, 500 мл.'],
  ['Металлический термос', 'Металл термос', 'bottle', 'silver', 'canteen', 'термос бутылка', 'Небольшой термос с крышкой-чашкой.'],
  ['Голубая бутылка', 'Ашық көк бөтелке', 'bottle', 'light_blue', 'classroom', 'бутылка', 'Бутылка с наклейками.'],
  ['Беспроводные наушники в белом кейсе', 'Ақ қаптағы сымсыз құлаққап', 'headphones', 'white', 'library', 'наушники кейс airpods', 'Кейс без чехла.'],
  ['Проводные наушники', 'Сымды құлаққап', 'headphones', 'black', 'assembly_hall', 'наушники провод', 'Наушники-вкладыши.'],
  ['Пенал с котиками', 'Мысықтары бар қаламсауыт', 'pencil_case', 'purple', 'classroom', 'пенал ручки', 'Пенал на молнии, внутри ручки.'],
  ['Жёлтый пенал', 'Сары қаламсауыт', 'pencil_case', 'yellow', 'corridor', 'пенал', 'Твёрдый пенал-коробка.'],
  ['Учебник по математике, 6 класс', '6-сынып математика оқулығы', 'book', 'multicolor', 'classroom', 'учебник книга математика', 'Учебник в прозрачной обложке.'],
  ['Тетрадь в клетку', 'Тор көзді дәптер', 'book', 'red', 'library', 'тетрадь', 'Общая тетрадь, 48 листов.'],
  ['Тёмно-синяя куртка', 'Қою көк күртке', 'clothing', 'navy', 'entrance', 'куртка одежда', 'Демисезонная куртка с капюшоном.'],
  ['Серая кофта с капюшоном', 'Капюшоны бар сұр кофта', 'clothing', 'grey', 'gym', 'кофта худи толстовка', 'Худи без принта.'],
  ['Вязаная шапка', 'Тоқылған бөрік', 'clothing', 'beige', 'schoolyard', 'шапка', 'Шапка с помпоном.'],
  ['Красный шарф', 'Қызыл шарф', 'clothing', 'red', 'entrance', 'шарф', 'Длинный шерстяной шарф.'],
  ['Наручные часы', 'Қол сағаты', 'accessory', 'black', 'gym', 'часы', 'Электронные часы на силиконовом ремешке.'],
  ['Очки в футляре', 'Қаптағы көзілдірік', 'accessory', 'brown', 'library', 'очки футляр', 'Очки для зрения в твёрдом футляре.'],
  ['Заколка-бант', 'Бантик шаш қыстырғыш', 'accessory', 'pink', 'assembly_hall', 'заколка бант', 'Большой бант на заколке.'],
  ['Футбольный мяч', 'Футбол добы', 'sports', 'white', 'schoolyard', 'мяч футбол', 'Мяч, размер 4.'],
  ['Кроссовки в мешке', 'Қаптағы кроссовка', 'sports', 'white', 'locker_room', 'кроссовки обувь сменка', 'Белые кроссовки.'],
  ['Скакалка', 'Секіртпе', 'sports', 'orange', 'gym', 'скакалка', 'Скакалка с пластиковыми ручками.'],
  ['Зарядное устройство USB-C', 'USB-C зарядтағышы', 'electronics', 'white', 'classroom', 'зарядка кабель', 'Блок питания с кабелем.'],
  ['Калькулятор', 'Калькулятор', 'electronics', 'grey', 'classroom', 'калькулятор', 'Инженерный калькулятор.'],
  ['Набор цветных ручек', 'Түрлі түсті қаламдар жинағы', 'stationery', 'multicolor', 'corridor', 'ручки канцелярия', 'Ручки в резинке.'],
  ['Линейка 30 см', '30 см сызғыш', 'stationery', 'transparent', 'classroom', 'линейка', 'Прозрачная пластиковая линейка.'],
];
const SLOTS = ['A-01', 'A-02', 'A-03', 'A-04', 'B-01', 'B-02', 'B-03', 'B-04', 'C-01', 'C-02'];
const DAY = 86_400_000;

const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const iso = (ms) => new Date(ms).toISOString();
const ymd = (ms) => iso(ms).slice(0, 10);

function itemSql([titleRu, titleKk, category, color, location, keywords, desc], i, now) {
  const foundMs = now - ((i * 37) % 150 + 1) * DAY; // deterministic spread over ~5 months
  // Every third item is already returned so statistics are non-trivial; returned items stay unpublished.
  const returned = i % 3 === 2;
  const status = returned ? 'returned' : i % 7 === 5 ? 'reserved' : 'in_storage';
  const returnedAt = returned ? q(iso(foundMs + ((i % 9) + 1) * DAY)) : 'NULL';
  return `INSERT INTO items (title_ru, title_kk, description_public, category, primary_color, search_keywords, location, found_on, storage_slot, status, is_published, is_demo, stored_at, returned_at)
VALUES (${q(titleRu)}, ${q(titleKk)}, ${q(desc)}, ${q(category)}, ${q(color)}, ${q(keywords)}, ${q(location)}, ${q(ymd(foundMs))}, ${q(SLOTS[i % SLOTS.length])}, ${q(status)}, ${returned ? 0 : 1}, 1, ${q(iso(foundMs))}, ${returnedAt});`;
}

function buildSql(now) {
  return [
    // Idempotent: wipe previous demo rows only. Claims/reports referencing demo items go first.
    'DELETE FROM pickup_credentials WHERE claim_id IN (SELECT c.id FROM claims c JOIN items i ON i.id = c.item_id WHERE i.is_demo = 1);',
    'DELETE FROM claims WHERE item_id IN (SELECT id FROM items WHERE is_demo = 1);',
    'UPDATE found_reports SET item_id = NULL WHERE item_id IN (SELECT id FROM items WHERE is_demo = 1);',
    'DELETE FROM items WHERE is_demo = 1;',
    ...SLOTS.map((s) => `INSERT OR IGNORE INTO storage_slots (code, zone, note) VALUES (${q(s)}, ${q(s[0])}, '');`),
    ...ITEMS.map((it, i) => itemSql(it, i, now)),
    "UPDATE items SET code = 'FM-' || printf('%04d', id) WHERE code IS NULL;",
  ].join('\n');
}

const dir = mkdtempSync(join(tmpdir(), 'findme-seed-'));
const file = join(dir, 'seed.sql');
writeFileSync(file, buildSql(Date.now()));
const target = local ? ['--local'] : ['--remote', '--env', 'demo'];
execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', ...target, '--file', file], { stdio: 'inherit' });
process.stdout.write(`Seeded ${ITEMS.length} demo items (${local ? 'local' : 'demo'}).\n`);
