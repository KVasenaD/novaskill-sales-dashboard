'use strict';

const byId = id => document.getElementById(id);
const format = (value, digits = 1) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: digits });

function selectButton(buttons, selected) {
  buttons.forEach((button, index) => {
    button.setAttribute('aria-pressed', String(index === selected));
  });
}

const demand = [
  { month: 'Июнь', warm: 92, hot: 9 },
  { month: 'Июль', warm: 127, hot: 14 },
  { month: 'Август', warm: 176, hot: 18 }
];
const months = document.querySelectorAll('#months button');
const chart = byId('chart');
let selectedMonth = 2;

function drawChart() {
  // Координаты в пикселях сохраняют размер подписей при изменении ширины.
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;
  chart.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  const left = 34;
  const right = width - 2;
  const inset = Math.min(64, (right - left) * 0.13);
  const x = index => left + inset + index * (right - left - 2 * inset) / 2;
  const y = value => 12 + (height - 44) * (1 - value / 200);
  const band = Math.min(inset * 1.65, 92);
  let svg = `<rect x="${x(selectedMonth) - band / 2}" y="2" width="${band}" height="${y(0) - 2}" rx="7" fill="#ecf8f8"/>`;
  for (const tick of [0, 50, 100, 150, 200]) {
    svg += `<line x1="${left}" y1="${y(tick)}" x2="${right}" y2="${y(tick)}" stroke="#dce4ec" stroke-dasharray="${tick ? '4 4' : 'none'}"/>
      <text x="${left - 10}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`;
  }
  demand.forEach(({month}, i) => {
    svg += `<text class="${i === selectedMonth ? 'selected' : ''}" x="${x(i)}" y="${height - 7}" text-anchor="middle">${month}</text>`;
  });
  for (const key of ['warm', 'hot']) {
    const points = demand.map((item, i) => x(i) + ',' + y(item[key])).join(' ');
    svg += `<g class="${key}">`;
    if (key === 'warm') {
      svg += `<polygon points="${x(0)},${y(0)} ${points} ${x(2)},${y(0)}" fill="currentColor" opacity=".055"/>`;
    }
    svg += `<polyline points="${points}" stroke="currentColor" stroke-width="3" stroke-linejoin="round" fill="none"/>`;
    demand.forEach((item, i) => {
      const active = i === selectedMonth;
      const radius = active ? 5.5 : 4.5;
      const marker = key === 'warm'
        ? `<circle r="${radius}"/>`
        : `<rect x="${-radius}" y="${-radius}" width="${radius * 2}" height="${radius * 2}" rx="2"/>`;
      svg += `<g transform="translate(${x(i)} ${y(item[key])})">
        ${active ? '<circle r="11" fill="currentColor" opacity=".13"/>' : ''}
        <g stroke="currentColor" stroke-width="2.5" fill="${active ? 'currentColor' : 'white'}">${marker}</g>
        <text y="-15" text-anchor="middle">${item[key]}</text>
      </g>`;
    });
    svg += '</g>';
  }
  chart.innerHTML = svg;
  chart.setAttribute('aria-label', 'Среднее за день. Тёплые контакты и горячие заявки соответственно. ' +
    demand.map(d => d.month + ' — ' + d.warm + ' и ' + d.hot).join('. ') +
    '. Выбран месяц — ' + demand[selectedMonth].month);
}

function showMonth(index) {
  selectedMonth = index;
  selectButton(months, index);
  const data = demand[index];
  for (const key of ['warm', 'hot']) {
    const growth = (data[key] / demand[0][key] - 1) * 100;
    byId(key).textContent = data[key];
    byId(key + '-growth').textContent = (growth > 0 ? '+' : '') + format(growth) + '%';
  }
  const period = ['В июне', 'В июле', 'В августе'][index];
  byId('ratio').textContent = period + ' на 1 горячую заявку приходилось ' + format(data.warm / data.hot) + ' тёплого контакта.';
  drawChart();
}

months.forEach((button, i) => button.addEventListener('click', () => showMonth(i)));
showMonth(selectedMonth);
new ResizeObserver(drawChart).observe(chart);

const audiences = document.querySelectorAll('#audience button');
const funnels = [[100, 64, 18, 7], [100, 82, 61, 43]];
function showFunnel(index) {
  selectButton(audiences, index);
  const labels = [
    audiences[index].textContent,
    'Начали диалог',
    'Оформили заказ или внесли деньги',
    'Полностью оплатили за 14 дней'
  ];
  const values = funnels[index];
  byId('stages').classList.toggle('hot', index === 1);
  byId('stages').innerHTML = values.map((value, i) => `
    <li><span>${labels[i]}</span>
      <div class="track" aria-hidden="true"><div style="width:${value}%"></div></div>
      <b>${value}</b>
    </li>`).join('');
  document.querySelectorAll('.comparison > div').forEach((group, i) => {
    group.setAttribute('aria-current', String(i === index));
    group.querySelector('strong').textContent = funnels[i][3] + '%';
  });
}
audiences.forEach((button, i) => button.addEventListener('click', () => showFunnel(i)));
showFunnel(0);

const slider = byId('manager-count');
const scenarios = [...document.querySelectorAll('.scenarios button')];
const hours = 48;
const shift = 7;
const minimum = Math.ceil(hours / shift);
const peopleForms = new Intl.PluralRules('ru-RU');

function updateStaff() {
  const count = slider.valueAsNumber;
  const capacity = count * shift;
  const difference = capacity - hours;
  const people = Math.ceil(count * 7 / 5);
  const status = count < minimum ? 'Дефицит' : count === minimum ? 'Баланс' : 'Резерв';
  const unit = peopleForms.select(people) === 'few' ? 'человека' : 'человек';
  byId('count').value = count;
  slider.parentElement.style.setProperty('--position', (count - slider.min) / (slider.max - slider.min) * 100 + '%');
  selectButton(scenarios, scenarios.findIndex(button => Number(button.textContent) === count));
  byId('load').textContent = format(hours / count, 2) + ' ч';
  byId('capacity').textContent = capacity + ' ч';
  const utilization = hours / capacity * 100;
  // Общая шкала до 125% для обычных смен. При сильной перегрузке расширяем её.
  const limit = utilization <= 125 ? 125 : Math.ceil(utilization / 50) * 50;
  const gauge = byId('gauge');
  gauge.style.setProperty('--threshold', 100 / limit * 100 + '%');
  gauge.style.setProperty('--used', utilization / limit * 100 + '%');
  byId('scale-end').textContent = limit + '%';
  byId('utilization').textContent = format(utilization) + '%';
  byId('gauge-value').textContent = byId('utilization').textContent;
  byId('difference').textContent = (difference < 0 ? '−' : '+') + Math.abs(difference) + ' ч';
  byId('headcount').textContent = people + ' чел.';
  byId('staff').textContent = people + ' ' + unit;
  byId('status').textContent = status;
  byId('balance').textContent = (difference < 0 ? 'Не хватает ' : 'В резерве ') + Math.abs(difference) + ' ч в день';
  document.querySelector('.calculator').classList.toggle('deficit', difference < 0);
}

slider.addEventListener('input', updateStaff);
scenarios.forEach(button => button.addEventListener('click', () => {
  slider.value = button.textContent;
  updateStaff();
}));
updateStaff();

byId('print-report').addEventListener('click', () => window.print());
