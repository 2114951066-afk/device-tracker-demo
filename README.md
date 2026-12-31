# Device tracker

A site that tracks which staff member holds each company tablet. Everyone with the link can view the list. Only the admin login shows the add and edit buttons.

- There is no server here, so what the admin changes is saved only in the admin's own browser.
- **The device list is public.** `devices.locked.json` is encoded only to keep names out of search engines. The key is in `demo.js`.
- Real logins, shared data, the change record and backups are in the company server version, which is not in this repository.

Third-party parts: SheetJS 0.18.5 (Apache 2.0, `XLSX-LICENSE.txt`) and the Inter fonts (OFL, `FONT-LICENSE.txt`).
