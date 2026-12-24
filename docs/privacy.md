# Seafarer Assistant — Privacy note

_Draft for the app's About screen and a future Play Store listing. Last updated: 24 Dec 2026._

**In one sentence:** everything you enter stays on your device, and the app never sends anything anywhere.

## What the app stores

Everything is kept on your phone or tablet. Nothing is stored on a server, and there is no account to create.

- **In the app's database** (in the app's private storage): your profile (name, rank, date and place of birth, nationality, sex, height, weight, blood type, address, mobile number, e-mail, crew ID, clothing and shoe sizes), next of kin, manning agency and principal, bank and allotment details, the certificate and document register (numbers, dates, issuing authorities, notes and renewal history), sea service, contracts and home-leave plans, ships, the watch schedule and your settings.
- **As files in the app's private storage**: certificate scans (front, back, PDF) and your profile photo. Scans and photos are compressed before they are stored. Their stored file names are generic (`front.jpg`, `pdf.pdf`, `photo.jpg`), never the name of the file you picked. Other apps cannot read the app's private storage.
- **Bank account numbers are stored in full.** They are masked on screen (only the last four digits show until you tap to reveal), but the database and backups hold the whole number. Encryption of the app database is being prepared and will be switched on after it has been verified on real devices.
- **Your hours of work and rest**, with the remarks you add to a day, your job orders, and your exam study (your own questions, how each answer went, your mock exams, and your answers in the COLREGs picture quiz) are kept in the same database.
- **Exports** that you create (your CV, the certificate register and the monthly rest hours record) are files in the shared Documents folder (see "Exports" below).

## What the app sends

Nothing. The Android app has **no internet permission**: the system does not let it connect to the internet at all. It contains no analytics, no advertising, no crash-reporting service and no cloud features. The camera library's optional Google Play services hook is removed from the app, so it does not ask Play services to download anything either.

Errors are written to a local log that you can read, copy and clear in **Settings › Error log**; it is never transmitted. Before an error is written, document, account, passport and phone numbers and other personal fields are masked (only the last four characters are kept).

Expiry reminders are local notifications created on the device. Their text names only the document type ("Passport expires in 3 months"), never a number or a name. The warning before a breach of the rest rules is made the same way and gives the time only.

## Camera and files

- **Camera:** to scan a document or take your profile photo, the app opens your phone's own camera app. The app does not ask for the camera permission and does not save photos to your gallery. The full-size photo the camera app hands back is deleted as soon as the app has read it; only the compressed copy is kept.
- **Files you pick:** when you attach a PDF or an image, or restore a backup, Android's file picker gives the app only the file you chose.
- **Sharing:** when you share an export, a scan or a backup, a temporary copy is placed in the app's cache for the share sheet. A copy that was not shared is deleted at once; a shared copy is deleted the next time the app starts after a day (the app you shared to may still be reading it until then).

## Exports

- Exports (CV, register PDF, register CSV) are saved in **Documents › SeafarerAssistant › Exports**, so you can find them in the Files app and copy them.
- **This folder is shared storage.** Other apps that have access to your files can read exports there, and **exports stay on the device after you uninstall the app.** Delete them in the Files app when you no longer need them.
- A CV and a register contain personal data (document numbers, dates of birth, contact details). Think about where you send them.

## Backups

- The app makes an automatic daily backup and keeps the last seven, in **Documents › SeafarerAssistant › Backups** on your device. Like exports, this is shared storage: other apps with file access can read it, and backups stay after you uninstall the app.
- **Backups include your scans and your profile photo** along with all the data listed above, bank details included.
- **Automatic backups are not encrypted** (owner decision). They are plain files: anyone who can open them can read your data and see your scans. The Backup screen says so next to the automatic-backup switch. To protect a copy, use **Back up now** with a password and keep or share that file instead.
- You can also back up on demand, protect a backup with a password (AES-256 encryption), and restore from a backup file you choose.
- Before a restore replaces your data, the app writes a safety backup of the current data. When the file you restore is password protected, the safety backup is protected with the same password.
- When the app lock or the Me lock is on, backing up, sharing or downloading a backup and restoring one all ask for your PIN first.
- A backup file is yours. If you copy it to a USB drive, a laptop or another app, it goes wherever you send it.
- Android's automatic cloud backup and device-to-device transfer are switched off for this app, so your data is not copied to a cloud account without you.
- Your PIN is never included in a backup.

## Permissions the app may ask for

| Permission | Why | When |
|---|---|---|
| Notifications | Certificate expiry alerts and the reminder to copy a backup off the device | The first time there is an alert or reminder to schedule |
| Biometric unlock | Optional fingerprint unlock. Android checks your fingerprint; the app only receives "matched" or "not matched" | Only if you enable it |

The app does not request the internet, camera, location, contacts, or exact-alarm permissions. Reminders are delivered at about the set time (Android may delay them a little to save battery). Files are reached only through the system file picker and the app's own folders.

## Lock and encryption

You can lock the whole app, and separately the **Me** section, with a PIN and optionally your fingerprint. While the Me section is locked, the Home screen does not show the names you typed for custom documents; it shows the standard document type, or just "Document", instead. The PIN is stored only on the device, as a salted hash, never as plain digits. After five wrong PINs the keypad pauses for 30 seconds, and each further set of five wrong PINs pauses it longer (1 minute, 5 minutes, 15 minutes, then 1 hour) until the right PIN is typed. The count and the pause are kept on the device next to the PIN hash, so closing the app does not reset them; like the PIN, they are never written to the database or into a backup. Encryption of the app database is being prepared and will be switched on after it has been verified on real devices.

## Deleting your data

- Deleting a certificate deletes its scans. Deleting your profile photo deletes the file.
- Uninstalling the app deletes its private storage: the database, the scans and the photo.
- **Backups** in **Documents › SeafarerAssistant › Backups** and **exports** in **Documents › SeafarerAssistant › Exports** stay until you delete them yourself in the Files app.

## Children

The app is intended for professional seafarers and is not directed at children.

## Changes

If a future version adds an optional online feature, such as an account or cloud backup, it will be off by default, explained in the app before you turn it on, and this note will be updated first.

## Contact

[Contact email to be added before publishing]
