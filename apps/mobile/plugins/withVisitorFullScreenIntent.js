const {
  withAndroidManifest,
  withDangerousMod,
  withMainActivity,
} = require('@expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const VISITOR_RING_MODULE_KT = `package com.navjivan.erp

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class VisitorRingModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "VisitorRingModule"

  @ReactMethod
  fun showFullScreenRing(title: String, body: String) {
    val ctx = reactContext.applicationContext
    val channelId = "visitor-ring-v2"
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val soundUri = Uri.parse("android.resource://" + ctx.packageName + "/raw/doorbell")
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      val channel = NotificationChannel(
        channelId,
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

    val launchIntent = Intent(ctx, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_CLEAR_TOP or
        Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra("visitorRing", true)
    }

    val pendingIntent = PendingIntent.getActivity(
      ctx,
      9991,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val notification = NotificationCompat.Builder(ctx, channelId)
      .setSmallIcon(ctx.applicationInfo.icon)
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

    manager.notify(9991, notification)
  }

  @ReactMethod
  fun cancelFullScreenRing() {
    val manager = reactContext.applicationContext
      .getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.cancel(9991)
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
    return cfg;
  });

  config = withMainActivity(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('setShowWhenLocked(true)')) {
      if (!contents.includes('import android.os.Build')) {
        contents = contents.replace(
          'import android.os.Bundle',
          'import android.os.Build\nimport android.os.Bundle\nimport android.view.WindowManager',
        );
      }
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

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const javaDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java/com/navjivan/erp',
      );
      fs.mkdirSync(javaDir, { recursive: true });
      fs.writeFileSync(
        path.join(javaDir, 'VisitorRingModule.kt'),
        VISITOR_RING_MODULE_KT,
      );
      fs.writeFileSync(
        path.join(javaDir, 'VisitorRingPackage.kt'),
        VISITOR_RING_PACKAGE_KT,
      );

      const mainAppPath = path.join(javaDir, 'MainApplication.kt');
      if (fs.existsSync(mainAppPath)) {
        let appKt = fs.readFileSync(mainAppPath, 'utf8');
        if (!appKt.includes('VisitorRingPackage()')) {
          appKt = appKt.replace(
            'PackageList(this).packages.apply {',
            'PackageList(this).packages.apply {\n              add(VisitorRingPackage())',
          );
          fs.writeFileSync(mainAppPath, appKt);
        }
      }
      return cfg;
    },
  ]);

  return config;
};
