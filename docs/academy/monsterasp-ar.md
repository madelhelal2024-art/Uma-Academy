# تشغيل الموقع على MonsterASP.NET

ملف الرفع: `dist/uma-monsterasp.zip` (نسخة تجريبية مقفولة عن محركات البحث). لا يحتوي على كلمات سر أو مفاتيح.

الباقة المجانية للتجربة فقط: لا يوجد فيها دومين خاص ولا نسخ احتياطي يومي، ويتوقف الموقع بعد 30 دقيقة بلا زيارات. لا تُدخل بيانات الطلاب الحقيقية قبل الانتقال إلى Premium.

## 1. إنشاء الموقع
1. من لوحة التحكم: **Websites** ثم **Add website**.
2. اختر **Select FREE website**، واكتب الاسم في **Website address**. الاسم المجاني لا يمكن تغييره بعد ذلك.
3. **Continue** في صفحة مركز البيانات، ثم اترك **My own application**، ثم **Create Website**.
4. احتفظ برابط الموقع، مثل `https://name.runasp.net`.

## 2. إنشاء قاعدة البيانات
1. **Databases** ثم **Add database** ثم **Select FREE database**.
2. اختر **PostgreSQL 18** ثم **Continue**، ثم مركز البيانات ثم **Continue**، ثم **Create Database**.
3. افتح القاعدة، ومن صفحة **Overview** اختر **Local access** (وليس Remote access).
4. اضغط **Show with password** وانسخ **Connection string** كما هو. الجداول ينشئها الموقع وحده.

## 3. تجهيز الإعدادات
على جهازك، افتح PowerShell في مجلد المشروع واكتب الأمر برابط موقعك وبريدك:

```
node scripts/monsterasp/settings.mjs https://name.runasp.net you@example.com
```

يطبع ستة إعدادات، منها أول كلمة سر للمدير. لا ترسلها لأحد، واحفظ `INTEGRATIONS_KEY` في مكان آمن.

## 4. إدخال الإعدادات
1. **Websites** ثم موقعك ثم **Scripting** ثم **Environment variables**.
2. لكل إعداد: انسخ `Name` و`Value` ثم **Add**.
3. قيمة `DATABASE_URL` هي نص الاتصال من الخطوة 2.
4. لا تضف `ACADEMY_LOCAL` أبدًا، لأنه يفتح حسابات الاختبار.

## 5. رفع الملف
1. من موقعك: **Files** ثم **Upload file** واختر `uma-monsterasp.zip`.
2. **Unzip** بجوار الملف، والمجلد الهدف `/wwwroot`.
3. فعّل **Overwrite existing files in the target** و**Restart application pool before extracting** ثم **Unzip**.
4. انتظر حتى ينتهي في **Background jobs**. يجب أن يظهر `web.config` و`server.js` داخل `/wwwroot` مباشرة.
5. احذف ملف ZIP من هناك.
6. من صفحة **Scripting** اضغط **Restart application**.

## 6. أول دخول
1. افتح `https://name.runasp.net/login`، وقد تتأخر أول مرة دقيقة.
2. ادخل بـ`ACADEMY_FIRST_ADMIN` و`ACADEMY_FIRST_PASSWORD`.
3. غيّر كلمة السر من صفحة الإعدادات.
4. احذف الإعدادين `ACADEMY_FIRST_ADMIN` و`ACADEMY_FIRST_PASSWORD` من **Environment variables**، ثم **Restart application**.

## لو الموقع لم يفتح
- **خطأ 502:** من **Logs** فعّل **HttpPlatform debug** وافتح الموقع مرة أخرى واقرأ السجل، ثم أوقفه. غالبًا يكون `DATABASE_URL` ناقصًا.
- **خطأ 403 أو صفحة الاستضافة:** الملفات داخل مجلد فرعي. انقلها إلى `/wwwroot` من **Move to…**.
- **الدخول مرفوض أول مرة:** راجع البريد وكلمة السر، وتأكد أن رابط الموقع في `ACADEMY_SITE_URL` صحيح ويبدأ بـ`https`.

## عند التحديث
ارفع الملف الجديد وكرر الخطوة 5. **لا تحذف مجلد `/wwwroot/data` أبدًا، ففيه كل الملفات المرفوعة.**

## النسخ الاحتياطي
خذ نسخة قبل كل تحديث ومرة كل أسبوع على الأقل: القاعدة من **Databases** ثم **Backups** ثم **Create backup** ثم **Download**، ومعها مجلد `/wwwroot/data` في اليوم نفسه.
