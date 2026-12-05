import { useContext } from 'react'
import { TripSettingsContext } from '../data/tripSettingsContext'

export type TextGroup =
  | 'Poster'
  | 'Home'
  | 'Countdown'
  | 'Sheets'
  | 'Plan'
  | 'Moments'
  | 'Pay & Pass'

export interface TextEntry {
  id: TextId
  group: TextGroup
  label: string
  defaultValue: string
}

export const TEXT_REGISTRY = {
  // Poster
  'poster.subtitle': {
    group: 'Poster',
    label: 'Poster main subtitle',
    defaultValue: 'BACHELOR WEEKEND',
  },
  'poster.inviteLabel': {
    group: 'Poster',
    label: 'Poster footer prefix',
    defaultValue: 'INVITE ONLY',
  },
  'poster.swipePrompt': {
    group: 'Poster',
    label: 'Intro swipe prompt',
    defaultValue: 'swipe up to enter',
  },

  // Home
  'home.tagline': {
    group: 'Home',
    label: 'Hero tagline (before place)',
    defaultValue: 'The Final Weekend',
  },
  'home.stay.eyebrow': {
    group: 'Home',
    label: 'Stay tile eyebrow',
    defaultValue: 'Stay',
  },
  'home.stay.cta': {
    group: 'Home',
    label: 'Stay tile CTA',
    defaultValue: 'Directions & host →',
  },
  'home.rsvp.eyebrow': {
    group: 'Home',
    label: 'RSVP tile eyebrow',
    defaultValue: 'RSVP',
  },
  'home.rsvp.accept': {
    group: 'Home',
    label: 'RSVP accept button',
    defaultValue: 'Accept',
  },
  'home.rsvp.decline': {
    group: 'Home',
    label: 'RSVP decline button',
    defaultValue: 'Decline',
  },
  'home.nextUp.eyebrow': {
    group: 'Home',
    label: 'Next up tile eyebrow',
    defaultValue: 'Next up',
  },
  'home.nextUp.swipeHint': {
    group: 'Home',
    label: 'Next up swipe hint',
    defaultValue: 'Swipe for next',
  },
  'home.moments.eyebrow': {
    group: 'Home',
    label: 'Moments tile eyebrow',
    defaultValue: 'Moments',
  },
  'home.moments.cta': {
    group: 'Home',
    label: 'Moments tile CTA',
    defaultValue: 'Open wall →',
  },
  'home.moments.photoFallback': {
    group: 'Home',
    label: 'Home photo caption fallback',
    defaultValue: 'Fresh from Bhimtal',
  },
  'home.crew.eyebrow': {
    group: 'Home',
    label: 'Crew tile eyebrow',
    defaultValue: 'The Crew',
  },
  'home.crew.cta': {
    group: 'Home',
    label: 'Crew tile CTA',
    defaultValue: 'Meet the crew',
  },

  // Countdown
  'countdown.beforeEyebrow': {
    group: 'Countdown',
    label: 'Pre-trip countdown eyebrow',
    defaultValue: 'until the convoy rolls out',
  },
  'countdown.onRoadTitle': {
    group: 'Countdown',
    label: 'On the road title',
    defaultValue: 'On the road to Bhimtal',
  },
  'countdown.onRoadSub': {
    group: 'Countdown',
    label: 'On the road subtitle',
    defaultValue: 'Lunch stop & Haldwani supplies ahead — estimated check-in ~18:00.',
  },
  'countdown.atVillaSub': {
    group: 'Countdown',
    label: 'At the villa subtitle',
    defaultValue: 'Check Next Up below.',
  },
  'countdown.afterTitle': {
    group: 'Countdown',
    label: 'Post-trip title',
    defaultValue: 'Memories',
  },
  'countdown.afterSub': {
    group: 'Countdown',
    label: 'Post-trip subtitle',
    defaultValue: 'Three days in Bhimtal — forever in the vault.',
  },

  // Stay & Crew sheets
  'stay.eyebrow': {
    group: 'Sheets',
    label: 'Stay sheet eyebrow',
    defaultValue: 'The Stay',
  },
  'stay.lockedHint': {
    group: 'Sheets',
    label: 'Stay sheet locked notice',
    defaultValue: 'Enter your code to see the address and directions',
  },
  'stay.howToReach': {
    group: 'Sheets',
    label: 'How to reach heading',
    defaultValue: 'How to reach',
  },
  'crew.eyebrow': {
    group: 'Sheets',
    label: 'Crew sheet eyebrow',
    defaultValue: 'Invite Only',
  },
  'crew.title': {
    group: 'Sheets',
    label: 'Crew sheet heading',
    defaultValue: 'Meet the crew',
  },
  'crew.flipHint': {
    group: 'Sheets',
    label: 'Crew card flip hint',
    defaultValue: 'Tap for tagline',
  },

  // Plan
  'plan.eyebrow': {
    group: 'Plan',
    label: 'Plan screen eyebrow',
    defaultValue: 'Weekend Itinerary',
  },
  'plan.title': {
    group: 'Plan',
    label: 'Plan screen heading',
    defaultValue: 'The Plan',
  },
  'plan.subtitle': {
    group: 'Plan',
    label: 'Plan screen subtitle',
    defaultValue: 'Three days in the hills · swipe days or vote below.',
  },
  'plan.neonToggle': {
    group: 'Plan',
    label: 'Neon Night toggle label',
    defaultValue: 'Neon Night',
  },
  'plan.polls.eyebrow': {
    group: 'Plan',
    label: 'Poll card eyebrow',
    defaultValue: 'Crew Poll',
  },
  'plan.polls.closed': {
    group: 'Plan',
    label: 'Poll closed footer',
    defaultValue: 'Voting closed',
  },
  'plan.polls.openLoggedIn': {
    group: 'Plan',
    label: 'Poll open hint (logged in)',
    defaultValue: 'Tap any option to change your vote',
  },
  'plan.polls.openLoggedOut': {
    group: 'Plan',
    label: 'Poll open hint (logged out)',
    defaultValue: 'Tap any option to sign in & vote',
  },

  // Moments
  'moments.title': {
    group: 'Moments',
    label: 'Moments screen heading',
    defaultValue: 'Moments',
  },
  'moments.subtitle': {
    group: 'Moments',
    label: 'Moments screen subtitle',
    defaultValue: 'Public Bhimtal wall · tap any frame or drop your own.',
  },
  'moments.emptyTitle': {
    group: 'Moments',
    label: 'Moments empty heading',
    defaultValue: 'No moments yet',
  },
  'moments.emptySub': {
    group: 'Moments',
    label: 'Moments empty subtitle',
    defaultValue: 'Tap the neon + button to drop the first frame from Bhimtal.',
  },

  // Pay & Login
  'pay.title': {
    group: 'Pay & Pass',
    label: 'Pay screen heading',
    defaultValue: 'Payments',
  },
  'pay.subtitle': {
    group: 'Pay & Pass',
    label: 'Pay screen subtitle',
    defaultValue: 'Villa nights, Bhimtal supplies, and road-trip splits.',
  },
  'pay.totalDue': {
    group: 'Pay & Pass',
    label: 'Total due label',
    defaultValue: 'Total due',
  },
  'pay.disclaimer': {
    group: 'Pay & Pass',
    label: 'Pay outside app disclaimer',
    defaultValue: 'Pay outside the app; the organiser confirms.',
  },
  'pay.emptyCharges': {
    group: 'Pay & Pass',
    label: 'Empty charges message',
    defaultValue: 'No charges assigned yet.',
  },
  'pay.lockedTitle': {
    group: 'Pay & Pass',
    label: 'Locked Pay heading',
    defaultValue: 'Unlock your charges',
  },
  'pay.lockedSub': {
    group: 'Pay & Pass',
    label: 'Locked Pay subtitle',
    defaultValue:
      "Enter your 8-character crew code to check what's due, copy the UPI ID, and mark payments.",
  },
  'login.title': {
    group: 'Pay & Pass',
    label: 'Login sheet heading',
    defaultValue: 'Enter your code',
  },
  'login.subtitle': {
    group: 'Pay & Pass',
    label: 'Login sheet subtitle',
    defaultValue:
      'Paste or type your 8-character crew code to RSVP, vote, and view your split.',
  },
  'login.cta': {
    group: 'Pay & Pass',
    label: 'Login submit button',
    defaultValue: 'Unlock pass',
  },
} as const satisfies Record<string, { group: TextGroup; label: string; defaultValue: string }>

export type TextId = keyof typeof TEXT_REGISTRY

export const TEXT_ENTRIES: TextEntry[] = (
  Object.keys(TEXT_REGISTRY) as TextId[]
).map((id) => ({
  id,
  group: TEXT_REGISTRY[id].group,
  label: TEXT_REGISTRY[id].label,
  defaultValue: TEXT_REGISTRY[id].defaultValue,
}))

export const TEXT_GROUPS: TextGroup[] = [
  'Poster',
  'Home',
  'Countdown',
  'Sheets',
  'Plan',
  'Moments',
  'Pay & Pass',
]

/**
 * Resolves a UI string by ID from `site_settings.texts`,
 * always falling back to the registry default.
 */
export function useText(id: TextId): string {
  const ctx = useContext(TripSettingsContext)
  const override = ctx?.siteConfig.texts[id]
  if (typeof override === 'string' && override.trim().length > 0) {
    return override
  }
  return TEXT_REGISTRY[id].defaultValue
}
