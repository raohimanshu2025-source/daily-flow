# India fintech compliance review (checklist)

_Use this before building or changing anything that touches lending, credit scores, payments, wallet-like balances, KYC, bank/UPI access, consent or personal data. It is an issue-spotting aid, not legal advice._

This checklist is an issue-spotting and product-design aid, not legal advice, a regulatory approval, or a compliance certification.

## Trigger areas
Use when a feature touches lending, loan sourcing, credit scoring, repayment, payments, wallet-like balances, KYC, bank account access, account aggregation, UPI, payment aggregation, customer funds, financial advice, credit bureau data, consent, or personal data.

## Required approach
1. Describe the exact product activity and the entity performing it.
2. Identify whether RozanaPay is only providing software/lead generation, acting as a technology service provider, working through a regulated entity, or itself proposing to perform a regulated activity. Do not assume the answer.
3. Identify the relevant regulated partner and its responsibilities, if any.
4. Check current primary sources: RBI directions/circulars, relevant Acts/rules, MeitY/DPDP materials, NPCI rules where applicable, and official regulator publications.
5. Record source title, issuing authority, publication/update date, relevant provision, URL, and the date checked.
6. Separate confirmed requirements, plausible issues requiring counsel, and unresolved questions.
7. Recommend a conservative product boundary until qualified Indian counsel and the relevant regulated partner confirm the model.

## Lending and credit
- Do not describe RozanaPay as a lender, NBFC, bank, or regulated entity unless verified.
- For lending-related journeys, check current RBI digital lending requirements and the exact roles of the regulated entity, lending service provider, and other participants.
- Do not make an automated AI credit score an approval/denial decision.
- Review consent, purpose limitation, data minimization, explainability, adverse-impact risks, human review, grievance handling, disclosures, pricing, cooling-off/exit rights, and data retention as applicable.
- Do not scrape or infer creditworthiness from contacts, messages, social media, location trails, or other unrelated sensitive data.

## Payments and wallet-like features
- Distinguish a personal finance ledger/display from actual custody, stored value, payment initiation, payment aggregation, or settlement.
- Do not imply funds are held by RozanaPay unless the legal and operational structure confirms it.
- Verify the relevant RBI/NPCI/provider requirements for the specific payment model and partner.

## Privacy and security
- Map personal data collected, purpose, lawful basis/consent where required, sharing, retention, deletion, user rights, security safeguards, and breach handling.
- Minimize data collection. Never put real user financial data in test prompts or public repositories.
- Provide plain-language notices and meaningful consent; avoid bundled or misleading consent.
- Verify current commencement status and rules before treating any legal provision as operationally applicable.

## Output format
Produce:
- Feature and entity-role description
- Potentially applicable authorities/rules with primary-source links and checked dates
- Confirmed requirements vs. unresolved legal questions
- Product and engineering controls
- Questions for Indian fintech counsel / regulated partner
- Safe interim scope

Never write "RBI approved", "fully compliant", "legally compliant", or equivalent unless supported by a formal, specific, independently verified basis. If current primary sources cannot be checked, explicitly say so and do not invent citations.
