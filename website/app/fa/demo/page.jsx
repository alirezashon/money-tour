import { pageMetadata } from '../../seo';
import DemoGuide from '../../demo/guide';

export const metadata = pageMetadata('fa/demo/', 'دموی آنلاین مانی‌تور | بررسی سرویس با مرورگر', 'با دموی ایمیلی مانی‌تور آشنا شوید، پایش‌های محدود اجرا کنید و گزارش‌ها را ببینید. نسخهٔ کامل داشبورد برای توسعه‌دهنده‌ها در فضای شخصی گیت‌هاب هم در دسترس است.', 'fa');

export default function Demo() {
  return <DemoGuide persian />;
}
