# Seafarer Assistant — Privacy note

_Draft for the app's About screen and a future Play Store listing. Last updated: Phase 1._

**In one sentence:** everything you enter stays on your device, and the app never sends anything anywhere.

## What the app stores

Seafarer Assistant keeps your profile, ships, contracts, watch schedule, settings and (in later versions) certificates, records and notes in a database inside the app's private storage on your phone or tablet. Files you attach are kept in the same private storage. Nothing is stored on a server, and there is no account to create.

## What the app sends

Nothing. The app does not connect to the internet. It contains no analytics, no advertising, no crash-reporting service and no cloud features. Errors are written to a local log that you can read and clear in **Settings › Error log**; it is never transmitted.

The Android package currently declares the standard Internet permission that the app framework (Capacitor) includes by default. The app does not use it. Removing it is planned once it has been tested on real devices.

## Backups

- The app makes an automatic daily backup and keeps the last seven, in **Documents › SeafarerAssistant › Backups** on your device.
- **Automatic backups are not encrypted.** They are plain files: anyone who can open them can read your data. The Backup screen says so next to the automatic-backup switch. To protect a copy, use **Back up now** with a password and keep or share that file instead.
- You can also back up on demand, protect a backup with a password (AES-256 encryption), and restore from a backup file you choose.
- Before a restore replaces your data, the app writes a safety backup of the current data. When the file you restore is password protected, the safety backup is protected with the same password.
- When the app lock or the Me lock is on, backing up, sharing or downloading a backup and restoring one all ask for your PIN first.
- A backup file is yours. If you copy it to a USB drive, a laptop or another app, it goes wherever you send it.
- Android's automatic cloud backup and device-to-device transfer are switched off for this app, so your data is not copied to a cloud account without you.
- Your PIN is never included in a backup.

## Permissions the app may ask for

| Permission | Why | When |
|---|---|---|
| Notifications | Reminders, such as copying a backup off the device, and (in later versions) expiry alerts | Only when you turn reminders on |
| Biometric unlock | Optional fingerprint unlock. Android checks your fingerprint; the app only receives "matched" or "not matched" | Only if you enable it |
| Files you pick | Restoring a backup or (later) importing documents | Only when you choose a file |

## Lock and encryption

You can lock the whole app, and separately the **Me** section, with a PIN and optionally your fingerprint. The PIN is stored only on the device, as a salted hash, never as plain digits. After five wrong PINs the keypad pauses for 30 seconds, and each further set of five wrong PINs pauses it longer (1 minute, 5 minutes, 15 minutes, then 1 hour) until the right PIN is typed. The count and the pause are kept on the device next to the PIN hash, so closing the app does not reset them; like the PIN, they are never written to the database or into a backup. Encryption of the app database is being prepared and will be switched on after it has been verified on real devices.

## Deleting your data

Uninstalling the app deletes its private storage, including the database. Backup files in **Documents › SeafarerAssistant › Backups** stay until you delete them yourself.

## Children

The app is intended for professional seafarers and is not directed at children.

## Changes

If a future version adds an optional online feature, such as an account or cloud backup, it will be off by default, explained in the app before you turn it on, and this note will be updated first.

## Contact

[Contact email to be added before publishing]
