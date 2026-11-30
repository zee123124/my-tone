# نشر اللعبة على استضافة مجانية + المشاركة

> الهدف: لينك **HTTPS** دائم يفتح على أي جهاز، وتقدر تشاركه مع الأصدقاء، والمايك شغّال.
> اللعبة **موقع ثابت (Static)**: **مفيش build، مفيش `package.json`، مفيش خادم backend.**

## لماذا الاستضافة الثابتة المجانية هي الأنسب؟

- اللعبة كلها HTML/CSS/JS + `Tone.js` محلي + ملفات JSON + PWA → **مجرد ملفات ثابتة**.
- المنصات المجانية بتعطي **HTTPS تلقائي** → المايك (`getUserMedia`) بيشتغل، والـ Service Worker بيسجّل، وPWA قابل للتثبيت.
- أي جهاز فيه نت يقدر يفتح اللينك؛ مش محتاج تسيب اللابتوب شغّال.
- تقدر تشارك ببساطة: **انسخ اللينك وابعته**.
- أرخص اختيار هو **مجاني بالكامل** (الميزانية 0$).
- **الفرق عن الـ Tunnel:** tunnel (cloudflared/ngrok/localtunnel) **مؤقت** للاختبار واللينك بيموت لما توقفه؛ الاستضافة الثابتة **دائمة** للمشاركة. أول عشان تختبر بسرعة، تاني عشان تنشر.

---

## بنية المشروع (اتأكدت منها من الكود)

- اللعبة جوّه مجلد **`src/`**. كل ما تحتاجه اللعبة **جوّه `src/`**:
  - `src/index.html`
  - `src/css/style.css`
  - `src/js/` (`config`, `storage`, `data`, `audio`, `ui`, `game`, `app`)
  - `src/vendor/tone.js` (Tone.js محلي، مش CDN)
  - `src/data/beats.json`, `src/data/rhymes.json`
  - `src/assets/icon.svg`
  - `src/sw.js`, `src/manifest.webmanifest`
- كل المسارات **نسبية** (`data/...`, `vendor/...`, `css/...`, `js/...`, `assets/icon.svg`, `sw.js`, `./...`, `start_url ./index.html`, `scope ./`). مفيش أي `localhost` أو مسار مطلق `/...` في كود اللعبة. الـ `fetch('data/...')` نسبي لصفحة `/src/`. 
- **مفيش `index.html` في جذر الريبو أصلاً** — أضفنا `index.html` في الجذر يحوّل `/` إلى `./src/index.html`. (إذا نشرت `src/` كجذر الموقع، هذا الملف ما بيدخل النشر ومش محتاج.)
- **`.nojekyll`** في الجذر لـ GitHub Pages. `.gitignore` ما بيتجاهلش `src/vendor/tone.js`.
- **`docs/`, `tools/`, `README.md`, `STATE.md`, `assets/` (جذر)** مش مطلوبين للنشر. (`assets/audio/` في **جذر** المشروع، مش جوّه `src/` — ملاحظة للصوت الحقيقي تحت.)

## شرط أساسي: HTTPS مش `file://`

المايك يحتاج **سياق آمن**: HTTPS. ما تفتحش الملفات مباشرة بـ `file://`. الاستضافات تحت بتعطي HTTPS. وعندك، تأكد في المتصفح من السماح بالمايك للسايت. الخطوط من Google Fonts تحتاج نت أول مرة (بعدها الـ PWA بيخزّن اللعبة، مش الخطوط من مصدر خارجي).

---

## المتطلب الوحيد مسبقًا: رفع الريبو على GitHub

المشروع حاليًا **git repo محلي بدون remote** (`git remote -v` فاضي) و**مفيش حاجة مرفوعة**. للاستضافات المتصلة بـ GitHub أو GitHub Pages، ارفعه:

```powershell
# اعمل حساب GitHub مجاني + ريبو فاضي (أو استخدم GitHub CLI)
# الأسهل: GitHub CLI
winget install GitHub.cli
gh auth login                                   # مرة واحدة
gh repo create my-tone --public --source=. --remote=origin --push

# أو يدويًا (Git Credential Manager / token):
git remote add origin https://github.com/<user>/my-tone.git
git branch -M main
git push -u origin main
```

(لـ Netlify drag&drop من غير GitHub، تقدر ترفع مجلد `src/` مباشرة بدون remote.)

---

## التوصية الأولى: **Netlify** (الأسهل، مجاني، مفيش إعداد)

**طريقة A — اربط الريبو:**
1. حساب مجاني على [netlify.com](https://netlify.com) → **Add new site → Import an existing project → GitHub** → اختر الريبو.
2. **Build settings:**
   - **Build command:** *(اتركه فارغًا)* — مفيش build.
   - **Publish directory:** `src` *(الأنظف، اللعبة على `/`)*. 
     أو اتركه `.`/فاضي لنشر الريبو كامل — الـ `index.html` اللي أضفناه في الجذر بيحوّل `/` للعبة، و`/src/index.html` بيشتغل كمان.
3. **Deploy site.** يطلع لينك `https://<name>.netlify.app`. كل `git push` بعدين = نشر تلقائي. المايك بيشتغل (HTTPS).

**طريقة B — Drag & drop (بدون GitHub/CLI):**
- صفحة النشر → اسحب مجلد **`src/`** → إنهاء. (بيختار publish=محتويات src.) لازم تسحب مجلد `src` الكامل عشان `data/` و`vendor/` و`assets/` تروح معاه.

**طريقة C — CLI:**
```powershell
npm i -g netlify-cli        # أو npx netlify-cli
netlify login
netlify deploy --prod --dir=src
```

---

## البديل: **GitHub Pages** (مجاني، من نفس الريبو)

1. ارفع الريبو على GitHub (فوق).
2. الريبو → **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`** → Save. (`.nojekyll` موجود.)
3. اللينك:
   - `https://<user>.github.io/<repo>/` → بيفتح اللعبة بسبب `index.html` التحويل اللي أضفناه. 
   - أو مباشرة `https://<user>.github.io/<repo>/src/index.html`. 
   - **تنبيه:** GitHub Pages ما بيخليكش تختار مجلد `/src` كجذر المنشور؛ إما جذر الريبو أو `/docs`. عشان كذا اتركنا تحويل الجذر. (المسارات نسبية فبتشتغل تحت `/<repo>/src/`.) النشر كمان على **GitHub Actions** بدل Pages-from-branch لو حاب. 
4. HTTPS تلقائي. المايك بيشتغل. 

## البديل: **Vercel** (مجاني Hobby)

1. حساب مجاني + اربط الريبو من GitHub، أو CLI:
```powershell
npm i -g vercel
vercel login
vercel --prod
```
2. **Framework Preset:** Other · **Build Command:** *(فارغ)* · **Output Directory:** `src` *(أو `.` لنشر الجذر بسبب ملف التحويل)*. 
3. يطلع `https://<name>.vercel.app`. HTTPS + المايك + PWA. 
(لو حاب تحفظ الإعداد: ملف `vercel.json` في الجذر `{ "outputDirectory": "src" }`.)

> **أمانة:** خطوات Netlify/Vercel/GitHub Pages هذه مستخرجة من بنية المشروع اللي فحصتها، مش من تشغيل حقيقي بحساباتك. أنا ما أنشرتش من هون. جرّب واحدة وابعتلي أي خطأ واجهته.
>
> **اختبرت الخادم المحلي:** `node tools/serve.js` بيرجّع 200 لكل الملفات (اللعبة، `data/*.json`, `vendor/tone.js`, `sw.js`, `assets/icon.svg`, `manifest.webmanifest` بنوع `application/manifest+json`, `.nojekyll`)، و`/` بيوصل للعبة. **مفيش تأكيد على استضافة حقيقية بعد.**

---

## كيف تشارك مع الأصدقاء

1. انشر مرة وحدة → انسخ **اللينك اللي ولّدته المنصة** (`https://...`). 
2. ابعت اللينك (WhatsApp/Discord...). اللعبة كلها فيه، مفيش تثبيت. 
3. **كل واحد عنده يسمح بالمايك** للسايت في المتصفح. اللعبة بتطلب `noiseSuppression:false, echoCancellation:false, autoGainControl:false`. 
4. **المعايرة لكل جهاز:** الإعدادات → «تأخير المعايرة» + «عتبة كشف الكلام». تأخير البلوتوث/المايك مختلف على كل جهاز؛ التأخير اللي بيتخزن في **localStorage بتاع كل واحد**، مش مشترك. 
5. **PWA:** بعد أول زيارة يقدر يثبّت اللعبة على الموبايل (Add to Home Screen). الـ Service Worker بيخزّن اللعبة؛ الخطوط الخارجية بتحتاج نت أول مرة. (بسبب تحويل الجذر، الـ scope `/src/`.)
6. **مشترك مش مزامن:** كل واحد نتايجه وXP وإعداداته عنده في localStorage. **التحدي مع صديق ولوحة صدارة مش موجودين دلوقتي** — ده المرحلة F (Supabase). الاستضافة الثابتة بتوفر اللينك المشترك بس.

---

## ملاحظات صادقة (حالة اللعبة الحالية)

- **الإيقاع مولّد بـ Tone.js** (`src/js/audio.js`)، والإيقاعات الخمسة في `src/data/beats.json`. **مفيش إيقاع صوتي حقيقي مرفوع.**
- **مفيش `beatAudioUrl` في الكود.** (كان مذكور في `README`/`docs/beat-brief.md`/`assets/audio/README.md`/`docs/STATE.md` — **غير صحيح**؛ المصحّح الآن.) إيقاع الاستوديو (المرحلة I، `docs/beat-brief.md`) يحتاج وصل `Tone.Player` في `audio.js` + وضع الملف (WAV/MP3، ~96 BPM، 30–60 ثانية).
- **موقع الصوتيات مع النشر:** `assets/audio/` اللي في **جذر** المشروع **مش جوّه `src/`**. إذا نشرت `src/` كجذر (Netlify publish=src / Vercel output=src)، أي ملف صوتي حقيقي لازم يكون **جوّه `src/`** (مثلاً `src/assets/audio/beat.mp3`) أو تعدّل المسارات + تضمن إنه منشور. إذا نشرت الريبو كامل، `assets/audio/` في الجذر بينشر بس لازم الكود يشاور عليه.
- **التحديث:** بعد `git push`, المنصات المتصلة بـ GitHub بتعيد النشر تلقائيًا. (PWA ممكن يحتاج تحديث الصفحة/إعادة تحميل؛ الـ Service Worker بيحدّث عند الزيارة الجاية، والـ cache `tone-game-v1`.)

---

## أي استضافة أختار؟ (ملخص)

- **الأسهل الآن:** **Netlify** (publish=`src`، مفيش build، مفيش config، drag&drop أو GitHub). 
- **نفس منصتك (GitHub):** **GitHub Pages** (`main` / `/`, `.nojekyll`، اللعبة على `/src/` أو `/` بسبب التحويل). 
- **تريد تحكم/CI لاحقًا:** **Vercel** (output=`src`، مفيش build) — ومفيد لما تضيف backend أو تربط Supabase (المرحلة F) ولاحقًا React. 
- **ميزانية:** الكل مجاني لهذا الحجم. (Vercel Hobby / Netlify Free / GitHub Pages Free.)
