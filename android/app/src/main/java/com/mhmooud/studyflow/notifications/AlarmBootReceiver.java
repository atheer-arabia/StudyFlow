package com.mhmooud.studyflow.notifications;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

public class AlarmBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) return;

        String saved = context.getSharedPreferences("masar_study_alarms", Context.MODE_PRIVATE)
            .getString("alarms", "[]");
        try {
            JSONArray alarms = new JSONArray(saved);
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject alarm = alarms.optJSONObject(i);
                if (alarm == null) continue;
                String id = alarm.optString("id", "");
                String time = alarm.optString("time", "");
                String label = alarm.optString("label", "وقت الدراسة");
                if (!id.isEmpty()) StudyAlarmReceiver.scheduleAlarm(context, id, time, label);
            }
        } catch (Exception ignored) {
            // Invalid persisted alarm data is ignored safely.
        }
    }
}
