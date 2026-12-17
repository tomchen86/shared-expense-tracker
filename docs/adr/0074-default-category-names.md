# ADR-0074: Make a template a possible value of the category name

- Date: 2026-12-17
- Status: Accepted

## Context

Members read one ledger in different languages (ADR-0073). Both a new category and a rename can spell Shopping exactly like an untouched default. A local creation flag, the creation stamp, the color and the icon cannot tell those names apart. The reserved Uncategorized already has a stable identity.

## Decision

Store a template or literal text in the existing name unit. Use the original English spelling as the stable template identifier. Only the eight editable defaults start with a template. Keep the reserved category's literal name and translate it by its reserved identity. An explicit rename writes user text even when the spelling equals the stored English name. Compare with the displayed field at opening and keep the original automatic icon for an unchanged field (ADR-0067).

Carry the whole value through local saves, first sharing, encrypted events and snapshots, including approvals (ADR-0016, ADR-0028). Keep the later name stamp. At the same full stamp, compare the original English spelling or literal text in UTF-16 order. Only when that comparison ties does user text take precedence over a template. Preferring the template instead would let a replay translate a deliberately chosen spelling. Keep the existing deletion rules. Keep the received name independently of provisional changes for refusal recovery. Check the same values in exports and replace them with the database on import or transfer. Append any required schema change at the end of the global migration sequence (ADR-0006).

Use the original English spelling or the user's text with each feature's existing comparisons. Translate after grouping, show both names for a mixed filter option and qualify indistinguishable choices visually and audibly. Searching a card uses the displayed name.

## Consequences

Partial records and replay cannot detach a template from its name. Two records may legitimately carry the same template. This says what the winning name means. It cannot authenticate how a peer chose the value.

Change the current version 1 contents in place before the first public release (ADR-0058). There is no compatibility path for pre-release databases, snapshots, events, exports or transfers and no reconstruction from spelling. The API relays ciphertext. Its envelope, deployment order and the requirement to keep deployed Workers working are unchanged. This is level 2 offline sync (ADR-0001). Measure new sync branches with traced acceptance tests and set thresholds at the measured values, retaining every existing threshold.

A list of original IDs or a separately merged flag would introduce inconsistent states after independent name and creation merges, and extra checks on recovery. Naming once in the creator's language would leave other members reading that language. A bilingual equivalence table would conflate custom names with translations and change saved filters. Guessing from spelling would translate user data. A new version and parallel readers add maintenance without a released client to support.
