# myLRT acceptance checks • 13 December 2026

The tracker was tested locally in Chrome with Express, Node 22 and disposable PostgreSQL data (PGlite). The public dashboard was checked over HTTPS. A local pass still needs confirmation on the integrated Render build. Pending means the required feature was unavailable on the branch tested.

| ID | Area | Action | Expected result | Observed result | Status |
|---|---|---|---|---|---|
| 01 | Hosting | Open the public dashboard over HTTPS. Resize the local pages. | Valid TLS and no horizontal page scroll. | Render returned 200. All 12 local pages fit at 320, 390, 768 and 1024 px after the dashboard fix. | Partial |
| 02 | Registration | Register with a bad email, then a valid one. Inspect the stored hash. | Reject the first address and hash the new password. | HTTP 400 then 201. The saved hash began with $2b$. | Local pass |
| 03 | Login | Inspect the session cookie after sign-in. | HttpOnly, SameSite=Lax and Secure on HTTPS. | HttpOnly and Lax were set. Secure was off on local HTTP. Check it on Render. | Partial |
| 04 | Role access | Open admin monitoring as a resident. Request member tickets as an admin. | Redirect the resident and deny the admin request. | The page returned 302 and the ticket API returned 403. | Local pass |
| 05 | Sessions | Sign out, retry the ticket request and repeat with an expired session. | Both requests require a fresh login. | Logout returned 204. Both requests returned 401. Expiry was simulated in the session table. | Local pass |
| 06 | Notices | Publish a notice with a PNG. Read the public feed twice. | Both reads include the notice and a working photo. | Creation returned 201. Both reads found the notice and the local photo returned 200. | Local pass |
| 07 | Uploads | Send a text file and a PNG over the 1 MB announcement limit. | Reject both files. | The server returned 400 for both uploads. | Local pass |
| 08 | Feedback | Submit a complaint with a JPG and open its reference. | A saved ticket and photo appear in the tracker. | The current form still leads to a sample confirmation. No feedback API is mounted. | Pending |
| 09 | Privacy | Compare a second test member’s reference with a missing one. Inspect markup in a report. | Identical denial for both references. Markup stays text. | Both returned 404. Chrome displayed the literal text and found zero script elements in the details. | Local pass |
| 10 | Analytics | Compare counts with saved tickets and check filtered search. | Counts and matches agree with the database. | Admin monitoring still reads a sample record from browser storage. | Pending |
| 11 | Replies | Save a resolution and reply. Refresh the same ticket. | The new reply and Resolved stage appear. | A local database update appeared after Refresh. The admin form still writes to browser storage. | Partial |
| 12 | CSV | Filter admin tickets and export. Compare the downloaded rows. | The file contains only matching records. | The current Export CSV button has no connected export action. | Pending |

## Repeating the tracker checks

Run `npm ci` and `npm test` with Node 22. The six automated tests cover the ticket API. For a browser walkthrough run `npm run preview:tracker`. Open the printed address and use the temporary login in that terminal. Only tracker data is provided. Stop with Ctrl+C.

For final acceptance, use two agreed test members on the integrated HTTPS site. Submit from one account, check the other account cannot read it, then ask the admin tester to resolve it. Reopen that reference and verify the message, status, timestamp and photo. Record the deployed commit, date, device, observed result and screenshot for each case. Use test data and keep tokens out of screenshots.
