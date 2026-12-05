import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const compiled = await build({ entryPoints: ['src/ui/locale.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const { translate, translateMessage, direction, resolveLanguage, createFormatters } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

test('language selection supports Persian, English and Arabic with matching direction and numbers', () => {
  assert.equal(resolveLanguage(undefined), 'en');
  assert.equal(resolveLanguage('invalid'), 'en');
  assert.equal(resolveLanguage('fa'), 'fa');
  assert.equal(direction('en'), 'ltr');
  assert.equal(direction('ar'), 'rtl');
  assert.equal(direction('fa'), 'rtl');
  assert.equal(translate('en', 'اتاق کنترل'), 'Control room');
  assert.equal(translate('ar', 'اتاق کنترل'), 'غرفة التحكم');
  assert.equal(translate('fa', '{count} ثانیه', { count: '۱۲' }), '۱۲ ثانیه');
  assert.equal(translate('en', '{count} ثانیه', { count: 12 }), '12s');
  assert.equal(createFormatters('en').number(1234), '1,234');
  assert.equal(createFormatters('fa').number(12), '۱۲');
  assert.equal(createFormatters('ar').number(12), '١٢');
  assert.equal(createFormatters('en').formatTime(null), '—');
});

test('stored results and validation errors localize while preserving dynamic user data', () => {
  assert.equal(translateMessage('en', 'پاسخ با وضعیت مورد انتظار دریافت شد.'), 'Response matched the expected status.');
  assert.equal(translateMessage('ar', 'وضعیت پاسخ 503 با مقدار مورد انتظار سازگار نیست.'), 'حالة الاستجابة 503 لا تطابق الحالة المتوقعة.');
  assert.equal(translateMessage('en', 'مقدار «نام پایش» لازم است.'), '“Monitor name” is required.');
  assert.equal(translateMessage('en', 'قرارداد API $& {custom} بارگذاری شد.'), 'Loaded the API $& {custom} specification.');
  assert.equal(translateMessage('ar', 'پایش «سرویس من» حذف می‌شود و بررسی دوره‌ای آن پایان می‌یابد.'), 'ستُحذف المراقبة «سرویس من» وتتوقف فحوصها الدورية.');
  assert.equal(translateMessage('en', 'Unknown upstream message'), 'Unknown upstream message');
});
