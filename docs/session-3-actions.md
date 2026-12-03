# Session 3 preparation

The common source is [November Plus Enterprise in Usage & costs](https://ai-monetisation-intelligence.vercel.app/usage?month=2026-11-01&plan=PLUS&segment=enterprise). These are synthetic figures: November requests fell to 175,200 from 235,151, while serving cost rose to $3,760.00 from $3,206.97. The implementation prepares the review and verification paths. The evidence fields for real outcomes are intentionally pending.

## Connection settings

Set the following server-side values in Vercel Production and redeploy after configuration. The three action forms each require a review, explicit confirmation and the Session 3 passphrase. This is separate from the existing email passphrase.

| Action | Settings |
|---|---|
| Supabase assumption | Uses the existing Supabase URL, publishable key and workflow credential. Set a random, unique `SESSION3_ACTION_PASSPHRASE` of at least 24 characters. |
| Trello task | Set `TRELLO_API_KEY`, `TRELLO_API_TOKEN` with read/write access and `TRELLO_LIST_ID` for an authorized private list. Open the form and compare its read-only destination display with your intended list. |
| GitHub issue | Set `GITHUB_ISSUES_TOKEN` using a fine-grained token scoped to `catarinaleandro/ai-monetisation-intelligence` with **Issues: Read and write**. The repository is fixed in the server code. |
| Resend email | Follow [Contextual email](../README.md#contextual-email) for the existing separate email settings. |

The Supabase action stores only synthetic planning inputs in a separate table. Trello and GitHub configuration checks use read requests. The final send or create actions need explicit authorization.

## Checkpoint drafts and evidence

### Exercise 1 · Contextual email

- **1 · Connect:** The draft already records the fact pattern and missing Resend configuration.
- **3 · Review and send:** Review the subject, body and recipient in **Email this finding**. The body carries November and October figures and the original filters. The recipient should be the permitted test address. Save the reviewed content with credentials hidden. After a single authorized send, record the actual Resend message ID.
- **4 · Verify:** Compare the received inbox message and Resend details against the reviewed message. Record the subject, period, requests and serving costs. Distinguish the provider's acceptance from receipt in the inbox.
- **Optional prep:** Explain why the cost increase matters despite lower demand, document the behavior with missing configuration, and state how you would verify an uncertain send before retrying.

### Exercise 2 · Numeric writeback

- **1 · Connect:** Select November 2026, Plus, Enterprise. This scope identifies one planning record. The numeric field is the routing share percentage. It controls the cost projection, while observed metrics remain read-only.
- **3 · Review and save:** Preview changing the default assumption from 10% to 15% to compare a slightly larger pilot. Keep the model pair fixed. The expected saving at 15% is about $453.42 versus $302.28 at 10%, using the same observed rates. Check the actual current saved value before confirming. A version check prevents stale updates.
- **4 · Verify:** Capture the save receipt, reload the app and click **Load current Supabase value**. Compare the stored percentage and version against your reviewed proposal and verify the projection updates. Record the actual before and after values.
- **Optional prep:** Explore a 0% case in the local projection, describe the reason for preserving observed facts and explain the stale-edit recovery path.

### Exercise 3 · Trello task

- **1 · Connect:** The action is near Usage & costs. Its preview shows the intended private list after a read-only destination check. Choose your own authorized board and list.
- **3 · Review and create:** Review the proposed routing task. It includes the November and October figures, an analyst follow-up, a completion criterion and a source link. Confirm once and record the provider card URL and reference.
- **4 · Verify:** Open the actual card. Compare its board and list, title, description, scoped source and action reference with the reviewed draft.
- **Optional prep:** Set a clear owner role and a completion criterion that asks for a proposed share, projected cost and a quality or latency guardrail. If delivery is uncertain, inspect the destination for the action reference.

### Exercise 4 · GitHub technical issue

- **1 · Connect:** The destination is the dashboard project repository. The draft compares headline serving cost with the sum of visible model costs in the same synthetic cohort. Rounding and unallocated costs are hypotheses.
- **3 · Review and create:** Confirm the intended repository, numerical difference, reproduction steps and expected reconciliation. Confirm once and record the actual issue URL and reference.
- **4 · Verify:** Open the actual issue and compare its repository, title, body, reproduction scope and reference against your draft.
- **Optional prep:** State the proposed and alternative causes separately. If the result is uncertain, search the repository for the action reference before retrying.

## Optional challenges

1. **Contextual design:** Place review controls beside the causal context. Usability prompt for a peer: “Before clicking, tell me the destination, what will change, and whether this is a preview.”
2. **Another authorized scenario:** A team-specific escalation threshold can be a separate synthetic planning record, keyed by team and reporting month. Preview impact on alert volume before considering any implementation.
3. **Context consistency:** Select November / Plus / Enterprise, compare the email, task and issue heading, then switch the month and ensure each review reloads the new scope.
4. **Recovery from uncertainty:** Save the reviewed content and action reference. If the provider times out, inspect the destination and reconcile. Repeated identical attempts are reserved before the provider call.
5. **Multi-user ownership:** Proposed roles are analyst (prepare), approved operator (confirm) and reviewer (verify). Add individual identities and audit history before using this draft pattern in a multi-user deployment.
6. **Bounded future automation:** A rising-cost signal could suggest a task for human review, with one proposal per cohort and month. Approval stays in the loop. Verification is the resulting board record and action reference. This is a design proposal.

## Final walkthrough outline

Open the scoped dashboard and show the reviewed email and actual receipt first. Next, show the routing assumption before and after the authorized save, the reloaded Supabase value and the projection effect. Then open the actual Trello card and GitHub issue and compare their contents with the reviews. Insert those four independent outcomes after each is verified.
