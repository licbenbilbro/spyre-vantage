/**
 * Shared by the interest drawer, the interest API and the events API: what a valid interest
 * submission and a valid engagement event look like (IF-2 to IF-6, IF-11, ET-1).
 * Browser-safe: no server imports.
 */
import { z } from 'zod';
import { DEFAULT_BANDS, type Offer } from './schema';

export interface InterestRecord {
  offer: string;
  name: string;
  email: string;
  amount: string;
  questions: string;
  submittedAt: string;
  updatedAt: string;
  legalVersion: string;
}

export const amountBands = (offer: Offer): string[] => offer.facts.H2.value ?? DEFAULT_BANDS;

/** CS-4: offers with eligibility restrictions (or still in legal review) ask the member to confirm eligibility. */
export const needsEligibility = (offer: Offer): boolean =>
  offer.facts.A4.value === 'pending_legal_review' || (offer.facts.B15.value ?? '').toLowerCase() !== 'accredited investors';

export const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** The body POSTed to /api/interest. The server adds the member, legal version and timestamps. */
export const InterestInput = z
  .object({
    offer: z.string().regex(SLUG),
    name: z.string().trim().min(1, 'Please enter your name.').max(120, 'Name is too long.'),
    email: z.string().trim().max(160, 'Email is too long.').email('Please enter a valid email address.'),
    amount: z.string().min(1, 'Please choose a potential investment amount.').max(40),
    questions: z.string().trim().max(600, 'Questions must be 600 characters or fewer.').default(''),
    eligible: z.boolean().optional(),
  })
  .strip();
export type InterestInput = z.infer<typeof InterestInput>;

/** Checks that depend on the offer: the band must be one of its bands, and eligibility confirmed where required. */
export function checkAgainstOffer(input: InterestInput, offer: Offer): string | null {
  if (!amountBands(offer).includes(input.amount)) return 'Please choose a potential investment amount.';
  if (needsEligibility(offer) && input.eligible !== true) return 'Please confirm you are eligible to invest in this offer.';
  return null;
}

export const EVENT_NAMES = [
  'offer_view_start',
  'offer_view_end',
  'section_view',
  'read_more_open',
  'calculator_use',
  'chart_interaction',
  'source_open',
  'cta_click',
  'interest_submitted',
  'interest_updated',
  'document_open',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

const PropValue = z.union([z.string().max(200), z.number().finite(), z.boolean(), z.null()]);

export const EventInput = z
  .object({
    name: z.enum(EVENT_NAMES),
    offer: z.string().regex(SLUG),
    session: z.string().min(1).max(64),
    at: z.string().datetime({ offset: true }),
    props: z.record(z.string().max(40), PropValue).refine((p) => Object.keys(p).length <= 20, 'Too many properties').default({}),
  })
  .strip();
export type EventInput = z.infer<typeof EventInput>;

export const MAX_EVENTS_PER_BATCH = 50;
export const EventBatch = z.object({ events: z.array(EventInput).min(1).max(MAX_EVENTS_PER_BATCH) }).strip();
