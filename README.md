# Device tracker preview

A preview of a site that tracks which staff member holds each company tablet.

- The device list is encrypted with AES-256 in `devices.locked.json`. It opens only with the password, inside the visitor's browser.
- Visitors can only view. The admin login shows the add and edit buttons, and changes are saved only in the admin's own browser.
- Logins, shared data, the change record and backups are only in the company server version, which is not in this repository.
- **Never add an unencrypted device list or the password to this repository.**

Third-party parts: SheetJS 0.18.5 (Apache 2.0, `XLSX-LICENSE.txt`) and the Inter fonts (OFL, `FONT-LICENSE.txt`).
