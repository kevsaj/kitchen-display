# Setting up the calendar and grocery list

This is a one-time setup, about 10 minutes, done on a computer. It uses a free Google Apps Script that runs in your own Google account. Nothing personal is stored in this GitHub repo.

## 1. Make the Google Sheet and script

1. In Google Drive, create a new Google Sheet named **Kitchen**.
2. In that sheet, open **Extensions › Apps Script**.
3. Delete what's in `Code.gs`, then paste in the contents of [`backend/Code.gs`](backend/Code.gs).
4. At the top of the file, change `KEY` to a long random word, and save it somewhere (you'll need it on the iPad).
5. Optional: to show a shared family calendar, add its Calendar ID to `CALENDARS`. You'll find it in Google Calendar › Settings › that calendar › *Integrate calendar*.
6. Optional, for exact garbage days including holiday changes: on peelregion.ca, open the **Collection calendar**, enter your address, tap **Get a calendar**, and copy the calendar-feed (iCal) link. Paste it into `BIN_CALENDAR_URL`. The iPad then uses Peel's own schedule in place of the one in Settings.
7. Optional, for photos: create a folder in Google Drive (for example *Kitchen Photos*), open it, and copy the ID from the address bar (the part after `/folders/`). Paste it into `PHOTO_FOLDER_ID`. Share the folder with family so they can add photos from the Google Drive app on their phones.
8. Click **Save**. Choose the `test` function in the toolbar and click **Run**. Google will ask you to allow access to your Calendar, Sheets and Drive: allow it. (You may see "Google hasn't verified this app". It's your own script, so click *Advanced › Go to project*.)

## 2. Publish it as a web app

1. Click **Deploy › New deployment**, then the gear icon and choose **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**.
3. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

"Anyone" means anyone who has both the URL and your KEY. Keep both private.

## 3. Connect the iPad

1. Send the URL and KEY to the iPad, for example in a note or an email to yourself, then copy them.
2. Open the Kitchen app from the home screen, tap the gear icon, and scroll to **Calendar & groceries**.
3. Paste in the **Script URL** and **Key**, then tap **Test connection**.

## Using it

- **Groceries from your phone:** open the *Kitchen* sheet in the Google Sheets app and type items into the *Groceries* tab (column A). On the iPad, tap an item to tick it, or add items there.
- **Calendar:** events for the next 14 days show in the Calendar panel, and today's events appear on the main screen.
- **Photos:** anything added to the Drive folder shows up on the iPad within 6 hours, or right away with **Sync photos from Drive now** in Settings. Photos deleted from the folder are removed from the iPad too. Photos added straight on the iPad stay as they are.
- **Backup:** the iPad backs up its settings (garbage day, birthdays, location and so on) to the script whenever they change. After a reset, add the Script URL and Key again, then tap **Restore settings from backup**.
- **Changed `Code.gs` later?** Use **Deploy › Manage deployments › Edit › New version**, so the same URL keeps working.
