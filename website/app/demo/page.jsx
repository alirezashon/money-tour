import { pageMetadata } from '../seo';
import DemoGuide from './guide';

export const metadata = pageMetadata('demo/', 'Try the Money Tour monitoring dashboard online', 'Run a real HTTP health check, view live results and inspect logs in your own GitHub Codespace. No local installation is required.');

export default function Demo() {
  return <DemoGuide />;
}
