import { Khand, Mukta } from 'next/font/google';

// Clean, slightly narrow sans-serif body text, like the columns of printed Hindi dailies.
export const epaperBody = Mukta({
  weight: ['400', '500', '700'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-epaper-body',
  display: 'swap',
});

// Condensed headline face, like printed Hindi dailies.
export const epaperHead = Khand({
  weight: ['400', '500', '600', '700'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-epaper-head',
  display: 'swap',
});
