# Tiny Gods Android app (Capacitor + AdMob)

This folder is the whole app project. `www/` is the game (Tiny Gods Ad Edition). `www/ads.js` holds all the ad logic. I could not build the app file here (no Android tools in my workspace), so you do the build steps below on your own computer. It takes about an hour the first time.

## Easiest way: build the app in the cloud (no Android Studio)
1. Create a free GitHub account and a new empty repository.
2. Upload everything in this folder to it (including the hidden `.github` folder).
3. Open the repository, Settings, Secrets and variables, Actions, Variables, and add `ADMOB_APP_ID` with your App ID (the one with a `~`). Skip this to use Google's test app ID.
4. Open the Actions tab, pick "Build Android app", press Run workflow. After about 5 minutes, open the finished run and download **tiny-gods-apk**. Unzip it to get `app-debug.apk`, then open it on your Android phone to install (allow "install unknown apps" when asked).
This APK is for testing and for friends. Google Play needs a signed release bundle, which the steps below cover.

## What is already done
- Banner ad at the bottom of the screen.
- Tiny Gods starts human only. Elf, Dwarf, Orc, Goblin, Halfling, the animals, Dragon, Fish, Shark, Meteor, Volcano, Spore, Parasite and Meat are locked. Tapping one offers a video ad, and one ad unlocks that item for good.
- Ages: the first 5 ages are free. One ad unlocks up to age 10, another unlocks up to age 15 (Ages button, top bar).
- Timed ad: first after 3 minutes of play, then 4, 5, 6, 7, 8 minutes (capped at 8). All of this is at the top of `www/ads.js`.
- Your AdMob units are filled in: banner `ca-app-pub-9195994664720455/8140182492`, interstitial `ca-app-pub-9195994664720455/4145097169`, video (rewarded) `ca-app-pub-9195994664720455/4090381609`.

## Real ads are ON
`LIVE: true` at the top of `www/ads.js` makes the app show your real AdMob ads. Never tap your own ads while testing: Google can ban your AdMob account. To look at the app safely, set `LIVE: false` for Google's test ads. New ad units and unpublished apps can take up to a day to start showing real ads, and may show few at first.

## Steps
1. Install Node.js (nodejs.org) and Android Studio (developer.android.com/studio).
2. In AdMob (admob.google.com): Apps, Add app, Android. Copy the **App ID** (it has a `~`, like `ca-app-pub-9195994664720455~1234567890`). Put it in `www/ads.js` (`appId`) and in step 5.
3. Open `capacitor.config.json` and change `appId` (for example `com.yourname.tinygods`). It must be unique on Google Play and can not change later.
4. In a terminal in this folder:
   ```
   npm install
   npx cap add android
   npm run assets
   ```
5. Open `android/app/src/main/AndroidManifest.xml` and add this inside `<application>`, with your real App ID:
   ```xml
   <meta-data
       android:name="com.google.android.gms.ads.APPLICATION_ID"
       android:value="ca-app-pub-9195994664720455~YOUR_APP_ID_NUMBER"/>
   ```
   The app crashes on start without it.
6. `npm run sync`, then `npm run open` (opens Android Studio). Press Run on a phone or emulator. You should see a test banner and test video ads.
7. When happy: check `LIVE: true` in `www/ads.js`, run `npm run sync`, then in Android Studio use Build, Generate Signed Bundle (AAB). Keep the signing key safe.
8. Google Play Console (play.google.com/console, one-time $25): create the app, upload the AAB, fill in the store listing, content rating, Data safety form (say the app uses an advertising ID) and a privacy policy link. Link the app to AdMob (AdMob, App settings, Link to Google Play) once it is live.
9. In the store hub page, paste the Google Play link into `STORE` so the "Get it on Google Play" button turns on.

## Things to know
- If you serve users in the EU/UK, Google requires a consent message. The plugin supports it (`AdMob.requestConsentInfo` and `showConsentForm`). Set it up in AdMob under Privacy and messaging.
- Timed ad breaks use your interstitial unit. Unlock-by-ad uses your video unit, which must be a **Rewarded** unit in AdMob. If that unit is another format, the unlock ads will not give the reward.
- I used the plugin's documented event names. If a rewarded or interstitial ad does nothing, check them against the plugin's README (`@capacitor-community/admob`, v6).
- Earnings are not guaranteed. AdMob shows low or no ads until the app has real users.

## Tiny Town as a second app
Copy everything in `extra/tiny-town/` into `www/` (replace the files) and change `appId` and `appName` in `capacitor.config.json`. It shows the banner ad only.

## Where the AdMob App ID goes (android/app/src/main/AndroidManifest.xml)
Inside `<application ...>` just before `</application>`:

    <meta-data
        android:name="com.google.android.gms.ads.APPLICATION_ID"
        android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"/>   <!-- PASTE YOUR APP ID (with the ~) -->

`scripts/add_app_id.py` inserts this automatically from the `ADMOB_APP_ID` variable (default is Google's test app ID).
iOS: Info.plist key `GADApplicationIdentifier` (string = your App ID).

## Test vs real ads
`www/ads.js` has `LIVE: false` = Google test units + `isTesting: true`. Paste real unit IDs in the `live` block (marked PASTE), then set `LIVE: true` for release.
