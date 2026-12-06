import { pageMetadata } from '../../seo';
import DemoGuide from '../../demo/guide';

export const metadata = pageMetadata('fa/demo/', 'دموی آنلاین مانی‌تور | آزمایش داشبورد پایش', 'بدون نصب، در فضای شخصی گیت‌هاب یک پایش واقعی اجرا کنید و زمان پاسخ، نتایج زنده و لاگ‌های آن را در داشبورد مانی‌تور ببینید.', 'fa');

export default function Demo() {
  return <DemoGuide persian />;
}
