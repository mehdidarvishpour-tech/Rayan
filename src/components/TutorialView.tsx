import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  HardDrive,
  Headphones,
  HelpCircle,
  KeyRound,
  Keyboard,
  Monitor,
  MousePointer2,
  RotateCcw,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { NavSection } from '../types';

const PROGRESS_STORAGE_KEY = 'rayan_tutorial_progress_v1';

type TutorialCategory = 'all' | 'start' | 'control' | 'cross' | 'security';

interface TutorialLesson {
  id: string;
  targetNav: NavSection;
  category: Exclude<TutorialCategory, 'all'>;
  title: string;
  subtitle: string;
  duration: string;
  icon: typeof Monitor;
  accentClass: string;
  steps: string[];
  tips: string[];
  shortcuts?: Array<{ keys: string; desc: string }>;
}

const LESSONS: TutorialLesson[] = [
  {
    id: 'live-session',
    targetNav: 'session',
    category: 'start',
    title: '۱. شروع سریع و اتصال زنده',
    subtitle: 'ایجاد نشست میزبانی، اتصال با شناسه ۹ رقمی و اشتراک‌گذاری صفحه',
    duration: '۲ دقیقه',
    icon: Monitor,
    accentClass: 'text-blue-500 bg-blue-500/10 border-blue-500/25',
    steps: [
      'روی دستگاهی که می‌خواهید کنترل شود، وارد بخش «نشست زنده» شده و دکمه «شروع میزبانی» را بزنید.',
      'شناسه ۹ رقمی دستگاه و کد امنیتی موقت (PIN) یا رمز ثابت تعریف‌شده خود را به طرف مقابل بدهید.',
      'روی دستگاه دوم (کنترل‌گر)، شناسه ۹ رقمی و رمز را در بخش «اتصال به سیستم مقصد» وارد کرده و دکمه «اتصال» را بزنید.',
      'پس از برقراری ارتباط، میزبان با زدن دکمه «اشتراک صفحه» تصویر زنده را از طریق WebRTC ارسال می‌کند.',
      'برای مشاهده بدون دستکاری، میزبان می‌تواند مجوز کنترل را به حالت «فقط مشاهده» تغییر دهد یا در صورت نیاز دسترسی کنترل‌گر را از لیست «اعضای متصل» قطع کند.',
    ],
    tips: [
      'برای تغییر سریع رمز یک‌بارمصرف نشست، از دکمه بازآفرینی کنار PIN در نوار ابزار استفاده کنید.',
      'در طول نشست می‌توانید از پنل چت زنده پایین صفحه برای هماهنگی سریع با طرف مقابل استفاده کنید.',
      'با دکمه تمام‌صفحه، تصویر سیستم مقابل با حداکثر فضای ممکن نمایش داده می‌شود.',
    ],
  },
  {
    id: 'cross-platform',
    targetNav: 'platforms',
    category: 'cross',
    title: '۲. اتصال اندروید و ویندوز (همه حالت‌ها)',
    subtitle: 'اندروید به اندروید، ویندوز به ویندوز، اندروید به ویندوز و ویندوز به اندروید',
    duration: '۳ دقیقه',
    icon: Smartphone,
    accentClass: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/25',
    steps: [
      'از منوی «اندروید و ویندوز» سناریوی دلخواه خود را انتخاب کنید تا راهنمای دقیق همان حالت نمایش داده شود.',
      'با زدن دکمه «نصب اپ» در نوار بالای صفحه، «رایان کنترل» را به‌صورت اپلیکیشن مستقل (PWA) روی گوشی اندرویدی یا ویندوز نصب کنید.',
      'برای دعوت سریع، دکمه «کپی لینک اتصال» را بزنید و لینک حاوی شناسه نشست را برای دستگاه مقابل ارسال کنید.',
      'هنگام اتصال به یک گوشی اندرویدی، نوع پل فعال (مثلاً «ویندوز ← اندروید») در نوار نشست نمایش داده می‌شود و کلیدهای بازگشت، خانه، برنامه‌های اخیر و اعلان‌ها فعال می‌گردند.',
    ],
    tips: [
      'در آیفون/آیپد با لمس «نصب روی iOS»، راهنمای افزودن به صفحه اصلی در Safari باز می‌شود.',
      'برای لمس واقعی و مرور پوشه‌های داخلی /sdcard در اندروید، از پل ADB معرفی‌شده در بخش «عامل دسکتاپ» استفاده کنید.',
    ],
  },
  {
    id: 'files-drives',
    targetNav: 'files',
    category: 'control',
    title: '۳. دسترسی به درایوها، پوشه‌ها و کپی/پیست',
    subtitle: 'مرور فایل‌ها، انتقال با کپی/برش/جای‌گذاری، آپلود، دانلود و کلیپ‌بورد متنی',
    duration: '۳ دقیقه',
    icon: HardDrive,
    accentClass: 'text-amber-500 bg-amber-500/10 border-amber-500/25',
    steps: [
      'از منوی «فایل‌ها و درایوها» منبع مورد نظر را انتخاب کنید: «فضای اشتراکی سرور»، «انتخاب پوشه از رایانه من» یا «درایوهای سیستم میزبان» (در صورت اتصال عامل).',
      'از ستون درایوها در سمت راست، روی درایو یا پوشه دلخواه (مثل Documents، Downloads، C: یا /sdcard) کلیک کنید تا محتویات باز شود.',
      'یک یا چند فایل/پوشه را با تیک‌زدن انتخاب کنید و دکمه «کپی» یا «برش (Cut)» را بزنید؛ سپس به پوشه مقصد بروید و «جای‌گذاری (Paste)» را فشار دهید.',
      'برای آپلود فایل از دستگاه خود، از دکمه «آپلود» استفاده کنید (حداکثر حجم هر فایل ۵ مگابایت). همچنین می‌توانید پوشه جدید بسازید، نام فایل‌ها را تغییر دهید، دانلود یا حذف کنید.',
      'نوار «کپی و پیست متن» در پایین همین صفحه امکان ارسال فوری متن به کلیپ‌بورد سیستم مقابل و دریافت آخرین متن همگام‌شده را فراهم می‌کند.',
    ],
    tips: [
      'برای امنیت بیشتر، تمام مسیرهای سرور در پوشه مجاز محدود شده‌اند و تلاش برای خروج از مسیر به‌طور خودکار مسدود می‌شود.',
      'اگر مجوز «دسترسی به درایوها و فایل‌ها» توسط میزبان خاموش شود، هیچ فرمانی از سمت کنترل‌گر اجرا نمی‌شود.',
    ],
    shortcuts: [
      { keys: 'Ctrl + C', desc: 'کپی فایل یا پوشه انتخاب‌شده' },
      { keys: 'Ctrl + X', desc: 'برش (Cut) برای انتقال به پوشه دیگر' },
      { keys: 'Ctrl + V', desc: 'جای‌گذاری (Paste) در پوشه فعال' },
    ],
  },
  {
    id: 'audio-mic',
    targetNav: 'audio',
    category: 'control',
    title: '۴. صدای زنده سیستم و میکروفون',
    subtitle: 'ارسال و دریافت صدا با WebRTC، نمایشگر طیف زنده و کنترل حجم صدای میزبان',
    duration: '۲ دقیقه',
    icon: Headphones,
    accentClass: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/25',
    steps: [
      'وارد بخش «صدا و میکروفون» شوید و در صورت نیاز، میکروفون مورد نظر را از لیست ورودی‌ها انتخاب کنید.',
      'برای ارسال صدای خود، دکمه «ارسال میکروفون» را بزنید. برای ارسال صدای کامپیوتر یا تب مرورگر، گزینه «ارسال صدای سیستم» را انتخاب کنید.',
      'هنگام انتخاب پنجره یا تب در مرورگر، حتماً تیک گزینه «Share audio / اشتراک صدا» را فعال کنید تا کانال صوتی ارسال شود.',
      'در طرف مقابل، صدای دریافتی به‌صورت زنده پخش شده و طیف واقعی آن روی نمودار نمایش داده می‌شود. می‌توانید بلندی صدا را با اسلایدر تنظیم یا بی‌صدا (Mute) کنید.',
      'کنترل‌گر می‌تواند از دکمه‌های کنترل صدای سیستم میزبان (قطع/وصل صدا، کاهش/افزایش صدا و پخش/توقف رسانه) نیز استفاده کند.',
    ],
    tips: [
      'اگر پیامی مبنی بر «هیچ کانال صدایی انتخاب نشد» دیدید، یک تب مرورگر را انتخاب کرده و گزینه اشتراک صدا را روشن کنید.',
      'ارسال صدا کاملاً مستقل از اشتراک‌گذاری تصویر کار می‌کند و بدون نیاز به اشتراک صفحه نیز فعال می‌شود.',
    ],
  },
  {
    id: 'mouse-trackpad',
    targetNav: 'mouse',
    category: 'control',
    title: '۵. موس و ترک‌پد دقیق',
    subtitle: 'حرکت نسبی و مطلق نشانگر، کلیک چپ/راست/وسط، اسکرول و درگ‌لاک',
    duration: '۲ دقیقه',
    icon: MousePointer2,
    accentClass: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/25',
    steps: [
      'وارد بخش «موس و ترک‌پد» شوید تا صفحه لمسی دقیق برای کنترل نشانگر سیستم مقابل در اختیار شما قرار بگیرد.',
      'انگشت یا موس خود را روی سطح ترک‌پد حرکت دهید تا نشانگر به‌صورت نرم جابه‌جا شود. سرعت حرکت را می‌توانید با اسلایدر «حساسیت» تنظیم کنید.',
      'برای کلیک‌های سریع از دکمه‌های چپ، وسط، راست و دوبار کلیک در پایین ترک‌پد یا ضربه روی صفحه استفاده کنید.',
      'برای جابه‌جایی پنجره‌ها و فایل‌ها، گزینه «قفل کشیدن (Drag Lock)» را فعال کنید تا دکمه موس نگه داشته شود.',
      'از نوار عمودی اسکرول یا مینی‌مپ موقعیت مطلق (برای پرش سریع به یک نقطه مشخص از صفحه) استفاده نمایید.',
    ],
    tips: [
      'روی گوشی اندرویدی، این صفحه بهترین جایگزین موس فیزیکی برای کنترل دقیق ویندوز است.',
      'اگر نشانگر در نمایش زنده حرکت نمی‌کند، بررسی کنید که میزبان حالت «فقط مشاهده» را فعال نکرده باشد.',
    ],
  },
  {
    id: 'keyboard-shortcuts',
    targetNav: 'keyboard',
    category: 'control',
    title: '۶. کیبورد مجازی و میانبرهای سیستمی',
    subtitle: 'تایپ متن فارسی و انگلیسی، کلیدهای ترکیبی قفل‌شونده و میانبرهای آماده',
    duration: '۲ دقیقه',
    icon: Keyboard,
    accentClass: 'text-violet-500 bg-violet-500/10 border-violet-500/25',
    steps: [
      'در بخش «کیبورد و میانبرها»، می‌توانید متن‌های طولانی فارسی یا انگلیسی را در کادر ارسال متن بنویسید و با یک کلیک روی سیستم مقابل تایپ کنید.',
      'برای اجرای ترکیب‌های کلیدی مانند Ctrl+Shift+Esc، ابتدا کلیدهای اصلاح‌کننده (Ctrl، Alt، Shift یا Win/Meta) را روشن کرده و سپس کلید اصلی را فشار دهید.',
      'از ردیف میانبرهای آماده سیستم (مانند Alt+Tab، Win+D، Ctrl+C و Ctrl+V) برای مدیریت سریع پنجره‌ها استفاده کنید.',
      'با دکمه «ارسال به کلیپ‌بورد»، متن مورد نظر بدون تایپ حرف‌به‌حرف مستقیماً به کلیپ‌بورد میزبان منتقل می‌شود.',
    ],
    tips: [
      'کلیدهای ترکیبی قفل‌شونده (Latching) تا لحظه فشردن کلید اصلی روشن می‌مانند و سپس خودکار آزاد می‌شوند.',
    ],
    shortcuts: [
      { keys: 'Alt + Tab', desc: 'جابه‌جایی بین پنجره‌های باز' },
      { keys: 'Win + D', desc: 'نمایش سریع دسکتاپ' },
      { keys: 'Task Mgr', desc: 'باز کردن مدیریت وظایف سیستم' },
    ],
  },
  {
    id: 'system-manager',
    targetNav: 'system',
    category: 'control',
    title: '۷. مدیریت سیستم و فرمان‌های پاور',
    subtitle: 'مانیتورینگ لحظه‌ای پردازنده و حافظه، فرمان‌های سیستمی و گزارش رویدادها',
    duration: '۲ دقیقه',
    icon: Server,
    accentClass: 'text-sky-500 bg-sky-500/10 border-sky-500/25',
    steps: [
      'در بخش «مدیریت سیستم»، نمودارهای حلقه‌ای مصرف CPU، حافظه RAM و فضای دیسک به‌صورت لحظه‌ای نمایش داده می‌شوند (در صورت اتصال عامل دسکتاپ، آمار واقعی سیستم میزبان خوانده می‌شود).',
      'از بخش فرمان‌های پاور می‌توانید دستورهایی مانند قفل صفحه، حالت خواب، راه‌اندازی مجدد، خاموش کردن یا اسکرین‌شات را ارسال کنید.',
      'برای جلوگیری از اجرای تصادفی دستورهای حساس (مانند خاموش کردن یا ری‌استارت)، تأیید درون‌برنامه‌ای از شما خواسته می‌شود.',
      'تمام رویدادهای ارسالی و دریافتی نشست در جدول گزارش پایین صفحه ثبت می‌شوند.',
    ],
    tips: [
      'اگر میزبان مجوز «اجرای فرمان‌های سیستمی و پاور» را غیرفعال کرده باشد، این دستورها توسط سرور رد خواهند شد.',
    ],
  },
  {
    id: 'security-password',
    targetNav: 'security',
    category: 'security',
    title: '۸. امنیت، رمز ثابت و مدیریت مجوزها',
    subtitle: 'تعریف رمز دائمی (Unattended)، کنترل دسترسی ریزدانه و گزارش ممیزی',
    duration: '۳ دقیقه',
    icon: KeyRound,
    accentClass: 'text-rose-500 bg-rose-500/10 border-rose-500/25',
    steps: [
      'وارد بخش «امنیت و رمز ثابت» شوید؛ در بالای صفحه شناسه همیشگی ۹ رقمی دستگاه و نام نمایشی (Alias) قابل ویرایش است.',
      'در قسمت تعریف رمز ثابت، یک رمز قوی وارد کنید یا از دکمه «تولید رمز قوی» استفاده نمایید. رمز با الگوریتم امن scrypt روی سرور هش شده و هرگز به‌صورت متن ساده ذخیره نمی‌شود.',
      'با فعال‌سازی «دسترسی بدون نیاز به حضور»، حتی بدون ایجاد نشست دستی جدید می‌توانید با شناسه ثابت و رمز دائمی متصل شوید.',
      'در جدول «ماتریس مجوزها»، می‌توانید هر ۷ سطح دسترسی (تصویر، موس و کیبورد، کلیپ‌بورد، فرمان‌های پاور، چت، فایل‌ها و درایوها، و صدا و میکروفون) را به‌صورت زنده روشن یا خاموش کنید.',
      'تمام تلاش‌های ورود موفق و ناموفق همراه با روش احراز هویت در جدول «گزارش امنیتی» ثبت می‌شوند.',
    ],
    tips: [
      'برای افزایش امنیت، پس از تعریف رمز ثابت می‌توانید گزینه «اجازه ورود با PIN موقت» را در صورت عدم نیاز غیرفعال کنید.',
      'در صورت ورود چندباره رمز اشتباه، سرور به‌طور خودکار محدودیت موقت (Rate Limit) اعمال می‌کند.',
    ],
  },
  {
    id: 'desktop-agent',
    targetNav: 'agent',
    category: 'cross',
    title: '۹. راه‌اندازی عامل ویندوز، اندروید و مک/لینوکس',
    subtitle: 'کنترل واقعی سیستم‌عامل، فایل‌های واقعی درایو و توقف اضطراری FailSafe',
    duration: '۴ دقیقه',
    icon: Terminal,
    accentClass: 'text-teal-500 bg-teal-500/10 border-teal-500/25',
    steps: [
      'به بخش «عامل دسکتاپ» بروید و تب سیستم‌عامل میزبان خود را انتخاب کنید: «ویندوز»، «اندروید» یا «مک / لینوکس».',
      'برای ویندوز: فایل راه‌انداز تک‌کلیک (.bat) را دانلود و اجرا کنید تا پیش‌نیازها نصب شوند و عامل با رمز ثابت یا PIN به نشست متصل شود.',
      'برای اندروید: در تنظیمات توسعه‌دهنده گوشی، USB Debugging یا Wireless Debugging را روشن کرده، اسکریپت پل ADB را دانلود و کنار ابزار adb اجرا نمایید.',
      'برای مک و لینوکس: فایل پایتون عامل را دانلود کرده و طبق دستور نمایش‌داده‌شده در Terminal اجرا کنید (در macOS مجوز Accessibility و Screen Recording لازم است).',
    ],
    tips: [
      'ویژگی توقف اضطراری (FailSafe): در دسکتاپ کافی است نشانگر موس را سریع به گوشه بالا-چپ صفحه ببرید تا کنترل فوراً متوقف شود.',
      'تمام مجوزهایی که در پنل «امنیت و رمز ثابت» تنظیم می‌کنید، به‌طور لحظه‌ای روی اتصال عامل‌ها نیز اعمال می‌شوند.',
    ],
  },
];

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'چرا هنگام اشتراک‌گذاری صدای سیستم، صدایی منتقل نمی‌شود؟',
    a: 'مرورگرها برای ارسال صدای سیستم نیاز دارند هنگام انتخاب تب یا صفحه، گزینه «اشتراک صدا / Share audio» را تیک بزنید. اگر می‌خواهید فقط صدای خودتان ارسال شود، از دکمه «ارسال میکروفون» استفاده کنید.',
  },
  {
    q: 'آیا رمز ثابت من روی مرورگر یا به‌صورت متن ساده ذخیره می‌شود؟',
    a: 'خیر. رمز ثابت فقط روی سرور و به‌صورت هش‌شده با الگوریتم scrypt ذخیره می‌شود و هیچ‌گاه در localStorage مرورگر یا پاسخ‌های API بازگردانده نمی‌شود.',
  },
  {
    q: 'چطور می‌توانم از طریق گوشی اندرویدی، رایانه ویندوزی را کنترل کنم؟',
    a: 'روی ویندوز فایل راه‌انداز (.bat) را اجرا کنید تا عامل متصل شود، سپس روی گوشی اندرویدی «رایان کنترل» را باز (یا به‌عنوان اپ نصب) کرده و با شناسه ۹ رقمی و رمز ثابت متصل شوید. سپس از بخش «موس و ترک‌پد» یا نمایش زنده کنترل کنید.',
  },
  {
    q: 'اگر در بخش فایل‌ها بخواهم فایل حجیم‌تر از ۵ مگابایت آپلود کنم چه می‌شود؟',
    a: 'در حالت فضای اشتراکی سرور، حداکثر حجم مجاز برای آپلود مستقیم هر فایل ۵ مگابایت است تا سرعت و پایداری سرور حفظ شود. برای جابه‌جایی فایل‌های بزرگ روی سیستم میزبان می‌توانید از کپی/پیست مستقیم در عامل دسکتاپ استفاده کنید.',
  },
  {
    q: 'اگر موس سیستم میزبان توسط کنترل‌گر قفل یا بی‌وقفه حرکت کرد چه کار کنم؟',
    a: 'در ویندوز، مک و لینوکس نشانگر موس را به گوشه بالا-چپ صفحه ببرید تا سیستم FailSafe فوراً کنترل را متوقف کند. همچنین می‌توانید در پنل «نشست زنده» دکمه «قطع دسترسی» یا حالت «فقط مشاهده» را فعال کنید.',
  },
  {
    q: 'تفاوت PIN موقت با رمز ثابت چیست؟',
    a: 'PIN موقت یک کد یک‌بارمصرف کوتاه است که برای پشتیبانی لحظه‌ای و با یک کلیک قابل تعویض است؛ اما رمز ثابت برای دسترسی دائمی به سیستم خودتان (بدون نیاز به تولید کد جدید) کاربرد دارد.',
  },
];

const CATEGORIES: Array<{ id: TutorialCategory; label: string }> = [
  { id: 'all', label: 'همه درس‌ها' },
  { id: 'start', label: 'شروع سریع' },
  { id: 'control', label: 'فایل، صدا و کنترل' },
  { id: 'cross', label: 'اندروید، ویندوز و عامل‌ها' },
  { id: 'security', label: 'امنیت و رمز ثابت' },
];

function loadCompletedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

interface TutorialViewProps {
  onNavigate: (target: NavSection) => void;
}

export function TutorialView({ onNavigate }: TutorialViewProps) {
  const [category, setCategory] = useState<TutorialCategory>('all');
  const [query, setQuery] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [completedIds, setCompletedIds] = useState<string[]>(() =>
    loadCompletedIds(),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify(completedIds),
      );
    } catch {
      // ignore
    }
  }, [completedIds]);

  const toggleCompleted = (id: string) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const resetProgress = () => {
    setCompletedIds([]);
  };

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LESSONS.filter((lesson) => {
      if (category !== 'all' && lesson.category !== category) return false;
      if (!q) return true;
      const haystack = [
        lesson.title,
        lesson.subtitle,
        ...lesson.steps,
        ...lesson.tips,
        ...(lesson.shortcuts?.map((s) => `${s.keys} ${s.desc}`) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [category, query]);

  const completedCount = completedIds.filter((id) =>
    LESSONS.some((l) => l.id === id),
  ).length;
  const progressPercent = Math.round((completedCount / LESSONS.length) * 100);

  return (
    <div className="space-y-6">
      {/* Hero Banner with Progress */}
      <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/90 bg-gradient-to-l from-[#0F1B33] via-[#0B1426] to-[#080D18] p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300">
              <BookOpen className="w-4 h-4" />
              <span>مرکز آموزش جامع رایان کنترل</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
              راهنمای گام‌به‌گام تمام قابلیت‌های نرم‌افزار
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              از ایجاد اولین نشست و تعریف رمز ثابت گرفته تا اتصال اندروید و
              ویندوز، کپی و پیست فایل‌ها، صدای زنده، موس و کیبورد مجازی و
              راه‌اندازی عامل‌ها را به‌صورت کامل و عملی یاد بگیرید.
            </p>
          </div>

          {/* Learning Progress Card */}
          <div className="w-full lg:w-72 rounded-2xl bg-slate-900/90 border border-slate-700/80 p-5 space-y-3 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">پیشرفت یادگیری</span>
              <span className="font-mono tabular-nums text-emerald-400 font-bold">
                {completedCount} / {LESSONS.length} ({progressPercent}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-blue-500 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-400">
                {completedCount === LESSONS.length
                  ? 'تبریک! تمام آموزش‌ها تکمیل شد.'
                  : 'هر درس را پس از مطالعه تیک بزنید.'}
              </span>
              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={resetProgress}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors shrink-0"
                  title="بازنشانی پیشرفت"
                >
                  <RotateCcw className="w-3 h-3" />
                  بازنشانی
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در آموزش‌ها (مثلاً صدا، رمز ثابت...)"
            className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      {/* Lesson Cards */}
      {filteredLessons.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            نتیجه‌ای برای «{query}» پیدا نشد.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            نمایش همه درس‌ها
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filteredLessons.map((lesson) => {
            const Icon = lesson.icon;
            const isDone = completedIds.includes(lesson.id);
            return (
              <article
                key={lesson.id}
                className={`bg-white dark:bg-[#0E1628] border rounded-2xl p-6 flex flex-col gap-4 transition-all ${
                  isDone
                    ? 'border-emerald-500/40 dark:border-emerald-500/35'
                    : 'border-slate-200/80 dark:border-slate-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${lesson.accentClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {lesson.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {lesson.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mt-1">
                    {lesson.duration}
                  </span>
                </div>

                {/* Ordered Steps */}
                <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed flex-1">
                  {lesson.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                {/* Shortcuts Row if present */}
                {lesson.shortcuts && lesson.shortcuts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    {lesson.shortcuts.map((sc) => (
                      <div
                        key={sc.keys}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
                      >
                        <kbd className="font-mono font-semibold ltr-dir text-slate-900 dark:text-white">
                          {sc.keys}
                        </kbd>
                        <span className="text-slate-500 dark:text-slate-400">
                          {sc.desc}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tips */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800/80 p-3.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                    <span>نکات کلیدی</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pr-4 leading-relaxed">
                    {lesson.tips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleCompleted(lesson.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      isDone
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                        : 'text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isDone ? 'یاد گرفتم' : 'علامت‌زدن به‌عنوان مطالعه‌شده'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate(lesson.targetNav)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                  >
                    <span>باز کردن این بخش</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* FAQ & Troubleshooting */}
      <section className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-blue-500" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            سوالات متداول و عیب‌یابی سریع
          </h2>
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={idx} className="py-3 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-right text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180 text-blue-500' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Checklist Summary */}
      <section className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Check className="w-4 h-4 text-emerald-500" />
            تمام ۹ بخش با راهنمای عملی
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Check className="w-4 h-4 text-emerald-500" />
            پشتیبانی از اندروید و ویندوز
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Check className="w-4 h-4 text-emerald-500" />
            ذخیره پیشرفت مطالعه در دستگاه شما
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('session')}
          className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl transition-all"
        >
          شروع استفاده در نشست زنده
        </button>
      </section>
    </div>
  );
}
