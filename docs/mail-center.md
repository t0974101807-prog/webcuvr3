# Mail Center

Mail Center provides configurable SMTP sending and IMAP mailbox access for internal
users. It supports shared mailboxes managed by users with `manageUsers`, with
explicitly assigned readers/senders, and personal mailboxes visible only to their
owner. Mailbox credentials are encrypted in SQLite with `AI_SECRETS_ENCRYPTION_KEY`;
the key must be configured before saving accounts and must remain stable across
restarts and database restores.

## Setup

1. Configure a 32-byte `AI_SECRETS_ENCRYPTION_KEY` as 64 hexadecimal characters or
   base64. Keep it outside source control and back it up separately from the database.
2. In **Mail Center**, add a shared or personal account and enter the provider's
   SMTP and IMAP hosts, ports, TLS modes, usernames, and passwords/app passwords.
3. Use **Kiểm tra SMTP** and **Kiểm tra IMAP** before sending or reading mail.
4. A manager can mark one shared account as the system default. Device-login
   verification and payroll payslips use that account. If none is selected, those
   flows continue to use the existing `SMTP_*` environment variables.
5. Configure the mail provider's domain, mailbox, and DNS records (MX, SPF, DKIM,
   and DMARC) in that provider's administration portal. Mail Center does not create
   mailboxes, register domains, or change DNS.

For Proton Mail, the server needs a reachable Proton Mail Bridge endpoint and its
Bridge credentials; the application does not connect directly to Proton's hosted
mail servers through IMAP/SMTP.

## Current boundaries

- The account adapter uses SMTP and IMAP; provider-specific OAuth and account
  provisioning are not implemented.
- Sending supports plain-text messages. Incoming mail is displayed as plain text;
  attachment names/sizes are shown, but attachments are not downloaded.
- Message previews are limited to 2 MB of source data and 100 KB of rendered text.
- The send log stores recipient addresses, subjects, outcome, and timestamp, but not
  message bodies or credentials.
- Tests must use mock/local mail services and must never send to real recipients.
