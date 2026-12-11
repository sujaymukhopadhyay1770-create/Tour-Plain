# TOUR App

যে কোনো টুরের জন্য বাংলায় ভ্রমণসঙ্গী অ্যাপ:

- AI দিয়ে দিনে দিনে টুরের প্ল্যান
- দর্শনীয় স্থানে ট্যাপ করলে বাংলায় তার ইতিহাস
- টিকিট ও কাগজপত্র (ছবি / PDF, PNR নম্বর)
- খরচের হিসাব, উপরে চলন্ত লাইনে দৈনিক খরচ
- জায়গা অনুযায়ী ভ্রমণের ছবি

কোনো লগইন নেই, অফলাইনে চলে। সব তথ্য ফোনে থাকে, আর চাইলে Firebase দিয়ে কম্পিউটার ও মোবাইলে সিঙ্ক হয়।

## GitHub Pages-এ চালু করা

1. GitHub-এ নতুন repository বানান (যেমন `tour-app`), Public রাখুন।
2. **Add file → Upload files** দিয়ে এই ফোল্ডারের সব ফাইল আপলোড করে **Commit** করুন।
3. **Settings → Pages**-এ গিয়ে Source-এ **Deploy from a branch** বাছুন, Branch-এ `main` আর `/ (root)` দিয়ে **Save** করুন।
4. এক-দুই মিনিট পরে `https://<আপনার-username>.github.io/tour-app/` ঠিকানায় অ্যাপ খুলবে।
5. ফোনে Chrome-এ খুলে মেনু (⋮) থেকে **Add to Home screen / Install app** করুন।

## AI চালু করা

অ্যাপের **টুর** পাতার নিচে **AI সেটিং**-এ নিজের API key বসান:

- **Google Gemini**: বিনামূল্যে key পাওয়া যায়, https://aistudio.google.com/apikey থেকে
- **Anthropic Claude**: https://console.anthropic.com থেকে (টাকা লাগে)

key শুধু ফোনেই থাকে, repository-তে যায় না। AI চালানোর সময় ইন্টারনেট লাগে, বাকি সব কিছু অফলাইনেও চলে।

## কম্পিউটার ও মোবাইলে সিঙ্ক (Firebase)

এক ডিভাইসে লিখলে অন্য ডিভাইসে কয়েক সেকেন্ডে চলে আসে। অফলাইনে লেখা বদল নেট এলে নিজে থেকে চলে যায়।

1. https://console.firebase.google.com-এ **Create a project**।
2. **Build → Firestore Database → Create database** — Location `asia-south1 (Mumbai)`, **production mode**।
3. Firestore-এর **Rules** ট্যাবে এটা বসিয়ে **Publish**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/{code}/{rest=**} {
      allow read, write: if code.size() >= 20;
    }
  }
}
```

4. ⚙ **Project settings → Your apps → Web (</>)** — Register করে `firebaseConfig` লেখাটা কপি করুন।
5. অ্যাপের **টুর** পাতায় **কম্পিউটার ও মোবাইলে সিঙ্ক** খুলে কনফিগ পেস্ট করে **নতুন সিঙ্ক শুরু করুন**।
6. **অন্য ডিভাইসের জন্য লিংক কপি করুন** চেপে লিংকটা কম্পিউটারে (বা অন্য ফোনে) খুলুন — যুক্ত হয়ে যাবে।

সিঙ্ক কোড বা লিংক কাউকে দেবেন না। Firebase-এর বিনামূল্যের প্ল্যানে সাধারণ ব্যবহারে কোনো খরচ লাগে না।

## ফাইলগুলো

| ফাইল | কাজ |
|---|---|
| `index.html` | অ্যাপের পাতা ও ডিজাইন |
| `app.js` | অ্যাপের সব কাজ (প্ল্যান, খরচ, টিকিট, ছবি, AI) |
| `sw.js` | অফলাইনে চালানোর জন্য |
| `manifest.json`, `icon-*.png` | ফোনে ইনস্টল করার জন্য |
| `seed.json` | প্রথমবার খুললে উজ্জয়িনী–ওঙ্কারেশ্বর টুর আগে থেকে ভরা থাকে |

অ্যাপ বদলানোর পর `sw.js`-এর প্রথম লাইনে সংস্করণ সংখ্যা (যেমন `tour-app-v2` থেকে `tour-app-v3`) বাড়িয়ে করে দিন, তাহলে সবার ফোনে নতুন সংস্করণ পৌঁছে যাবে।
