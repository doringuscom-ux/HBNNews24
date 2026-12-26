import EpaperView from '../EpaperView';
import { loadEditionData } from '../loadEdition';

// Live preview used inside the admin "E-Paper Layout" panel. Not for search engines.
export const metadata = {
  title: 'E-Paper Preview',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function Page() {
  const data = await loadEditionData({ preview: true });
  return <EpaperView {...data} />;
}
