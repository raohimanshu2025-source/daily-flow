package in.rozanapay.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** On/off switch for the floating mic. Used by src/lib/floating-mic.ts. */
@CapacitorPlugin(name = "FloatingMic")
public class FloatingMicPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.O);
        r.put("on", FloatingMicService.isOn(getContext()) && Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void turnOn(PluginCall call) {
        boolean allowed = Settings.canDrawOverlays(getContext());
        FloatingMicService.setOn(getContext(), true);
        if (allowed) {
            FloatingMicService.appOnScreen(getContext(), true);
        } else {
            // Android lets only the person switch this on. MainActivity.onResume starts the mic afterwards.
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName())));
            } catch (Exception e) {
                FloatingMicService.setOn(getContext(), false);
                call.reject("settings page not available");
                return;
            }
        }
        JSObject r = new JSObject();
        r.put("allowed", allowed);
        call.resolve(r);
    }

    @PluginMethod
    public void turnOff(PluginCall call) {
        FloatingMicService.setOn(getContext(), false);
        getContext().stopService(new Intent(getContext(), FloatingMicService.class));
        call.resolve();
    }
}
