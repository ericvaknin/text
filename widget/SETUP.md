# Service Calls, Waiting for Us, and Materials widgets — iPhone setup

This uses the free Scriptable app. You only need your iPhone. These lists are snapshots; they do not update by themselves. Ask Jarvis when you want them refreshed.

All three Service Calls / Waiting widgets read the same data file. After you paste a script, put your Widget-Data token into the `MY_TOKEN` line (or use **Use Copied Token** when the script asks). The token is saved on this phone only and is shared by these scripts.

Widget sizes: Small and Medium show 4 jobs. Large shows up to 10. Extra Large shows up to 20. On a Small widget, tapping it opens the first job. On Medium, Large, and Extra Large, you can tap a job to open its task list in Scriptable, then tap **Open in CompanyCam**.

## Combined Service Calls and Waiting

Shows both Service Call and Waiting for Us jobs, with a **Waiting** tag on Waiting for Us rows.

1. On your iPhone, open the App Store and install **Scriptable** if you don't already have it (it's free).
2. Open Safari and go to this page (it is the script):
   https://raw.githubusercontent.com/ericvaknin/text/main/widget/companycam-combined-service-calls-and-waiting.js
3. Tap the text, choose **Select All**, then **Copy**.
4. Open Scriptable and tap the **+** button to create a new script.
5. Tap in the empty script, then **Paste**. Paste your token into the `MY_TOKEN` line.
6. Tap the name at the top and name it **Service Calls**.
7. Tap **Done** (or close the script) to save it.
8. On your Home Screen, press and hold an empty area until the icons jiggle.
9. Tap the **+** in the top corner, search for **Scriptable**, and add a Scriptable widget.
10. While the icons are still jiggling, tap the new widget, or press and hold it and tap **Edit Widget**.
11. Under **Script**, choose **Service Calls**. Leave everything else as it is.
12. Tap outside the widget, then tap **Done**.

To see the full list, open Scriptable and tap the **Service Calls** script.

## Service Calls only

Shows only Service Call jobs (not Waiting for Us).

1. Open Safari and go to this page:
   https://raw.githubusercontent.com/ericvaknin/text/main/widget/companycam-service-calls-only.js
2. Tap the text, choose **Select All**, then **Copy**.
3. Open Scriptable and tap the **+** button to create a new script (do not overwrite your other scripts).
4. Paste the text, paste your token into the `MY_TOKEN` line, name the script **Service Calls Only**, and save it.
5. Add another Scriptable widget, set **Script** to **Service Calls Only**, then tap **Done**.

To see the full list, open Scriptable and tap the **Service Calls Only** script.

## Waiting for Us only

Shows only Waiting for Us jobs.

1. Open Safari and go to this page:
   https://raw.githubusercontent.com/ericvaknin/text/main/widget/companycam-waiting-for-us-only.js
2. Tap the text, choose **Select All**, then **Copy**.
3. Open Scriptable and tap the **+** button to create a new script (do not overwrite your other scripts).
4. Paste the text, paste your token into the `MY_TOKEN` line, name the script **Waiting for Us**, and save it.
5. Add another Scriptable widget, set **Script** to **Waiting for Us**, then tap **Done**.

To see the full list, open Scriptable and tap the **Waiting for Us** script.

## Materials widget

Shows jobs that have an open Materials List in CompanyCam (items still in Unsorted or Order, not yet in Have). The number on the right is how many items are still open.

1. Open Safari and go to this page:
   https://raw.githubusercontent.com/ericvaknin/text/main/widget/companycam-materials.js
2. Tap the text, choose **Select All**, then **Copy**.
3. Open Scriptable and tap the **+** button to create a new script (do not overwrite your other scripts).
4. Paste the text, paste your token into the `MY_TOKEN` line, name the script **Materials**, and save it.
5. Add another Scriptable widget, set **Script** to **Materials**, then tap **Done**.

To see the full list, open Scriptable and tap the **Materials** script. Tap a job to open its materials list in Scriptable, then tap **Open in CompanyCam**.
