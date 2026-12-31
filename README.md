# Device tracker

A site that tracks which staff member holds each company tablet. Everyone with the link can view the list. Only a login can add, edit or delete.

- The pages are on GitHub Pages. The devices, logins and change record are in a Cloudflare D1 database, behind the Worker in `cloudflare/`.
- **The device list is public.** Anyone with the link can read it without a password.

Third-party parts: SheetJS 0.20.3 (Apache 2.0, `XLSX-LICENSE.txt`) and the Inter fonts (OFL, `FONT-LICENSE.txt`).
