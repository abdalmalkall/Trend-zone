# زون ترند | ZONE TREND

متجر ملابس عربي باتجاه RTL. تُعرض الأسعار بالدينار الأردني وتُحسب المجاميع بالفلس الصحيح. تغيير حالة الطلب إلى مدفوع تسجيل إداري ولا ينفذ دفعًا مصرفيًا.

## البنية

```text
zone-trend/
├── client/
│   ├── public/campaign.webp
│   ├── src/ (main, Catalog, Account, Admin, store, ui, firebase, styles)
│   ├── index.html · vite.config.js · .env.example
│   └── package.json · package-lock.json
├── server/
│   ├── images/
│   ├── prisma/ (schema.prisma, migrations, seed.js, fashion.db)
│   ├── src/ (server, app, config, db, http, auth, firebase, products, orders, purchase)
│   └── setup.js · test.mjs · .env.example · package.json · package-lock.json
├── scripts/verify.py
├── backups/ (محلي وسري)
└── package.json · package-lock.json · eslint.config.mjs · .gitignore · README.md
```

تستخدم الواجهة React وVite وTailwind وReact Router وAxios وLucide وCairo. يعمل Express مع SQLite وPrisma وZod وbcrypt وJWT وHelmet وتحديد معدل الطلبات. تجمع ملفات المسارات التحقق من المدخلات ومعالجات HTTP لكل مورد. تتولى purchase معاملة الشراء وhttp معالجة الأخطاء. المقاسات والألوان الواردة في الأوصاف نصية. يتطلب المخزون حسب المقاس إضافة جدول متغيرات وربطه ببند الطلب لاحقًا.

## تشغيل Ubuntu

استخدم Node.js 24 وnpm 11 وPython 3 لأداة المقارنة. اختُبر على Node 24.24.0. من Bash أو Zsh في جذر المشروع، نفّذ عند التثبيت الأول مع اتصال بسجل npm ثم شغّل المتجر.

```sh
npm run setup
npm run dev
```

في النسخة المحلية المجهزة يكفي الأمر الثاني. يعمل [المتجر](http://localhost:5173) و[الإدارة](http://localhost:5173/admin) و[المنتجات](http://localhost:5000/api/products). يوقف Ctrl+C العمليتين. للتشغيل المنفصل استخدم npm run dev:server أو npm run dev:client.

يثبّت setup الاعتماديات من ملفات القفل وينشئ ملفات البيئة الغائبة اعتمادًا على الأمثلة ويولد JWT_SECRET وADMIN_PASSWORD عند غيابهما ثم ينفذ الترحيلات ويولد عميل Prisma ويشغّل البذور. احتفظ بملفات البيئة محليًا. يستخدم server/.env المتغير DATABASE_URL بقيمة file:./fashion.db نسبة إلى server/prisma. اضبط PORT وCLIENT_URL مع VITE_API_URL في client/.env عند تغيير المنافذ. IMAGE_ORIGIN اختياري لتحديد أصل صور المنتجات الجديدة عند البذر.

سجّل الدخول ببيانات ADMIN_EMAIL وADMIN_PASSWORD الموجودة محليًا في server/.env وافتح /admin. البذر يضيف مديرًا عند غياب بريده ويرفض ترقية عميل قائم، ويضيف ثماني قطع فقط عندما يكون جدول المنتجات فارغًا. تغيير قيمة كلمة المرور في الملف لا يغيّر تجزئة حساب قائم.

## العمل اليومي

| الأمر | الوظيفة |
|---|---|
| npm run db:migrate | تطبيق الترحيلات المعلقة وتوليد Prisma Client |
| npm run db:seed | تشغيل البذور الآمنة للتكرار |
| npm run db:studio | فتح [Prisma Studio](http://localhost:5555) محليًا |
| npm test | قاعدة مؤقتة واختبار HTTP ومتصفح Chromium على 15000 و15173 |
| npm run lint | قواعد ESLint المحددة في الجذر |
| npm run build | بناء الواجهة في client/dist |

في الإنتاج قدّم dist مع إعادة مسارات React إلى index.html وشغّل npm start --prefix server خلف HTTPS مع أصل العميل الصحيح. لا تنشر ملفات البيئة أو النسخ الاحتياطية.

## عقد الواجهة البرمجية

جميع المسارات تحت /api. ترجع الأخطاء حقل error. أرسل JSON واستخدم Authorization بالقيمة Bearer ثم مسافة ثم رمز المتجر للمسارات المحمية.

| الطريقة والمسار | الاستخدام |
|---|---|
| POST /auth/register | name وemail وpassword، من ٨ أحرف إلى ٧٢ بايت |
| POST /auth/login | email وpassword |
| POST /auth/google | idToken صادر عن Firebase |
| GET /auth/me | استعادة المستخدم الحالي |
| GET /products | search وcategory وpage وlimit حتى ١٠٠ |
| GET /products/categories | التصنيفات الفعلية |
| POST /products/lookup | مصفوفة حتى ١٠٠ معرّف للسلة والمفضلة |
| GET /products/:id | تفاصيل المنتج |
| POST /products | للمدير، title وdescription وprice وstock وcategory وimageUrl |
| PUT /products/:id وDELETE /products/:id | تعديل أو حذف للمدير، يُمنع حذف منتج مرتبط بطلب |
| POST /orders | للمستخدم، items من productId وquantity مع shippingAddress وphone |
| GET /orders/my-orders | طلبات المستخدم |
| GET /orders وGET /orders/summary | قائمة وملخص للمدير، حد المخزون المنخفض ٥ |
| PATCH /orders/:id/status | للمدير، status إحدى PENDING أو PAID أو SHIPPED أو CANCELLED |

استخدم ترويسة Idempotency-Key نفسها عند إعادة محاولة شراء واحدة. يربطها الخادم بالمستخدم ويمنع اختلاف تفاصيل المحاولة. تجمع المعاملة البنود المتطابقة وتخصم المخزون بشرط توفره وتحفظ سعر الشراء. الإلغاء نهائي ويعيد الكميات مرة واحدة. يقبل الهاتف الخلوي 077 و078 و079 أو بادئة +962 أو 00962 بدل الصفر.

يصدر الخادم JWT بتوقيع HS256 ومدة JWT_EXPIRES_IN الافتراضية 24h. يسترجع الدور من القاعدة عند كل طلب محمي. يحفظ المتصفح الرمز والسلة والمفضلة في localStorage ويتحقق من الجلسة بعد التحديث. تسجيل الخروج يمسح الجلسة المحلية وينهي جلسة Firebase. لا يلغي نسخة من JWT نُسخت سابقًا قبل انتهاء مدتها. احمِ الواجهة من حقن السكربتات.

## تفعيل Google

1. افتح [Firebase Console](https://console.firebase.google.com/) وأنشئ مشروعًا أو اختر المشروع المقصود ثم سجّل تطبيق Web من إعدادات المشروع.
2. انقل apiKey وauthDomain وprojectId وappId بالترتيب إلى VITE_FIREBASE_API_KEY وVITE_FIREBASE_AUTH_DOMAIN وVITE_FIREBASE_PROJECT_ID وVITE_FIREBASE_APP_ID في client/.env. قيم VITE ظاهرة للمتصفح.
3. ضمن Authentication فعّل Google من Sign-in method واختر بريد الدعم واحفظ. أضف localhost واسم نطاق النشر عند الحاجة في Settings ثم Authorized domains. راجع [دليل Google](https://firebase.google.com/docs/auth/web/google-signin).
4. من Project settings ثم Service accounts اختر Generate new private key. احفظ الملف خارج المشروع في مكان خاص. انقل project_id وclient_email وprivate_key إلى FIREBASE_PROJECT_ID وFIREBASE_CLIENT_EMAIL وFIREBASE_PRIVATE_KEY في server/.env فقط. ضع المفتاح بين علامتي اقتباس مزدوجتين مع فواصل الأسطر المكتوبة `\n`. لا ترسله في المحادثة ولا تضعه في تطبيق الويب. راجع [إعداد Admin SDK](https://firebase.google.com/docs/admin/setup).
5. أعد التشغيل واختبر حسابًا جديدًا. [يتحقق الخادم من الرمز](https://firebase.google.com/docs/auth/admin/verify-id-tokens) ويشترط بريدًا موثقًا ومزود Google. لا يربط بريدًا محليًا تلقائيًا. عند غياب الإعداد يبقى الدخول المحلي متاحًا.

## صيانة البيانات وحل المشكلات

أوقف الكتابة قبل النسخ. أنشئ نسخة SQLite متسقة داخل مجلد خاص من الجذر.

```sh
mkdir -p -m 700 backups
umask 077
python3 -c 'import sqlite3,time; sqlite3.connect("file:server/prisma/fashion.db?mode=ro",uri=True).backup(sqlite3.connect("backups/store-"+str(time.time_ns())+".db"))'
```

للاستعادة انسخ النسخة المختارة باسم جديد داخل server/prisma، وافحص PRAGMA integrity_check وPRAGMA foreign_key_check ثم وجّه DATABASE_URL إلى الملف الجديد مع إبقاء الأصل. النسخة backups/original.db سابقة للترحيل. عند استعادتها فقط وبعد مطابقة المخطط القديم، نفّذ من server الأمر `npx prisma migrate resolve --applied 000_base` ثم من الجذر npm run db:migrate. لا تكرر baseline على قاعدة مرحّلة. للمقارنة مباشرة بعد الترحيل وقبل إدخال بيانات جديدة شغّل من server الأمر `python3 ../scripts/verify.py prisma/fashion.db`. يتضمن backups/original.tgz ملفات البيئة والمصدر القديم دون node_modules، وفكّه في مجلد خاص فارغ فقط.

عند تعارض المنافذ افحص ss -ltnp وأوقف نسخة التطوير السابقة. عند فشل الاتصال تحقق من تطابق CLIENT_URL مع أصل الصفحة ومن لاحقة /api. إذا ظهر 429 انتظر دقيقة. عند خطأ 401 سجّل الدخول مجددًا. عند خطأ Google تحقق من النطاق والسماح بالنوافذ المنبثقة وتطابق المشروع في الملفين. عند تعذر فتح SQLite افحص المسار وصلاحيات الكتابة قبل تشغيل البذور.

## تحديث المرحلة الثانية

أضفنا ترحيل Prisma باسم 002_store. ينشئ جداول ProductVariant وShippingZone وCoupon وSetting وAudit ويحافظ على أعمدة السجلات السابقة. يحتفظ الحساب بسلة ومفضلة وعناوين بصيغة JSON. يحمل بند الطلب مرجع الخيار ولقطة الاسم والصورة والسعر واللون والمقاس والرمز. في قاعدة موجودة خذ نسخة أولًا ثم نفّذ الترحيلات، ولا تعاود تسجيل baseline.

```sh
npm run backup
npm run db:migrate
npm run dev
```

يكتب backup أرشيفًا خاصًا مع نسخة متسقة من SQLite في backups. يشمل الأرشيف الصور وملفات البيئة. خصّص مكانًا آمنًا للنسخ خارج خادم الإنتاج قبل النشر. قاعدة التطوير الافتراضية هي المعتمدة في سكربت النسخ. للمقارنة فور الترحيل شغّل من الجذر `python3 scripts/phase2.py server/prisma/fashion.db backups/phase2-20261224-173520/fashion.db` عند وجود النسخة السابقة. تفشل المقارنة بعد تعديل البيانات عمدًا.

### تشغيل المتجر لأول مرة

- افتح الإدارة ثم التوصيل. جميع المحافظات الاثنتي عشرة معطلة ابتداءً. ضع الرسوم والمدة وحد التوصيل المجاني الاختياري وفعّل كل منطقة تخدمها ثم احفظ صفها. تعني قيمة صفر شحنًا مجانيًا، وترك الحد فارغًا يعني عدم وجود عرض مجاني. يُطبّق الحد بعد الكوبون. إذا لم توجد منطقة مفعلة يبقى إتمام الطلب متوقفًا.
- المنتجات القديمة تبقى بمخزونها العام. عند تحويل منتج إلى خيارات أدخل الكميات الفعلية لكل مقاس ولون قبل الحفظ. المخزون العام يصبح صفرًا ويعتمد المتجر مجموع الخيارات النشطة. لا تحوّل منتجًا له طلبات قديمة مفتوحة قبل إنهائها. خصص SKU فريدًا لكل خيار وأوقف الخيار إذا لم يعد متاحًا. لا تغير هوية خيار بيع سابقًا عند إضافة لون جديد. استخدم خيارًا جديدًا.
- ارفع الصور أو اسحبها داخل محرر المنتج. أول صورة رئيسية ويمكن تقديم أي صورة أو استبدالها أو ربطها بلون. تقتصر الصور المرفوعة على JPEG وPNG وWebP، وبحد أقصى ٨ ميغابايت و٢٤ مليون بكسل وأقصى ضلع ٨٠٠٠ بكسل. تعيد Sharp ترميزها إلى WebP وتنتج صورة مصغرة في server/uploads. استخدم قسم الصور غير المرتبطة للتنظيف اليدوي بعد إنهاء تحرير المنتجات. لا تحذف صورة يجري رفعها في نافذة أخرى. يمكن ضبط UPLOAD_DIR بمسار مطلق وIMAGE_ORIGIN بأصل الخادم العام قبل رفع الصور. أرشف المجلد المخصص منفصلًا عند تغييره.
- أكمل بيانات التواصل والسياسات وصفحات المتجر ومحتوى الحملات من الإدارة. استبدل روابط الصور المحلية بروابط متاحة للزوار قبل النشر. راجع النصوص والرسوم وسياسات البيع مع المسؤول عن المتجر.
- تدعم الكوبونات مبلغًا ثابتًا أو نسبة وحدودًا إجمالية وفردية مع تاريخين اختياريين. الطلب الملغى لا يستهلك الاستخدام. تعرض لوحة الإدارة التحصيل والمبالغ المستردة بحسب حالة الدفع الحالية وتجميع تاريخ إنشاء الطلب بتوقيت عمّان. الأسبوع يبدأ الأحد. الرسم يعرض آخر ١٢ فترة فيها بيانات. تعتمد الأكثر مبيعًا على كميات الطلبات المسلّمة.
- تحصيل COD وتسجيل الاسترداد إجراءان يدويان بعد تحقق المدير من العملية. لا يغيّر الشحن حالة الدفع. بقيت PAID القديمة محفوظة للتوافق ولا تُثبت تحصيلًا. أصبح مسار الطلب PENDING ثم CONFIRMED ثم PROCESSING ثم SHIPPED ثم DELIVERED مع CANCELLED للإلغاء. يستطيع العميل الإلغاء قبل الشحن.
- في /account تظهر البيانات والعناوين والطلبات والأمان. أول عنوان هو الافتراضي. عند الدخول يُدمج نفس المنتج والخيار بأكبر الكميتين لتفادي التكرار. عند الخروج تزال حالة الحساب من الواجهة. يعتمد الحساب المحلي على كلمة المرور الحالية لتغيير البريد أو كلمة المرور. يبطل الخادم الرموز السابقة عند التعطيل أو تغيير بيانات الدخول.
- ما زال JWT محفوظًا في localStorage للتوافق. اختراق الصفحة بسكربت قد يعرّضه للقراءة. تجنّب إدخال HTML غير موثوق وطبّق سياسة محتوى على خادم الواجهة وHTTPS. يُفضّل تقييم الانتقال مستقبلًا إلى ملفات ارتباط HttpOnly مع حماية CSRF. سجلات الإدارة تحفظ معرّف المنفّذ والطريقة والمسار والتاريخ ولا تحفظ أجسام الطلبات.

### المسارات الإضافية تحت /api

| المسار | الوظيفة |
|---|---|
| GET /store | الإعدادات العامة والمناطق الفعالة |
| GET /products | يدعم size وcolor وmin وmax وavailable وsale وfeatured وbest وsort بقيم new وasc وdesc وsold |
| POST وPUT /products | حقول gallery وvariants وfeatured وoriginalPrice وmaterial وcare وsizeGuide. التعديل عبر /products/:id |
| GET وPUT /account | basket وaddresses للحساب الحالي |
| PUT /account/profile | الاسم والصورة وبيانات الدخول |
| POST /orders/quote | حساب items وcouponCode وzoneId للمستخدم المسجل |
| POST /orders | أضف variantId للبند عند الحاجة وdelivery متضمنًا fullName وzoneId وcity وarea وstreet وbuilding وحقول landmark وnotes وextraPhone الاختيارية. أرسل paymentMethod بقيمة COD وexpectedTotal مع phone وshippingAddress |
| POST /orders/:id/cancel | إلغاء المستخدم قبل الشحن |
| PATCH /orders/:id/payment | تسجيل PAID أو REFUNDED للمدير |
| GET وPOST /media وDELETE /media/:id | للمدير، سرد غير المستخدم ورفع جسم ثنائي خام وحذف ملف بعد التحقق |
| GET /admin/stats و/admin/logs | الإحصاءات وسجل آخر ٥٠٠ عملية |
| GET /admin/customers وPATCH /admin/customers/:id | البحث وتغيير active |
| GET وPOST /admin/coupons وPUT /admin/coupons/:id | إدارة الكوبونات |
| GET /admin/zones وPUT /admin/zones/:id | إدارة المحافظات |
| PUT /admin/settings وPOST /admin/category | محتوى المتجر وإعادة تسمية تصنيف |

يرفض الخادم افتراضيًا الشراء دون منطقة. يستخدم الاختبار ALLOW_LEGACY_CHECKOUT=true قبل تفعيل أي منطقة فقط لاختبار عقد الطلب القديم. لا تضبط هذا المتغير على المتجر العام.

### التحقق

شغّل `npm run firebase:check` من الجذر بعد إعداد الملفين وفق قسم Google أعلاه. يفحص وجود إعدادات الويب وتطابق المشروع وبنية مفتاح الخادم محليًا. رمز الخروج ١ يعني إعدادًا ناقصًا. لا يختبر اتصال Google الفعلي. سجّل الدخول من localhost بعد إعادة تشغيل الخادمين للتأكد من صلاحية المفاتيح والنطاق.

ينفذ `npm run verify` فحص ESLint ثم npm test ثم بناء الإنتاج. يشغّل `npm run test:e2e` المجموعة نفسها التي تجمع اختبارات HTTP والمتصفح. يستخدم الاختبار قاعدة ومجلد صور مؤقتين ويكتب لقطات Chromium في screenshots. بيانات اللقطات تخص الاختبار ولا تعبّر عن مبيعات المتجر.

يدعم GET /orders وGET /orders/my-orders الاستعلام page من ١ بواقع ١٢ نتيجة، وorder لرقم الطلب وstatus للتصفية. يظل الطلب بلا page متوافقًا مع العملاء السابقين. يمكن فتح طلب مرتبط مباشرةً من صف العميل أو الكوبون. تعرض لوحة الإدارة طلبات اليوم بالتوقيت الأردني. تقارن الواجهة expectedTotal بالنتيجة عند التأكيد لتفادي الشراء بعد تغيّر الإجمالي دون مراجعته.
# Trend-zone
