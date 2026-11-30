package com.mhmooud.studyflow;

import com.getcapacitor.BridgeActivity;
import com.mhmooud.studyflow.notifications.NotificationPermissionPlugin;
import com.mhmooud.studyflow.notifications.StudyAlarmSchedulerPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(NotificationPermissionPlugin.class);
        registerPlugin(StudyAlarmSchedulerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}