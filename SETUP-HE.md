# ניהול משתמשים בכלי הצגת מקרה

אותו מהלך כמו באפליקציית צמחי המרפא. הכל בחינם, בלי תשלום ל־Firebase.

## איך זה עובד

- **אתה** נכנס לדף הניהול: https://golan-code.github.io/case-tool/admin.html (או מהכפתור "ניהול משתמשים" בראש הכלי). הכניסה עם חשבון ה־Google שלך.
- יוצרים משתמש: שם, Gmail ותוקף. מקבלים קישור אישי ושולחים אותו בוואטסאפ.
- המשתמש פותח את הקישור ומתחבר עם חשבון ה־Google שרשמת לו. אם הוא מתחבר עם חשבון אחר, זה מופיע אצלך באדום.
- הגישה ננעלת למכשיר הראשון. ב־30 הדקות הראשונות מותר לעבור מכשיר (למשל מ־Safari לאייקון במסך הבית). אחר כך מכשיר חדש רק שולח בקשה, ואתה מאשר או דוחה.
- בכל משתמש: נעילה, הארכה, שינוי Gmail, איפוס מכשיר, העתקת קישור, וואטסאפ, מחיקה.
- תיקי המטופלים נשמרים רק במכשיר של כל משתמש. ב־Firebase נשמרים רק שם, מייל, תוקף, כניסה אחרונה וסוג המכשיר.
- הנעילה האמיתית היא בכללי האבטחה (`firestore.rules`): רק החשבון שלך מנהל, ורק מכשיר עם קישור תקף נכנס.
- משתמשים ותיקים עם מייל וסיסמה עדיין יכולים להיכנס (קישור קטן "כניסה עם מייל וסיסמה"). כדאי לשלוח גם להם קישור אישי, עם אותו מייל, כדי שהתיקים שלהם יישארו.

## הגדרות ב־Firebase (פעם אחת, לפני שהשינוי עולה)

1. **כללי האבטחה**: https://console.firebase.google.com/project/patient-chart-95c86/firestore/rules
   מוחקים את מה שכתוב, מדביקים את כל התוכן של `firestore.rules`, ולוחצים **Publish**.
2. **שיטות כניסה**: https://console.firebase.google.com/project/patient-chart-95c86/authentication/providers
   מפעילים (Enable) את **Google** ואת **Anonymous**. משאירים גם את **Email/Password** פעיל, בשביל המשתמשים הוותיקים.
3. **הגדרות**: https://console.firebase.google.com/project/patient-chart-95c86/authentication/settings
   - **User actions**: הסימון **Enable create (sign-up)** חייב להישאר **מסומן**. בלעדיו Firebase לא נותן למכשיר חדש להירשם (גם לא בכניסה עם Google), והקישורים לא יעבדו. זה בטוח: מי שאין לו קישור תקף לא נכנס, כי הכללים חוסמים אותו.
   - **Authorized domains**: מוודאים שמופיע `golan-code.github.io`.

## בדיקה במחשב (למתכנתים)

```
npm install
npm run test:rules     # בדיקות כללי האבטחה מול האמולטור
npx firebase emulators:start --only auth,firestore --project patient-chart-95c86
python3 -m http.server 8000   # ואז http://localhost:8000 ו־http://localhost:8000/admin.html
```
ב־localhost הדפים מתחברים לאמולטורים. כדי לעבוד מול Firebase האמיתי מוסיפים לכתובת `?prod`.
