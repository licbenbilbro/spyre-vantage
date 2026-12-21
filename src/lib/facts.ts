/**
 * The 55-fact Standard form from the Offer Publishing Form (Claude Doc, Dec 6, 2026).
 * Fact numbers are used in every readiness report; keep them stable.
 * "required": the page should not go to investors without it. "if_available": include when known.
 */
export type Need = 'required' | 'if_available';

export interface FactDef {
  id: string;
  group: GroupId;
  name: string;
  whatWeNeed: string;
  appearsIn: string;
  need: Need;
  /** Also required for a card-only offer (no offer page yet). */
  cardOnly?: boolean;
}

export type GroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export const GROUPS: Record<GroupId, string> = {
  A: 'Listing and home card',
  B: 'Deal terms and structure',
  C: 'The company',
  D: 'Evidence and traction',
  E: 'Market and comparables',
  F: 'Liquidity and returns',
  G: 'Risks and compliance',
  H: 'Page operations',
};

const R: Need = 'required';
const O: Need = 'if_available';

export const FACTS: FactDef[] = [
  { id: 'A1', group: 'A', name: 'Company name', whatWeNeed: 'Legal and display name', appearsIn: 'Everywhere', need: R, cardOnly: true },
  { id: 'A2', group: 'A', name: 'Website', whatWeNeed: 'Company URL', appearsIn: 'Sources', need: R },
  { id: 'A3', group: 'A', name: 'Sector', whatWeNeed: 'One or two words, e.g. "Biotech · Cancer vaccines"', appearsIn: 'Card label, hero label', need: R, cardOnly: true },
  { id: 'A4', group: 'A', name: 'Status', whatWeNeed: 'Open, Closing soon, Oversubscribed or Pending legal review', appearsIn: 'Card', need: R, cardOnly: true },
  { id: 'A5', group: 'A', name: 'Card pitch', whatWeNeed: 'One or two sentences on the company and the deal', appearsIn: 'Card', need: R, cardOnly: true },
  { id: 'A6', group: 'A', name: 'Card figures', whatWeNeed: 'Four standard figures: post-money valuation, allocation, minimum, wire-by date', appearsIn: 'Card', need: R, cardOnly: true },
  { id: 'A7', group: 'A', name: 'Cover picture', whatWeNeed: 'Subject for the card and hero illustration', appearsIn: 'Card, hero', need: R, cardOnly: true },
  { id: 'A8', group: 'A', name: 'Last updated', whatWeNeed: 'Date the facts were last checked', appearsIn: 'Hero label, home page', need: R, cardOnly: true },

  { id: 'B1', group: 'B', name: 'Deal type', whatWeNeed: 'Primary round SPV, secondary, co-investment', appearsIn: 'Hero label, terms', need: R },
  { id: 'B2', group: 'B', name: 'Round', whatWeNeed: 'Name, total size, lead investor', appearsIn: 'Hero, terms', need: R },
  { id: 'B3', group: 'B', name: 'Security', whatWeNeed: 'Share class and number of shares', appearsIn: 'Terms', need: R },
  { id: 'B4', group: 'B', name: 'Price per share', whatWeNeed: 'In US$', appearsIn: 'Hero figures, terms', need: O },
  { id: 'B5', group: 'B', name: 'Valuation', whatWeNeed: 'Pre- or post-money at our entry price', appearsIn: 'Hero figures, calculator', need: R },
  { id: 'B6', group: 'B', name: 'Reference valuation', whatWeNeed: 'Last round, or the round being priced against', appearsIn: 'Hero, valuation section', need: R },
  { id: 'B7', group: 'B', name: 'Allocation or block size', whatWeNeed: 'Amount available to Spyre investors', appearsIn: 'Hero figures, terms', need: R },
  { id: 'B8', group: 'B', name: 'Vehicle structure', whatWeNeed: 'Each layer, its jurisdiction and manager', appearsIn: 'Ownership diagram, terms', need: R },
  { id: 'B9', group: 'B', name: 'Sponsor or manager', whatWeNeed: 'Firm and lead person', appearsIn: 'Deal section, disclaimer', need: R },
  { id: 'B10', group: 'B', name: 'Fees', whatWeNeed: 'Management fee, carry, admin fee, hurdles, size tiers', appearsIn: 'Fee section, calculator, terms', need: R },
  { id: 'B11', group: 'B', name: 'Minimum investment', whatWeNeed: 'In US$', appearsIn: 'Hero, terms, mobile bar', need: R },
  { id: 'B12', group: 'B', name: 'Capital call', whatWeNeed: 'Single or staged; wire date', appearsIn: 'Terms', need: R },
  { id: 'B13', group: 'B', name: 'Commitment deadline', whatWeNeed: 'Date interest or commitments are due', appearsIn: 'Hero notice, card, terms', need: R },
  { id: 'B14', group: 'B', name: 'Transfer approvals', whatWeNeed: 'Consents, ROFR, waivers needed', appearsIn: 'Terms, risks', need: R },
  { id: 'B15', group: 'B', name: 'Investor eligibility', whatWeNeed: 'Accredited only; any country or regulatory limits', appearsIn: 'Eligibility section, disclaimer', need: R },
  { id: 'B16', group: 'B', name: 'Spyre vehicle and compensation', whatWeNeed: 'Whether Spyre adds a vehicle, and its fees', appearsIn: 'Terms, disclaimer', need: R },
  { id: 'B17', group: 'B', name: 'Deal documents', whatWeNeed: 'Memo, PPM, subscription documents and links', appearsIn: 'Interest section', need: O },

  { id: 'C1', group: 'C', name: 'Founded and headquarters', whatWeNeed: 'Year and city', appearsIn: 'Company section, terms', need: R },
  { id: 'C2', group: 'C', name: 'What it does', whatWeNeed: 'Plain-language description', appearsIn: 'Hero intro, company section', need: R },
  { id: 'C3', group: 'C', name: 'Product and status', whatWeNeed: 'Main product and development or sales stage', appearsIn: 'Company section', need: R },
  { id: 'C4', group: 'C', name: 'Problem it solves', whatWeNeed: 'The gap in the market', appearsIn: 'Problem section', need: R },
  { id: 'C5', group: 'C', name: 'How it works', whatWeNeed: 'Three or four simple steps', appearsIn: 'How-it-works section', need: O },
  { id: 'C6', group: 'C', name: 'Business model', whatWeNeed: 'How it makes money', appearsIn: 'Company "Read more"', need: R },
  { id: 'C7', group: 'C', name: 'Customers and partners', whatWeNeed: 'Named customers, partners, suppliers', appearsIn: 'Traction section', need: O },
  { id: 'C8', group: 'C', name: 'Team', whatWeNeed: 'Founders and senior leaders, with one-line bios', appearsIn: 'Team section', need: R },
  { id: 'C9', group: 'C', name: 'Backers and advisors', whatWeNeed: 'Notable investors, angels, advisors', appearsIn: 'Team section, terms', need: O },

  { id: 'D1', group: 'D', name: 'Traction metrics', whatWeNeed: 'Revenue, ARR, contracts or users, each dated', appearsIn: 'Traction or growth section', need: R },
  { id: 'D2', group: 'D', name: 'Proof points', whatWeNeed: 'Trial results, benchmarks, customer tests', appearsIn: 'Evidence section', need: O },
  { id: 'D3', group: 'D', name: 'Funding and valuation history', whatWeNeed: 'Each round: date, amount, valuation, lead', appearsIn: 'Valuation chart', need: R },
  { id: 'D4', group: 'D', name: 'Financials', whatWeNeed: 'Margins, profit or loss, cash runway', appearsIn: 'Growth "Read more", risks', need: O },
  { id: 'D5', group: 'D', name: 'Growth targets', whatWeNeed: 'Management forecasts, labelled as such', appearsIn: 'Traction section', need: O },

  { id: 'E1', group: 'E', name: 'Market context', whatWeNeed: 'Market size or leader figures, dated', appearsIn: 'Market section', need: O },
  { id: 'E2', group: 'E', name: 'Comparable companies', whatWeNeed: 'Name, stage and value of 3 to 4 peers', appearsIn: 'Comparison table', need: R },
  { id: 'E3', group: 'E', name: 'Competitors', whatWeNeed: 'Main rivals and how the company differs', appearsIn: 'Problem section, risks', need: R },

  { id: 'F1', group: 'F', name: 'Exit paths', whatWeNeed: 'IPO, sale or both, and likely buyers', appearsIn: 'Returns section', need: R },
  { id: 'F2', group: 'F', name: 'Milestones', whatWeNeed: 'Dated catalysts ahead', appearsIn: 'Timeline', need: R },
  { id: 'F3', group: 'F', name: 'Return scenarios', whatWeNeed: 'Three or four exit values, including a downside', appearsIn: 'Calculator presets', need: R },
  { id: 'F4', group: 'F', name: 'Dilution assumption', whatWeNeed: 'Expected dilution before exit', appearsIn: 'Calculator', need: R },
  { id: 'F5', group: 'F', name: 'Lock-up and holding period', whatWeNeed: 'Expected hold and post-IPO lock-up', appearsIn: 'Calculator note, risks', need: O },

  { id: 'G1', group: 'G', name: 'Key risks and mitigants', whatWeNeed: 'Five to seven risks, each with a mitigant where one exists', appearsIn: 'Risks section', need: R },
  { id: 'G2', group: 'G', name: 'Regulatory issues', whatWeNeed: 'Approvals, sanctions, outbound-investment or other rules', appearsIn: 'Eligibility section, risks', need: R },
  { id: 'G3', group: 'G', name: 'Publishing constraints', whatWeNeed: 'NDA or confidentiality limits on what we may show', appearsIn: 'Not shown; decides whether we publish', need: R },
  { id: 'G4', group: 'G', name: 'Disclaimer entities', whatWeNeed: 'Sponsor, broker-dealer and manager entity names', appearsIn: 'Disclaimer, footer', need: R },
  { id: 'G5', group: 'G', name: 'Sources', whatWeNeed: 'Every document and page used', appearsIn: 'Sources list', need: R },

  { id: 'H1', group: 'H', name: 'Interest routing', whatWeNeed: 'Who receives submissions; investor-relations email', appearsIn: 'Interest form, fallback message', need: R },
  { id: 'H2', group: 'H', name: 'Amount bands', whatWeNeed: 'Ranges investors choose from', appearsIn: 'Interest form', need: R },
  { id: 'H3', group: 'H', name: 'Sharing', whatWeNeed: 'Who can see the page: Spyre only, members or invited investors', appearsIn: 'Not shown', need: R },
];

export const FACT_IDS = FACTS.map((f) => f.id);
export const factById = (id: string) => FACTS.find((f) => f.id === id);

if (FACTS.length !== 55) throw new Error(`Standard form must have 55 facts, has ${FACTS.length}`);
