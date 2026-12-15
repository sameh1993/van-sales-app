/**
 * حسابات الفلوس بدون أرقام عشرية عائمة.
 * كل المبالغ بتتحول لوحدات صحيحة بمقياس 4 خانات عشرية (DECIMAL(18,4)).
 */

const SCALE = 10000n;

function toUnits(value) {
  if (value === null || value === undefined || value === '') return 0n;
  let str = String(value).trim().replace(/,/g, '');
  if (str === '' || str === '-' || str === '+') return 0n;

  let sign = 1n;
  if (str[0] === '-') { sign = -1n; str = str.slice(1); }
  else if (str[0] === '+') { str = str.slice(1); }

  const [intPart = '0', fracPart = ''] = str.split('.');
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(fracPart)) {
    throw new Error('قيمة رقمية غير صحيحة: ' + value);
  }

  const intUnits = BigInt(intPart || '0') * SCALE;
  const frac = (fracPart + '0000').slice(0, 4);
  let fracUnits = BigInt(frac);
  const rest = fracPart.slice(4);
  if (rest && Number(rest[0]) >= 5) fracUnits += 1n;

  return sign * (intUnits + fracUnits);
}

function fromUnits(units) {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(4, '0');
  return (negative ? '-' : '') + intPart.toString() + '.' + fracPart;
}

/** تقريب نص مبلغ لعدد خانات أقل (افتراضي 2) */
function round(value, decimals = 2) {
  const units = toUnits(value);
  if (decimals >= 4) return fromUnits(units);
  const factor = 10n ** BigInt(4 - decimals);
  let q = units / factor;
  const r = units % factor;
  if (r !== 0n) {
    const half = factor / 2n;
    if (r >= half) q += (units < 0n ? -1n : 1n);
  }
  return fromUnits(q * factor);
}

function add(a, b) { return fromUnits(toUnits(a) + toUnits(b)); }
function sub(a, b) { return fromUnits(toUnits(a) - toUnits(b)); }

/** ضرب مبلغ في كمية (الكمية كمان ممكن تكون عشرية) */
function mul(a, b) {
  return fromUnits((toUnits(a) * toUnits(b)) / SCALE);
}

function mulQty(price, qty) {
  return mul(price, qty);
}

/** قسمة مبلغ على مبلغ (لنسب الخصم) */
function div(a, b) {
  const denominator = toUnits(b);
  if (denominator === 0n) throw new Error('لا يمكن القسمة على صفر');
  return fromUnits((toUnits(a) * SCALE) / denominator);
}

/** نسبة مئوية من مبلغ، مقربة لخانتين (عملة) */
function percentOf(amount, percent) {
  return round(div(mul(amount, percent), '100'), 2);
}

function isZero(value) { return toUnits(value) === 0n; }
function neg(value) { return fromUnits(-toUnits(value)); }
function abs(value) { return fromUnits(toUnits(value) < 0n ? -toUnits(value) : toUnits(value)); }
function gte(a, b) { return toUnits(a) >= toUnits(b); }
function lte(a, b) { return toUnits(a) <= toUnits(b); }
function lt(a, b) { return toUnits(a) < toUnits(b); }
function gt(a, b) { return toUnits(a) > toUnits(b); }

module.exports = { toUnits, fromUnits, round, add, sub, mul, mulQty, div, percentOf, isZero, neg, abs, gte, lte, lt, gt };
