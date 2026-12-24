// The owner's approved wording for each automated email. No dashes between or inside sentences,
// no page count for the report, and the report is always the "Clinical Referral Report".
import { type MessageEmail, SITE } from '../_shared/emailLayout.ts';
import type { EmailKind } from './rules.ts';

type Content = Omit<MessageEmail, 'firstName'> & { subject: string };

export const LIFECYCLE_EMAILS: Record<EmailKind, Content> = {
  first_log_nudge: {
    subject: 'A quick moment for you, Warrior 🌿',
    heading: 'A quick moment for you',
    paragraphs: [
      'We know life gets busy. Whenever you have a flare up, or even a completely dry and calm day, taking 30 seconds to log it helps HidroAlly learn your unique climate and stress triggers.',
    ],
    button: { label: 'Record Your First Log', href: `${SITE}/log-episode` },
  },
  meet_chat: {
    subject: 'Questions on your mind? Talk to HidroAlly anytime 💬',
    heading: 'Talk to HidroAlly anytime',
    paragraphs: [
      'Hyperhidrosis can feel isolating, but you never have to navigate it alone.',
      'Did you know you can chat with HidroAlly 24/7? Ask about treatment options, share what is bothering you, or upload photos of affected areas to discuss what you are experiencing.',
    ],
    button: { label: 'Start a Confidential Chat', href: `${SITE}/hidro-ally` },
  },
  report_milestone: {
    subject: 'You unlocked your Clinical Referral Report (Never be dismissed again) 🩺',
    heading: 'You unlocked your Clinical Referral Report',
    paragraphs: [
      'Congratulations on reaching 10 logs! You have built clinical evidence of your condition.',
      "Too often, doctors dismiss hyperhidrosis as 'just sweating.' Your Clinical Referral Report translates your logs into objective dermatological data (HDSS scores, trigger frequencies, and regional maps) for your next consultation.",
    ],
    button: { label: 'View and Download Your Report', href: `${SITE}/care-guide` },
  },
  spotlight_radar: {
    subject: 'Find a hyperhidrosis specialist near you 🩺',
    heading: 'Find a specialist near you',
    paragraphs: [
      'Looking for a dermatologist who actually understands hyperhidrosis? Try our Specialist Radar to locate verified specialists near your area.',
    ],
    button: { label: 'Open Specialist Radar', href: `${SITE}/specialist-radar` },
  },
  spotlight_analytics: {
    subject: 'Discover your sweating patterns and peak hours 📊',
    heading: 'Discover your sweating patterns',
    paragraphs: [
      'Have you checked your Analytics recently? See your peak sweating hours, your most frequent triggers, and your dry day consistency score.',
    ],
    button: { label: 'View Your Analytics', href: `${SITE}/analytics` },
  },
  spotlight_care_guide: {
    subject: 'Evidence-based steps tailored to your skin 🌿',
    heading: 'Steps tailored to your skin',
    paragraphs: [
      'Check your personalized Care Guide for clinical routines tailored to your specific body areas, from topical care to advanced clinical options.',
    ],
    button: { label: 'Open Your Care Guide', href: `${SITE}/care-guide` },
  },
  spotlight_band: {
    subject: 'Experience wearable sweat tracking in simulation ⌚',
    heading: 'Wearable sweat tracking, in simulation',
    paragraphs: [
      'Curious how wearable sweat tracking works? Test our interactive sensor simulator before physical hardware arrives.',
    ],
    button: { label: 'Try Giftovate Band Simulator now', href: `${SITE}/giftovate-band` },
  },
};
