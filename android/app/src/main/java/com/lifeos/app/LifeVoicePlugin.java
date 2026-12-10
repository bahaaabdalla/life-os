package com.lifeos.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * الصوت في Life OS: تحويل الكلام لنص (مستمر) + نطق النص (TTS).
 *
 * ليه إضافة خاصة بدل @capacitor-community/speech-recognition؟
 * الإضافة دي كان فيها 3 مشاكل بتعلّق التطبيق:
 *   1. stop() ما كانتش بترجع أي رد خالص، فالتطبيق يفضل مستني للأبد بعد "خلصت".
 *   2. لما المحرك يقف لوحده (سكوت/مسمعش حاجة) ما كانتش بتبعت أي حدث، فالتسجيل يموت والشاشة تقول "بسمعك".
 *   3. النتيجة النهائية كانت بتيجي بعد حدث "وقف"، فآخر جملة كانت بتتكرر.
 *
 * هنا:
 *   - الجلسة مستمرة: لو المحرك وقف بسبب سكوت، بنكمّل من هنا (Java) من غير ما الواجهة تحس.
 *   - stop() دايماً بترجع النص الكامل، وأقصى انتظار 1.5 ثانية.
 *   - النص بيتجمع هنا بس (مصدر واحد)، فمفيش تكرار.
 *   - أحداث: partial {text}, level {value 0..1}, state {state}, ended {text, reason}.
 */
@CapacitorPlugin(
    name = "LifeVoice",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class LifeVoicePlugin extends Plugin {

    private static final long STOP_GRACE_MS = 1500;
    private static final long RESTART_DELAY_MS = 120;
    private static final long MAX_SESSION_MS = 10 * 60 * 1000; // 10 دقايق
    private static final int MAX_FAST_FAILS = 6; // أخطاء ورا بعض من غير أي كلام قبل ما نقفل

    private final Handler main = new Handler(Looper.getMainLooper());

    // ——— التعرّف على الكلام ———
    private SpeechRecognizer recognizer;
    private Intent intent;
    private boolean active = false; // المستخدم لسه عايز يسجّل
    private boolean listening = false; // المحرك شغال دلوقتي
    private final StringBuilder committed = new StringBuilder();
    private String partial = "";
    private PluginCall pendingStop;
    private long sessionStart;
    private long lastLevelAt;
    private int fastFails;
    private int session; // بيزيد مع كل جلسة عشان نتجاهل أحداث جلسة قديمة

    private final Runnable stopTimeout = () -> finish("stop");
    private final Runnable maxDuration = () -> {
        if (active) endSession("max");
    };

    // ——— النطق ———
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean ttsFailed = false;
    private final ArrayList<PluginCall> ttsQueue = new ArrayList<>();
    private final Map<String, PluginCall> ttsCalls = new HashMap<>();
    private int utterance = 0;

    // ═════════════════ التعرّف على الكلام ═════════════════

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionResult");
            return;
        }
        doStart(call);
    }

    @PermissionCallback
    private void micPermissionResult(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) doStart(call);
        else call.reject("محتاج إذن المايك عشان أسمعك", "permission");
    }

    private void doStart(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("التعرّف على الكلام مش متاح على الموبايل ده. نزّل تطبيق Google.", "unavailable");
            return;
        }
        final String lang = call.getString("language", "ar-EG");
        main.post(() -> {
            try {
                resetRecognizer();
                session++;
                committed.setLength(0);
                partial = "";
                fastFails = 0;
                pendingStop = null;
                active = true;
                sessionStart = System.currentTimeMillis();
                intent = buildIntent(lang);
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new Listener(session));
                listen();
                main.removeCallbacks(maxDuration);
                main.postDelayed(maxDuration, MAX_SESSION_MS);
                call.resolve();
            } catch (Exception e) {
                active = false;
                call.reject("مقدرتش أشغّل المايك: " + e.getMessage(), "start");
            }
        });
    }

    private Intent buildIntent(String lang) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        // تلميحات: سيبني أكمّل كلامي شوية قبل ما تقفل (بعض الموبايلات بتتجاهلها)
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000);
        i.putExtra("android.speech.extra.DICTATION_MODE", true);
        return i;
    }

    private void listen() {
        if (recognizer == null || !active) return;
        try {
            recognizer.startListening(intent);
            listening = true;
            emitState("listening");
        } catch (Exception e) {
            listening = false;
            restartSoon(400, true);
        }
    }

    private void restartSoon(long delay, boolean recreate) {
        if (!active) return;
        emitState("restarting");
        final int s = session;
        main.postDelayed(() -> {
            if (!active || s != session) return;
            if (recreate || recognizer == null) {
                resetRecognizer();
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new Listener(session));
            }
            listen();
        }, delay);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (pendingStop != null) { // ضغطة تانية على "خلصت": نرد بالنص اللي معانا ونقفل
                PluginCall old = pendingStop;
                pendingStop = null;
                old.resolve(textResult("stop"));
            }
            if (!active && !listening) {
                call.resolve(textResult("idle"));
                return;
            }
            active = false;
            pendingStop = call;
            main.removeCallbacks(maxDuration);
            if (listening && recognizer != null) {
                try {
                    recognizer.stopListening(); // بيطلع النتيجة النهائية في onResults
                } catch (Exception e) {
                    finish("stop");
                    return;
                }
                main.removeCallbacks(stopTimeout);
                main.postDelayed(stopTimeout, STOP_GRACE_MS);
            } else {
                finish("stop");
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        main.post(() -> {
            active = false;
            session++;
            main.removeCallbacks(stopTimeout);
            main.removeCallbacks(maxDuration);
            resetRecognizer();
            if (pendingStop != null) {
                pendingStop.resolve(textResult("cancel"));
                pendingStop = null;
            }
            emitState("stopped");
            call.resolve();
        });
    }

    /** الجلسة خلصت لوحدها (خطأ، أو التطبيق راح الخلفية، أو عدّت المدة القصوى) */
    private void endSession(String reason) {
        if (!active && pendingStop == null) return;
        active = false;
        main.removeCallbacks(maxDuration);
        if (listening && recognizer != null) {
            try {
                recognizer.stopListening();
            } catch (Exception ignored) {}
        }
        String text = fullText();
        resetRecognizer();
        JSObject r = new JSObject();
        r.put("text", text);
        r.put("reason", reason);
        notifyListeners("ended", r);
        if (pendingStop != null) {
            pendingStop.resolve(textResult(reason));
            pendingStop = null;
        }
        emitState("stopped");
    }

    /** نهاية طبيعية بعد stop() */
    private void finish(String reason) {
        main.removeCallbacks(stopTimeout);
        if (pendingStop == null && active) return;
        JSObject r = textResult(reason);
        resetRecognizer();
        active = false;
        if (pendingStop != null) {
            pendingStop.resolve(r);
            pendingStop = null;
        }
        emitState("stopped");
    }

    private void resetRecognizer() {
        listening = false;
        if (recognizer != null) {
            try {
                recognizer.cancel();
            } catch (Exception ignored) {}
            try {
                recognizer.destroy();
            } catch (Exception ignored) {}
            recognizer = null;
        }
    }

    private String fullText() {
        String c = committed.toString().trim();
        String p = partial == null ? "" : partial.trim();
        if (p.isEmpty()) return c;
        if (c.isEmpty()) return p;
        return c + " " + p;
    }

    private JSObject textResult(String reason) {
        JSObject r = new JSObject();
        r.put("text", fullText());
        r.put("reason", reason);
        return r;
    }

    private void commitPartial(String fin) {
        String t = (fin != null && !fin.trim().isEmpty()) ? fin.trim() : (partial == null ? "" : partial.trim());
        if (!t.isEmpty()) {
            if (committed.length() > 0) committed.append(' ');
            committed.append(t);
        }
        partial = "";
    }

    private void emitPartial() {
        JSObject r = new JSObject();
        r.put("text", fullText());
        notifyListeners("partial", r);
    }

    private void emitState(String s) {
        JSObject r = new JSObject();
        r.put("state", s);
        notifyListeners("state", r);
    }

    private static boolean isFatal(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
            case SpeechRecognizer.ERROR_AUDIO:
            case 12: // ERROR_LANGUAGE_NOT_SUPPORTED (API 31)
            case 13: // ERROR_LANGUAGE_UNAVAILABLE (API 31)
                return true;
            default:
                return false;
        }
    }

    private static String errorText(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "محتاج إذن المايك";
            case SpeechRecognizer.ERROR_AUDIO:
                return "المايك مشغول مع تطبيق تاني";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                return "مفيش نت، ونسخة العربي اللي من غير نت مش متنزلة";
            case 12:
            case 13:
                return "العربي مش متاح في محرك الكلام. نزّله من إعدادات Google";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "مسمعتش أي كلام. قرّب الموبايل وجرّب تاني";
            default:
                return "حصلت مشكلة في التعرّف على الكلام";
        }
    }

    private class Listener implements RecognitionListener {

        private final int s;

        Listener(int s) {
            this.s = s;
        }

        private boolean stale() {
            return s != session;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {
            if (stale()) return;
            fastFails = 0;
            emitState("speaking");
        }

        @Override
        public void onRmsChanged(float rmsdB) {
            if (stale()) return;
            long now = System.currentTimeMillis();
            if (now - lastLevelAt < 80) return;
            lastLevelAt = now;
            float v = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
            JSObject r = new JSObject();
            r.put("value", v);
            notifyListeners("level", r);
        }

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {
            if (stale()) return;
            emitState("processing");
        }

        @Override
        public void onError(int error) {
            if (stale()) return;
            listening = false;
            if (pendingStop != null) { // كنا بنقفل: خلاص، نرجّع اللي معانا
                commitPartial(null);
                finish("stop");
                return;
            }
            if (!active) return;
            if (isFatal(error)) {
                JSObject r = new JSObject();
                r.put("code", error);
                r.put("message", errorText(error));
                notifyListeners("error", r);
                commitPartial(null);
                endSession("error");
                return;
            }
            boolean network = error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || error == SpeechRecognizer.ERROR_SERVER;
            // مسمعش حاجة / سكوت / المحرك مشغول: نكمّل عادي
            commitPartial(null);
            emitPartial();
            fastFails++;
            if ((network && fastFails >= 2) || (fastFails >= MAX_FAST_FAILS && committed.length() == 0)) {
                JSObject r = new JSObject();
                r.put("code", error);
                r.put("message", errorText(error));
                notifyListeners("error", r);
                endSession("error");
                return;
            }
            boolean recreate = error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT || error == 11; // SERVER_DISCONNECTED
            restartSoon(recreate ? 350 : RESTART_DELAY_MS, recreate);
        }

        @Override
        public void onResults(Bundle results) {
            if (stale()) return;
            listening = false;
            ArrayList<String> m = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            commitPartial(m != null && !m.isEmpty() ? m.get(0) : null);
            emitPartial();
            if (pendingStop != null) {
                finish("stop");
                return;
            }
            if (active) restartSoon(RESTART_DELAY_MS, false);
        }

        @Override
        public void onPartialResults(Bundle partialResults) {
            if (stale()) return;
            ArrayList<String> m = partialResults == null ? null : partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (m == null || m.isEmpty() || m.get(0) == null || m.get(0).trim().isEmpty()) return;
            partial = m.get(0);
            fastFails = 0;
            emitPartial();
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }

    // ═════════════════ النطق (TTS) ═════════════════

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        main.post(() -> {
            ensureTts();
            if (ttsFailed) {
                call.reject("النطق مش متاح على الموبايل ده", "tts");
                return;
            }
            if (!ttsReady) {
                ttsQueue.add(call);
                return;
            }
            say(call);
        });
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        main.post(() -> {
            if (tts != null) tts.stop();
            for (PluginCall c : ttsCalls.values()) c.resolve();
            ttsCalls.clear();
            for (PluginCall c : ttsQueue) c.resolve();
            ttsQueue.clear();
            call.resolve();
        });
    }

    @PluginMethod
    public void ttsAvailable(PluginCall call) {
        main.post(() -> {
            ensureTts();
            JSObject r = new JSObject();
            r.put("available", !ttsFailed);
            r.put("ready", ttsReady);
            call.resolve(r);
        });
    }

    private void ensureTts() {
        if (tts != null || ttsFailed) return;
        tts = new TextToSpeech(getContext(), status -> main.post(() -> {
            if (status != TextToSpeech.SUCCESS || tts == null) {
                ttsFailed = true;
                for (PluginCall c : ttsQueue) c.reject("النطق مش متاح على الموبايل ده", "tts");
                ttsQueue.clear();
                return;
            }
            int r = tts.setLanguage(Locale.forLanguageTag("ar-EG"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) r = tts.setLanguage(Locale.forLanguageTag("ar"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                ttsFailed = true;
                for (PluginCall c : ttsQueue) c.reject("صوت العربي مش متنزل. نزّله من إعدادات تحويل النص لكلام", "tts-lang");
                ttsQueue.clear();
                return;
            }
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {}

                @Override
                public void onDone(String id) {
                    main.post(() -> {
                        PluginCall c = ttsCalls.remove(id);
                        if (c != null) c.resolve();
                    });
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onError(String id) {
                    main.post(() -> {
                        PluginCall c = ttsCalls.remove(id);
                        if (c != null) c.resolve();
                    });
                }
            });
            ttsReady = true;
            for (PluginCall c : ttsQueue) say(c);
            ttsQueue.clear();
        }));
    }

    private void say(PluginCall call) {
        String text = call.getString("text", "");
        float rate = call.getFloat("rate", 1.0f);
        boolean flush = Boolean.TRUE.equals(call.getBoolean("flush", true));
        tts.setSpeechRate(Math.max(0.5f, Math.min(2f, rate)));
        String id = "u" + (++utterance);
        ttsCalls.put(id, call);
        int r = tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, id);
        if (r != TextToSpeech.SUCCESS) {
            ttsCalls.remove(id);
            call.resolve();
        }
    }

    // ═════════════════ دورة حياة التطبيق ═════════════════

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        // أندرويد بيقفل المايك عن التطبيقات اللي في الخلفية: نقفل بهدوء ونحتفظ بالكلام
        main.post(() -> {
            if (active || pendingStop != null) {
                commitPartial(null);
                endSession("background");
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        main.post(() -> {
            active = false;
            resetRecognizer();
            if (tts != null) {
                tts.stop();
                tts.shutdown();
                tts = null;
            }
        });
        super.handleOnDestroy();
    }
}
