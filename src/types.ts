import type { Timestamp } from 'firebase/firestore';

export type SignType = 'whale' | 'teddy_bear' | 'cardinal' | 'rainbow' | 'fox';
export type SightingStatus = 'pending' | 'approved' | 'declined';
export type InquiryTopic = 'general' | 'volunteer' | 'partnership' | 'resources';
export type InquiryStatus = 'new' | 'reviewed';

export interface Sighting {
  id: string;
  signType: SignType;
  sightingDate: string;
  locationLabel: string;
  lat: number;
  lng: number;
  story: string;
  displayName: string;
  photoDataUrl: string;
  permissionGranted: boolean;
  status: SightingStatus;
  ownerId: string;
  createdAt?: Timestamp | null;
  reviewedAt?: Timestamp | null;
}

export interface Inquiry {
  id: string;
  topic: InquiryTopic;
  name: string;
  contactEmail: string;
  message: string;
  status: InquiryStatus;
  ownerId: string;
  createdAt?: Timestamp | null;
}

export interface BlockedUser {
  id: string;
  reason: string;
  blockedBy: string;
  blockedAt?: Timestamp | null;
}

export type NewsCategory = 'update' | 'story' | 'event';

export interface NewsPost {
  id: string;
  category: NewsCategory;
  title: string;
  summary: string;
  body: string;
  eventDate: string;
  eventLocation: string;
  photoDataUrl: string;
  photoCaption: string;
  published: boolean;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const NEWS_CATEGORY_META: Record<
  NewsCategory,
  { label: string; accent: string; bgTint: string }
> = {
  update: {
    label: 'Update',
    accent: '#154363',
    bgTint: '#e3f0f8',
  },
  story: {
    label: 'Shared Story',
    accent: '#8c5332',
    bgTint: '#f8ece4',
  },
  event: {
    label: 'Upcoming Event',
    accent: '#245c3c',
    bgTint: '#e7f4ec',
  },
};

export interface SignMeta {
  id: SignType;
  label: string;
  plural: string;
  shortDesc: string;
  accent: string;
  bgTint: string;
  emoji: string;
}

export const SIGNS_LIST: SignMeta[] = [
  {
    id: 'whale',
    label: 'Whale',
    plural: 'Whales',
    shortDesc: 'Calm strength across deep water',
    accent: '#1b5f8a',
    bgTint: '#f2f7fb',
    emoji: '🐋',
  },
  {
    id: 'teddy_bear',
    label: 'Teddy bear',
    plural: 'Teddy bears',
    shortDesc: 'Comfort, warmth, and closeness',
    accent: '#8c6239',
    bgTint: '#faf5ef',
    emoji: '🧸',
  },
  {
    id: 'cardinal',
    label: 'Cardinal',
    plural: 'Cardinals',
    shortDesc: 'A bright reminder of love nearby',
    accent: '#a92228',
    bgTint: '#faf5f3',
    emoji: '❤️',
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    plural: 'Rainbows',
    shortDesc: 'Light appearing after the storm',
    accent: '#1f6466',
    bgTint: '#f2f8f7',
    emoji: '🌈',
  },
  {
    id: 'fox',
    label: 'Fox',
    plural: 'Foxes',
    shortDesc: 'Gentle presence in unexpected moments',
    accent: '#9a3f14',
    bgTint: '#fbf4ee',
    emoji: '🦊',
  },
];

export const SIGN_BY_ID: Record<SignType, SignMeta> = SIGNS_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SignType, SignMeta>
);

export interface SupportGuide {
  id: string;
  symbol: string;
  title: string;
  summary: string;
  details: string[];
  note: string;
}

export const SUPPORT_GUIDES: SupportGuide[] = [
  {
    id: 'bereaved-families',
    symbol: '🤍',
    title: 'For bereaved families',
    summary:
      'Starting points, practical guidance, and compassionate support options for families navigating stillbirth and pregnancy loss.',
    details: [
      'Take decisions one gentle hour at a time—you do not have to carry every detail today.',
      'Ask your care team about bereavement support coordinators, memory boxes, and follow-up visits.',
      'Give yourself permission to grieve in your own way; partners and family members often grieve differently and on different timelines.',
    ],
    note: 'If you need someone to talk to right now, free 24/7 support is available via Postpartum Support International (call or text 1-800-944-4773) or the 988 Lifeline (call or text 988).',
  },
  {
    id: 'supporting-someone',
    symbol: '🫶',
    title: 'Supporting someone',
    summary:
      'Thoughtful ways partners, relatives, and friends can show up steadily for a grieving family without needing the perfect words.',
    details: [
      'Say their baby’s name out loud—hearing their child remembered is often a deep comfort.',
      'Offer specific, low-pressure help (dropping off a meal, running an errand, handling a phone call) rather than asking them to coordinate.',
      'Keep checking in weeks and months later, especially around due dates, holidays, and anniversaries.',
    ],
    note: 'Even a brief message like “Thinking of you and your baby today—no need to reply” means more than you may realize.',
  },
  {
    id: 'grief-remembrance',
    symbol: '🌿',
    title: 'Grief and remembrance',
    summary:
      'Meaningful ideas for honoring a baby, preserving cherished memories, and finding caring community at your own pace.',
    details: [
      'Create a quiet ritual on meaningful dates—lighting a candle, visiting water, or writing a letter.',
      'Notice the small symbols that connect you to your baby and share them whenever it brings peace.',
      'Connect with peer support circles or visit a local wind phone or memorial garden whenever you feel ready.',
    ],
    note: 'There is no timeline for remembrance—honor your child in whatever way brings comfort to your family.',
  },
];

export interface CrisisLifeline {
  id: string;
  name: string;
  actionLabel: string;
  href: string;
  description: string;
}

export const CRISIS_LIFELINES: CrisisLifeline[] = [
  {
    id: 'psi',
    name: 'Postpartum Support International',
    actionLabel: 'Call or text 1-800-944-4773',
    href: 'tel:18009444773',
    description: 'Free, confidential perinatal loss & mental health helpline (English & Spanish).',
  },
  {
    id: '988',
    name: '988 Suicide & Crisis Lifeline',
    actionLabel: 'Call or text 988',
    href: 'tel:988',
    description: 'Free, 24/7 confidential support when grief feels overwhelming.',
  },
  {
    id: 'star-legacy',
    name: 'Star Legacy Foundation',
    actionLabel: 'Call 855-332-2442',
    href: 'tel:8553322442',
    description: 'Dedicated stillbirth & pregnancy loss family support line and virtual groups.',
  },
];

export interface AwarenessTopic {
  id: string;
  title: string;
  subtitle: string;
  overview: string;
  keyPoints: string[];
}

export const AWARENESS_TOPICS: AwarenessTopic[] = [
  {
    id: 'understanding',
    title: 'Understanding stillbirth',
    subtitle: 'Definitions and compassionate context',
    overview:
      'In the United States, stillbirth is generally defined as the loss of a baby at or after 20 weeks of pregnancy. Behind every clinical definition is a loved child and a family forever changed.',
    keyPoints: [
      'Stillbirth can occur before or during labor and affects families from every background.',
      'Clear, empathetic language helps families feel respected and heard in clinical settings.',
      'Open community dialogue helps expectant families feel empowered to ask questions and speak up about changes in fetal movement.',
    ],
  },
  {
    id: 'facts',
    title: 'Facts and statistics',
    subtitle: 'Why visibility and research matter',
    overview:
      'Stillbirth happens far more often than most people realize—affecting roughly 1 in 175 births in the United States—yet silence often leaves grieving families feeling isolated.',
    keyPoints: [
      'Every year, thousands of families across the U.S. experience the sudden loss of a baby to stillbirth.',
      'Raising public awareness helps advocate for improved prenatal monitoring and bereavement standards of care.',
      'Families deserve transparent answers, compassionate follow-up, and continued investment in maternal-fetal research.',
    ],
  },
  {
    id: 'research',
    title: 'Research and prevention',
    subtitle: 'Current evidence and initiatives',
    overview:
      'Dedicated researchers, clinicians, and parent advocates are working to better understand placental health, fetal movement tracking, and preventable causes of stillbirth.',
    keyPoints: [
      'Paying attention to changes in a baby’s movement patterns during the third trimester is an important conversation to have with your provider.',
      'Ongoing placental and maternal-health research aims to identify risks earlier in pregnancy.',
      'Noah’s Crew supports awareness efforts that bring evidence-based education to expectant parents and care teams.',
    ],
  },
  {
    id: 'campaigns',
    title: 'Awareness campaigns',
    subtitle: 'Ways to help break the silence',
    overview:
      'Open, compassionate conversations replace isolation with community. Sharing stories, remembrance dates, and reliable information makes stillbirth visible.',
    keyPoints: [
      'October is Pregnancy and Infant Loss Awareness Month, including the global Wave of Light on October 15.',
      'Sharing Signs of Noah invites friends and neighbors into gentle remembrance year-round.',
      'Follow our Recent News & Events section and Instagram pages for upcoming community walks and drives.',
    ],
  },
];

export interface HelpfulResource {
  id: string;
  name: string;
  tag: string;
  description: string;
  url: string;
}

export const HELPFUL_RESOURCES: HelpfulResource[] = [
  {
    id: 'empty-arms',
    name: 'Empty Arms Bereavement Support',
    tag: 'Peer Support & Groups',
    description:
      'A warm Massachusetts-based nonprofit serving families locally and nationwide after miscarriage, stillbirth, or early infant loss with free support groups, individual peer connections, and therapist guidance.',
    url: 'https://www.emptyarmsbereavement.org/',
  },
  {
    id: 'guys-and-grief',
    name: 'Guys and Grief',
    tag: 'Podcast & 1:1 Support for Dads',
    description:
      'Created by three bereaved fathers who have walked through pregnancy and infant loss, offering honest podcast conversations and one-on-one peer connections specifically for grieving dads.',
    url: 'https://guysandgrief.com/',
  },
  {
    id: 'sad-dads-club',
    name: 'Sad Dads Club',
    tag: 'Community & Care for Fathers',
    description:
      'A compassionate community for bereaved fathers and non-birthing parents offering free weekly virtual peer sessions, Fatherhood After Loss groups, retreats, and no-cost mental health care.',
    url: 'https://saddadsclub.org/',
  },
  {
    id: 'angel-of-hope-uxbridge',
    name: 'Blackstone Valley Angel of Hope (Uxbridge, MA)',
    tag: 'Children’s Memorial Garden',
    description:
      'A peaceful Children’s Memorial Garden beside Peaceful Pond in Uxbridge, Massachusetts (121 Hartford Ave East), offering families a quiet place to reflect, remember their children, and gather for the annual December 6 candlelight vigil.',
    url: 'https://blackstonevalleyangelofhope.org/',
  },
];

export const NOAHS_WIND_PHONE_URL =
  'https://www.mywindphone.com/maps/wind-phone-uxbridge-ma-usa';

// Set these URLs whenever the Noah's Crew apparel shop and Amazon Wish List go live
export const SUPPORT_US_LINKS = {
  apparelShopUrl: '' as string,
  siblingWishlistUrl: '' as string,
};

