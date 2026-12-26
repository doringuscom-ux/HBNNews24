import Epaper from '@/views/Epaper';
import { epaperSerif, epaperHead } from './fonts';

// Server wrapper: attaches the e-paper fonts and renders the client viewer.
export default function EpaperView(props) {
  return (
    <div className={`${epaperSerif.variable} ${epaperHead.variable}`}>
      <Epaper {...props} />
    </div>
  );
}
