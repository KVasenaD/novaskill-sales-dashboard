const { test, expect } = require('@playwright/test');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const dashboard = pathToFileURL(resolve(__dirname, '../index.html')).href;
const monthButtons = page => page.getByRole('group', { name: 'Выберите месяц' });
const funnelButtons = page => page.getByRole('group', { name: 'Тип обращений' });
const scenarioButtons = page => page.getByRole('group', { name: 'Быстрые сценарии' });
const slider = page => page.getByRole('slider', { name: 'Менеджеров в смене' });
const recommendation = page => page.getByRole('link', { name: 'Показать рекомендацию' });

test.use({ browserName: 'chromium', reducedMotion: 'reduce' });

test('страница загружается без ошибок и потерянных ресурсов', async ({ page }) => {
  const errors = [];
  const loaded = new Set();

  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', request => errors.push(request.url()));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  page.on('requestfinished', request => loaded.add(request.url()));

  await page.goto(dashboard);
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('main > section')).toHaveCount(6);
  await expect(page.locator('#warm')).toHaveText('176');
  await expect(page.locator('#count')).toHaveText('7');
  for (const resource of [
    'styles.css', 'app.js', 'fonts/inter-cyrillic-wght-normal.woff2',
    'fonts/inter-latin-wght-normal.woff2'
  ]) {
    await expect.poll(() => loaded.has(new URL(resource, dashboard).href)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('помесячные KPI и выделение периода', async ({ page }) => {
  await page.goto(dashboard);
  await expect(monthButtons(page).getByRole('button', { name: 'Август' })).toHaveAttribute('aria-pressed', 'true');

  for (const [month, warm, hot, warmGrowth, hotGrowth] of [
    ['Июнь', '92', '9', '0%', '0%'],
    ['Июль', '127', '14', '+38%', '+55,6%'],
    ['Август', '176', '18', '+91,3%', '+100%']
  ]) {
    await monthButtons(page).getByRole('button', { name: month }).click();
    await expect(page.locator('#warm')).toHaveText(warm);
    await expect(page.locator('#hot')).toHaveText(hot);
    await expect(page.locator('#warm-growth')).toHaveText(warmGrowth);
    await expect(page.locator('#hot-growth')).toHaveText(hotGrowth);
    await expect(monthButtons(page).getByRole('button', { pressed: true })).toHaveText(month);
    await expect(page.locator('#chart .selected')).toHaveText(month);
  }
});

test('обе воронки, их этапы и итоговая конверсия', async ({ page }) => {
  await page.goto(dashboard);

  for (const [name, stages, conversion] of [
    ['Горячие заявки', ['100', '82', '61', '43'], '43%'],
    ['Тёплые контакты', ['100', '64', '18', '7'], '7%']
  ]) {
    await funnelButtons(page).getByRole('button', { name }).click();
    await expect(page.locator('#stages b')).toHaveText(stages);
    await expect(page.locator('.comparison [aria-current=true] strong')).toHaveText(conversion);
    await expect(funnelButtons(page).getByRole('button', { pressed: true })).toHaveText(name);
  }
});

// Контрольные значения рассчитаны заранее по исходным данным отчёта.
const staffing = [
  [1, '48', 7, '685,7', '−41', 'Дефицит', 2],
  [2, '24', 14, '342,9', '−34', 'Дефицит', 3],
  [3, '16', 21, '228,6', '−27', 'Дефицит', 5],
  [4, '12', 28, '171,4', '−20', 'Дефицит', 6],
  [5, '9,6', 35, '137,1', '−13', 'Дефицит', 7],
  [6, '8', 42, '114,3', '−6', 'Дефицит', 9],
  [7, '6,86', 49, '98', '+1', 'Баланс', 10],
  [8, '6', 56, '85,7', '+8', 'Резерв', 12],
  [9, '5,33', 63, '76,2', '+15', 'Резерв', 13],
  [10, '4,8', 70, '68,6', '+22', 'Резерв', 14],
  [11, '4,36', 77, '62,3', '+29', 'Резерв', 16],
  [12, '4', 84, '57,1', '+36', 'Резерв', 17],
  [13, '3,69', 91, '52,7', '+43', 'Резерв', 19],
  [14, '3,43', 98, '49', '+50', 'Резерв', 20],
  [15, '3,2', 105, '45,7', '+57', 'Резерв', 21]
];

for (const [count, load, capacity, utilization, difference, status, staff] of staffing) {
  test(`калькулятор штата, менеджеров в смене: ${count}`, async ({ page }) => {
    await page.goto(dashboard);
    await slider(page).fill(String(count));
    await expect(page.locator('#count')).toHaveText(String(count));
    await expect(page.locator('#load')).toHaveText(load + ' ч');
    await expect(page.locator('#capacity')).toHaveText(capacity + ' ч');
    await expect(page.locator('#utilization')).toHaveText(utilization + '%');
    await expect(page.locator('#gauge-value')).toHaveText(utilization + '%');
    await expect(page.locator('#difference')).toHaveText(difference + ' ч');
    await expect(page.locator('#status')).toHaveText(status);
    await expect(page.locator('#headcount')).toHaveText(staff + ' чел.');
  });
}

test('быстрые сценарии и ползунок синхронизируются в обе стороны', async ({ page }) => {
  await page.goto(dashboard);
  const buttons = scenarioButtons(page);

  for (const [name, staff] of [['8', '12 чел.'], ['9', '13 чел.'], ['7', '10 чел.']]) {
    await buttons.getByRole('button', { name, exact: true }).click();
    await expect(slider(page)).toHaveValue(name);
    await expect(buttons.getByRole('button', { pressed: true })).toHaveText(name);
    await expect(page.locator('#headcount')).toHaveText(staff);
  }

  for (const name of ['9', '7', '8']) {
    await slider(page).fill(name);
    await expect(buttons.getByRole('button', { pressed: true })).toHaveText(name);
  }

  await slider(page).fill('6');
  await expect(buttons.getByRole('button', { pressed: true })).toHaveCount(0);
});

test('кнопка рекомендации прокручивает к итоговому решению', async ({ page }) => {
  await page.goto(dashboard);
  await recommendation(page).click();
  await expect(page).toHaveURL(dashboard + '#decision');
  await expect(page.locator('#decision-title')).toBeInViewport();
  await expect(page.locator('#decision')).toBeFocused();
});

for (const width of [360, 768, 1440]) {
  test(`нет горизонтальной прокрутки при ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(dashboard);
    await page.evaluate(() => document.fonts.ready);
    await slider(page).fill('1');
    await expect(page.locator('#gauge-value')).toHaveText('685,7%');
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return Math.max(root.scrollWidth, document.body.scrollWidth) - root.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('основные элементы доступны через Tab и работают с клавиатуры', async ({ page }) => {
  await page.goto(dashboard);
  const tab = () => page.keyboard.press('Tab');
  const enter = () => page.keyboard.press('Enter');
  const space = () => page.keyboard.press('Space');

  await tab();
  await expect(page.getByRole('button', { name: 'Распечатать отчёт' })).toBeFocused();
  await tab();
  await expect(recommendation(page)).toBeFocused();
  await enter();
  await expect(page).toHaveURL(dashboard + '#decision');
  await expect(page.locator('#decision')).toBeFocused();

  await page.goto(dashboard);
  await tab();
  await tab();
  await tab();
  await expect(monthButtons(page).getByRole('button', { name: 'Июнь' })).toBeFocused();
  await tab();
  await expect(monthButtons(page).getByRole('button', { name: 'Июль' })).toBeFocused();
  await space();
  await expect(page.locator('#warm')).toHaveText('127');

  await tab();
  await tab();
  await tab();
  await expect(funnelButtons(page).getByRole('button', { name: 'Горячие заявки' })).toBeFocused();
  await enter();
  await expect(page.locator('#stages b').last()).toHaveText('43');

  await tab();
  await expect(slider(page)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(slider(page)).toHaveValue('6');
  await expect(page.locator('#status')).toHaveText('Дефицит');

  await tab();
  await expect(scenarioButtons(page).getByRole('button', { name: '7' })).toBeFocused();
  await space();
  await expect(slider(page)).toHaveValue('7');
  await expect(page.locator('#status')).toHaveText('Баланс');
});
