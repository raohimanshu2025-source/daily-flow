package in.rozanapay.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.ImageView;
import androidx.core.app.NotificationCompat;

/**
 * The round mic that floats over other apps (like the driver apps have).
 * It only opens RozanaPay's speak screen: it never records and cannot see other apps.
 * Off by default; the person turns it on, and can turn it off in the app or from the notification.
 */
public class FloatingMicService extends Service {
    private static final String TAG = "FloatingMic";
    private static final String PREFS = "floating_mic";
    private static final String CHANNEL = "floating_mic";
    private static final String ACTION_STOP = "in.rozanapay.app.FLOATING_MIC_STOP";
    private static final int NOTE_ID = 7301;

    private static FloatingMicService running;
    private static boolean appOpen;

    private WindowManager windows;
    private WindowManager.LayoutParams place;
    private ImageView mic;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    static boolean isOn(Context c) {
        return prefs(c).getBoolean("on", false);
    }

    static void setOn(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply();
    }

    /** Called when RozanaPay comes to the screen or leaves it. The service is only ever started while it is open. */
    static void appOnScreen(Context c, boolean open) {
        appOpen = open;
        if (running != null) {
            running.showOrHide();
            return;
        }
        if (!open || Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !isOn(c) || !Settings.canDrawOverlays(c)) return;
        try {
            c.startForegroundService(new Intent(c, FloatingMicService.class));
        } catch (Exception e) {
            Log.w(TAG, "could not start", e);
        }
    }

    private Intent openSpeak() {
        return new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("in.rozanapay.app://speak"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            setOn(this, false);
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(NOTE_ID, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTE_ID, note());
            }
            if (!isOn(this) || !Settings.canDrawOverlays(this)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            running = this;
            addMic();
            showOrHide();
        } catch (Exception e) {
            Log.w(TAG, "could not show", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private Notification note() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, getString(R.string.floating_mic_channel), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        int fixed = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 1, openSpeak(), fixed);
        PendingIntent stop = PendingIntent.getService(this, 2, new Intent(this, FloatingMicService.class).setAction(ACTION_STOP), fixed);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_float_mic)
            .setContentTitle(getString(R.string.floating_mic_title))
            .setContentText(getString(R.string.floating_mic_text))
            .setContentIntent(open)
            .addAction(0, getString(R.string.floating_mic_off), stop)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addMic() {
        if (mic != null) return;
        windows = (WindowManager) getSystemService(WINDOW_SERVICE);
        int size = dp(60);
        DisplayMetrics screen = getResources().getDisplayMetrics();
        place = new WindowManager.LayoutParams(size, size,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        place.gravity = Gravity.TOP | Gravity.LEFT;
        place.x = prefs(this).getInt("x", screen.widthPixels - size);
        place.y = prefs(this).getInt("y", screen.heightPixels / 3);

        ImageView v = new ImageView(this);
        v.setBackgroundResource(R.drawable.float_mic_circle);
        v.setImageResource(R.drawable.ic_float_mic);
        v.setPadding(dp(14), dp(14), dp(14), dp(14));
        v.setContentDescription(getString(R.string.floating_mic_text));
        v.setOnClickListener(x -> {
            try {
                startActivity(openSpeak());
            } catch (Exception e) {
                Log.w(TAG, "could not open", e);
            }
        });
        final int slop = ViewConfiguration.get(this).getScaledTouchSlop();
        v.setOnTouchListener(new View.OnTouchListener() {
            private float downX, downY;
            private int startX, startY;
            private boolean moved;

            @Override
            public boolean onTouch(View view, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        downX = e.getRawX();
                        downY = e.getRawY();
                        startX = place.x;
                        startY = place.y;
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                        if (Math.abs(dx) > slop || Math.abs(dy) > slop) moved = true;
                        if (moved) {
                            place.x = startX + Math.round(dx);
                            place.y = startY + Math.round(dy);
                            windows.updateViewLayout(view, place);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (moved) snapToEdge(view);
                        else view.performClick();
                        return true;
                    default:
                        return false;
                }
            }
        });
        windows.addView(v, place);
        mic = v;
    }

    /** Rest at the nearer side of the screen and remember the spot. */
    private void snapToEdge(View view) {
        DisplayMetrics screen = getResources().getDisplayMetrics();
        int size = dp(60);
        place.x = place.x + size / 2 < screen.widthPixels / 2 ? 0 : screen.widthPixels - size;
        place.y = Math.max(0, Math.min(place.y, screen.heightPixels - size));
        windows.updateViewLayout(view, place);
        prefs(this).edit().putInt("x", place.x).putInt("y", place.y).apply();
    }

    private void showOrHide() {
        if (mic != null) mic.setVisibility(appOpen ? View.GONE : View.VISIBLE);
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        if (mic != null) snapToEdge(mic); // the phone was turned: stay on screen
    }

    @Override
    public void onDestroy() {
        if (mic != null) {
            try {
                windows.removeView(mic);
            } catch (Exception ignored) { }
            mic = null;
        }
        if (running == this) running = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
