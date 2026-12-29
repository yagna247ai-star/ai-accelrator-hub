# Screenshot Proof Confirmation — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-29 |
| Trigger | Owner, 2026-12-29: wrong screenshots were accepted and correct ones were rejected; let the learner see the proof and verify that it is correct |
| Code | `lib/domain/proofConfirmCore.ts` (pure), `lib/domain/proofConfirm.ts`, `lib/domain/proofRelevance.ts` (`checkShot`), `lib/domain/journey.ts`, `components/learn/ProofConfirm.tsx`, `components/staff/ProofChecker.tsx`, `/review/proofs` |
| Tests | `test/proof-confirm-core.test.ts` (pure), `test/proof-confirm.test.ts` (database, AI mocked) |

## 1. Problem
Guided steps showed only the file name. The AI check accepted any computer work, not this step's work. When the AI did not answer, the proof passed and nobody knew. A learner whose correct proof was rejected had no way forward, and a finished step could not take a better screenshot.

## 2. Rules
1. **See and confirm.** Every course screenshot (guided step, day, module evidence) is shown next to what it should show. The learner must confirm it before handing it in. Saved proof is shown afterwards.
2. **AI check.** It answers yes, no or unsure about this step's work. "No" is refused with the reason.
3. **Overrule.** After a refusal the learner can press "My proof is correct". The proof is accepted with its points and listed for staff. The server allows this only for a file the AI refused at the same place, so confirming cannot skip the check.
4. **Never overruled:** another learner's image, an image already used for another step, a file that failed the virus scan, or one that is too small.
5. **Unsure or no answer from the AI:** accepted, and listed for staff. With no AI set up, nothing is listed.
6. **Staff** (`review:read` sees, `review:decide` decides, never their own): "Proof is fine", or "Ask for a new screenshot" with a note, which notifies the learner. Points already earned stay.
7. **Replacing:** a finished screenshot step takes a new screenshot. It is checked again and adds no points. A replaced proof leaves the staff list.

## 3. Data
No schema change. The audit log holds `proof.ai_rejected`, `proof.needs_check`, `proof.checked` and `step.proof_replaced`. The staff list covers the last 90 days.

## 4. Out of scope
Agent Lab proofs (staff already review every one), proofs handed in before this change, and taking points back.
