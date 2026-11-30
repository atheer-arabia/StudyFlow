package com.mhmooud.studyflow.notifications;

import android.content.Context;
import android.app.AlarmManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "StudyAlarmScheduler")
public class StudyAlarmSchedulerPlugin extends Plugin {
    @PluginMethod
    public void checkExactAlarmPermission(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            granted = manager != null && manager.canScheduleExactAlarms();
        }
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void requestExactAlarmPermission(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            granted = manager != null && manager.canScheduleExactAlarms();
            if (!granted) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(intent);
            }
        }
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void scheduleDailyAlarms(PluginCall call) {
        JSArray alarms = call.getArray("alarms", new JSArray());
        JSONArray valid = new JSONArray();
        int scheduled = 0;
        Context context = getContext();
        String previous = context.getSharedPreferences("masar_study_alarms", Context.MODE_PRIVATE)
            .getString("alarms", "[]");
        try {
            JSONArray oldAlarms = new JSONArray(previous);
            for (int i = 0; i < oldAlarms.length(); i++) {
                JSONObject oldAlarm = oldAlarms.optJSONObject(i);
                if (oldAlarm != null) StudyAlarmReceiver.cancelAlarm(context, oldAlarm.optString("id", ""));
            }
        } catch (Exception ignored) {
            // Continue with the new validated alarm list.
        }

        for (int i = 0; i < alarms.length(); i++) {
            JSONObject alarm = alarms.optJSONObject(i);
            if (alarm == null) continue;
            String id = alarm.optString("id", "");
            String time = alarm.optString("time", "");
            String label = alarm.optString("label", "وقت الدراسة");
            if (id.isEmpty() || !time.matches("([01]\\d|2[0-3]):[0-5]\\d")) continue;
            JSONObject saved = new JSONObject();
            try {
                saved.put("id", id);
                saved.put("time", time);
                saved.put("label", label);
                valid.put(saved);
            } catch (Exception ignored) {
                continue;
            }
            StudyAlarmReceiver.scheduleAlarm(context, id, time, label);
            scheduled++;
        }

        context.getSharedPreferences("masar_study_alarms", Context.MODE_PRIVATE)
            .edit().putString("alarms", valid.toString()).apply();
        JSObject result = new JSObject();
        result.put("scheduled", scheduled);
        call.resolve(result);
    }

    @PluginMethod
    public void cancelAllAlarms(PluginCall call) {
        Context context = getContext();
        String saved = context.getSharedPreferences("masar_study_alarms", Context.MODE_PRIVATE)
            .getString("alarms", "[]");
        try {
            JSONArray alarms = new JSONArray(saved);
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject alarm = alarms.optJSONObject(i);
                if (alarm != null) StudyAlarmReceiver.cancelAlarm(context, alarm.optString("id", ""));
            }
        } catch (Exception ignored) {
            // Clear persisted state even if it was malformed.
        }
        context.getSharedPreferences("masar_study_alarms", Context.MODE_PRIVATE)
            .edit().remove("alarms").apply();
        call.resolve();
    }
}
