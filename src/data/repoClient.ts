import { hasSupabaseEnv } from '../lib/supabase'
import type { TripRepo } from './repo'
import { supabaseTripRepo } from './supabaseRepo'

function createDevMockRepoProxy(): TripRepo {
  let repoPromise: Promise<TripRepo> | null = null
  const load = () => {
    if (!repoPromise) {
      repoPromise = import('./mockRepo').then((m) => m.mockTripRepo)
    }
    return repoPromise
  }

  return {
    restoreSession: async () => (await load()).restoreSession(),
    logout: async () => (await load()).logout(),
    getGuests: async () => (await load()).getGuests(),
    loginWithCode: async (code) => (await load()).loginWithCode(code),
    updateGuestRsvp: async (guestId, rsvp) =>
      (await load()).updateGuestRsvp(guestId, rsvp),
    getTripSettings: async (isLoggedIn) =>
      (await load()).getTripSettings(isLoggedIn),
    getSiteConfig: async () => (await load()).getSiteConfig(),
    getSchedule: async () => (await load()).getSchedule(),
    getOfficialImages: async () => (await load()).getOfficialImages(),
    getCharges: async (guestId) => (await load()).getCharges(guestId),
    markChargePaid: async (chargeId) => (await load()).markChargePaid(chargeId),
    getPolls: async () => (await load()).getPolls(),
    castVote: async (pollId, optionId, guestId) =>
      (await load()).castVote(pollId, optionId, guestId),
    listPhotos: async () => (await load()).listPhotos(),
    uploadPhoto: async (input) => (await load()).uploadPhoto(input),
    deletePhoto: async (photoId, guestId) =>
      (await load()).deletePhoto(photoId, guestId),
  }
}

export const tripRepo: TripRepo = hasSupabaseEnv
  ? supabaseTripRepo
  : import.meta.env.DEV
    ? createDevMockRepoProxy()
    : supabaseTripRepo
