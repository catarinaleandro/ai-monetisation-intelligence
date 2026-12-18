# AI Monetisation Intelligence — selection completeness

R1. A selection is complete when Reporting month, Subscription plan and Customer segment are all specified.

R2. If a required field is missing, return needs_input and identify the first missing field in R1 order. Only check fields explicitly listed in R1. Other fields are optional even when null or set to All. For a field listed in R1, a null or All value counts as missing. Never report an optional field as missing.
