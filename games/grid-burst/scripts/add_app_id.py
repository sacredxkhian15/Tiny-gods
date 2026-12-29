import os, re
app_id = os.environ.get("ADMOB_APP_ID") or "ca-app-pub-3940256099942544~3347511713"  # Google TEST app id until you add real Grid Burst ids
p = "android/app/src/main/AndroidManifest.xml"
s = open(p, encoding="utf-8").read()
if "com.google.android.gms.ads.APPLICATION_ID" not in s:
    tag = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="%s"/>\n    ' % app_id
    s = s.replace("</application>", "    " + tag + "</application>", 1)
    open(p, "w", encoding="utf-8").write(s)
print("AdMob app id set to", app_id)
