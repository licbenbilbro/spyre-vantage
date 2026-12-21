import { z } from 'zod';

/**
 * Offer data schema. One YAML file per offer in content/offers/{slug}.yaml.
 *
 * - `facts` holds the 55 facts of the Standard form, each with a value, a source tag and,
 *   where useful, where it came from (`ref`) and a note. Components read facts directly
 *   (name, status, minimum, team, risks, milestones...), so every figure is traceable.
 * - `page` holds editorial copy and graphic settings that present those facts.
 *
 * Text fields accept a tiny inline syntax: **bold**, *italic*, [link](https://...).
 */

export const SOURCE_TAGS = ['provided', 'researched', 'drafted', 'missing', 'na'] as const;
export const SourceTag = z.enum(SOURCE_TAGS);
export type SourceTag = z.infer<typeof SourceTag>;

export const SOURCE_LABELS: Record<SourceTag, string> = {
  provided: 'Provided',
  researched: 'Researched',
  drafted: 'Drafted',
  missing: 'Missing',
  na: 'Not applicable',
};

/** A fact: its value (absent when missing or not applicable), source tag, origin and note. */
const fact = <T extends z.ZodTypeAny>(value: T) =>
  z
    .object({
      value: value.optional(),
      source: SourceTag,
      /** Where it came from: a material ("SPV memo v16") or a source id from G5 ("s3"). */
      ref: z.string().optional(),
      /** Shown in the report, e.g. "Share class not stated". */
      note: z.string().optional(),
    })
    .strict()
    // An absent fact counts as Missing, so the report always accounts for all 55.
    .default({ source: 'missing' } as never);

export const STATUSES = ['open', 'closing_soon', 'oversubscribed', 'coming_soon', 'pending_legal_review', 'closed', 'archived'] as const;
export const Status = z.enum(STATUSES);
export type Status = z.infer<typeof Status>;

export const STATUS_LABELS: Record<Status, string> = {
  open: 'Open',
  closing_soon: 'Closing soon',
  coming_soon: 'Coming soon',
  pending_legal_review: 'Pending legal review',
  oversubscribed: 'Oversubscribed',
  closed: 'Closed',
  archived: 'Archived',
};

export const Visibility = z.enum(['members', 'invited', 'staff']);
export type Visibility = z.infer<typeof Visibility>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const LabelValue = z.object({ label: z.string(), value: z.string() }).strict();
const Usd = z.number().nonnegative();
/** A picture served from public/ (same origin, so the strict CSP allows it), e.g. /people/name.jpg. */
const Photo = z.string().regex(/^\/[\w\/.-]+\.(jpe?g|png|webp)$/);

export const DEFAULT_BANDS = ['Under $500K', '$501K – $5M', '$5M – $10M', '$10M +'];

const TeamMember = z
  .object({ name: z.string(), role: z.string(), bio: z.string(), monogram: z.string().max(3).optional(), photo: Photo.optional() })
  .strict();
const Risk = z.object({ title: z.string(), risk: z.string(), mitigant: z.string().optional() }).strict();
const Milestone = z
  .object({ date: z.string(), title: z.string(), detail: z.string(), key: z.boolean().default(false) })
  .strict();
const Comparable = z
  .object({
    company: z.string(),
    stage: z.string(),
    value: z.string(),
    extra: z.string().optional(),
    highlight: z.boolean().optional(),
    /** A number for the valuation chart (chart: comparables); rows without one are left off the chart. */
    valueUsd: Usd.optional(),
  })
  .strict();
const Scenario = z.object({ label: z.string(), exitUsd: Usd }).strict();
const Source = z.object({ id: z.string(), text: z.string(), url: z.string().url().optional() }).strict();
const VehicleLayer = z
  .object({ name: z.string(), detail: z.string().optional(), jurisdiction: z.string().optional(), manager: z.string().optional(), kind: z.enum(['investors', 'layer', 'company']).default('layer') })
  .strict();
const Round = z
  .object({
    label: z.string(),
    sublabel: z.string().optional(),
    valueUsd: Usd,
    target: z.boolean().optional(),
    /** YYYY-MM. Needed for the timeline chart; for a target round, when it is expected to close. */
    date: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  })
  .strict();

export const Facts = z
  .object({
    // A. Listing and home card
    A1: fact(z.string()),
    A2: fact(z.string().url()),
    A3: fact(z.string()),
    A4: fact(Status),
    A5: fact(z.string().max(320)),
    A6: fact(z.array(LabelValue).min(3).max(4)), // Dec 20, 2026: four standard figures (post-money, allocation, minimum, wire by)
    A7: fact(z.string()),
    A8: fact(isoDate),
    // B. Deal terms and structure
    B1: fact(z.string()),
    B2: fact(z.string()),
    B3: fact(z.string()),
    B4: fact(z.number().positive()),
    B5: fact(z.object({ usd: Usd, basis: z.enum(['pre', 'post', 'offer']), display: z.string() }).strict()),
    B6: fact(z.string()),
    B7: fact(z.object({ display: z.string(), usd: Usd.optional() }).strict()),
    B8: fact(z.array(VehicleLayer).min(1)),
    B9: fact(z.string()),
    B10: fact(z.string()),
    B11: fact(z.object({ usd: Usd, display: z.string() }).strict()),
    B12: fact(z.string()),
    B13: fact(z.string()),
    B14: fact(z.string()),
    B15: fact(z.string()),
    B16: fact(z.string()),
    B17: fact(z.array(z.object({ label: z.string(), url: z.string().url() }).strict())),
    // C. The company
    C1: fact(z.string()),
    C2: fact(z.string()),
    C3: fact(z.string()),
    C4: fact(z.string()),
    C5: fact(z.string()),
    C6: fact(z.string()),
    C7: fact(z.string()),
    C8: fact(z.array(TeamMember).min(1).max(9)),
    C9: fact(z.string()),
    // D. Evidence and traction
    D1: fact(z.string()),
    D2: fact(z.string()),
    D3: fact(z.object({ summary: z.string(), rounds: z.array(Round).optional() }).strict()),
    D4: fact(z.string()),
    D5: fact(z.string()),
    // E. Market and comparables
    E1: fact(z.string()),
    E2: fact(z.array(Comparable).min(1)),
    E3: fact(z.string()),
    // F. Liquidity and returns
    F1: fact(z.string()),
    F2: fact(z.array(Milestone).min(1)),
    F3: fact(z.array(Scenario).min(3).max(4)),
    F4: fact(z.number().min(0).max(0.6)),
    F5: fact(z.string()),
    // G. Risks and compliance
    G1: fact(z.array(Risk).min(1)),
    G2: fact(z.string()),
    G3: fact(z.string()),
    G4: fact(z.object({ sponsor: z.string().optional(), brokerDealer: z.string().optional(), manager: z.string().optional() }).strict()),
    G5: fact(z.array(Source)),
    // H. Page operations
    H1: fact(z.object({ irEmail: z.string().email().optional(), routeTo: z.string().optional() }).strict()),
    H2: fact(z.array(z.string()).min(2).max(6)),
    H3: fact(Visibility),
  })
  .strict();
export type Facts = z.infer<typeof Facts>;

/* ---------- Page copy and graphics ---------- */

/** Section background. black: reversed (the section switches to the dark colour tokens). */
const Band = z.enum(['white', 'cream', 'black']).optional();
/** A sub-headed block inside a Read more panel: optional heading, paragraphs, then bullets. */
/** A line about one or more people, with their photos beside it (the team Read more, Dec 17, 2026). */
const PersonLine = z.object({ photos: z.array(Photo).min(1).max(3), text: z.string() }).strict();
const ReadMorePart = z.object({ heading: z.string().optional(), paragraphs: z.array(z.string()).default([]), bullets: z.array(z.string()).default([]), people: z.array(PersonLine).default([]) }).strict();
const ReadMore = z
  .object({
    summary: z.string(),
    paragraphs: z.array(z.string()).default([]),
    bars: z.array(z.object({ label: z.string(), value: z.string(), pct: z.number().min(0).max(100) }).strict()).optional(),
    /** Valuations on a log scale, grouped; see DotPlot.astro. */
    dots: z
      .object({
        title: z.string().optional(),
        subtitle: z.string().optional(),
        minUsd: Usd,
        maxUsd: Usd,
        groups: z.array(z.object({ title: z.string(), items: z.array(z.object({ name: z.string(), note: z.string().optional(), valueUsd: Usd, value: z.string(), highlight: z.boolean().default(false) }).strict()).min(1) }).strict()).min(1),
      })
      .strict()
      .optional(),
    /** Sub-headed blocks after the paragraphs, each with optional paragraphs and a bullet list. */
    parts: z.array(ReadMorePart).default([]),
    caption: z.string().optional(),
  })
  .strict();
const sectionBase = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  nav: z.string(),
  kicker: z.string(),
  heading: z.string(),
  lede: z.string().optional(),
  band: Band,
  readMore: z.array(ReadMore).default([]),
  caption: z.string().optional(),
  /** No top padding, so the section reads as a continuation of the one above (same band). */
  flush: z.boolean().default(false),
};

/** Where each treatment acts along the course of a disease (Adventris). */
const Journey = z
  .object({
    ariaLabel: z.string(),
    stages: z.array(z.string()).length(5),
    rows: z.array(z.object({ label: z.string(), sub: z.string(), from: z.number().int().min(1).max(5), to: z.number().int().min(1).max(5), style: z.enum(['other', 'company', 'vision']), text: z.string() }).strict()),
    caption: z.string(),
  })
  .strict();

const ProblemSection = z
  .object({
    ...sectionBase,
    type: z.literal('problem'),
    bigStat: z.object({ value: z.string(), caption: z.string(), filled: z.number().int().min(0).max(10), total: z.literal(10).default(10) }).strict(),
    paragraphs: z.array(z.string()),
    journey: Journey.optional(),
  })
  .strict();

const HowItWorksSection = z
  .object({
    ...sectionBase,
    type: z.literal('howItWorks'),
    /** Paragraphs beside the donut charts, above everything else. */
    paragraphs: z.array(z.string()).default([]),
    /** Donut charts: the share of each kind of tumor carrying each mutation (Adventris' KRAS chart). Values are percentages. */
    donuts: z
      .object({
        title: z.string(),
        legend: z.array(z.object({ label: z.string(), color: z.string(), textColor: z.string() }).strict()).min(2).max(8),
        items: z.array(z.object({ name: z.string(), share: z.string(), note: z.string(), values: z.array(z.number().min(0)) }).strict()).min(1).max(4),
        caption: z.string().optional(),
      })
      .strict()
      .optional(),
    /** A sub-headed point with a Read more, beside a timeline comparing when each approach reaches the patient. */
    feature: z
      .object({
        heading: z.string(),
        paragraphs: z.array(z.string()).default([]),
        readMore: z.array(ReadMore).default([]),
        speed: z
          .object({
            ariaLabel: z.string(),
            /** Where the surgery line sits, as a percentage of the track. */
            markerAt: z.number().min(0).max(100),
            markerLabel: z.string(),
            rows: z
              .array(
                z
                  .object({
                    label: z.string(),
                    sub: z.string().optional(),
                    style: z.enum(['make', 'go']),
                    from: z.number().min(0).max(100),
                    to: z.number().min(0).max(100),
                    dotAt: z.number().min(0).max(100),
                    showMarkerLabel: z.boolean().default(false),
                    left: z.string().optional(),
                    right: z.string(),
                  })
                  .strict(),
              )
              .min(1)
              .max(3),
            caption: z.string().optional(),
          })
          .strict(),
      })
      .strict()
      .optional(),
    stepsHeading: z.string().optional(),
    stepsLede: z.string().optional(),
    steps: z.array(z.object({ title: z.string(), text: z.string(), icon: z.enum(['wave', 'burst', 'target']) }).strict()).min(3).max(4),
    contrast: z.array(z.object({ caption: z.string(), value: z.string(), note: z.string(), highlight: z.boolean().default(false) }).strict()).length(2).optional(),
  })
  .strict();

const ProofCard = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('number'), number: z.string(), title: z.string().optional(), text: z.string() }).strict(),
  z.object({ kind: z.literal('dots'), filled: z.number().int().min(0), total: z.number().int().min(1).max(20), title: z.string(), text: z.string() }).strict(),
  z.object({ kind: z.literal('bars'), bars: z.array(z.object({ label: z.string(), height: z.number().min(0).max(100), highlight: z.boolean().default(false) }).strict()).min(2).max(4), ariaLabel: z.string(), title: z.string(), text: z.string() }).strict(),
]);
const EvidenceSection = z
  .object({
    ...sectionBase,
    type: z.literal('evidence'),
    cards: z.array(ProofCard).min(1).max(4),
    /** The milestone timeline (F2) under a sub-heading, after the Read more. */
    milestones: z.object({ heading: z.string(), caption: z.string().optional() }).strict().optional(),
  })
  .strict();

const FactsGridSection = z
  .object({
    ...sectionBase,
    type: z.literal('factsGrid'),
    /** split: paragraphs left, facts right. wide: facts in a row of up to four, paragraphs below. */
    layout: z.enum(['split', 'wide']).default('split'),
    paragraphs: z.array(z.string()).default([]),
    facts: z.array(z.object({ value: z.string(), label: z.string() }).strict()).max(8).default([]),
    /** The layers the company builds, in tiers, listed top first as drawn; shown beside the paragraphs (split layout). See StackDiagram.astro. */
    stack: z
      .object({
        title: z.string().optional(),
        tiers: z.array(z.object({ name: z.string(), layers: z.array(z.object({ name: z.string(), note: z.string().optional() }).strict()).min(1) }).strict()).min(1).max(5),
        caption: z.string().optional(),
      })
      .strict()
      .optional(),
    /** Groups of named products shown side by side, e.g. general-purpose chips versus ASICs. highlight marks the offer's own. */
    landscape: z
      .object({
        groups: z.array(z.object({ title: z.string(), subtitle: z.string().optional(), text: z.string().optional(), items: z.array(z.string()).min(1), highlight: z.array(z.string()).default([]) }).strict()).min(2).max(3),
        caption: z.string().optional(),
      })
      .strict()
      .optional(),
    journey: Journey.optional(),
  })
  .strict();

const ValuationSection = z
  .object({
    ...sectionBase,
    type: z.literal('valuation'),
    unit: z.string().default('$B'),
    entry: z.object({ label: z.string(), valueUsd: Usd }).strict().optional(),
    /**
     * bars: one bar per round. timeline: rounds at their dates, with the gaps between them (every round
     * needs a date). comparables: one bar per E2 comparable that has a valueUsd.
     */
    chart: z.enum(['bars', 'timeline', 'comparables']).default('bars'),
  })
  .strict();

const TeamSection = z
  .object({
    ...sectionBase,
    type: z.literal('team'),
    /** Show only the first N people (e.g. the founders); the rest go under a "Read more" with its own lead-in. */
    featured: z.number().int().min(1).optional(),
    /** The "Read more" under the featured people. With paragraphs or parts it is a text panel (like any
     *  Read more) instead of cards for the rest of C8 (Adventris, Dec 17, 2026). */
    more: z
      .object({ summary: z.string(), lede: z.string().optional(), paragraphs: z.array(z.string()).default([]), parts: z.array(ReadMorePart).default([]) })
      .strict()
      .optional(),
  })
  .strict();

/** The deal: how the access came about, the ownership chain (B8) and the fee options (B10). */
const DealSection = z
  .object({
    ...sectionBase,
    type: z.literal('deal'),
    paragraphs: z.array(z.string()).min(1),
    optionsHeading: z.string().optional(),
    options: z.array(z.object({ eyebrow: z.string(), title: z.string(), points: z.array(z.string()).min(1) }).strict()).max(3).default([]),
  })
  .strict();

/** A fee option for the fee-options calculator. Rates are fractions (0.02 = 2%). */
const FeeOption = z
  .object({
    label: z.string(),
    /** Plain-English terms shown in the option's result box. */
    summary: z.array(z.string()).max(6).optional(),
    /** Taken from the commitment up front. */
    adminFee: z.number().min(0).max(0.2).default(0),
    /** Taken from the commitment for each year held, up to annualFeeYears. */
    annualFee: z.number().min(0).max(0.05).default(0),
    annualFeeYears: z.number().int().min(1).max(20).default(10),
    /** All annualFeeYears of the annual fee are collected up front, so the fee no longer depends on years held. */
    annualFeeUpfront: z.boolean().default(false),
    /** Taken from the commitment once. */
    oneTimeFee: z.number().min(0).max(0.2).default(0),
    /** Share of profit. */
    carry: z.number().min(0).max(0.5).default(0),
    /** Extra carry on gains above a multiple of the investment, e.g. 5% more above 3×. */
    carryStep: z.object({ aboveMultiple: z.number().min(1), extra: z.number().min(0).max(0.5) }).strict().optional(),
    /** A hurdle compounding yearly; carry is taken only above it, with a full catch-up for the managers. */
    hurdle: z.number().min(0).max(0.3).optional(),
    /** Discounts for large checks. */
    largeCheck: z.object({ overUsd: Usd, annualFeeCut: z.number().min(0).default(0), carryCut: z.number().min(0).default(0) }).strict().optional(),
  })
  .strict();
export type FeeOption = z.infer<typeof FeeOption>;

const ReturnsSection = z
  .object({
    ...sectionBase,
    type: z.literal('returns'),
    /** Compares two fee options net of fees (Etched), or shows one option's result (Adventris). Use instead of calculator. */
    feeOptions: z
      .object({
        exitLabel: z.string().default("Value at exit"),
        dilutionLabel: z.string().default('Dilution from this and later rounds'),
        dilutionStep: z.number().min(0.01).max(0.1).default(0.01),
        /** How the entry valuation reads in the arithmetic line, e.g. "$141M post-money". Default: the B5 value in billions. */
        entryLabel: z.string().optional(),
        resultCaption: z.string().default('Illustrative value at exit, after fees and carry'),
        sliderMinUsd: Usd,
        sliderMaxUsd: Usd,
        defaultPreset: z.number().int().min(0).default(0),
        years: z.object({ default: z.number().int().min(1), max: z.number().int().min(1) }).strict(),
        dilutionMax: z.number().min(0).max(0.95).default(0.5),
        investment: z.object({ default: Usd, min: Usd, step: Usd.default(50_000) }).strict(),
        options: z.array(FeeOption).min(1).max(2),
        note: z.string(),
      })
      .strict()
      .optional(),
    calculator: z
      .object({
        mode: z.enum(['gross', 'carry']).default('gross'),
        entryLabel: z.string(),
        exitLabel: z.string().default('Exit value'),
        dilutionLabel: z.string().default('Dilution from future rounds'),
        scenarioLabel: z.string().default('Exit scenario'),
        sliderMinUsd: Usd,
        sliderMaxUsd: Usd,
        dilutionMax: z.number().min(0).max(0.6).default(0.6),
        dilutionStep: z.number().default(0.05),
        defaultPreset: z.number().int().min(0).default(0),
        investment: z.object({ default: Usd, step: Usd.default(50_000), max: Usd.optional() }).strict(),
        carry: z.number().min(0).max(0.5).optional(),
        feeNote: z.string(),
        extraNote: z.string().optional(),
      })
      .strict()
      .optional(),
    /** false when the comparables (E2) are shown elsewhere on the page, e.g. a Competition section. */
    showComparables: z.boolean().default(true),
    comparablesHeading: z.string().default('What comparable companies were worth'),
    comparablesCaption: z.string().optional(),
  })
  .strict();

const MilestonesSection = z.object({ ...sectionBase, type: z.literal('milestones') }).strict();

const EligibilitySection = z
  .object({ ...sectionBase, type: z.literal('eligibility'), rules: z.array(z.object({ title: z.string(), text: z.string() }).strict()).min(1).max(4) })
  .strict();

const RisksSection = z.object({ ...sectionBase, type: z.literal('risks') }).strict();

/** A short list of headline points, each a bold lead-in and a sentence or two (Adventris' deal summary). */
const SummarySection = z
  .object({ ...sectionBase, type: z.literal('summary'), points: z.array(z.object({ title: z.string(), text: z.string() }).strict()).min(1).max(8) })
  .strict();

const TermsSection = z
  .object({
    ...sectionBase,
    type: z.literal('terms'),
    rows: z.array(z.object({ term: z.string(), detail: z.string(), facts: z.array(z.string()).default([]) }).strict()).min(1),
    /** A highlighted box under the table, e.g. the wire deadline and fee options. */
    notice: z.object({ title: z.string(), text: z.string() }).strict().optional(),
    showOwnership: z.boolean().default(true),
  })
  .strict();

export const Section = z.discriminatedUnion('type', [
  ProblemSection,
  HowItWorksSection,
  EvidenceSection,
  FactsGridSection,
  ValuationSection,
  TeamSection,
  DealSection,
  ReturnsSection,
  MilestonesSection,
  EligibilitySection,
  RisksSection,
  TermsSection,
  SummarySection,
]);
export type Section = z.infer<typeof Section>;
export type SectionOf<T extends Section['type']> = Extract<Section, { type: T }>;

export const Page = z
  .object({
    hero: z
      .object({
        dealLabel: z.string(),
        headline: z.string(),
        lede: z.string(),
        ctaNote: z.string().default('Non-binding · Request more information'),
        alert: z.object({ title: z.string(), text: z.string(), linkText: z.string().optional(), linkTo: z.string().optional() }).strict().optional(),
        /** A recommendation quote shown under the intro. note: any disclosure, e.g. that the speaker is an investor. */
        quote: z
          .object({
            text: z.string(),
            name: z.string(),
            role: z.string(),
            note: z.string().optional(),
            ref: z.string().optional(),
            /** A portrait under public/, e.g. /people/sonya-huang.jpg. Shown small and round beside the name. */
            photo: z.string().regex(/^\/[\w\/.-]+\.(jpe?g|png|webp)$/).optional(),
          })
          .strict()
          .optional(),
        /** Screen-reader text for the cover illustration; without it the illustration is treated as decorative. */
        illustrationLabel: z.string().optional(),
        /** Optional YouTube video shown in place of the cover illustration (click to play). */
        video: z
          .object({
            youtubeId: z.string().regex(/^[\w-]{11}$/, 'An 11-character YouTube video id'),
            title: z.string(),
            startSeconds: z.number().int().min(0).optional(),
            /** A still under public/ to show instead of YouTube's thumbnail. */
            poster: z.string().regex(/^\/[\w\/.-]+\.(jpe?g|png|webp)$/).optional(),
            /** false: the still links to YouTube in a new tab and the player is never embedded here. */
            embed: z.boolean().default(true),
          })
          .strict()
          .optional(),
        /** With a video: rows (headline beside the video, intro below) or side (headline and intro beside the video). */
        layout: z.enum(['rows', 'side']).default('rows'),
        termStrip: z.array(z.object({ value: z.string(), label: z.string() }).strict()).min(2).max(5),
        /** A looping row of existing investors under the key dates; logo is a file under public/, or none to show the name as text. */
        investors: z
          .object({
            title: z.string().default('Existing investors'),
            items: z.array(z.object({ name: z.string(), logo: z.string().regex(/^\/[\w\/.-]+\.(svg|png|webp)$/).optional(), /** Logo height relative to the others, for near-square marks. */ scale: z.number().min(0.5).max(2).optional() }).strict()).min(3).max(20),
            note: z.string().optional(),
          })
          .strict()
          .optional(),
        /** A box under the term strip listing the deal's deadlines in order. */
        keyDates: z
          .object({
            title: z.string().default('Key dates'),
            items: z.array(z.object({ date: z.string(), label: z.string() }).strict()).min(1).max(5),
          })
          .strict()
          .optional(),
      })
      .strict(),
    /** Section nav at the very top of the page, pinned while scrolling, carrying the only interest button above the fold (no button in the hero). */
    navAtTop: z.boolean().default(false),
    mobileBar: z.object({ title: z.string(), note: z.string().optional() }).strict(),
    interest: z.object({ offerLabel: z.string(), heading: z.string(), text: z.string(), questionsPlaceholder: z.string().optional() }).strict(),
    sections: z.array(Section).min(1),
    disclaimer: z
      .object({
        provider: z.string(),
        shortName: z.string(),
        vehicle: z.string(),
        infoFrom: z.string(),
        compensation: z.string(),
        extraOffer: z.string().optional(),
        extraRisk: z.string().optional(),
        forwardLooking: z.string(),
      })
      .strict(),
    footerNote: z.string(),
  })
  .strict();
export type Page = z.infer<typeof Page>;

export const Tags = z
  .object({
    sector: z.string(),
    stage: z.string(),
    dealType: z.string(),
    ticketSize: z.string(),
    geography: z.string(),
    riskLevel: z.enum(['low', 'medium', 'high', 'very_high']),
  })
  .strict();

/**
 * The unbranded share page (/s/{token}, or a share domain's home page). The link token lives in
 * the host's SHARE_LINKS setting, not here. Every string on the page goes through replace, then
 * array items carrying any omit string are dropped; the e2e test fails if "Spyre" is left anywhere.
 */
export const Share = z
  .object({
    title: z.string(),
    replace: z.array(z.object({ find: z.string().min(1), with: z.string() }).strict()).default([]),
    omit: z.array(z.string().min(1)).default([]),
    compensation: z.string(),
    footerNote: z.string(),
    /** Who the interest form says will follow up, and where to send details if it fails. */
    followUp: z.string(),
    fallbackContact: z.string(),
    /**
     * An email gate: the page is shown only after the visitor types an email address. Access is
     * immediate (no confirmation email or code); staff download the addresses. See share-gate.ts.
     */
    gate: z
      .object({ eyebrow: z.string().optional(), heading: z.string(), intro: z.string(), button: z.string().default('Continue'), note: z.string().optional() })
      .strict()
      .optional(),
  })
  .strict();
export type Share = z.infer<typeof Share>;

export const Offer = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    draft: z.boolean().default(true),
    /** false = home card only ("Offer page coming soon"). */
    page: z.boolean().default(true),
    /**
     * true = the full page is still a draft: staff see it, members see the published card with
     * "Offer page coming soon". Publishing checks then cover only the card facts.
     */
    pageDraft: z.boolean().default(false),
    sortOrder: z.number().optional(),
    /**
     * What is being sold, shown on the home card's deal summary: a secondary sale, or a funding round
     * and its stage (e.g. "Series D"). Sourced like a fact. See dealLabel() in visibility.ts.
     */
    /**
     * A real photo in place of the drawn cover (Dec 20, 2026): a file in public/covers/, how to crop it
     * (CSS object-position, for the card and for the hero), and an optional logo laid over it.
     */
    cover: z
      .object({
        photo: z.string().regex(/^\/covers\/[a-z0-9-]+\.(jpg|png|webp)$/),
        cardPosition: z.string().default('50% 50%'),
        heroPosition: z.string().default('50% 50%'),
        logo: z.object({ src: z.string().regex(/^\/covers\/[a-z0-9-]+\.(svg|png)$/), alt: z.string(), scale: z.number().min(0.5).max(2).default(1) }).strict().optional(),
        source: SourceTag,
        ref: z.string().optional(),
      })
      .strict()
      .optional(),
    round: z
      .object({ type: z.enum(['secondary', 'primary']), stage: z.string().min(1).optional(), source: SourceTag, ref: z.string().optional() })
      .strict()
      .refine((r) => r.type === 'secondary' || !!r.stage, { message: 'A funding round needs its stage, e.g. "Series A"' })
      .optional(),
    publishedAt: isoDate.optional(),
    /** "New" badge: auto = for 21 days after publishedAt; new = always (until changed); none = never. */
    badge: z.enum(['auto', 'new', 'none']).default('auto'),
    tags: Tags.partial().optional(),
    facts: Facts,
    content: Page.optional(),
    share: Share.optional(),
  })
  .strict();
export type Offer = z.infer<typeof Offer>;
export type OfferInput = z.input<typeof Offer>;
