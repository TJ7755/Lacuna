# Independent Jev marking

Review science and rubrics against [Pearson 4BI1 Issue 3](https://qualifications.pearson.com/content/dam/pdf/International%20GCSE/Biology/2017/specification-and-sample-assessments/international-gcse-biology-2017-specification1.pdf),
printed page 14, points 2.10, 2.11 and 2.13.
Keep original evaluation material separate from practice, tuning and prompt examples.
Freeze before inspecting held-out cases. Never reuse inspected material to certify a revision.

## Prepare and label

Use the pinned Bun revision. Run `bun scripts/jev-evaluation.ts export --out NEW_DIRECTORY`.
Use the same `--cases CASES.json` or `--pack NAME` throughout. Obtain fresh references
after pack, policy or implementation changes. Give independent markers only the blind packet,
template and rubric. Record reviewer, evidence and rationale.

Assess knowledge, application and causal-link independently; several gaps may coexist. A lost mark
alone does not establish a cause:

- Knowledge: an explicit relevant false scientific claim is a gap, including a false conclusion
  about the case, even when another fact is correct. Demonstrated relevant knowledge without such
  a contradiction is no-gap; unexplained omission is insufficient evidence.
- Application: demonstrated knowledge used incorrectly in this setting is a gap; correctly applied
  knowledge is no-gap; otherwise use insufficient evidence. An application gap needs evidence
  separate from the false scientific claim already establishing a knowledge gap.
- Causal-link: relevant facts without the required causal connection can establish a gap. Incorrect
  knowledge, blanks and unexplained omissions cannot. Blank answers are insufficient in all categories.

Store the reference record in `{"reviews": [REFERENCE_REVIEW]}`. A second independent review can
be included. If the reviews disagree on a mark or category, retain both records and add a separate
independent `adjudication` record containing exactly the disputed cases.

Run `bun scripts/jev-evaluation.ts validate --labels LABELS.json` with the same pack selection.

## Live operation

Only dispatch authorised paid work. Check price and context assumptions in
`scripts/jev-evaluation/spend.ts`. Failed requests may incur charges. Supply
`TYPESAFE_API_KEY` privately. Select reviewed ref, pack, labels, USD cap and maximum
requests in the manual workflow. Retain the report.

The default enzyme pack is undersized. Shared questions limit statistical independence.
The original secondary-development and secondary-held-out packs need independent review
and measure marking only. Strata carry no marks. Check hosted throttling, errors and
manual fallback separately. Neither diagnostic access nor release follows from agreement.

Policy v3 records the maintainer's knowledge/application clarification above. Its statistical gates
are unchanged. Reference records from an earlier definition remain historical evidence; do not
silently relabel them or reuse inspected validation material to certify a tuned candidate.
Policy v4 accepts contextual failure to fit as failed binding, without supplying absent mechanisms.
Genuinely ambiguous literal/metaphorical readings give insufficient evidence in affected diagnostic
categories. Review reference consistency under these conventions before rebinding a packet identity.
