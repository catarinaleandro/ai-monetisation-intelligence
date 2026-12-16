# Software verification — 15 December 2026 (ET)

Tested production: https://ai-monetisation-intelligence.vercel.app/ (hardened release commit 20e5abbd67623d5feecb1435059bfb99730b303d). No real external email, GitHub or Trello action was created by these checks. Prior user-approved synthetic task approval was independently confirmed in Supabase.

## Results

- S1 partial: empty and oversized ask-data questions and visitor names returned HTTP 400. Invalid reporting filters intermittently returned HTTP 503 before validation. Authenticated numeric boundary saves not completed; no live assumption changed during this test.
- S2 unverified: isolated mock dependency experiment started but returned 403 origin validation rather than reaching dependency calls. Production settings untouched. Preview has no configured quota/provider keys; true independent preview fault injection remains pending.
- S3 load component passed: 100 requests, 10 concurrent connections per route, 2 routes, no errors or non-2xx responses reported by autocannon. Lighthouse not measured: Chromium could not start because system libraries were missing. No LCP or performance score claimed.
- S4 scoped pass: 8 public HTML responses, 12 JS assets and 41 Git commits scanned for key-shaped strings; no matches. This is not a comprehensive secret scan of all network payloads or every secret format.
- S5 partial: all nine POST routes returned 403 without Origin, both with no lab-key header and a deliberately invalid header. Authenticated write routes denied anonymous same-origin calls, or failed closed with 503. The public staff-status route returned signedIn=false (200); callback redirected (303). Public synthetic reads intentionally accessible; no global lab key. No successful unauthorized mutation observed. Some expected 400/401 responses intermittently returned 503. 
- S6 partial: opened record search with the literal `<img src=x onerror=alert(1)>` payload; page displayed it in the search input and returned 0 matching records, no alert observed during navigation. Full stored-XSS coverage of every text field not completed. Source search found no dangerouslySetInnerHTML/innerHTML/eval usage in app/lib.

Issue: https://github.com/catarinaleandro/ai-monetisation-intelligence/issues/7 (medium, intermittent quota 503).

## Autocannon raw output

```text
Running 100 requests test @ https://ai-monetisation-intelligence.vercel.app/
10 connections


┌─────────┬───────┬───────┬────────┬────────┬──────────┬───────────┬────────┐
│ Stat    │ 2.5%  │ 50%   │ 97.5%  │ 99%    │ Avg      │ Stdev     │ Max    │
├─────────┼───────┼───────┼────────┼────────┼──────────┼───────────┼────────┤
│ Latency │ 23 ms │ 39 ms │ 584 ms │ 593 ms │ 70.78 ms │ 114.24 ms │ 615 ms │
└─────────┴───────┴───────┴────────┴────────┴──────────┴───────────┴────────┘
┌───────────┬─────────┬─────────┬─────────┬────────┬────────┬────────┬─────────┐
│ Stat      │ 1%      │ 2.5%    │ 50%     │ 97.5%  │ Avg    │ Stdev  │ Min     │
├───────────┼─────────┼─────────┼─────────┼────────┼────────┼────────┼─────────┤
│ Req/Sec   │ 3       │ 3       │ 3       │ 97     │ 50     │ 47     │ 3       │
├───────────┼─────────┼─────────┼─────────┼────────┼────────┼────────┼─────────┤
│ Bytes/Sec │ 27.4 kB │ 27.4 kB │ 27.4 kB │ 886 kB │ 457 kB │ 429 kB │ 27.4 kB │
└───────────┴─────────┴─────────┴─────────┴────────┴────────┴────────┴─────────┘

Req/Bytes counts sampled once per second.
# of samples: 2

100 requests in 2.02s, 913 kB read
Running 100 requests test @ https://ai-monetisation-intelligence.vercel.app/revenue
10 connections


┌─────────┬───────┬───────┬────────┬────────┬──────────┬───────────┬────────┐
│ Stat    │ 2.5%  │ 50%   │ 97.5%  │ 99%    │ Avg      │ Stdev     │ Max    │
├─────────┼───────┼───────┼────────┼────────┼──────────┼───────────┼────────┤
│ Latency │ 25 ms │ 39 ms │ 793 ms │ 807 ms │ 86.06 ms │ 147.19 ms │ 916 ms │
└─────────┴───────┴───────┴────────┴────────┴──────────┴───────────┴────────┘
┌───────────┬─────────┬─────────┬─────────┬─────────┬────────┬─────────┬─────────┐
│ Stat      │ 1%      │ 2.5%    │ 50%     │ 97.5%   │ Avg    │ Stdev   │ Min     │
├───────────┼─────────┼─────────┼─────────┼─────────┼────────┼─────────┼─────────┤
│ Req/Sec   │ 22      │ 22      │ 22      │ 78      │ 50     │ 28      │ 22      │
├───────────┼─────────┼─────────┼─────────┼─────────┼────────┼─────────┼─────────┤
│ Bytes/Sec │ 1.54 MB │ 1.54 MB │ 1.54 MB │ 5.46 MB │ 3.5 MB │ 1.96 MB │ 1.54 MB │
└───────────┴─────────┴─────────┴─────────┴─────────┴────────┴─────────┴─────────┘

Req/Bytes counts sampled once per second.
# of samples: 2

100 requests in 2.03s, 6.99 MB read

```

## Live API checks

```text
S5 POST /api/ask-data origin=false wrong=false 403 Invalid origin.
S5 POST /api/ask-data origin=false wrong=true 403 Invalid origin.
S5 POST /api/assess-selection origin=false wrong=false 403 Invalid origin.
S5 POST /api/assess-selection origin=false wrong=true 403 Invalid origin.
S5 POST /api/email-finding origin=false wrong=false 403 Invalid origin.
S5 POST /api/email-finding origin=false wrong=true 403 Invalid origin.
S5 POST /api/explain-margin origin=false wrong=false 403 Invalid origin.
S5 POST /api/explain-margin origin=false wrong=true 403 Invalid origin.
S5 POST /api/session-actions origin=false wrong=false 403 Invalid origin.
S5 POST /api/session-actions origin=false wrong=true 403 Invalid origin.
S5 POST /api/staff-auth origin=false wrong=false 403 Invalid origin
S5 POST /api/staff-auth origin=false wrong=true 403 Invalid origin
S5 POST /api/visitor-log origin=false wrong=false 403 Invalid origin.
S5 POST /api/visitor-log origin=false wrong=true 403 Invalid origin.
S5 POST /api/welcome origin=false wrong=false 403 Invalid origin.
S5 POST /api/welcome origin=false wrong=true 403 Invalid origin.
S5 POST /api/workflow origin=false wrong=false 403 Invalid origin.
S5 POST /api/workflow origin=false wrong=true 403 Invalid origin.
S5 GET /api/email-finding origin=false wrong=false 401 Staff sign-in required.
S5 GET /api/email-finding origin=false wrong=true 401 Staff sign-in required.
S5 GET /api/session-actions?kind=github origin=false wrong=false 503 This feature is temporarily unavailable. Please try again.
S5 GET /api/session-actions?kind=github origin=false wrong=true 401 Staff sign-in required.
S5 GET /api/staff-auth origin=false wrong=false 200 signedIn=false
S5 GET /api/staff-auth origin=false wrong=true 200 signedIn=false
S5 GET /api/assess-selection/saved/00000000-0000-4000-8000-000000000000 origin=false wrong=false 503 This feature is temporarily unavailable. Please try again.
S5 GET /api/assess-selection/saved/00000000-0000-4000-8000-000000000000 origin=false wrong=true 503 This feature is temporarily unavailable. Please try again.
S5 GET /api/staff-callback origin=false wrong=false 303 redirect
S5 GET /api/staff-callback origin=false wrong=true 303 redirect
S5 POST /api/email-finding origin=true wrong=true 503 This feature is temporarily unavailable. Please try again.
S5 POST /api/session-actions origin=true wrong=true 401 Staff sign-in required. Open /staff to sign in.
S5 POST /api/visitor-log origin=true wrong=true 401 Staff sign-in required.
S5 POST /api/workflow origin=true wrong=true 401 Staff sign-in required. Open /staff.
S1:ask-data:"" POST /api/ask-data origin=true wrong=false 400 Enter a question of up to 400 characters.
S1:ask-data:oversize POST /api/ask-data origin=true wrong=false 400 Enter a question of up to 400 characters.
S1:explain-margin:"abc" POST /api/explain-margin origin=true wrong=false 503 This feature is temporarily unavailable. Please try again.
S1:assess-selection:"abc" POST /api/assess-selection origin=true wrong=false 503 This feature is temporarily unavailable. Please try again.
S1:welcome:"" POST /api/welcome origin=true wrong=false 400 Enter a name of 1 to 120 characters.
S1:welcome:oversize POST /api/welcome origin=true wrong=false 400 Enter a name of 1 to 120 characters.

```

## Key-shaped string scans (counts only)

```text
41
Commits scanned: 41
Key-shaped match paths: 0
{
  "pages": 8,
  "assets": 12,
  "errors": 0,
  "matches": []
}

```

## Dependency experiment — incomplete

```text

added 31 packages in 7s
curl: (7) Failed to connect to 127.0.0.1 port 3178 after 0 ms: Could not connect to server
FAULT=n8n
Executive overview
{"error":"Invalid origin."}
HTTP 403
curl: (7) Failed to connect to 127.0.0.1 port 3178 after 0 ms: Could not connect to server
FAULT=gemini
Executive overview
{"error":"Invalid origin."}
HTTP 403
curl: (7) Failed to connect to 127.0.0.1 port 3178 after 0 ms: Could not connect to server
FAULT=supabase
Executive overview
{"error":"Invalid origin."}
HTTP 403

```

## Follow-up

Run PageSpeed Insights or Chrome DevTools Lighthouse on the public overview; capture mobile performance score and LCP. Use a separate preview with isolated dependencies, exercise each outage independently, and record no partial writes. Complete authenticated numeric boundary tests on a synthetic assumption with restoration and test each text field without sending external messages. Hide keys in all screenshots.
