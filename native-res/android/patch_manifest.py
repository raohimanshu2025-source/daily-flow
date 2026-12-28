"""Adds the floating mic to the generated AndroidManifest.xml (run by android.yml)."""
import sys

path = sys.argv[1]
s = open(path, encoding="utf-8").read()
if "FloatingMicService" not in s:
    perms = "".join(f'    <uses-permission android:name="android.permission.{p}" />\n'
                    for p in ("SYSTEM_ALERT_WINDOW", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_SPECIAL_USE"))
    service = '''        <service android:name="in.rozanapay.app.FloatingMicService" android:exported="false" android:foregroundServiceType="specialUse">
            <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="A small mic button the user turns on, shown over other apps, that opens the app's speak-to-log screen. It never records by itself." />
        </service>
'''
    assert s.count("<application") == 1 and s.count("</application>") == 1
    s = s.replace("<application", perms.lstrip() + "    <application", 1).replace("    </application>", service + "    </application>", 1)
    assert "FloatingMicService" in s
    open(path, "w", encoding="utf-8").write(s)
