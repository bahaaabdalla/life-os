# النشر: من الكود لجوجل بلاي

## 1. APK للتجربة (debug)

**الأسهل: GitHub Actions، ومش هياخد أي مساحة من جهازك.**
1. اعمل ريبو جديد على GitHub وارفع فولدر `life-os` كله (من غير `node_modules`).
2. هيشتغل workflow اسمه **Build APK** لوحده.
3. لما يخلص (حوالي 5 دقايق): **Actions** ← آخر run ← **Artifacts** ← `LifeOS-apk`.
4. فك الضغط، وانقل الـ APK للموبايل، وسطّبه. أندرويد هيسألك تسمح بالتثبيت من المصدر ده.

**أو على جهازك:**
- محتاج JDK 21 وAndroid SDK (أو Android Studio).
- بعدها: `npm install && npm run build:apk`.

## 2. نسخة جوجل بلاي (release)

### أ. مفتاح التوقيع (مرة واحدة بس، واحتفظ بيه للأبد)
```bash
keytool -genkey -v -keystore lifeos-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias lifeos
```

> ⚠️ لو المفتاح ده ضاع، مش هتقدر تحدّث التطبيق على جوجل بلاي تاني. خلي منه نسخة في مكان آمن بره الكمبيوتر.

### ب. ملف `android/keystore.properties`
الملف ده مستبعد من git في `.gitignore`. ما ترفعوش أبداً.
```properties
storeFile=../../lifeos-release.jks
storePassword=كلمة السر
keyAlias=lifeos
keyPassword=كلمة السر
```

### ج. البناء
```bash
npm run build:release
# الملف: android/app/build/outputs/bundle/release/app-release.aab
```

### د. Play Console
- حساب مطوّر: 25 دولار مرة واحدة.
- الحسابات الشخصية الجديدة محتاجة **اختبار مغلق مع 12 مختبِر لمدة 14 يوم** قبل النشر العام. ابدأ بيه بدري.
- **سياسة الخصوصية:** جملة واحدة كفاية: "التطبيق لا يجمع ولا يرسل أي بيانات؛ كل البيانات على جهازك."
- **صلاحيات لازم تشرحها في النموذج:**
  - `SCHEDULE_EXACT_ALARM`: لمواقيت الصلاة.
  - `RECORD_AUDIO`: للتسجيل الصوتي.
- **Data safety:** No data collected.

## 3. كل تحديث جديد
1. زوّد `versionCode` (رقم صحيح، لازم يزيد) و`versionName` في `android/app/build.gradle`.
2. زوّد `CACHE` في `www/sw.js`.
3. شغّل `npm test`.
4. ابني.
5. اعمل tag زي `v1.2.0`، وGitHub هيعمل Release فيه الـ APK.

## 4. لو حد عايز ياخده ويعدّل عليه
- غيّر `appId` في `capacitor.config.json`، و`applicationId` و`namespace` في `android/app/build.gradle`، لاسم خاص بيه زي `com.hisname.lifeos`.
- غيّر الاسم، والأيقونة (`resources/icon.png`)، والألوان (أول `www/styles.css`).
- كل حاجة تانية في الجدول اللي في `README.md`.
