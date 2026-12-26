import { Khand, Noto_Serif_Devanagari } from 'next/font/google';

// Print-style body font for the e-paper columns.
export const epaperSerif = Noto_Serif_Devanagari({
  weight: ['400', '600', '700'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-epaper-serif',
  display: 'swap',
});

// Condensed bold headline face, like printed Hindi dailies.
export const epaperHead = Khand({
  weight: ['500', '600', '700'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-epaper-head',
  display: 'swap',
});
