import os, re
app_id = os.environ.get("ADMOB_APP_ID") or "ca-app-pub-9195994664720455~2088945311"  # Tiny Gods App ID (reused for now)
p = "android/app/src/main/AndroidManifest.xml"
s = open(p, encoding="utf-8").read()
if "com.google.android.gms.ads.APPLICATION_ID" not in s:
    tag = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="%s"/>\n    ' % app_id
    s = s.replace("</application>", "    " + tag + "</application>", 1)
    open(p, "w", encoding="utf-8").write(s)
print("AdMob app id set to", app_id)
