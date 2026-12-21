import { z } from 'zod';

export const Site = z
  .object({
    legalVersion: z.string(),
    company: z.object({ name: z.string(), brokerDealer: z.string(), managerEntity: z.string() }).strict(),
    investorRelationsEmail: z.string(),
    stubMember: z.object({ firstName: z.string(), fullName: z.string(), email: z.string().email() }).strict(),
    home: z
      .object({
        welcomeEyebrow: z.string(),
        /** For people who signed themselves up and have not given a name. */
        welcomeEyebrowNoName: z.string(),
        headline: z.string(),
        /** Words of the headline shown in gold gradient text, e.g. "groundbreaking companies". */
        headlineAccent: z.string().optional(),
        subhead: z.string(),
        offeringsHeading: z.string(),
        reportsBand: z.object({ heading: z.string(), text: z.string(), button: z.string() }).strict(),
      })
      .strict(),
    footerDisclaimer: z.string(),
    interestNotice: z.string(),
    offerDisclaimer: z.string(),
    shareDisclaimer: z.string(),
    shareInterestNotice: z.string(),
    nav: z.array(z.object({ label: z.string(), href: z.string(), key: z.string() }).strict()),
  })
  .strict();
export type Site = z.infer<typeof Site>;
