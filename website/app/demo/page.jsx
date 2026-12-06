import { pageMetadata } from '../seo';
import DemoGuide from './guide';

export const metadata = pageMetadata('demo/', 'Try Money Tour service checks in your browser', 'Explore the email trial for Money Tour, run on-demand checks and read your reports. Developers can also launch the full dashboard in a personal Codespace.');

export default function Demo() {
  return <DemoGuide />;
}
