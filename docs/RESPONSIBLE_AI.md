# Responsible financial AI (checklist)

_Use for any AI/ML feature that classifies, predicts, recommends, ranks or summarises in a way that can affect someone's money: the RozanaPay Score, Safe to Spend, savings suggestions, AI tips, fraud signals._

## Start with the job
For each proposed model, document:
- User problem and intended benefit
- Exact decision or recommendation supported
- Intended users and excluded use cases
- Data sources, provenance, permission, lawful basis, quality, and representativeness
- Baseline and non-AI alternative
- Error costs, failure modes, and who can be harmed
- Human review and appeal path
- Monitoring owner and rollback plan

## Responsible boundaries
- Do not invent income, employment, spending, repayment, identity, or credit data.
- Do not infer sensitive attributes or use proxies without documented lawful basis and rigorous review.
- Do not use protected or sensitive characteristics to make consequential financial decisions.
- Do not make autonomous lending approval, rejection, pricing, or limit decisions.
- Treat AI output as advisory until a qualified regulated partner has approved the complete decision process.
- Explain recommendations in plain language, including uncertainty and the factors actually used.
- Let users correct inaccurate source data and contest consequential outcomes.
- Never train or evaluate on real personal financial data without appropriate authorization, safeguards, and governance.

## Savings and cash-flow recommendations
- Distinguish observed income from predicted income.
- Show the period, data coverage, assumptions, and confidence/uncertainty.
- Avoid recommending an amount that could compromise essential expenses or upcoming obligations.
- Make saving opt-in, reversible, and transparent; never move funds without explicit authorization and a verified payment mechanism.
- Avoid manipulative nudges, shame, or pressure.

## Credit-related decision support
- Establish a documented, legally reviewed purpose and permitted data set before modeling.
- Prefer transparent, validated, proportionate features over opaque proxies.
- Evaluate calibration, false positives/negatives, stability, subgroup performance where lawful and appropriate, drift, and explainability.
- Require meaningful human/regulated-partner review and a user-facing correction/complaint route.
- Do not present a prototype score as a real credit score or lender decision.

## Evaluation
Define metrics before implementation. Depending on the use case, consider:
- Predictive quality against a justified baseline
- Calibration and uncertainty
- False-positive and false-negative rates
- Robustness to missing, delayed, or noisy data
- Performance across relevant user groups where lawful and statistically sound
- User comprehension, opt-out, correction, and complaint rates
- Drift and incident rates after launch

## Product and engineering controls
Keep model versions, feature definitions, data lineage, prompts, and evaluation results traceable. Protect training/evaluation datasets. Use synthetic data for development by default. Add deterministic guardrails around model outputs and never let generated text directly execute a financial transaction.

## Reporting
Clearly label prototype, pilot, and production status. Explain limitations. A model passing a test set does not establish fairness, safety, legality, or lending suitability.
