/*
  ==========================================================
    إعدادات Firebase — الملف ده لازم تحطله بيانات مشروعك
  ==========================================================
  1) ادخل على https://console.firebase.google.com واختار مشروعك
     (ممكن تستخدم مشروع arena-online القديم).
  2) من Project settings > Your apps > Web app انسخ كائن firebaseConfig.
  3) امسح القيم "ضع_هنا" وحط القيم اللي نسختها بدالها.
  4) احفظ الملف وارفعه على GitHub.

  لو لسه ما عملتش كده: اللعبة هتشتغل "لوحدك ضد بوتات" من غير أونلاين.

  ملاحظة: الإعدادات دي مش سر، بتتشاف في أي موقع يستخدم Firebase.
  الحماية الحقيقية في قواعد الداتابيز (ملف database.rules.json).
*/
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyBID5XkcyKeEDEtYv-BgpPbLShin655lCc",
  authDomain: "arena-online-fdc1d.firebaseapp.com",
  databaseURL: "https://arena-online-fdc1d-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "arena-online-fdc1d",
  storageBucket: "arena-online-fdc1d.firebasestorage.app",
  messagingSenderId: "94099249740",
  appId: "1:94099249740:web:49bab463a03f46156b32e9"
};
