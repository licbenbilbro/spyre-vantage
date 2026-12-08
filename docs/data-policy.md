# Investor data handling policy (DRAFT)

*Draft by Claude for Ben, Dec 8, 2026. **Not approved.** Every item marked † needs a decision from Spyre's counsel and the broker-dealer before launch. This is a working draft to structure that review, not legal advice.*

## 1. Purpose and scope

This policy covers personal data about members and invitees that the Spyre Vantage Club site collects, stores, sends or shows. It applies to the site, its database (Supabase), its host (Vercel), its email service (Resend) and any exports or emails made from them.

## 2. What the site collects

| Data | Where it comes from | Why | PRD ref |
| --- | --- | --- | --- |
| **Member profile:** name, email, firm, invited by, invite date, accreditation status (and verification date if required †) | Spyre staff when inviting | Sign-in, prefilling the interest form, recording the basis for access | ET-2, CS-2 |
| **Interest records:** member ID, offer, name, email, amount band, questions, submitted and updated times, user agent, legal-text version shown, and a history of updates | The member, via the interest form | Lead capture: the system of record for interest | IF-9, IF-11, CS-7 |
| **Engagement events:** pages and sections viewed, time on page, scroll depth, Read-more opens, calculator inputs, source and document clicks, device type, referrer | Recorded automatically while a signed-in member reads an offer | Understanding which offers each member engages with | ET-1 |
| **Engagement summaries:** per member and offer | Calculated from events | The future Spyre dashboard | ET-2 |
| **Audit log:** page views, interest submissions and updates, admin exports | Recorded automatically | Compliance record | CS-11 |
| **Technical logs:** IP address, browser, request times | The host (Vercel) and database (Supabase), automatically | Security and troubleshooting | — |

### Never collected on the site

- Social Security or tax ID numbers
- Accreditation documents, financial statements or bank details
- Subscription agreements or signatures
- Third-party advertising or analytics trackers (ET-3)

If a member sends any of these through the Questions box, staff move it to the proper channel and delete it from the record †.

## 3. Where it is stored

- **Database:** Supabase project `spyre-vantage`, in the East US (North Virginia) region, encrypted at rest and in transit.
- **Hosting:** Vercel. The site's server code runs there; Vercel keeps request logs for a limited period set by its plan.
- **Email:** Resend sends sign-in links, interest notifications and member confirmations. Notifications put interest details into Rebecca's and Ben's inboxes, so **those mailboxes also hold investor data** and fall under this policy †.
- **Exports:** admin CSV exports are files on a staff member's computer once downloaded. Keep them in an approved location and delete them when no longer needed †.

The Supabase project currently sits in Ben's personal Supabase organization, which also holds an unrelated project. Until it moves to a Spyre organization, no one else is added to that organization.

## 4. Who can see it

| Who | What | How |
| --- | --- | --- |
| A member | Their own profile and interest records | On the site |
| Spyre staff (Ben, Rebecca, and others Spyre names) | All interest records, engagement summaries and exports | Staff role on the site; every export is logged (CS-9) |
| Database administrators (Ben for now) | Everything, including raw events | The Supabase dashboard, with two-factor sign-in required |
| Service providers (Supabase, Vercel, Resend) | Only as needed to run the service, under their terms | Each provider's data processing terms † |

Secrets and keys live only in the host's environment settings, never in the code or in chat (CS-10).

## 5. How long it is kept †

These are the decisions for counsel and the broker-dealer. Context for that discussion: interest expressed in a securities offering, and communications about it, may count as books and records the broker-dealer must keep under SEC Rule 17a-4 and FINRA Rule 4511. FINRA's default for records with no other specified period is six years. The answer may also be that the broker-dealer keeps the official copy and the site keeps less.

| Data | Proposed question for counsel | Decision |
| --- | --- | --- |
| Interest records and their history | Is this a broker-dealer record? If so, how long, and must a copy go to the broker-dealer? | † |
| Audit log | Same period as interest records? | † |
| Raw engagement events | PRD says "retention period counsel sets". Is a short period (for example 24 months) acceptable? | † |
| Engagement summaries | PRD says "life of the membership". Delete or anonymise when a membership ends? | † |
| Member profile after membership ends | Keep for the same period as interest records? | † |
| Notification emails in staff inboxes | Same as interest records, or deleted once the record is in the database? | † |
| Technical logs at Vercel and Supabase | Accept each provider's default periods? | † |
| Database backups | Supabase keeps daily backups on the paid plan for a fixed number of days; deleted data leaves backups when they expire | † |

## 6. Members' choices and requests †

- The privacy notice tells members what is collected, including engagement tracking, and why (CS-12).
- A member can ask what Spyre holds about them, or ask for corrections or deletion, by writing to the investor-relations email.
- Deletion requests are met except where records must be kept by law or under the broker-dealer's obligations. In that case, the member is told what is kept and why.
- Whether privacy laws such as the California Consumer Privacy Act apply depends on Spyre's size and members' locations †.

## 7. Security

- Sign-in is by emailed link, with no passwords to manage. Since Dec 8, 2026 anyone who confirms an email address can sign in, and **every address typed on the sign-in form is kept, even if it is invalid or never confirmed**, with the time and a salted hash of the network address (for the rate limit) †. Staff accounts are separate from member accounts and are signed out after 12 hours; members after 30 days.
- HTTPS only, HSTS, strict content security policy and secure cookies (CS-8).
- The database uses row-level security, so the site's server code can read only what each request is allowed to see.
- Two-factor sign-in is required on the GitHub, Vercel, Supabase and Resend accounts.
- No real member data is used in development or tests. Test data is fictional ("Alex Morgan").

## 8. If something goes wrong †

If investor data may have been exposed:
1. Contain it: revoke keys, disable the account, take the page down.
2. Tell Ben and Rebecca the same day.
3. Counsel decides whether members, the broker-dealer or regulators must be told, and when. State breach-notification laws may set deadlines.
4. Record what happened and what changed.

## 9. Decisions needed before launch

1. Retention periods in section 5.
2. Whether the broker-dealer must receive or hold copies of interest records.
3. Whether accreditation verification is stored on the site, and if so what exactly (CS-2).
4. Approval of the privacy notice wording, including engagement tracking.
5. Which privacy laws apply, given where members live.
6. Who at Spyre owns this policy and reviews it, and how often.
