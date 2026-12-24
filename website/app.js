// Download links always point at the newest GitHub release; the release
// workflow uploads every build under these fixed names.
const RELEASES = "https://github.com/Husniddin989/termius-alternative/releases/latest/download/";

const UZ = {
  sourceBadge: "0.1.10 · Manba kodi ↗",
  snipTitle: "21 toifada 200 ta tayyor buyruq",
  snipIntro: "Terminalda ⚡ tugmasini bosing. Buyruqni nomi yoki toifasi bo‘yicha toping. Android’da uni tanlab, Enter bosishdan oldin tekshiring.",
  historyTitle: "Buyruqlar tarixi",
  historyIntro: "Qurilmadagi 500 tagacha takrorlanmagan buyruqni qidiring, nusxalang yoki o‘chiring. Bash yoki Zsh tarixini ko‘rish uchun ochiq terminalni tanlang.",
  importTitle: "SSH kalitini saqlash",
  importIntro: "Host sozlamalarida Key → Import key orqali faylni tanlang yoki yopiq kalit matnini kiriting. Sinxronlash yoqilgan bo‘lsa, kalit ham shifrlangan holda saqlanadi.",
  resumeTitle: "Oddiy terminal yoki uzilmaydigan sessiya",
  resumeIntro: "Tablarda odatdagi shell ochiladi, scroll va nusxalash ham odatdagidek. Tarmoq uzilganda ham ish to‘xtamasligi kerak bo‘lsa, Settings → SSH sessions → Keep new terminals running on the server sozlamasini yoqing. Buning uchun serverda tmux bo‘lishi kerak.",
  examplesTitle: "Buyruq tanlang",
  examplesInfo: "Vazifani tanlab, buyruqni ko‘ring. Nusxalash buyruqni ishga tushirmaydi.",

  navFeatures: "Imkoniyatlar",
  navDownload: "Yuklab olish",
  pill: "Bepul va ochiq kodli",
  heroTitle: "Serverlaringiz — har bir qurilmada, bir bosishda.",
  heroLead:
    "macOS, Windows, Linux va Android uchun tezkor SSH klient. Hostlar, parollar va kalitlar shifrlangan holda sinxronlanadi, terminal esa yozishingizga yordam beradi.",
  downloadFor: "Yuklab olish:",
  allDownloads: "Barcha versiyalar",
  heroFine: "Myterm uchun ro‘yxatdan o‘tish yoki obuna shart emas. Ixtiyoriy sinxronlash GitHub orqali ishlaydi.",
  featuresTitle: "Har kungi server ishlari uchun hammasi bor",
  f1t: "Shell'ni tushunadigan autocomplete",
  f1d: "Buyruqlar, subcommand va flag'larni qisqa izoh bilan, serverdagi papka va fayllarni hamda serverdagi o'z tarixingizni taklif qiladi. → yoki Tab bilan qabul qilinadi.",
  f2t: "Shifrlangan sinxronizatsiya",
  f2d: "Myterm hostlar, parollar va yopiq kalitlarni qurilmangizda shifrlaydi va bitta maxfiy GitHub Gist orqali sinxronlaydi.",
  f3t: "Buyruqni AI yozib beradi",
  f3d: "Nima kerakligini istalgan tilda yozing — tayyor buyruqni olasiz. Ollama bilan lokal va bepul ishlaydi yoki o'z Claude API kalitingiz bilan. Xavfli buyruqlar alohida belgilanadi.",
  f4t: "Hostlar, guruhlar, jump host",
  f4d: "Serverlarni guruhlang va parol, yopiq kalit yoki oraliq server orqali ulaning. Kompyuterda SSH agentdan ham foydalanish mumkin.",
  f5t: "Telefonda haqiqiy terminal",
  f5d: "Klaviatura ustidagi Esc, Tab, Ctrl va yo‘nalish tugmalaridan foydalaning. Terminal matnini barmoq bilan aylantiring.",
  f6t: "SFTP va port forwarding",
  f6d: "Fayllarni kompyuter va server orasida sudrab ko'chiring. Local (-L) va SOCKS (-D) tunnellarni bir bosishda yoqib-o'chiring.",
  f7t: "Xavfsiz",
  f7d: "Server kalitlari OpenSSH kabi tekshiriladi, kalit o'zgarsa ulanish to'xtatiladi. Rust'da yozilgan, telemetriya yo'q.",
  f8t: "Mavzular",
  f8d: "Midnight, Ocean, Amethyst, Forest, Ember, Daylight — yoki tizimga moslashsin. Terminal ranglari ham mavzu bilan o'zgaradi.",
  cap1: "Hostlar va guruhlar; har bir serverning OS'i birinchi ulanishda aniqlanadi.",
  cap2: "O'sha hostlar telefoningizda.",
  downloadTitle: "Yuklab olish",
  downloadSub: "Yuklab olish havolalari oxirgi ommaviy relizga olib boradi. 0.1.10 imkoniyatlari uchun ilovani manba kodidan yig‘ing.",
  dl: "Yuklab olish",
  howInstall: "Qanday o'rnatiladi",
  macMeta: "Apple Silicon va Intel · macOS 11+",
  mac1: "DMG faylini oching va Myterm’ni Applications papkasiga torting.",
  mac2: "Bu versiya Apple notarizatsiyasidan o‘tmagan. Ochishdan oldin fayl manbasini tekshiring.",
  winMeta: "Windows 10 va 11 · 64-bit",
  win1: "O'rnatuvchini ishga tushiring.",
  win2: "SmartScreen ogohlantirsa, “More info” → “Run anyway” ni bosing (o'rnatuvchi hali imzolanmagan).",
  linuxMeta: "x86_64 · AppImage yoki Debian/Ubuntu paketi",
  lin1: "AppImage: bajariladigan qiling va ishga tushiring:",
  lin2: "Debian/Ubuntu:",
  androidMeta: "Android 7+ · arm64 telefonlar",
  and1: "Yuklangan .apk faylni oching.",
  and2: "Android so'raganda brauzer yoki fayl menejeriga “Noma'lum ilovalarni o'rnatish”ga ruxsat bering.",
  and3: "Android imzolar mos kelmasligini bildirsa, eski ilovani o‘chirishdan oldin hostlaringizni zaxiralang.",
  allReleases: "Barcha versiyalar va o'zgarishlar ro'yxati →",
  copy: "Nusxa",
  copied: "Nusxalandi",
  navSync: "Sync",
  syncTitle: "Mac va Android telefonni sinxronlash",
  syncFirst: "Mac’da Settings → Sync bo‘limini oching. Faqat gist ruxsati bor GitHub tokenini kiriting va sync uchun alohida parol tanlang.",
  syncSecond: "Birinchi sinxronlash tugashini kuting. Telefonda ham o‘sha GitHub akkaunti va sync parolidan foydalaning.",
  syncCheck: "Ikkala qurilmada ham Sync now tugmasini bosing. Gist ID oxiridagi oltita belgi bir xil bo‘lishi kerak.",
  syncToken: "GitHub tokenini yaratish ↗",
  androidOptions: "Android versiyasi",
  androidBuild: "Koddan yig‘ish",
  faqTitle: "Savollar",
  q1: "Haqiqatan bepulmi?",
  a1: "Ha. GitHub akkaunti faqat sinxronlash uchun kerak. Dastur kodi GitHub’da ochiq.",
  q2: "Parollarim qayerda saqlanadi?",
  a2: "Tizim keychain'ida (macOS Keychain, Windows Credential Manager, Linux'da Secret Service), Android'da esa ilovaning yopiq xotirasida. Sinxronizatsiya ularni faqat sync parolingiz bilan shifrlab yuklaydi. Ilova yangilanganda macOS bir marta ruxsat so'raydi: Always Allow ni tanlang.",
  q3: "Qurilmalarda Gist ID har xil bo‘lsa, nima qilaman?",
  a3: "Ikkala qurilma bir xil GitHub akkauntiga ulanganini tekshiring. Myterm uchun bir nechta Gist bo‘lsa, faqat asosiy Gist tavsifiga quyidagi matnni aynan kiriting. Ikkala qurilmada Sync now tugmasini bosing. Hostlarni tekshirib chiqmaguncha boshqa Gist’larni o‘chirmang.",
  q4: "AI ma'lumotlarimni biror joyga yuboradimi?",
  a4: "Odatiy lokal AI (Ollama) bilan — yo'q, hammasi kompyuteringizda qoladi. Claude API'ni tanlasangiz, so'rov o'z kalitingiz bilan Anthropic'ga boradi.",
  notAffiliated: "Mustaqil ochiq kodli loyiha, Termius bilan bog'liq emas.",
};

const OS_NAMES = { mac: "macOS", windows: "Windows", linux: "Linux", android: "Android" };
const OS_NAMES_UZ = { mac: "macOS uchun", windows: "Windows uchun", linux: "Linux uchun", android: "Android uchun" };

function detectOs() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return null; // no iOS app yet
  if (/Mac/i.test(ua)) return "mac";
  if (/Win/i.test(ua)) return "windows";
  if (/Linux|X11/i.test(ua)) return "linux";
  return null;
}

const english = new Map();
document.querySelectorAll("[data-i18n]").forEach((el) => english.set(el, el.innerHTML));

let lang = "en";
const os = detectOs();
let androidReady = false;

function t(key, fallback) {
  return lang === "uz" && UZ[key] ? UZ[key] : fallback;
}

const examples = [
  ["Linux", "Check server load, RAM and disk", "Server yuklamasi, RAM va disk", "uptime && free -h && df -h /"],
  ["Docker", "Find unhealthy containers", "Nosog‘lom konteynerlarni topish", "docker ps --filter health=unhealthy"],
  ["Git", "Review staged changes", "Commitga tayyor o‘zgarishlarni ko‘rish", "git diff --cached --stat"],
  ["PostgreSQL", "Check database readiness", "Baza ulanishga tayyormi?", "pg_isready"],
  ["tmux", "List persistent sessions", "Doimiy sessiyalarni ko‘rish", "tmux list-sessions"],
  ["Kubernetes", "Check the active context", "Faol kontekstni tekshirish", "kubectl config current-context"],
];
const tasks = document.getElementById("tasks");
function selectTask(index) {
  tasks.querySelectorAll("button").forEach((btn, i) => btn.setAttribute("aria-pressed", String(index === i)));
  document.getElementById("example-command").textContent = examples[index][3];
}
examples.forEach(([tool], index) => {
  const button = document.createElement("button");
  const label = document.createElement("strong");
  label.textContent = tool;
  button.append(label, document.createElement("span"));
  button.addEventListener("click", () => selectTask(index));
  tasks.append(button);
});
selectTask(0);

function render() {
  tasks.querySelectorAll("span").forEach((span, i) => { span.textContent = examples[i][lang === "uz" ? 2 : 1]; });
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    el.innerHTML = lang === "uz" && UZ[key] ? UZ[key] : english.get(el);
  });
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));

  if (androidReady) {
    document.getElementById("android-download").textContent = t("dl", "Download") + " .apk";
  }

  const heroOs = document.getElementById("hero-os");
  const heroBtn = document.getElementById("hero-download");
  if (os === "android" && !androidReady) {
    heroBtn.querySelector("[data-i18n]").textContent = t("androidOptions", "Android options");
    heroOs.textContent = "";
    heroBtn.href = "#android";
  } else if (os) {
    const card = document.querySelector(`.card[data-os="${os}"] .btn.primary`);
    heroOs.textContent = lang === "uz" ? OS_NAMES_UZ[os] : OS_NAMES[os];
    heroBtn.querySelector("[data-i18n]").textContent = lang === "uz" ? "Yuklab olish —" : "Download for";
    heroBtn.href = card.href;
  } else {
    heroBtn.textContent = t("dl", "Download");
    heroBtn.href = "#download";
  }
}

document.querySelectorAll("[data-file]").forEach((a) => (a.href = RELEASES + a.dataset.file));
if (os) document.querySelector(`.card[data-os="${os}"]`)?.classList.add("mine");

document.querySelectorAll("[data-lang]").forEach((b) =>
  b.addEventListener("click", () => {
    lang = b.dataset.lang;
    try {
      localStorage.setItem("lang", lang);
    } catch {}
    render();
  }),
);

document.addEventListener("click", async (e) => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  const code = btn.parentElement.querySelector("code").textContent;
  try {
    await navigator.clipboard.writeText(code);
    btn.textContent = t("copied", "Copied");
    setTimeout(() => (btn.textContent = t("copy", "Copy")), 1500);
  } catch {}
});

try {
  const saved = localStorage.getItem("lang");
  if (saved === "en" || saved === "uz") lang = saved;
  else if ((navigator.language || "").toLowerCase().startsWith("uz")) lang = "uz";
} catch {}
document.getElementById("year").textContent = new Date().getFullYear();
render();

// The release workflow skips Android when the signing key is unavailable.
// Keep a working source link if the release or the API is unavailable.
fetch("https://api.github.com/repos/Husniddin989/termius-alternative/releases/latest", {
  credentials: "omit",
  referrerPolicy: "no-referrer",
})
  .then((response) => response.ok ? response.json() : null)
  .then((release) => {
    if (!release?.assets?.some((asset) => asset.name === "Myterm-Android.apk" && asset.state === "uploaded")) return;
    document.getElementById("android-download").href = RELEASES + "Myterm-Android.apk";
    androidReady = true;
    render();
  })
  .catch(() => {});
