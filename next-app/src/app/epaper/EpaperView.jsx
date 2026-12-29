import Epaper from '@/views/Epaper';
import { epaperBody, epaperHead } from './fonts';

// Server wrapper: attaches the e-paper fonts and renders the client viewer.
export default function EpaperView(props) {
  return (
    <div className={`${epaperBody.variable} ${epaperHead.variable}`}>
      <Epaper {...props} />
    </div>
  );
}
