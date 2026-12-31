import { type MessageEmail, SITE } from './emailLayout.ts';

// Prepared announcement copy only. Importing this never sends an email.
export const NEW_YEAR_2027_EMAIL: Omit<MessageEmail, 'firstName'> & { subject: string } = {
  subject: 'Happy New Year from HidroAlly ✨',
  heading: 'Thank you for being part of our 2026 story',
  paragraphs: [
    'As 2026 comes to a close, thank you for trusting HidroAlly with your journey. Every episode you logged, every dry day you noted, and every pattern you tracked helped build a kinder, smarter space for people living with hyperhidrosis.',
    'In 2027, we are right beside you with clearer patterns, steadier days, and care that truly understands. Whether you are tracking triggers or talking things through with HidroAlly, we are cheering you on every step of the way.',
    'Wishing you comfort, confidence, and calmer days in the year ahead.',
  ],
  button: { label: 'Open HidroAlly', href: `${SITE}/home` },
};