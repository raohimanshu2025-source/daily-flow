package in.rozanapay.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FloatingMicPlugin.class);
        super.onCreate(savedInstanceState);
    }

    // The floating mic is hidden while RozanaPay itself is on screen (it has its own mic there).
    @Override
    public void onResume() {
        super.onResume();
        FloatingMicService.appOnScreen(this, true);
    }

    @Override
    public void onPause() {
        super.onPause();
        FloatingMicService.appOnScreen(this, false);
    }
}
