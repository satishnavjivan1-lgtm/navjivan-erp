const {
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const VISITOR_RING_HELPER_KT = `package com.navjivan.erp

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat

object VisitorRingHelper {
  private const val CHANNEL_ID = "visitor-ring-v2"
  private const val NOTIF_ID = 9991
  private var mediaPlayer: MediaPlayer? = null

  fun showFullScreenRing(ctx: Context, title: String, body: String) {
    val appCtx = ctx.applicationContext
    val manager =
      appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val soundUri =
        Uri.parse("android.resource://" + appCtx.packageName + "/raw/doorbell")
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Visitor Doorbell Ring",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        setSound(soundUri, attrs)
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 600, 350, 600)
        setBypassDnd(true)
      }
      manager.createNotificationChannel(channel)
    }

    val launchIntent = Intent(appCtx, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_CLEAR_TOP or
        Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra("visitorRing", true)
    }

    val pendingIntent = PendingIntent.getActivity(
      appCtx,
      NOTIF_ID,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val notification = NotificationCompat.Builder(appCtx, CHANNEL_ID)
      .setSmallIcon(appCtx.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setFullScreenIntent(pendingIntent, true)
      .setContentIntent(pendingIntent)
      .build()

    manager.notify(NOTIF_ID, notification)
    startNativeLoopingAudio(appCtx)

    try {
      appCtx.startActivity(launchIntent)
    } catch (_: Exception) {
      // Blocked when backgrounded without SYSTEM_ALERT_WINDOW; fullScreenIntent handles lockscreen
    }
  }

  private fun startNativeLoopingAudio(appCtx: Context) {
    try {
      stopNativeAudio(appCtx)
      val resId =
        appCtx.resources.getIdentifier("doorbell", "raw", appCtx.packageName)
      if (resId != 0) {
        val mp = MediaPlayer().apply {
          setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
              .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
              .build()
          )
          val afd = appCtx.resources.openRawResourceFd(resId)
          setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
          afd.close()
          isLooping = true
          prepare()
          start()
        }
        mediaPlayer = mp
      }
    } catch (_: Exception) {
    }

    try {
      val pattern = longArrayOf(0, 600, 350, 600)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm =
          appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
        vm.defaultVibrator.vibrate(VibrationEffect.createWaveform(pattern, 0))
      } else {
        @Suppress("DEPRECATION")
        val v = appCtx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          v.vibrate(VibrationEffect.createWaveform(pattern, 0))
        } else {
          @Suppress("DEPRECATION")
          v.vibrate(pattern, 0)
        }
      }
    } catch (_: Exception) {
    }
  }

  private fun stopNativeAudio(appCtx: Context) {
    try {
      mediaPlayer?.let { mp ->
        if (mp.isPlaying) mp.stop()
        mp.release()
      }
    } catch (_: Exception) {
    }
    mediaPlayer = null

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm =
          appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
        vm.defaultVibrator.cancel()
      } else {
        @Suppress("DEPRECATION")
        val v = appCtx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        v.cancel()
      }
    } catch (_: Exception) {
    }
  }

  fun cancelFullScreenRing(ctx: Context) {
    val appCtx = ctx.applicationContext
    stopNativeAudio(appCtx)
    val manager =
      appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.cancel(NOTIF_ID)
  }
}
`;

const VISITOR_FCM_SERVICE_KT = `package com.navjivan.erp

import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import org.json.JSONObject

class VisitorFirebaseMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    var isVisitorRing = data["type"] == "VISITOR_RING"
    var title = data["title"] ?: "🔔 Visitor at Gate"
    var body = data["body"] ?: "Guest waiting at Main Gate. Tap to Allow or Deny."

    if (!isVisitorRing && data.containsKey("body")) {
      try {
        val json = JSONObject(data["body"] ?: "{}")
        if (json.optString("type") == "VISITOR_RING") {
          isVisitorRing = true
          val flatNo = json.optString("flatNumber", "")
          val vName = json.optString("visitorName", "Visitor")
          val vType = json.optString("visitorType", "GUEST")
          title = json.optString(
            "title",
            if (flatNo.isNotEmpty()) "🔔 Visitor at Gate ($flatNo)" else "🔔 Visitor at Gate"
          )
          body = json.optString(
            "body",
            "$vName ($vType) is waiting at Main Gate."
          )
        }
      } catch (_: Exception) {
      }
    }

    if (isVisitorRing) {
      VisitorRingHelper.showFullScreenRing(applicationContext, title, body)
      return
    }

    super.onMessageReceived(remoteMessage)
  }
}
`;

const VISITOR_RING_MODULE_KT = `package com.navjivan.erp

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class VisitorRingModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "VisitorRingModule"

  @ReactMethod
  fun showFullScreenRing(title: String, body: String) {
    VisitorRingHelper.showFullScreenRing(reactContext, title, body)
  }

  @ReactMethod
  fun cancelFullScreenRing() {
    VisitorRingHelper.cancelFullScreenRing(reactContext)
  }
}
`;

const VISITOR_RING_PACKAGE_KT = `package com.navjivan.erp

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class VisitorRingPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(VisitorRingModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
`;

module.exports = function withVisitorFullScreenIntent(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    const app = manifest.manifest.application?.[0];
    if (app?.activity) {
      const mainActivity = app.activity.find(
        (a) => a.$['android:name'] === '.MainActivity',
      );
      if (mainActivity) {
        mainActivity.$['android:showWhenLocked'] = 'true';
        mainActivity.$['android:turnScreenOn'] = 'true';
      }
    }
    if (app) {
      app.service = app.service || [];
      const exists = app.service.some(
        (s) => s.$['android:name'] === '.VisitorFirebaseMessagingService',
      );
      if (!exists) {
        app.service.push({
          $: {
            'android:name': '.VisitorFirebaseMessagingService',
            'android:exported': 'false',
          },
          'intent-filter': [
            {
              $: { 'android:priority': '100' },
              action: [{ $: { 'android:name': 'com.google.firebase.MESSAGING_EVENT' } }],
            },
          ],
        });
      }
    }
    return cfg;
  });

  config = withMainActivity(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('import android.view.WindowManager')) {
      contents = contents.replace(
        'import android.os.Bundle',
        'import android.os.Bundle\nimport android.view.WindowManager',
      );
    }
    if (!contents.includes('setShowWhenLocked(true)')) {
      contents = contents.replace(
        'super.onCreate(null)',
        `super.onCreate(null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)`,
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('VisitorRingPackage()')) {
      contents = contents.replace(
        'return packages',
        'packages.add(VisitorRingPackage())\n            return packages',
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const javaDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java/com/navjivan/erp',
      );
      fs.mkdirSync(javaDir, { recursive: true });
      fs.writeFileSync(
        path.join(javaDir, 'VisitorRingHelper.kt'),
        VISITOR_RING_HELPER_KT,
      );
      fs.writeFileSync(
        path.join(javaDir, 'VisitorFirebaseMessagingService.kt'),
        VISITOR_FCM_SERVICE_KT,
      );
      fs.writeFileSync(
        path.join(javaDir, 'VisitorRingModule.kt'),
        VISITOR_RING_MODULE_KT,
      );
      fs.writeFileSync(
        path.join(javaDir, 'VisitorRingPackage.kt'),
        VISITOR_RING_PACKAGE_KT,
      );
      return cfg;
    },
  ]);

  return config;
};
