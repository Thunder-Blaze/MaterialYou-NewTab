// Change direct text only. Keep icons, nested content, whitespace, focus,
// event handlers and form values intact.
function translateText(element, translate) {
    for (const node of element.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const text = node.data.trim();
        if (!text) continue;
        const localized = translate(text);
        if (localized !== text) node.data = node.data.replace(text, () => localized);
    }
}

// Language changes reload the tab. The classic page has already resolved system
// and manual preferences by DOMContentLoaded, including idn, ar_SA and zh_TW.
export function localizeDashboard() {
    const lang = getLanguageStatus("selectedLanguage");
    if (!lang || lang === "en") return;

    const {words} = messages(lang);
    const t = text => words.get(text) ?? text;
    // Match only the controls that wrap a widget name. Importing the catalog
    // here would load it on every classic tab just to translate the launcher.
    const actions = ["Add {}", "Download {} pack", "Customize {}",
        "Move {} with arrow keys", "Resize {} with arrow keys"].map(pattern => {
        const [prefix, suffix] = pattern.split("{}");
        return {prefix, suffix, label: t(pattern)};
    });

    function widgetAction(text) {
        if (words.has(text)) return t(text);
        for (const {prefix, suffix, label} of actions) {
            if (!text.startsWith(prefix) || !text.endsWith(suffix)) continue;
            const name = text.slice(prefix.length, text.length - suffix.length);
            return label.replace("{}", () => t(name));
        }
        return text;
    }

    function labels(element) {
        if (element.closest("mynt-widget, [data-user-content], [contenteditable], output")) return;
        for (const key of ["aria-label", "title", "placeholder"]) {
            const original = element.getAttribute(key);
            if (!original) continue;
            let label = t(original);
            if (element.matches(".appearance-image, .appearance-remove")) {
                const pattern = element.matches(".appearance-image") ? "Use {} for both modes" : "Remove {}";
                const name = element.closest(".appearance-tile")?.querySelector(".appearance-name")?.textContent;
                if (name && original === pattern.replace("{}", () => name)) label = t(pattern).replace("{}", () => name);
            } else if (element.matches(".community-actions > button")) {
                const pack = element.closest(".community-card")?.querySelector("h3")?.textContent;
                if (pack && original === "Preview " + pack) label = t("Preview") + " " + pack;
            } else if (element.matches(".st-template")) {
                label = key === "title" ? original.split(" · ").map(t).join(" · ") : widgetAction(original);
            } else if (element.matches(".board-entry > button")) {
                const pack = element.parentElement.querySelector("h3")?.textContent;
                const suffix = " from " + pack;
                if (pack && original.startsWith("Add ") && original.endsWith(suffix)) {
                    const widget = original.slice(4, -suffix.length);
                    label = t("Add {} from {pack}").replace("{}", () => t(widget)).replace("{pack}", () => pack);
                }
            } else if (element.matches(".board-entry .board-row > button, .widget-card > .board-row > button, .board-resize")) {
                label = widgetAction(original);
            }
            if (label !== original) element.setAttribute(key, label);
        }
    }

    function update(root) {
        const studio = root.id === "widgetStudio";
        labels(root);
        for (const control of root.querySelectorAll(studio ? ".st-template, [data-board-i18n]" : `
            button[aria-label], button[title], .widget-card[aria-label], .widget-card > .board-row > h3[title],
            input[type=search], input[type=file], select[aria-label], [data-board-i18n]
        `)) {
            labels(control);
        }

        // Pack previews use their name as the dialog title. Studio layer,
        // draft and preview names are also user content, unlike its templates.
        const preview = root.querySelector(".board-details");
        for (const element of root.querySelectorAll(studio ? `
            [data-board-i18n], #studioTitle, .st-template > span, .st-preview > span, .st-toggle > span,
            .st-empty > .st-primary > span, .st-inspector > .st-soft > span
        ` : `
            [data-board-i18n], #boardBar > button:not(.board-name), #boardTitle, .board-row > button:not(.board-name),
            .board-body > button.board-primary, .board-body > p:not(.board-error) ~ button,
            .board-body > h3, .board-body > small, .board-body > p:not(.board-error),
            .board-row > small, .board-field > span, .board-field > select > option[value],
            .board-row > select > option[value], .board-list > p, .board-entry > .board-row > h3,
            .board-entry > button, .board-entry > p, .board-entry > small, .board-details > li,
            .appearance-panel > h3, .appearance-panel > small, .appearance-gallery > small,
            #widgetGrid > .board-empty, .widget-card > .board-row > h3, .widget-card > .board-reveal,
            .community-actions > button
        `)) {
            if ((element.id === "boardTitle" && preview) ||
                element.closest("mynt-widget, [data-user-content], [contenteditable], output, textarea") ||
                element.matches(".board-entry > .board-thumbnail[data-type=custom] ~ h3 + p")) continue;
            translateText(element, text => {
                if (element.matches(".board-details > li, .board-entry > small")) {
                    return text.split(" · ").map(t).join(" · ");
                }
                if (element.matches(".board-body > button") && /^Recover album \d+$/.test(text)) {
                    return t("Recover album {}").replace("{}", text.slice("Recover album ".length));
                }
                return t(text);
            });
        }
    }

    // Each render can replace many controls at once. Process the affected
    // surface once per batch. MutationObserver never crosses a shadow root.
    function observe(root) {
        if (rtlLanguages.includes(lang)) root.dir = "rtl";
        update(root);
        const observer = new MutationObserver(() => {
            update(root);
            observer.takeRecords(); // Ignore our own translations.
        });
        observer.observe(root, {childList: true, subtree: true, characterData: true,
            attributeFilter: ["aria-label", "title", "placeholder", "data-board-i18n", "data-user-content"]});
        if (root.id === "widgetStudio") root.addEventListener("close", () => observer.disconnect(), {once: true});
    }
    for (const root of document.querySelectorAll("#dashboardSettings, #boardBar, #boardDialog, #widgetGrid, #widgetStudio")) observe(root);
    // Studio is created on demand as a direct child of body, outside boardDialog.
    // Watch only that insertion point, never the rest of the classic page.
    new MutationObserver(records => {
        for (const record of records) {
            for (const node of record.addedNodes) if (node.id === "widgetStudio") observe(node);
        }
    }).observe(document.body, {childList: true});
}

// Only named controls in the packaged widgets are eligible. In particular,
// Kanban card titles are buttons and note, snippet and track names are options.
const widgetControls = {
    today: "form input, form button, .summary button, .toggle > span, progress",
    notes: ".picker select, .paper textarea, .toolbar button, .toolbar button > span, .actions button",
    habits: "form input, form button, button.undo",
    kanban: "form input, form button, button.undo",
    calendar: ".months button, .heading button, .days, form input, form button, form button > span, form select, details summary, details input, details button",
    countdown: "form label, form input, form button, .actions button",
    pomodoro: ".actions button, .gauge > strong, .gauge progress, [role=timer], summary, form label, form button",
    stopwatch: ".actions button, [role=timer], .history, .history thead th, .stopwatch > [role=status]",
    meeting: ".inputs label, .inputs button, .scale input, .name select, .overlap strong, .overlap small, .overlap button, .meeting > [role=status]",
    breathing: ".gauge > strong, [role=timer], .actions select, .actions button, .actions button > span, .actions > small",
    water: ".amount > span, label.controls, .actions button, .actions button > span, .actions > small",
    sketch: ".sheet canvas, .guide > small, .pen input, .tools button, .actions button, .actions > small",
    palette: ".seed input, .tools button, .generate > span, .swatch button, .actions button, .actions > small, .palette > .announce",
    clock: "details summary, .controls select",
    search: ".quick > label, .query > input, .query > button",
    shortcuts: ".collection > nav, .collection > .actions > button, .collection > .actions > small",
    calculator: ".calc-settings select, .calc-display input",
    converter: ".converter label, .converter select, .converter input, button.swap",
    currency: "select, button.swap, .amount > span, .amount input, button.load, button.load > span",
    github: "form input, form select, form button, form button > span",
    hackernews: ".actions select, .actions button, .actions button > span",
    rss: "form input, form button, form button > span",
    status: "form select, form input, form button, form button > span",
    devtools: ".tools select, .tools button, .transforms button",
    snippets: ".snippet-library select, .snippet-library button, .snippet-sheet input, .snippet-sheet textarea, .snippet-prompt, .snippet-actions button",
    photos: "button.step, button.play, button.choose > span, button.clear, select",
    music: "button.step, button.play, button.mute, button.choose > span, button.clear, .tracks, .seek, .volume, .speed",
    ambient: ".controls select, .controls button, label[for=volume]",
    facts: "button[aria-label], button.next",
    vocabulary: "button[aria-label], button.next"
};

// The compact Classic cards share the same fixed labels as their full cards.
// Callers never pass user content to this lookup.
export function widgetLabel(text) {
    const lang = getLanguageStatus("selectedLanguage");
    if (!lang || lang === "en") return text;
    const dictionary = messages(lang);
    if (dictionary.words.has(text)) return dictionary.words.get(text);
    const controls = dictionary.controls ??= widgetMessages(lang, dictionary.words);
    return controls.get(text) ?? text;
}

export function localizeWidget(root, signal) {
    const lang = getLanguageStatus("selectedLanguage");
    if (!lang || lang === "en" || signal.aborted) return;
    const host = root.getRootNode().host;
    const type = host?.dataset.type;
    if (!Object.hasOwn(widgetControls, type) || host.closest("[data-user-content]")) return;
    const selector = widgetControls[type];
    const dictionary = messages(lang);
    const words = dictionary.controls ??= widgetMessages(lang, dictionary.words);
    const t = text => words.get(text) ?? text;

    function controlText(text) {
        // Only the palette's copy confirmation wraps a six-digit color code.
        if (type === "palette" && /^Copied #[0-9A-Fa-f]{6}$/.test(text)) {
            return t("Copied {}").replace("{}", text.slice("Copied ".length));
        }
        return t(text);
    }

    function update(control, attribute) {
        if (control.closest("[data-user-content], [contenteditable], output")) return;
        // Track and snippet pickers use file names or user text as tooltips.
        // The photo delay and playback speed tooltips are static.
        for (const key of attribute ? [attribute] : ["aria-label", "placeholder", "title"]) {
            if (key === "title" && !control.matches("button, input, select.speed") && type !== "photos") continue;
            const original = control.getAttribute(key);
            if (!original) continue;
            const shortcut = key === "title" ? original.indexOf(" (Ctrl/⌘ + ") : -1;
            const label = shortcut < 0 ? t(original) : t(original.slice(0, shortcut)) + original.slice(shortcut);
            if (label !== original) control.setAttribute(key, label);
        }
        if (!attribute && control.matches(`
            button, button > span, summary, label, .amount > span, .gauge > strong, .snippet-prompt, .actions > small,
            .history thead th, .stopwatch > [role=status], .meeting > [role=status], .overlap strong, .overlap small,
            .guide > small, .palette > .announce
        `)) {
            translateText(control, controlText);
        }
    }

    for (const control of root.querySelectorAll(selector)) update(control);
    // A timer can tick every second. Visit only the changed control or a
    // newly mounted subtree, never rescan the widget on every tick.
    const observer = new MutationObserver(records => {
        // One render may change the same control several times. Translate
        // its final text once (German “Break” becomes the English key “Pause”).
        const changed = new Set();
        for (const {target, addedNodes, attributeName} of records) {
            const element = target.nodeType === Node.TEXT_NODE ? target.parentElement : target;
            if (element?.matches(selector)) {
                if (attributeName) update(element, attributeName);
                else changed.add(element);
            }
            for (const node of addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if (node.matches(selector)) changed.add(node);
                for (const control of node.querySelectorAll(selector)) changed.add(control);
            }
        }
        for (const control of changed) update(control);
        observer.takeRecords();
    });
    observer.observe(root, {subtree: true, childList: true, characterData: true,
        attributeFilter: ["aria-label", "title", "placeholder"]});
    signal.addEventListener("abort", () => observer.disconnect(), {once: true});
}

// Each row follows the English keys directly above it. Only split the two
// rows needed by this tab, and build no dictionary at all for English.
function sectionFor(lang, words) {
    return rows => {
        if (!Object.hasOwn(rows, lang)) return;
        const keys = rows.en.split("|");
        const values = rows[lang].split("|");
        keys.forEach((key, i) => words.set(key, values[i]));
    };
}

// All cards on this page share one dictionary. Widget-only labels are
// populated lazily, so opening a classic tab just translates the launcher.
let current;
function messages(lang) {
    if (current?.lang === lang) return current;
    const words = new Map();
    const section = sectionFor(lang, words);

    section({
        en: "Widgets and dashboards|Dashboard|Dashboards|Widget gallery|Import pack|Appearance|Current|Installed packs|Start from a layout",
        ar_SA: "الأدوات ولوحات التحكم|لوحة التحكم|لوحات التحكم|معرض الأدوات|استيراد حزمة|المظهر|الحالية|الحزم المثبّتة|البدء من تخطيط",
        az: "Vidcetlər və panellər|Panel|Panellər|Vidcet qalereyası|Paketi idxal et|Görünüş|Cari|Quraşdırılmış paketlər|Düzən seçərək başla",
        bn: "উইজেট ও ড্যাশবোর্ড|ড্যাশবোর্ড|ড্যাশবোর্ডসমূহ|উইজেট গ্যালারি|প্যাক আমদানি করুন|দৃশ্যরূপ|বর্তমান|ইনস্টল করা প্যাক|একটি লেআউট দিয়ে শুরু করুন",
        cs: "Widgety a nástěnky|Nástěnka|Nástěnky|Galerie widgetů|Importovat balíček|Vzhled|Aktuální|Nainstalované balíčky|Začít s rozvržením",
        de: "Widgets und Dashboards|Dashboard|Dashboards|Widget-Galerie|Paket importieren|Aussehen|Aktuell|Installierte Pakete|Mit einem Layout beginnen",
        el: "Γραφικά στοιχεία και πίνακες|Πίνακας|Πίνακες|Συλλογή γραφικών στοιχείων|Εισαγωγή πακέτου|Εμφάνιση|Τρέχων|Εγκατεστημένα πακέτα|Έναρξη από διάταξη",
        es: "Widgets y paneles|Panel|Paneles|Galería de widgets|Importar paquete|Apariencia|Actual|Paquetes instalados|Empezar con un diseño",
        fa: "ابزارک‌ها و داشبوردها|داشبورد|داشبوردها|گالری ابزارک‌ها|وارد کردن بسته|ظاهر|فعلی|بسته‌های نصب‌شده|شروع با یک چیدمان",
        fr: "Widgets et tableaux de bord|Tableau de bord|Tableaux de bord|Galerie de widgets|Importer un pack|Apparence|Actuel|Packs installés|Partir d’une disposition",
        hi: "विजेट और डैशबोर्ड|डैशबोर्ड|डैशबोर्ड|विजेट गैलरी|पैक आयात करें|दिखावट|वर्तमान|इंस्टॉल किए गए पैक|लेआउट से शुरू करें",
        hu: "Modulok és irányítópultok|Irányítópult|Irányítópultok|Modulgaléria|Csomag importálása|Megjelenés|Jelenlegi|Telepített csomagok|Kezdés egy elrendezéssel",
        hy: "Վիջեթներ և վահանակներ|Վահանակ|Վահանակներ|Վիջեթների պատկերասրահ|Ներմուծել փաթեթ|Արտաքին տեսք|Ընթացիկ|Տեղադրված փաթեթներ|Սկսել դասավորությունից",
        idn: "Widget dan dasbor|Dasbor|Dasbor|Galeri widget|Impor paket|Tampilan|Saat ini|Paket terpasang|Mulai dari tata letak",
        it: "Widget e bacheche|Bacheca|Bacheche|Galleria dei widget|Importa pacchetto|Aspetto|Attuale|Pacchetti installati|Inizia da un layout",
        ja: "ウィジェットとダッシュボード|ダッシュボード|ダッシュボード一覧|ウィジェットギャラリー|パックをインポート|外観|使用中|インストール済みのパック|レイアウトから始める",
        ko: "위젯 및 대시보드|대시보드|대시보드 목록|위젯 갤러리|팩 가져오기|모양|현재 사용 중|설치된 팩|레이아웃으로 시작",
        mr: "विजेट आणि डॅशबोर्ड|डॅशबोर्ड|डॅशबोर्ड|विजेट गॅलरी|पॅक आयात करा|रंगरूप|सध्याचा|इन्स्टॉल केलेले पॅक|मांडणीपासून सुरुवात करा",
        ne: "विजेट र ड्यासबोर्डहरू|ड्यासबोर्ड|ड्यासबोर्डहरू|विजेट ग्यालरी|प्याक आयात गर्नुहोस्|स्वरूप|हालको|स्थापित प्याकहरू|लेआउटबाट सुरु गर्नुहोस्",
        pl: "Widżety i pulpity|Pulpit|Pulpity|Galeria widżetów|Importuj pakiet|Wygląd|Bieżący|Zainstalowane pakiety|Zacznij od układu",
        pt: "Widgets e painéis|Painel|Painéis|Galeria de widgets|Importar pacote|Aparência|Atual|Pacotes instalados|Começar com um layout",
        ru: "Виджеты и панели|Панель|Панели|Галерея виджетов|Импортировать пакет|Оформление|Текущая|Установленные пакеты|Начать с макета",
        sl: "Gradniki in nadzorne plošče|Nadzorna plošča|Nadzorne plošče|Galerija gradnikov|Uvozi paket|Videz|Trenutna|Nameščeni paketi|Začni s postavitvijo",
        sv: "Widgetar och paneler|Panel|Paneler|Widgetgalleri|Importera paket|Utseende|Aktuell|Installerade paket|Börja med en layout",
        ta: "விட்ஜெட்களும் முகப்புப் பலகைகளும்|முகப்புப் பலகை|முகப்புப் பலகைகள்|விட்ஜெட் தொகுப்பு|தொகுப்பை இறக்குமதி செய்|தோற்றம்|தற்போதையது|நிறுவப்பட்ட தொகுப்புகள்|தளவமைப்பிலிருந்து தொடங்கு",
        th: "วิดเจ็ตและแดชบอร์ด|แดชบอร์ด|แดชบอร์ดทั้งหมด|แกลเลอรีวิดเจ็ต|นำเข้าแพ็ก|ลักษณะที่ปรากฏ|ปัจจุบัน|แพ็กที่ติดตั้งแล้ว|เริ่มจากเค้าโครง",
        tr: "Widget’lar ve panolar|Pano|Panolar|Widget galerisi|Paketi içe aktar|Görünüm|Geçerli|Yüklü paketler|Bir düzenle başla",
        uk: "Віджети та панелі|Панель|Панелі|Галерея віджетів|Імпортувати пакет|Зовнішній вигляд|Поточна|Установлені пакети|Почати з макета",
        ur: "ویجٹ اور ڈیش بورڈز|ڈیش بورڈ|ڈیش بورڈز|ویجٹ گیلری|پیک درآمد کریں|ظاہری شکل|موجودہ|نصب شدہ پیک|لے آؤٹ سے شروع کریں",
        uz: "Vidjetlar va panellar|Panel|Panellar|Vidjetlar galereyasi|Paketni import qilish|Tashqi ko‘rinish|Joriy|O‘rnatilgan paketlar|Joylashuvdan boshlash",
        vi: "Tiện ích và bảng điều khiển|Bảng điều khiển|Các bảng điều khiển|Thư viện tiện ích|Nhập gói|Giao diện|Hiện tại|Gói đã cài đặt|Bắt đầu từ bố cục",
        zh: "小组件和仪表板|仪表板|仪表板列表|小组件库|导入组件包|外观|当前使用|已安装的组件包|从布局开始",
        zh_TW: "小工具與儀表板|儀表板|儀表板清單|小工具庫|匯入套件|外觀|目前使用中|已安裝的套件|從版面配置開始",
    });

    section({
        en: "Edit|Export|Delete|Delete dashboard?|Create dashboard|Install in library|Uninstall pack|Download pack|Add|Back|Cancel|Apply",
        ar_SA: "تعديل|تصدير|حذف|هل تريد حذف لوحة التحكم؟|إنشاء لوحة تحكم|تثبيت في المكتبة|إلغاء تثبيت الحزمة|تنزيل الحزمة|إضافة|رجوع|إلغاء|تطبيق",
        az: "Redaktə et|İxrac et|Sil|Panel silinsin?|Panel yarat|Kitabxanaya quraşdır|Paketi sil|Paketi endir|Əlavə et|Geri|Ləğv et|Tətbiq et",
        bn: "সম্পাদনা করুন|রপ্তানি করুন|মুছুন|ড্যাশবোর্ড মুছবেন?|ড্যাশবোর্ড তৈরি করুন|লাইব্রেরিতে ইনস্টল করুন|প্যাক আনইনস্টল করুন|প্যাক ডাউনলোড করুন|যোগ করুন|ফিরে যান|বাতিল করুন|প্রয়োগ করুন",
        cs: "Upravit|Exportovat|Smazat|Smazat nástěnku?|Vytvořit nástěnku|Nainstalovat do knihovny|Odinstalovat balíček|Stáhnout balíček|Přidat|Zpět|Zrušit|Použít",
        de: "Bearbeiten|Exportieren|Löschen|Dashboard löschen?|Dashboard erstellen|In der Bibliothek installieren|Paket deinstallieren|Paket herunterladen|Hinzufügen|Zurück|Abbrechen|Übernehmen",
        el: "Επεξεργασία|Εξαγωγή|Διαγραφή|Διαγραφή πίνακα;|Δημιουργία πίνακα|Εγκατάσταση στη βιβλιοθήκη|Απεγκατάσταση πακέτου|Λήψη πακέτου|Προσθήκη|Πίσω|Άκυρο|Εφαρμογή",
        es: "Editar|Exportar|Eliminar|¿Eliminar el panel?|Crear panel|Instalar en la biblioteca|Desinstalar paquete|Descargar paquete|Añadir|Volver|Cancelar|Aplicar",
        fa: "ویرایش|خروجی گرفتن|حذف|داشبورد حذف شود؟|ایجاد داشبورد|نصب در کتابخانه|حذف بسته|دانلود بسته|افزودن|بازگشت|لغو|اعمال",
        fr: "Modifier|Exporter|Supprimer|Supprimer le tableau de bord ?|Créer un tableau de bord|Installer dans la bibliothèque|Désinstaller le pack|Télécharger le pack|Ajouter|Retour|Annuler|Appliquer",
        hi: "संपादित करें|निर्यात करें|हटाएँ|डैशबोर्ड हटाएँ?|डैशबोर्ड बनाएँ|लाइब्रेरी में इंस्टॉल करें|पैक अनइंस्टॉल करें|पैक डाउनलोड करें|जोड़ें|वापस|रद्द करें|लागू करें",
        hu: "Szerkesztés|Exportálás|Törlés|Törli az irányítópultot?|Irányítópult létrehozása|Telepítés a könyvtárba|Csomag eltávolítása|Csomag letöltése|Hozzáadás|Vissza|Mégse|Alkalmaz",
        hy: "Խմբագրել|Արտահանել|Ջնջել|Ջնջե՞լ վահանակը|Ստեղծել վահանակ|Տեղադրել գրադարանում|Հեռացնել փաթեթը|Ներբեռնել փաթեթը|Ավելացնել|Հետ|Չեղարկել|Կիրառել",
        idn: "Edit|Ekspor|Hapus|Hapus dasbor?|Buat dasbor|Pasang di pustaka|Copot paket|Unduh paket|Tambahkan|Kembali|Batalkan|Terapkan",
        it: "Modifica|Esporta|Elimina|Eliminare la bacheca?|Crea bacheca|Installa nella raccolta|Disinstalla pacchetto|Scarica pacchetto|Aggiungi|Indietro|Annulla|Applica",
        ja: "編集|エクスポート|削除|ダッシュボードを削除しますか？|ダッシュボードを作成|ライブラリにインストール|パックをアンインストール|パックをダウンロード|追加|戻る|キャンセル|適用",
        ko: "편집|내보내기|삭제|대시보드를 삭제할까요?|대시보드 만들기|라이브러리에 설치|팩 제거|팩 다운로드|추가|뒤로|취소|적용",
        mr: "संपादित करा|निर्यात करा|हटवा|डॅशबोर्ड हटवायचा का?|डॅशबोर्ड तयार करा|लायब्ररीत इन्स्टॉल करा|पॅक अनइन्स्टॉल करा|पॅक डाउनलोड करा|जोडा|मागे|रद्द करा|लागू करा",
        ne: "सम्पादन गर्नुहोस्|निर्यात गर्नुहोस्|मेटाउनुहोस्|ड्यासबोर्ड मेटाउने हो?|ड्यासबोर्ड बनाउनुहोस्|लाइब्रेरीमा स्थापना गर्नुहोस्|प्याक हटाउनुहोस्|प्याक डाउनलोड गर्नुहोस्|थप्नुहोस्|पछाडि|रद्द गर्नुहोस्|लागू गर्नुहोस्",
        pl: "Edytuj|Eksportuj|Usuń|Usunąć pulpit?|Utwórz pulpit|Zainstaluj w bibliotece|Odinstaluj pakiet|Pobierz pakiet|Dodaj|Wstecz|Anuluj|Zastosuj",
        pt: "Editar|Exportar|Excluir|Excluir painel?|Criar painel|Instalar na biblioteca|Desinstalar pacote|Baixar pacote|Adicionar|Voltar|Cancelar|Aplicar",
        ru: "Изменить|Экспортировать|Удалить|Удалить панель?|Создать панель|Установить в библиотеку|Удалить пакет|Скачать пакет|Добавить|Назад|Отмена|Применить",
        sl: "Uredi|Izvozi|Izbriši|Izbrišem nadzorno ploščo?|Ustvari nadzorno ploščo|Namesti v knjižnico|Odstrani paket|Prenesi paket|Dodaj|Nazaj|Prekliči|Uporabi",
        sv: "Redigera|Exportera|Ta bort|Ta bort panelen?|Skapa panel|Installera i biblioteket|Avinstallera paket|Ladda ned paket|Lägg till|Tillbaka|Avbryt|Tillämpa",
        ta: "திருத்து|ஏற்றுமதி செய்|நீக்கு|முகப்புப் பலகையை நீக்கவா?|முகப்புப் பலகையை உருவாக்கு|நூலகத்தில் நிறுவு|தொகுப்பை நீக்கு|தொகுப்பைப் பதிவிறக்கு|சேர்|பின்செல்|ரத்துசெய்|பயன்படுத்து",
        th: "แก้ไข|ส่งออก|ลบ|ลบแดชบอร์ดไหม|สร้างแดชบอร์ด|ติดตั้งในคลัง|ถอนการติดตั้งแพ็ก|ดาวน์โหลดแพ็ก|เพิ่ม|ย้อนกลับ|ยกเลิก|นำไปใช้",
        tr: "Düzenle|Dışa aktar|Sil|Pano silinsin mi?|Pano oluştur|Kitaplığa yükle|Paketi kaldır|Paketi indir|Ekle|Geri|İptal|Uygula",
        uk: "Редагувати|Експортувати|Видалити|Видалити панель?|Створити панель|Установити в бібліотеку|Видалити пакет|Завантажити пакет|Додати|Назад|Скасувати|Застосувати",
        ur: "ترمیم کریں|برآمد کریں|حذف کریں|ڈیش بورڈ حذف کریں؟|ڈیش بورڈ بنائیں|لائبریری میں نصب کریں|پیک ہٹائیں|پیک ڈاؤن لوڈ کریں|شامل کریں|واپس|منسوخ کریں|لاگو کریں",
        uz: "Tahrirlash|Eksport qilish|O‘chirish|Panel o‘chirilsinmi?|Panel yaratish|Kutubxonaga o‘rnatish|Paketni olib tashlash|Paketni yuklab olish|Qo‘shish|Orqaga|Bekor qilish|Qo‘llash",
        vi: "Chỉnh sửa|Xuất|Xóa|Xóa bảng điều khiển?|Tạo bảng điều khiển|Cài vào thư viện|Gỡ cài đặt gói|Tải gói xuống|Thêm|Quay lại|Hủy|Áp dụng",
        zh: "编辑|导出|删除|删除仪表板？|创建仪表板|安装到库|卸载组件包|下载组件包|添加|返回|取消|应用",
        zh_TW: "編輯|匯出|刪除|要刪除儀表板嗎？|建立儀表板|安裝至資料庫|解除安裝套件|下載套件|新增|返回|取消|套用",
    });

    section({
        en: "Switch dashboard|Edit layout|Layout settings|Undo|Redo|＋ Widget|＋ Widgets|＋ Add a widget|Dashboard name|Typeface|Spacing",
        ar_SA: "تبديل لوحة التحكم|تعديل التخطيط|إعدادات التخطيط|تراجع|إعادة|＋ أداة|＋ أدوات|＋ إضافة أداة|اسم لوحة التحكم|الخط|التباعد",
        az: "Paneli dəyiş|Düzəni redaktə et|Düzən ayarları|Geri al|Təkrarla|＋ Vidcet|＋ Vidcetlər|＋ Vidcet əlavə et|Panelin adı|Şrift|Aralıq",
        bn: "ড্যাশবোর্ড বদলান|লেআউট সম্পাদনা করুন|লেআউটের সেটিংস|পূর্বাবস্থায় ফেরান|আবার করুন|＋ উইজেট|＋ উইজেট|＋ উইজেট যোগ করুন|ড্যাশবোর্ডের নাম|ফন্ট|ব্যবধান",
        cs: "Přepnout nástěnku|Upravit rozvržení|Nastavení rozvržení|Zpět|Znovu|＋ Widget|＋ Widgety|＋ Přidat widget|Název nástěnky|Písmo|Rozestupy",
        de: "Dashboard wechseln|Layout bearbeiten|Layout-Einstellungen|Rückgängig|Wiederholen|＋ Widget|＋ Widgets|＋ Widget hinzufügen|Dashboard-Name|Schriftart|Abstand",
        el: "Αλλαγή πίνακα|Επεξεργασία διάταξης|Ρυθμίσεις διάταξης|Αναίρεση|Επανάληψη|＋ Στοιχείο|＋ Στοιχεία|＋ Προσθήκη στοιχείου|Όνομα πίνακα|Γραμματοσειρά|Απόσταση",
        es: "Cambiar de panel|Editar diseño|Ajustes de diseño|Deshacer|Rehacer|＋ Widget|＋ Widgets|＋ Añadir un widget|Nombre del panel|Tipografía|Espaciado",
        fa: "تغییر داشبورد|ویرایش چیدمان|تنظیمات چیدمان|واگرد|انجام دوباره|＋ ابزارک|＋ ابزارک‌ها|＋ افزودن ابزارک|نام داشبورد|قلم|فاصله",
        fr: "Changer de tableau de bord|Modifier la disposition|Paramètres de disposition|Annuler|Rétablir|＋ Widget|＋ Widgets|＋ Ajouter un widget|Nom du tableau de bord|Police|Espacement",
        hi: "डैशबोर्ड बदलें|लेआउट संपादित करें|लेआउट सेटिंग|पूर्ववत करें|फिर से करें|＋ विजेट|＋ विजेट|＋ विजेट जोड़ें|डैशबोर्ड का नाम|फ़ॉन्ट|अंतर",
        hu: "Irányítópult váltása|Elrendezés szerkesztése|Elrendezés beállításai|Visszavonás|Újra|＋ Modul|＋ Modulok|＋ Modul hozzáadása|Irányítópult neve|Betűtípus|Térköz",
        hy: "Փոխել վահանակը|Խմբագրել դասավորությունը|Դասավորության կարգավորումներ|Հետարկել|Կրկնել|＋ Վիջեթ|＋ Վիջեթներ|＋ Ավելացնել վիջեթ|Վահանակի անունը|Տառատեսակ|Միջակայք",
        idn: "Ganti dasbor|Edit tata letak|Setelan tata letak|Urungkan|Ulangi|＋ Widget|＋ Widget|＋ Tambahkan widget|Nama dasbor|Jenis huruf|Jarak",
        it: "Cambia bacheca|Modifica layout|Impostazioni layout|Annulla modifica|Ripeti|＋ Widget|＋ Widget|＋ Aggiungi un widget|Nome bacheca|Carattere|Spaziatura",
        ja: "ダッシュボードを切り替え|レイアウトを編集|レイアウト設定|元に戻す|やり直す|＋ ウィジェット|＋ ウィジェット|＋ ウィジェットを追加|ダッシュボード名|フォント|間隔",
        ko: "대시보드 전환|레이아웃 편집|레이아웃 설정|실행 취소|다시 실행|＋ 위젯|＋ 위젯|＋ 위젯 추가|대시보드 이름|글꼴|간격",
        mr: "डॅशबोर्ड बदला|मांडणी संपादित करा|मांडणीची सेटिंग्ज|पूर्ववत करा|पुन्हा करा|＋ विजेट|＋ विजेट|＋ विजेट जोडा|डॅशबोर्डचे नाव|फॉन्ट|अंतर",
        ne: "ड्यासबोर्ड बदल्नुहोस्|लेआउट सम्पादन गर्नुहोस्|लेआउट सेटिङ|पूर्ववत् गर्नुहोस्|फेरि गर्नुहोस्|＋ विजेट|＋ विजेटहरू|＋ विजेट थप्नुहोस्|ड्यासबोर्डको नाम|फन्ट|अन्तर",
        pl: "Przełącz pulpit|Edytuj układ|Ustawienia układu|Cofnij|Ponów|＋ Widżet|＋ Widżety|＋ Dodaj widżet|Nazwa pulpitu|Krój pisma|Odstępy",
        pt: "Trocar de painel|Editar layout|Configurações de layout|Desfazer|Refazer|＋ Widget|＋ Widgets|＋ Adicionar widget|Nome do painel|Fonte|Espaçamento",
        ru: "Сменить панель|Изменить макет|Настройки макета|Отменить действие|Повторить|＋ Виджет|＋ Виджеты|＋ Добавить виджет|Название панели|Шрифт|Интервал",
        sl: "Preklopi nadzorno ploščo|Uredi postavitev|Nastavitve postavitve|Razveljavi|Uveljavi|＋ Gradnik|＋ Gradniki|＋ Dodaj gradnik|Ime nadzorne plošče|Pisava|Razmik",
        sv: "Byt panel|Redigera layout|Layoutinställningar|Ångra|Gör om|＋ Widget|＋ Widgetar|＋ Lägg till en widget|Panelnamn|Typsnitt|Avstånd",
        ta: "முகப்புப் பலகையை மாற்று|தளவமைப்பைத் திருத்து|தளவமைப்பு அமைப்புகள்|செயல்தவிர்|மீண்டும் செய்|＋ விட்ஜெட்|＋ விட்ஜெட்கள்|＋ விட்ஜெட்டைச் சேர்|முகப்புப் பலகைப் பெயர்|எழுத்துரு|இடைவெளி",
        th: "สลับแดชบอร์ด|แก้ไขเค้าโครง|การตั้งค่าเค้าโครง|เลิกทำ|ทำซ้ำ|＋ วิดเจ็ต|＋ วิดเจ็ต|＋ เพิ่มวิดเจ็ต|ชื่อแดชบอร์ด|แบบอักษร|ระยะห่าง",
        tr: "Pano değiştir|Düzeni düzenle|Düzen ayarları|Geri al|Yinele|＋ Widget|＋ Widget’lar|＋ Widget ekle|Pano adı|Yazı tipi|Aralık",
        uk: "Змінити панель|Редагувати макет|Налаштування макета|Скасувати дію|Повторити|＋ Віджет|＋ Віджети|＋ Додати віджет|Назва панелі|Шрифт|Інтервал",
        ur: "ڈیش بورڈ بدلیں|لے آؤٹ میں ترمیم کریں|لے آؤٹ کی ترتیبات|کالعدم کریں|دوبارہ کریں|＋ ویجٹ|＋ ویجٹ|＋ ویجٹ شامل کریں|ڈیش بورڈ کا نام|فونٹ|فاصلہ",
        uz: "Panelni almashtirish|Joylashuvni tahrirlash|Joylashuv sozlamalari|Bekor qilish|Qaytarish|＋ Vidjet|＋ Vidjetlar|＋ Vidjet qo‘shish|Panel nomi|Shrift|Oraliq",
        vi: "Chuyển bảng điều khiển|Chỉnh sửa bố cục|Cài đặt bố cục|Hoàn tác|Làm lại|＋ Tiện ích|＋ Tiện ích|＋ Thêm tiện ích|Tên bảng điều khiển|Phông chữ|Khoảng cách",
        zh: "切换仪表板|编辑布局|布局设置|撤销|重做|＋ 小组件|＋ 小组件|＋ 添加小组件|仪表板名称|字体|间距",
        zh_TW: "切換儀表板|編輯版面配置|版面配置設定|復原|重做|＋ 小工具|＋ 小工具|＋ 新增小工具|儀表板名稱|字型|間距",
    });

    section({
        en: "Search widgets|Category|All categories|Productivity|Essentials|Connected|Developer|Personal|No matching widgets.",
        ar_SA: "البحث عن الأدوات|الفئة|كل الفئات|الإنتاجية|الأساسيات|متصلة بالإنترنت|للمطورين|شخصية|لا توجد أدوات مطابقة.",
        az: "Vidcet axtar|Kateqoriya|Bütün kateqoriyalar|Məhsuldarlıq|Əsaslar|Onlayn|Tərtibatçı|Şəxsi|Uyğun vidcet tapılmadı.",
        bn: "উইজেট খুঁজুন|বিভাগ|সব বিভাগ|উৎপাদনশীলতা|প্রয়োজনীয়|অনলাইন|ডেভেলপার|ব্যক্তিগত|কোনো উইজেট মেলেনি।",
        cs: "Hledat widgety|Kategorie|Všechny kategorie|Produktivita|Základní|Online|Vývojářské|Osobní|Žádný odpovídající widget.",
        de: "Widgets suchen|Kategorie|Alle Kategorien|Produktivität|Grundlagen|Online|Entwicklung|Persönlich|Keine passenden Widgets.",
        el: "Αναζήτηση γραφικών στοιχείων|Κατηγορία|Όλες οι κατηγορίες|Παραγωγικότητα|Βασικά|Διαδικτυακά|Ανάπτυξη|Προσωπικά|Δεν βρέθηκαν αντίστοιχα στοιχεία.",
        es: "Buscar widgets|Categoría|Todas las categorías|Productividad|Básicos|En línea|Desarrollo|Personal|No hay widgets que coincidan.",
        fa: "جستجوی ابزارک‌ها|دسته‌بندی|همهٔ دسته‌ها|بهره‌وری|ضروری|آنلاین|توسعه‌دهنده|شخصی|ابزارک مطابقی پیدا نشد.",
        fr: "Rechercher des widgets|Catégorie|Toutes les catégories|Productivité|Essentiels|En ligne|Développement|Personnel|Aucun widget correspondant.",
        hi: "विजेट खोजें|श्रेणी|सभी श्रेणियाँ|उत्पादकता|ज़रूरी|ऑनलाइन|डेवलपर|निजी|कोई मिलता-जुलता विजेट नहीं मिला।",
        hu: "Modulok keresése|Kategória|Minden kategória|Hatékonyság|Alapvető|Online|Fejlesztői|Személyes|Nincs megfelelő modul.",
        hy: "Որոնել վիջեթներ|Կատեգորիա|Բոլոր կատեգորիաները|Արդյունավետություն|Հիմնական|Առցանց|Մշակում|Անձնական|Համապատասխան վիջեթներ չկան։",
        idn: "Cari widget|Kategori|Semua kategori|Produktivitas|Utama|Daring|Pengembang|Pribadi|Tidak ada widget yang cocok.",
        it: "Cerca widget|Categoria|Tutte le categorie|Produttività|Essenziali|Online|Sviluppo|Personali|Nessun widget corrispondente.",
        ja: "ウィジェットを検索|カテゴリ|すべてのカテゴリ|仕事効率化|基本|オンライン|開発者向け|パーソナル|一致するウィジェットはありません。",
        ko: "위젯 검색|카테고리|모든 카테고리|생산성|기본|온라인|개발자|개인|일치하는 위젯이 없습니다.",
        mr: "विजेट शोधा|श्रेणी|सर्व श्रेणी|उत्पादकता|आवश्यक|ऑनलाइन|डेव्हलपर|वैयक्तिक|जुळणारे विजेट सापडले नाहीत.",
        ne: "विजेट खोज्नुहोस्|श्रेणी|सबै श्रेणी|उत्पादकता|आवश्यक|अनलाइन|विकासकर्ता|व्यक्तिगत|मिल्ने विजेट भेटिएन।",
        pl: "Szukaj widżetów|Kategoria|Wszystkie kategorie|Produktywność|Podstawowe|Online|Programowanie|Osobiste|Brak pasujących widżetów.",
        pt: "Pesquisar widgets|Categoria|Todas as categorias|Produtividade|Essenciais|Online|Desenvolvimento|Pessoal|Nenhum widget encontrado.",
        ru: "Поиск виджетов|Категория|Все категории|Продуктивность|Основное|Онлайн|Разработка|Личное|Подходящих виджетов нет.",
        sl: "Poišči gradnike|Kategorija|Vse kategorije|Storilnost|Osnovno|Spletno|Razvoj|Osebno|Ni ustreznih gradnikov.",
        sv: "Sök efter widgetar|Kategori|Alla kategorier|Produktivitet|Grunder|Online|Utveckling|Personligt|Inga matchande widgetar.",
        ta: "விட்ஜெட்களைத் தேடு|வகை|அனைத்து வகைகளும்|உற்பத்தித்திறன்|அடிப்படைகள்|இணையம்|நிரலாக்கம்|தனிப்பட்டவை|பொருந்தும் விட்ஜெட்கள் இல்லை.",
        th: "ค้นหาวิดเจ็ต|หมวดหมู่|ทุกหมวดหมู่|ประสิทธิภาพการทำงาน|พื้นฐาน|ออนไลน์|นักพัฒนา|ส่วนตัว|ไม่พบวิดเจ็ตที่ตรงกัน",
        tr: "Widget ara|Kategori|Tüm kategoriler|Üretkenlik|Temel|Çevrimiçi|Geliştirici|Kişisel|Eşleşen widget bulunamadı.",
        uk: "Пошук віджетів|Категорія|Усі категорії|Продуктивність|Основні|Онлайн|Розробка|Особисті|Відповідних віджетів немає.",
        ur: "ویجٹ تلاش کریں|زمرہ|تمام زمرے|پیداواری صلاحیت|بنیادی|آن لائن|ڈویلپر|ذاتی|کوئی مماثل ویجٹ نہیں ملا۔",
        uz: "Vidjetlarni qidirish|Turkum|Barcha turkumlar|Unumdorlik|Asosiy|Onlayn|Dasturchi|Shaxsiy|Mos vidjetlar topilmadi.",
        vi: "Tìm tiện ích|Danh mục|Tất cả danh mục|Năng suất|Thiết yếu|Trực tuyến|Lập trình|Cá nhân|Không có tiện ích phù hợp.",
        zh: "搜索小组件|类别|所有类别|效率|基础|联网|开发者|个人|没有匹配的小组件。",
        zh_TW: "搜尋小工具|類別|所有類別|生產力|基本|連線|開發人員|個人|找不到符合的小工具。",
    });

    section({
        en: "Columns|Rows|Corner radius|Opacity|Background blur|Move earlier|Move later|Duplicate|Remove",
        ar_SA: "الأعمدة|الصفوف|استدارة الزوايا|العتامة|تمويه الخلفية|نقل إلى موضع سابق|نقل إلى موضع لاحق|تكرار|إزالة",
        az: "Sütunlar|Sətirlər|Künc radiusu|Qeyri-şəffaflıq|Fon bulanıqlığı|Əvvələ çək|Sonraya çək|Surətini yarat|Sil",
        bn: "কলাম|সারি|কোণের ব্যাসার্ধ|অস্বচ্ছতা|পটভূমির ঝাপসাভাব|আগে সরান|পরে সরান|অনুলিপি তৈরি করুন|সরান",
        cs: "Sloupce|Řádky|Poloměr rohů|Krytí|Rozostření pozadí|Posunout dopředu|Posunout dozadu|Duplikovat|Odebrat",
        de: "Spalten|Zeilen|Eckenradius|Deckkraft|Hintergrundunschärfe|Nach vorne|Nach hinten|Duplizieren|Entfernen",
        el: "Στήλες|Γραμμές|Ακτίνα γωνιών|Αδιαφάνεια|Θόλωση φόντου|Μετακίνηση νωρίτερα|Μετακίνηση αργότερα|Αντιγραφή|Αφαίρεση",
        es: "Columnas|Filas|Radio de las esquinas|Opacidad|Desenfoque del fondo|Mover antes|Mover después|Duplicar|Quitar",
        fa: "ستون‌ها|ردیف‌ها|شعاع گوشه‌ها|کدری|محوشدگی پس‌زمینه|انتقال به قبل|انتقال به بعد|ایجاد کپی|حذف",
        fr: "Colonnes|Lignes|Rayon des angles|Opacité|Flou d’arrière-plan|Avancer|Reculer|Dupliquer|Retirer",
        hi: "कॉलम|पंक्तियाँ|कोनों की त्रिज्या|अपारदर्शिता|पृष्ठभूमि का धुंधलापन|पहले ले जाएँ|बाद में ले जाएँ|कॉपी बनाएँ|हटाएँ",
        hu: "Oszlopok|Sorok|Saroksugár|Átlátszatlanság|Háttér elmosása|Előrébb|Hátrébb|Másolás|Eltávolítás",
        hy: "Սյունակներ|Տողեր|Անկյունների շառավիղ|Անթափանցիկություն|Ֆոնի լղոզում|Տեղափոխել առաջ|Տեղափոխել հետ|Կրկնօրինակել|Հեռացնել",
        idn: "Kolom|Baris|Radius sudut|Opasitas|Keburaman latar|Geser ke awal|Geser ke akhir|Gandakan|Hapus",
        it: "Colonne|Righe|Raggio degli angoli|Opacità|Sfocatura sfondo|Sposta prima|Sposta dopo|Duplica|Rimuovi",
        ja: "列数|行数|角の丸み|不透明度|背景のぼかし|前に移動|後ろに移動|複製|削除",
        ko: "열|행|모서리 반경|불투명도|배경 흐림|앞으로 이동|뒤로 이동|복제|제거",
        mr: "स्तंभ|ओळी|कोपऱ्यांची त्रिज्या|अपारदर्शकता|पार्श्वभूमीचा अस्पष्टपणा|आधी हलवा|नंतर हलवा|प्रत तयार करा|काढा",
        ne: "स्तम्भहरू|पङ्क्तिहरू|कुनाको त्रिज्या|अपारदर्शिता|पृष्ठभूमिको धमिलोपन|अगाडि सार्नुहोस्|पछाडि सार्नुहोस्|प्रतिलिपि बनाउनुहोस्|हटाउनुहोस्",
        pl: "Kolumny|Wiersze|Promień narożników|Krycie|Rozmycie tła|Przesuń wcześniej|Przesuń później|Duplikuj|Usuń",
        pt: "Colunas|Linhas|Raio dos cantos|Opacidade|Desfoque do fundo|Mover para antes|Mover para depois|Duplicar|Remover",
        ru: "Столбцы|Строки|Радиус углов|Непрозрачность|Размытие фона|Переместить раньше|Переместить позже|Дублировать|Убрать",
        sl: "Stolpci|Vrstice|Polmer vogalov|Neprosojnost|Zameglitev ozadja|Premakni naprej|Premakni nazaj|Podvoji|Odstrani",
        sv: "Kolumner|Rader|Hörnradie|Opacitet|Bakgrundsoskärpa|Flytta tidigare|Flytta senare|Duplicera|Ta bort",
        ta: "நெடுவரிசைகள்|வரிசைகள்|மூலை ஆரம்|ஒளிபுகாமை|பின்னணி மங்கல்|முன்னே நகர்த்து|பின்னே நகர்த்து|நகலெடு|அகற்று",
        th: "คอลัมน์|แถว|รัศมีมุม|ความทึบ|เบลอพื้นหลัง|ย้ายไปก่อนหน้า|ย้ายไปถัดไป|ทำสำเนา|นำออก",
        tr: "Sütunlar|Satırlar|Köşe yarıçapı|Opaklık|Arka plan bulanıklığı|Öne taşı|Arkaya taşı|Çoğalt|Kaldır",
        uk: "Стовпці|Рядки|Радіус кутів|Непрозорість|Розмиття тла|Перемістити раніше|Перемістити пізніше|Дублювати|Прибрати",
        ur: "کالم|قطاریں|کونوں کا رداس|غیر شفافیت|پس منظر کا دھندلاپن|پہلے لے جائیں|بعد میں لے جائیں|نقل بنائیں|ہٹائیں",
        uz: "Ustunlar|Qatorlar|Burchak radiusi|Noshaffoflik|Fonni xiralashtirish|Oldinga surish|Orqaga surish|Nusxalash|Olib tashlash",
        vi: "Cột|Hàng|Bán kính góc|Độ đục|Làm mờ nền|Di chuyển lên trước|Di chuyển ra sau|Nhân bản|Xóa",
        zh: "列数|行数|圆角半径|不透明度|背景模糊|前移|后移|创建副本|移除",
        zh_TW: "欄數|列數|圓角半徑|不透明度|背景模糊|向前移動|向後移動|製作副本|移除",
    });

    section({
        en: "Add {}|Add {} from {pack}|Download {} pack|Customize {}|Move {} with arrow keys|Resize {} with arrow keys",
        ar_SA: "إضافة {}|إضافة {} من {pack}|تنزيل حزمة {}|تخصيص {}|نقل {} بمفاتيح الأسهم|تغيير حجم {} بمفاتيح الأسهم",
        az: "{} əlavə et|{pack} paketindən {} əlavə et|{} paketini endir|{} fərdiləşdir|Ox düymələri ilə {} vidcetini daşı|Ox düymələri ilə {} vidcetinin ölçüsünü dəyiş",
        bn: "{} যোগ করুন|{pack} থেকে {} যোগ করুন|{} প্যাক ডাউনলোড করুন|{} কাস্টমাইজ করুন|তীরচিহ্নের কী দিয়ে {} সরান|তীরচিহ্নের কী দিয়ে {}-এর আকার বদলান",
        cs: "Přidat {}|Přidat {} z balíčku {pack}|Stáhnout balíček {}|Přizpůsobit {}|Přesunout {} pomocí šipek|Změnit velikost {} pomocí šipek",
        de: "{} hinzufügen|{} aus {pack} hinzufügen|Paket „{}“ herunterladen|{} anpassen|{} mit den Pfeiltasten verschieben|Größe von {} mit den Pfeiltasten ändern",
        el: "Προσθήκη {}|Προσθήκη {} από {pack}|Λήψη πακέτου {}|Προσαρμογή {}|Μετακίνηση {} με τα βέλη|Αλλαγή μεγέθους {} με τα βέλη",
        es: "Añadir {}|Añadir {} de {pack}|Descargar paquete de {}|Personalizar {}|Mover {} con las flechas|Cambiar el tamaño de {} con las flechas",
        fa: "افزودن {}|افزودن {} از {pack}|دانلود بستهٔ {}|سفارشی‌سازی {}|جابجایی {} با کلیدهای جهت‌دار|تغییر اندازهٔ {} با کلیدهای جهت‌دار",
        fr: "Ajouter {}|Ajouter {} depuis {pack}|Télécharger le pack {}|Personnaliser {}|Déplacer {} avec les flèches|Redimensionner {} avec les flèches",
        hi: "{} जोड़ें|{pack} से {} जोड़ें|{} पैक डाउनलोड करें|{} को पसंद के मुताबिक बनाएँ|तीर वाली कुंजियों से {} को ले जाएँ|तीर वाली कुंजियों से {} का आकार बदलें",
        hu: "{} hozzáadása|{} hozzáadása innen: {pack}|{} csomag letöltése|{} testreszabása|{} mozgatása a nyílbillentyűkkel|{} átméretezése a nyílbillentyűkkel",
        hy: "Ավելացնել {}|Ավելացնել {}՝ {pack} փաթեթից|Ներբեռնել {} փաթեթը|Անհատականացնել {}|Սլաքներով տեղափոխել {}|Սլաքներով փոխել {} վիջեթի չափը",
        idn: "Tambahkan {}|Tambahkan {} dari {pack}|Unduh paket {}|Sesuaikan {}|Pindahkan {} dengan tombol panah|Ubah ukuran {} dengan tombol panah",
        it: "Aggiungi {}|Aggiungi {} da {pack}|Scarica pacchetto {}|Personalizza {}|Sposta {} con i tasti freccia|Ridimensiona {} con i tasti freccia",
        ja: "{}を追加|{pack} から{}を追加|{}パックをダウンロード|{}をカスタマイズ|矢印キーで{}を移動|矢印キーで{}のサイズを変更",
        ko: "{} 추가|{pack}에서 {} 추가|{} 팩 다운로드|{} 맞춤설정|방향키로 {} 이동|방향키로 {} 크기 조절",
        mr: "{} जोडा|{pack} मधून {} जोडा|{} पॅक डाउनलोड करा|{} सानुकूलित करा|बाण कळांनी {} हलवा|बाण कळांनी {} चा आकार बदला",
        ne: "{} थप्नुहोस्|{pack} बाट {} थप्नुहोस्|{} प्याक डाउनलोड गर्नुहोस्|{} अनुकूलित गर्नुहोस्|तीर कुञ्जीले {} सार्नुहोस्|तीर कुञ्जीले {} को आकार बदल्नुहोस्",
        pl: "Dodaj {}|Dodaj {} z pakietu {pack}|Pobierz pakiet {}|Dostosuj {}|Przenieś {} za pomocą strzałek|Zmień rozmiar {} za pomocą strzałek",
        pt: "Adicionar {}|Adicionar {} de {pack}|Baixar pacote de {}|Personalizar {}|Mover {} com as setas|Redimensionar {} com as setas",
        ru: "Добавить «{}»|Добавить «{}» из «{pack}»|Скачать пакет «{}»|Настроить «{}»|Переместить «{}» клавишами со стрелками|Изменить размер «{}» клавишами со стрелками",
        sl: "Dodaj {}|Dodaj {} iz paketa {pack}|Prenesi paket {}|Prilagodi {}|Premakni {} s puščičnimi tipkami|Spremeni velikost {} s puščičnimi tipkami",
        sv: "Lägg till {}|Lägg till {} från {pack}|Ladda ned paketet {}|Anpassa {}|Flytta {} med piltangenterna|Ändra storlek på {} med piltangenterna",
        ta: "{} சேர்|{pack} இலிருந்து {} சேர்|{} தொகுப்பைப் பதிவிறக்கு|{} தனிப்பயனாக்கு|அம்புக்குறி விசைகளால் {} நகர்த்து|அம்புக்குறி விசைகளால் {} அளவை மாற்று",
        th: "เพิ่ม{}|เพิ่ม{}จาก {pack}|ดาวน์โหลดแพ็ก{}|ปรับแต่ง{}|ย้าย{}ด้วยปุ่มลูกศร|ปรับขนาด{}ด้วยปุ่มลูกศร",
        tr: "{} ekle|{pack} paketinden {} ekle|{} paketini indir|{} özelleştir|{} öğesini ok tuşlarıyla taşı|{} boyutunu ok tuşlarıyla değiştir",
        uk: "Додати «{}»|Додати «{}» з пакета «{pack}»|Завантажити пакет «{}»|Налаштувати «{}»|Перемістити «{}» клавішами зі стрілками|Змінити розмір «{}» клавішами зі стрілками",
        ur: "{} شامل کریں|{pack} سے {} شامل کریں|{} پیک ڈاؤن لوڈ کریں|{} حسب ضرورت بنائیں|تیر والے بٹنوں سے {} منتقل کریں|تیر والے بٹنوں سے {} کا سائز بدلیں",
        uz: "{} qo‘shish|{pack} paketidan {} qo‘shish|{} paketini yuklab olish|{} vidjetini sozlash|{} vidjetini yo‘nalish tugmalari bilan surish|{} o‘lchamini yo‘nalish tugmalari bilan o‘zgartirish",
        vi: "Thêm {}|Thêm {} từ {pack}|Tải gói {} xuống|Tùy chỉnh {}|Di chuyển {} bằng phím mũi tên|Đổi kích thước {} bằng phím mũi tên",
        zh: "添加{}|从“{pack}”添加{}|下载{}组件包|自定义{}|使用方向键移动{}|使用方向键调整{}的大小",
        zh_TW: "新增{}|從「{pack}」新增{}|下載{}套件|自訂{}|使用方向鍵移動{}|使用方向鍵調整{}的大小",
    });

    section({
        en: "Today|Quick notes|Calendar|Focus timer|Countdown|Habits|World clock|Weather|Calculator|Unit converter|Battery|Year progress",
        ar_SA: "اليوم|ملاحظات سريعة|التقويم|مؤقّت التركيز|العد التنازلي|العادات|الساعة العالمية|الطقس|الآلة الحاسبة|محوّل الوحدات|البطارية|تقدّم السنة",
        az: "Bu gün|Qısa qeydlər|Təqvim|Fokus taymeri|Geri sayım|Vərdişlər|Dünya saatı|Hava|Kalkulyator|Vahid çeviricisi|Batareya|İlin gedişi",
        bn: "আজ|দ্রুত নোট|ক্যালেন্ডার|মনোযোগের টাইমার|কাউন্টডাউন|অভ্যাস|বিশ্বঘড়ি|আবহাওয়া|ক্যালকুলেটর|একক রূপান্তর|ব্যাটারি|বছরের অগ্রগতি",
        cs: "Dnes|Rychlé poznámky|Kalendář|Časovač soustředění|Odpočet|Návyky|Světový čas|Počasí|Kalkulačka|Převod jednotek|Baterie|Průběh roku",
        de: "Heute|Kurznotizen|Kalender|Fokus-Timer|Countdown|Gewohnheiten|Weltzeituhr|Wetter|Rechner|Einheitenrechner|Akku|Jahresfortschritt",
        el: "Σήμερα|Γρήγορες σημειώσεις|Ημερολόγιο|Χρονόμετρο συγκέντρωσης|Αντίστροφη μέτρηση|Συνήθειες|Παγκόσμιο ρολόι|Καιρός|Αριθμομηχανή|Μετατροπή μονάδων|Μπαταρία|Πρόοδος έτους",
        es: "Hoy|Notas rápidas|Calendario|Temporizador de concentración|Cuenta atrás|Hábitos|Reloj mundial|Clima|Calculadora|Conversor de unidades|Batería|Progreso del año",
        fa: "امروز|یادداشت سریع|تقویم|زمان‌سنج تمرکز|شمارش معکوس|عادت‌ها|ساعت جهانی|آب‌وهوا|ماشین حساب|تبدیل واحد|باتری|پیشرفت سال",
        fr: "Aujourd’hui|Notes rapides|Calendrier|Minuteur de concentration|Compte à rebours|Habitudes|Horloge mondiale|Météo|Calculatrice|Convertisseur d’unités|Batterie|Progression de l’année",
        hi: "आज|त्वरित नोट्स|कैलेंडर|फ़ोकस टाइमर|उलटी गिनती|आदतें|विश्व घड़ी|मौसम|कैलकुलेटर|इकाई परिवर्तक|बैटरी|वर्ष की प्रगति",
        hu: "Ma|Gyors jegyzetek|Naptár|Fókuszidőzítő|Visszaszámlálás|Szokások|Világóra|Időjárás|Számológép|Mértékegységváltó|Akkumulátor|Az év előrehaladása",
        hy: "Այսօր|Արագ նշումներ|Օրացույց|Կենտրոնացման ժամաչափ|Հետհաշվարկ|Սովորություններ|Համաշխարհային ժամացույց|Եղանակ|Հաշվիչ|Միավորների փոխարկիչ|Մարտկոց|Տարվա ընթացք",
        idn: "Hari ini|Catatan cepat|Kalender|Pewaktu fokus|Hitung mundur|Kebiasaan|Jam dunia|Cuaca|Kalkulator|Konversi satuan|Baterai|Progres tahun",
        it: "Oggi|Note rapide|Calendario|Timer concentrazione|Conto alla rovescia|Abitudini|Orologio mondiale|Meteo|Calcolatrice|Convertitore di unità|Batteria|Avanzamento dell’anno",
        ja: "今日|クイックメモ|カレンダー|集中タイマー|カウントダウン|習慣|世界時計|天気|電卓|単位変換|バッテリー|今年の進捗",
        ko: "오늘|빠른 메모|달력|집중 타이머|카운트다운|습관|세계 시계|날씨|계산기|단위 변환기|배터리|올해 진행률",
        mr: "आज|झटपट नोंदी|दिनदर्शिका|एकाग्रता टाइमर|उलटगणना|सवयी|जागतिक घड्याळ|हवामान|कॅल्क्युलेटर|एकक रूपांतर|बॅटरी|वर्षाची प्रगती",
        ne: "आज|छिटो टिपोट|पात्रो|एकाग्रता टाइमर|उल्टो गन्ती|बानीहरू|विश्व घडी|मौसम|क्यालकुलेटर|एकाइ रूपान्तरण|ब्याट्री|वर्षको प्रगति",
        pl: "Dzisiaj|Szybkie notatki|Kalendarz|Minutnik skupienia|Odliczanie|Nawyki|Zegar światowy|Pogoda|Kalkulator|Przelicznik jednostek|Bateria|Postęp roku",
        pt: "Hoje|Notas rápidas|Calendário|Temporizador de foco|Contagem regressiva|Hábitos|Relógio mundial|Clima|Calculadora|Conversor de unidades|Bateria|Progresso do ano",
        ru: "Сегодня|Быстрые заметки|Календарь|Таймер фокуса|Обратный отсчёт|Привычки|Мировые часы|Погода|Калькулятор|Конвертер единиц|Батарея|Прогресс года",
        sl: "Danes|Hitre beležke|Koledar|Časovnik za zbranost|Odštevanje|Navade|Svetovna ura|Vreme|Kalkulator|Pretvornik enot|Baterija|Potek leta",
        sv: "I dag|Snabbanteckningar|Kalender|Fokustimer|Nedräkning|Vanor|Världsklocka|Väder|Kalkylator|Enhetsomvandlare|Batteri|Årets gång",
        ta: "இன்று|விரைவுக் குறிப்புகள்|நாட்காட்டி|கவன நேரங்காட்டி|பின்னோக்கு எண்ணிக்கை|பழக்கங்கள்|உலகக் கடிகாரம்|வானிலை|கணிப்பான்|அலகு மாற்றி|மின்கலம்|ஆண்டின் முன்னேற்றம்",
        th: "วันนี้|บันทึกด่วน|ปฏิทิน|ตัวจับเวลาโฟกัส|นับถอยหลัง|นิสัย|นาฬิกาโลก|สภาพอากาศ|เครื่องคิดเลข|แปลงหน่วย|แบตเตอรี่|ความคืบหน้าของปี",
        tr: "Bugün|Hızlı notlar|Takvim|Odak sayacı|Geri sayım|Alışkanlıklar|Dünya saati|Hava durumu|Hesap makinesi|Birim dönüştürücü|Pil|Yılın ilerleyişi",
        uk: "Сьогодні|Швидкі нотатки|Календар|Таймер зосередження|Зворотний відлік|Звички|Світовий час|Погода|Калькулятор|Конвертер одиниць|Батарея|Перебіг року",
        ur: "آج|فوری نوٹس|کیلنڈر|توجہ کا ٹائمر|الٹی گنتی|عادات|عالمی گھڑی|موسم|کیلکولیٹر|اکائیوں کی تبدیلی|بیٹری|سال کی پیش رفت",
        uz: "Bugun|Tezkor qaydlar|Taqvim|Diqqat taymeri|Ortga sanoq|Odatlar|Jahon soati|Ob-havo|Kalkulyator|Birliklarni aylantirish|Batareya|Yilning o‘tishi",
        vi: "Hôm nay|Ghi chú nhanh|Lịch|Hẹn giờ tập trung|Đếm ngược|Thói quen|Đồng hồ thế giới|Thời tiết|Máy tính|Đổi đơn vị|Pin|Tiến độ năm",
        zh: "今天|随手记|日历|专注计时器|倒计时|习惯|世界时钟|天气|计算器|单位换算|电池|年度进度",
        zh_TW: "今天|快速筆記|日曆|專注計時器|倒數計時|習慣|世界時鐘|天氣|計算機|單位換算|電池|年度進度",
    });

    section({
        en: "RSS reader|Currency|Service status|Developer tools|Code snippets|Photo frame|Music|Ambient sounds|Daily quote|Vocabulary|Random facts",
        ar_SA: "قارئ RSS|العملات|حالة الخدمة|أدوات المطورين|مقتطفات برمجية|إطار الصور|الموسيقى|أصوات محيطة|اقتباس اليوم|المفردات|حقائق عشوائية",
        az: "RSS oxuyucu|Valyuta|Xidmətin vəziyyəti|Tərtibatçı alətləri|Kod parçaları|Şəkil çərçivəsi|Musiqi|Fon səsləri|Günün sitatı|Söz ehtiyatı|Təsadüfi faktlar",
        bn: "আরএসএস রিডার|মুদ্রা|পরিষেবার অবস্থা|ডেভেলপার টুল|কোড স্নিপেট|ছবির ফ্রেম|সংগীত|পরিবেশের শব্দ|আজকের উক্তি|শব্দভান্ডার|এলোমেলো তথ্য",
        cs: "Čtečka RSS|Měny|Stav služby|Vývojářské nástroje|Úryvky kódu|Fotorámeček|Hudba|Zvuky okolí|Citát dne|Slovní zásoba|Náhodné zajímavosti",
        de: "RSS-Reader|Währungen|Dienststatus|Entwicklertools|Codeausschnitte|Fotorahmen|Musik|Umgebungsgeräusche|Zitat des Tages|Wortschatz|Zufällige Fakten",
        el: "Ανάγνωση RSS|Νομίσματα|Κατάσταση υπηρεσίας|Εργαλεία ανάπτυξης|Αποσπάσματα κώδικα|Κορνίζα|Μουσική|Ήχοι περιβάλλοντος|Ρητό της ημέρας|Λεξιλόγιο|Τυχαίες γνώσεις",
        es: "Lector RSS|Divisas|Estado del servicio|Herramientas de desarrollo|Fragmentos de código|Marco de fotos|Música|Sonidos ambientales|Cita del día|Vocabulario|Datos aleatorios",
        fa: "خوراک‌خوان RSS|ارز|وضعیت سرویس|ابزارهای توسعه‌دهنده|قطعه‌کدها|قاب عکس|موسیقی|صداهای محیط|نقل‌قول روز|واژگان|دانستنی‌های تصادفی",
        fr: "Lecteur RSS|Devises|État du service|Outils de développement|Extraits de code|Cadre photo|Musique|Sons d’ambiance|Citation du jour|Vocabulaire|Faits insolites",
        hi: "RSS रीडर|मुद्रा|सेवा की स्थिति|डेवलपर टूल|कोड स्निपेट|फ़ोटो फ़्रेम|संगीत|परिवेश की ध्वनियाँ|आज का विचार|शब्दावली|रोचक तथ्य",
        hu: "RSS-olvasó|Pénznemek|Szolgáltatás állapota|Fejlesztői eszközök|Kódrészletek|Képkeret|Zene|Környezeti hangok|Napi idézet|Szókincs|Érdekességek",
        hy: "RSS ընթերցիչ|Արժույթ|Ծառայության վիճակ|Մշակողի գործիքներ|Կոդի հատվածներ|Լուսանկարի շրջանակ|Երաժշտություն|Շրջակա ձայներ|Օրվա մեջբերում|Բառապաշար|Պատահական փաստեր",
        idn: "Pembaca RSS|Mata uang|Status layanan|Alat pengembang|Cuplikan kode|Bingkai foto|Musik|Suara latar|Kutipan harian|Kosakata|Fakta acak",
        it: "Lettore RSS|Valute|Stato del servizio|Strumenti di sviluppo|Frammenti di codice|Cornice foto|Musica|Suoni ambientali|Citazione del giorno|Vocabolario|Curiosità casuali",
        ja: "RSSリーダー|通貨|サービス状況|開発者ツール|コードスニペット|フォトフレーム|音楽|環境音|今日の名言|語彙|豆知識",
        ko: "RSS 리더|통화|서비스 상태|개발자 도구|코드 스니펫|사진 액자|음악|주변 소리|오늘의 명언|어휘|무작위 상식",
        mr: "RSS वाचक|चलन|सेवेची स्थिती|डेव्हलपर साधने|कोडचे तुकडे|फोटो फ्रेम|संगीत|सभोवतालचे आवाज|आजचा विचार|शब्दसंग्रह|रंजक तथ्ये",
        ne: "RSS रिडर|मुद्रा|सेवाको स्थिति|विकासकर्ता उपकरण|कोडका अंश|फोटो फ्रेम|सङ्गीत|वरपरका ध्वनि|आजको भनाइ|शब्दावली|रोचक तथ्यहरू",
        pl: "Czytnik RSS|Waluty|Stan usługi|Narzędzia programisty|Fragmenty kodu|Ramka na zdjęcia|Muzyka|Dźwięki otoczenia|Cytat dnia|Słownictwo|Losowe ciekawostki",
        pt: "Leitor RSS|Moedas|Status do serviço|Ferramentas de desenvolvimento|Trechos de código|Porta-retratos|Música|Sons ambientes|Citação do dia|Vocabulário|Fatos aleatórios",
        ru: "RSS-лента|Валюты|Статус сервиса|Инструменты разработчика|Фрагменты кода|Фоторамка|Музыка|Фоновые звуки|Цитата дня|Словарный запас|Случайные факты",
        sl: "Bralnik RSS|Valute|Stanje storitve|Razvojna orodja|Izseki kode|Okvir za slike|Glasba|Zvoki okolja|Citat dneva|Besedišče|Naključna dejstva",
        sv: "RSS-läsare|Valuta|Tjänstestatus|Utvecklarverktyg|Kodavsnitt|Fotoram|Musik|Omgivningsljud|Dagens citat|Ordförråd|Slumpmässiga fakta",
        ta: "RSS வாசிப்பான்|நாணயம்|சேவை நிலை|நிரலாளர் கருவிகள்|குறியீட்டுத் துணுக்குகள்|படச்சட்டம்|இசை|சுற்றுப்புற ஒலிகள்|இன்றைய மேற்கோள்|சொற்களஞ்சியம்|சீரற்ற தகவல்கள்",
        th: "โปรแกรมอ่าน RSS|สกุลเงิน|สถานะบริการ|เครื่องมือนักพัฒนา|ส่วนย่อยโค้ด|กรอบรูป|เพลง|เสียงบรรยากาศ|คำคมประจำวัน|คำศัพท์|สุ่มเกร็ดความรู้",
        tr: "RSS okuyucu|Para birimi|Hizmet durumu|Geliştirici araçları|Kod parçacıkları|Fotoğraf çerçevesi|Müzik|Ortam sesleri|Günün sözü|Kelime hazinesi|Rastgele bilgiler",
        uk: "Читач RSS|Валюти|Стан сервісу|Інструменти розробника|Фрагменти коду|Фоторамка|Музика|Фонові звуки|Цитата дня|Словниковий запас|Випадкові факти",
        ur: "آر ایس ایس ریڈر|کرنسی|سروس کی حالت|ڈویلپر ٹولز|کوڈ کے ٹکڑے|تصویر کا فریم|موسیقی|ماحول کی آوازیں|آج کا قول|ذخیرۂ الفاظ|دلچسپ حقائق",
        uz: "RSS o‘quvchi|Valyuta|Xizmat holati|Dasturchi vositalari|Kod parchalari|Fotoramka|Musiqa|Atrof tovushlari|Kun iqtibosi|Lug‘at|Tasodifiy faktlar",
        vi: "Trình đọc RSS|Tiền tệ|Trạng thái dịch vụ|Công cụ lập trình|Đoạn mã|Khung ảnh|Âm nhạc|Âm thanh môi trường|Trích dẫn mỗi ngày|Từ vựng|Sự thật ngẫu nhiên",
        zh: "RSS 阅读器|货币|服务状态|开发者工具|代码片段|相框|音乐|环境音|每日名言|词汇|随机知识",
        zh_TW: "RSS 閱讀器|貨幣|服務狀態|開發人員工具|程式碼片段|相框|音樂|環境音效|每日名言|詞彙|隨機知識",
    });

    section({
        en: "Stopwatch|Meeting planner|Breathing|Water tracker|Sketchpad|Color palette",
        ar_SA: "ساعة الإيقاف|مخطّط الاجتماعات|تمارين التنفّس|متابعة شرب الماء|دفتر الرسم|لوحة الألوان",
        az: "Saniyəölçən|Görüş planlayıcısı|Nəfəs məşqi|Su qəbulunun izlənməsi|Eskiz dəftəri|Rəng palitrası",
        bn: "স্টপওয়াচ|সভা পরিকল্পনা|শ্বাসের ব্যায়াম|পানি পানের হিসাব|আঁকার খাতা|রঙের প্যালেট",
        cs: "Stopky|Plánovač schůzek|Dechové cvičení|Pitný režim|Skicák|Paleta barev",
        de: "Stoppuhr|Besprechungsplaner|Atemübung|Trinkprotokoll|Skizzenblock|Farbpalette",
        el: "Χρονόμετρο|Προγραμματισμός συναντήσεων|Άσκηση αναπνοής|Καταγραφή κατανάλωσης νερού|Μπλοκ σχεδίου|Παλέτα χρωμάτων",
        es: "Cronómetro|Planificador de reuniones|Respiración|Registro de hidratación|Bloc de dibujo|Paleta de colores",
        fa: "کرنومتر|برنامه‌ریز جلسه|تمرین تنفس|ثبت مصرف آب|دفتر طراحی|پالت رنگ",
        fr: "Chronomètre|Planificateur de réunions|Respiration|Suivi de l’hydratation|Carnet de croquis|Palette de couleurs",
        hi: "स्टॉपवॉच|मीटिंग प्लानर|साँस का अभ्यास|पानी का हिसाब|स्केचपैड|रंगों का पैलेट",
        hu: "Stopperóra|Találkozótervező|Légzőgyakorlat|Vízfogyasztás|Vázlatfüzet|Színpaletta",
        hy: "Վայրկենաչափ|Հանդիպումների պլանավորում|Շնչառական վարժություն|Խմած ջրի հաշվառում|Ուրվագծերի տետր|Գունապնակ",
        idn: "Stopwatch|Perencana rapat|Latihan pernapasan|Catatan minum air|Buku sketsa|Palet warna",
        it: "Cronometro|Pianificatore di riunioni|Respirazione|Registro dell’idratazione|Blocco da disegno|Tavolozza dei colori",
        ja: "ストップウォッチ|会議プランナー|呼吸トレーニング|水分補給の記録|スケッチブック|カラーパレット",
        ko: "스톱워치|회의 일정 조율|호흡 운동|물 섭취 기록|스케치북|색상 팔레트",
        mr: "स्टॉपवॉच|बैठकीचे नियोजन|श्वसनाचा व्यायाम|पाणी पिण्याची नोंद|रेखाटन वही|रंगपटल",
        ne: "स्टपवाच|बैठक योजना|श्वासप्रश्वास अभ्यास|पिएको पानीको हिसाब|स्केचप्याड|रङ प्यालेट",
        pl: "Stoper|Planer spotkań|Ćwiczenie oddechowe|Dziennik nawodnienia|Szkicownik|Paleta kolorów",
        pt: "Cronômetro|Planejador de reuniões|Respiração|Registro de hidratação|Bloco de desenho|Paleta de cores",
        ru: "Секундомер|Планировщик встреч|Дыхательная гимнастика|Учёт выпитой воды|Альбом для эскизов|Палитра цветов",
        sl: "Štoparica|Načrtovalnik sestankov|Dihalna vaja|Spremljanje vnosa vode|Skicirka|Barvna paleta",
        sv: "Stoppur|Mötesplanerare|Andningsövning|Vattenintag|Skissblock|Färgpalett",
        ta: "நிறுத்துக் கடிகாரம்|கூட்டத் திட்டமிடல்|மூச்சுப் பயிற்சி|குடிநீர் பதிவு|வரைவுப் பலகை|வண்ணத் தொகுப்பு",
        th: "นาฬิกาจับเวลา|วางแผนการประชุม|ฝึกหายใจ|บันทึกการดื่มน้ำ|สมุดสเก็ตช์|ชุดสี",
        tr: "Kronometre|Toplantı planlayıcı|Nefes egzersizi|Su takibi|Eskiz defteri|Renk paleti",
        uk: "Секундомір|Планувальник зустрічей|Дихальна вправа|Облік випитої води|Альбом для ескізів|Палітра кольорів",
        ur: "اسٹاپ واچ|میٹنگ کی منصوبہ بندی|سانس کی مشق|پانی پینے کا ریکارڈ|خاکوں کی کتاب|رنگوں کا پیلیٹ",
        uz: "Sekundomer|Uchrashuv rejalashtirgichi|Nafas mashqi|Suv iste’moli|Eskiz daftari|Ranglar palitrasi",
        vi: "Đồng hồ bấm giờ|Lên lịch họp|Luyện thở|Theo dõi lượng nước uống|Sổ phác thảo|Bảng màu",
        zh: "秒表|会议规划|呼吸练习|饮水记录|画板|调色板",
        zh_TW: "碼錶|會議規劃|呼吸練習|飲水紀錄|素描本|調色盤",
    });

    section({
        en: "Time an activity and compare lap splits.",
        ar_SA: "قِس مدة نشاط وقارن أزمنة اللفات.",
        az: "Bir fəaliyyətin müddətini ölçün və dövrə vaxtlarını müqayisə edin.",
        bn: "কোনো কাজে কত সময় লাগে তা মাপুন এবং প্রতিটি ল্যাপের সময়ের তুলনা করুন।",
        cs: "Změřte dobu trvání aktivity a porovnejte časy jednotlivých kol.",
        de: "Miss die Dauer einer Aktivität und vergleiche die Rundenzeiten.",
        el: "Μετρήστε τη διάρκεια μιας δραστηριότητας και συγκρίνετε τους χρόνους των γύρων.",
        es: "Mide la duración de una actividad y compara los tiempos de cada vuelta.",
        fa: "مدت یک فعالیت را اندازه بگیرید و زمان دورها را مقایسه کنید.",
        fr: "Chronométrez une activité et comparez les temps au tour.",
        hi: "किसी गतिविधि में लगा समय मापें और हर लैप के समय की तुलना करें।",
        hu: "Mérd egy tevékenység időtartamát, és hasonlítsd össze a köridőket.",
        hy: "Չափեք գործողության տևողությունը և համեմատեք շրջանների ժամանակները։",
        idn: "Ukur durasi aktivitas dan bandingkan waktu tiap putaran.",
        it: "Cronometra un’attività e confronta i tempi dei singoli giri.",
        ja: "活動時間を計測し、ラップタイムを比較します。",
        ko: "활동 시간을 측정하고 구간별 기록을 비교해 보세요.",
        mr: "एखाद्या कामाला लागणारा वेळ मोजा आणि प्रत्येक फेरीच्या वेळेची तुलना करा.",
        ne: "कुनै काममा लागेको समय नाप्नुहोस् र प्रत्येक चक्करको समय तुलना गर्नुहोस्।",
        pl: "Zmierz czas trwania czynności i porównaj czasy okrążeń.",
        pt: "Cronometre uma atividade e compare os tempos de cada volta.",
        ru: "Засекайте время занятия и сравнивайте время прохождения кругов.",
        sl: "Izmerite trajanje dejavnosti in primerjajte čase posameznih krogov.",
        sv: "Ta tid på en aktivitet och jämför varvtider.",
        ta: "ஒரு செயலுக்கு எவ்வளவு நேரம் ஆகிறது என அளந்து, ஒவ்வொரு சுற்றின் நேரத்தையும் ஒப்பிடுங்கள்.",
        th: "จับเวลาทำกิจกรรมและเปรียบเทียบเวลาแต่ละรอบ",
        tr: "Bir etkinliğin süresini ölçün ve tur sürelerini karşılaştırın.",
        uk: "Засікайте час заняття та порівнюйте час проходження кіл.",
        ur: "کسی سرگرمی کا دورانیہ ناپیں اور ہر چکر کے وقت کا موازنہ کریں۔",
        uz: "Mashg‘ulot davomiyligini o‘lchang va har bir davra vaqtini taqqoslang.",
        vi: "Bấm giờ cho một hoạt động và so sánh thời gian từng vòng.",
        zh: "为活动计时并比较每圈用时。",
        zh_TW: "為活動計時並比較每圈所需的時間。",
    });

    section({
        en: "Find a time that works across time zones.",
        ar_SA: "ابحث عن وقت يناسب الجميع في مختلف المناطق الزمنية.",
        az: "Müxtəlif saat qurşaqlarında hamıya uyğun vaxt tapın.",
        bn: "ভিন্ন ভিন্ন সময় অঞ্চলের সবার জন্য সুবিধাজনক সময় খুঁজুন।",
        cs: "Najděte čas, který vyhovuje lidem v různých časových pásmech.",
        de: "Finde eine Uhrzeit, die in verschiedenen Zeitzonen passt.",
        el: "Βρείτε μια ώρα που βολεύει όλους σε διαφορετικές ζώνες ώρας.",
        es: "Encuentra una hora que les venga bien a todos en distintas zonas horarias.",
        fa: "زمانی پیدا کنید که برای همه در مناطق زمانی مختلف مناسب باشد.",
        fr: "Trouvez un horaire qui convient à tout le monde, quel que soit le fuseau horaire.",
        hi: "अलग-अलग टाइम ज़ोन में सभी के लिए सही समय ढूँढें।",
        hu: "Találj olyan időpontot, amely több időzónában is megfelel.",
        hy: "Գտեք տարբեր ժամային գոտիներում բոլորին հարմար ժամ։",
        idn: "Temukan waktu yang cocok untuk semua orang di berbagai zona waktu.",
        it: "Trova un orario adatto a tutti nei diversi fusi orari.",
        ja: "異なるタイムゾーンの参加者全員に都合のよい時間を探します。",
        ko: "여러 시간대의 참가자 모두에게 맞는 시간을 찾아보세요.",
        mr: "वेगवेगळ्या वेळ क्षेत्रांतील सर्वांना सोयीची वेळ शोधा.",
        ne: "फरक समय क्षेत्रका सबैलाई पायक पर्ने समय खोज्नुहोस्।",
        pl: "Znajdź dogodną godzinę dla osób w różnych strefach czasowych.",
        pt: "Encontre um horário que funcione para todos em diferentes fusos horários.",
        ru: "Подберите удобное время для людей в разных часовых поясах.",
        sl: "Poiščite čas, ki ustreza vsem v različnih časovnih pasovih.",
        sv: "Hitta en tid som passar alla i olika tidszoner.",
        ta: "வெவ்வேறு நேர மண்டலங்களில் உள்ள அனைவருக்கும் ஏற்ற நேரத்தைக் கண்டறியுங்கள்.",
        th: "หาเวลาที่สะดวกสำหรับทุกคนในเขตเวลาต่าง ๆ",
        tr: "Farklı saat dilimlerindeki herkes için uygun bir saat bulun.",
        uk: "Знайдіть зручний час для людей у різних часових поясах.",
        ur: "مختلف ٹائم زونز میں سب کے لیے موزوں وقت تلاش کریں۔",
        uz: "Turli vaqt mintaqalaridagi hamma uchun qulay vaqtni toping.",
        vi: "Tìm thời điểm phù hợp cho mọi người ở các múi giờ khác nhau.",
        zh: "找到适合不同时区参与者的时间。",
        zh_TW: "找出適合不同時區與會者的時間。",
    });

    section({
        en: "Follow a paced breathing exercise.",
        ar_SA: "اتّبع إيقاع تمرين التنفّس.",
        az: "Verilən ritmə uyğun nəfəs məşqi edin.",
        bn: "নির্দিষ্ট ছন্দে শ্বাস নেওয়া ও ছাড়ার ব্যায়াম করুন।",
        cs: "Dýchejte podle udávaného rytmu.",
        de: "Folge dem Rhythmus der Atemübung.",
        el: "Ακολουθήστε τον ρυθμό της άσκησης αναπνοής.",
        es: "Sigue el ritmo del ejercicio de respiración.",
        fa: "تمرین تنفس را با ریتم مشخص‌شده انجام دهید.",
        fr: "Suivez le rythme de l’exercice de respiration.",
        hi: "बताई गई लय में साँस लेने और छोड़ने का अभ्यास करें।",
        hu: "Kövesd a légzőgyakorlat ritmusát.",
        hy: "Կատարեք շնչառական վարժությունը նշված ռիթմով։",
        idn: "Ikuti latihan pernapasan sesuai irama yang ditentukan.",
        it: "Segui il ritmo dell’esercizio di respirazione.",
        ja: "ガイドのリズムに合わせて呼吸を練習します。",
        ko: "안내에 맞춰 일정한 리듬으로 호흡해 보세요.",
        mr: "दिलेल्या लयीत श्वास घेण्याचा आणि सोडण्याचा सराव करा.",
        ne: "दिइएको लयमा सास फेर्ने अभ्यास गर्नुहोस्।",
        pl: "Wykonaj ćwiczenie oddechowe w podanym rytmie.",
        pt: "Siga o ritmo do exercício de respiração.",
        ru: "Выполняйте дыхательное упражнение в заданном ритме.",
        sl: "Dihalno vajo izvajajte v prikazanem ritmu.",
        sv: "Följ rytmen i andningsövningen.",
        ta: "காட்டப்படும் தாளத்துக்கு ஏற்ப மூச்சுப் பயிற்சி செய்யுங்கள்.",
        th: "ฝึกหายใจตามจังหวะที่กำหนด",
        tr: "Belirtilen ritme göre nefes egzersizi yapın.",
        uk: "Виконуйте дихальну вправу в заданому ритмі.",
        ur: "دی گئی رفتار کے مطابق سانس لینے اور چھوڑنے کی مشق کریں۔",
        uz: "Berilgan maromda nafas mashqini bajaring.",
        vi: "Tập hít thở theo nhịp hướng dẫn.",
        zh: "跟随节奏练习呼吸。",
        zh_TW: "跟著節奏練習呼吸。",
    });

    section({
        en: "Log glasses of water toward a daily goal.",
        ar_SA: "سجّل عدد أكواب الماء التي تشربها لتبلغ هدفك اليومي.",
        az: "Gündəlik hədəfinizə çatmaq üçün neçə stəkan su içdiyinizi qeyd edin.",
        bn: "দৈনিক লক্ষ্যে পৌঁছাতে কত গ্লাস পানি পান করেছেন তা লিখে রাখুন।",
        cs: "Zaznamenávejte si vypité sklenice vody a sledujte plnění denního cíle.",
        de: "Erfasse jedes Glas Wasser und behalte dein Tagesziel im Blick.",
        el: "Καταγράψτε πόσα ποτήρια νερό πίνετε για να πετύχετε τον ημερήσιο στόχο σας.",
        es: "Registra los vasos de agua que bebes para alcanzar tu meta diaria.",
        fa: "برای رسیدن به هدف روزانه، تعداد لیوان‌های آبی را که می‌نوشید ثبت کنید.",
        fr: "Notez chaque verre d’eau bu pour atteindre votre objectif quotidien.",
        hi: "अपना रोज़ का लक्ष्य पूरा करने के लिए दर्ज करें कि आपने कितने गिलास पानी पिया।",
        hu: "Jegyezd fel, hány pohár vizet ittál a napi célod eléréséhez.",
        hy: "Գրանցեք, թե քանի բաժակ ջուր եք խմել՝ օրվա նպատակին հասնելու համար։",
        idn: "Catat jumlah gelas air yang Anda minum untuk mencapai target harian.",
        it: "Registra i bicchieri d’acqua che bevi per raggiungere l’obiettivo giornaliero.",
        ja: "1日の目標に向けて、水を何杯飲んだか記録します。",
        ko: "하루 목표에 맞춰 물을 몇 잔 마셨는지 기록해 보세요.",
        mr: "रोजचे लक्ष्य गाठण्यासाठी किती ग्लास पाणी प्यायलात याची नोंद ठेवा.",
        ne: "दैनिक लक्ष्य पूरा गर्न कति गिलास पानी पिउनुभयो भन्ने रेकर्ड राख्नुहोस्।",
        pl: "Zapisuj liczbę wypitych szklanek wody, aby osiągnąć dzienny cel.",
        pt: "Registre os copos de água que você bebe para atingir sua meta diária.",
        ru: "Отмечайте каждый выпитый стакан воды, чтобы достичь дневной цели.",
        sl: "Beležite popite kozarce vode in spremljajte napredek do dnevnega cilja.",
        sv: "Logga varje glas vatten du dricker för att nå ditt dagliga mål.",
        ta: "தினசரி இலக்கை அடைய எத்தனை குவளை தண்ணீர் குடித்தீர்கள் எனப் பதிவு செய்யுங்கள்.",
        th: "บันทึกจำนวนแก้วน้ำที่ดื่มเพื่อให้ถึงเป้าหมายประจำวัน",
        tr: "Günlük hedefinize ulaşmak için kaç bardak su içtiğinizi kaydedin.",
        uk: "Позначайте кожну випиту склянку води, щоб досягти денної цілі.",
        ur: "روزانہ کا ہدف پورا کرنے کے لیے درج کریں کہ آپ نے کتنے گلاس پانی پیا۔",
        uz: "Kunlik maqsadga erishish uchun necha stakan suv ichganingizni qayd eting.",
        vi: "Ghi lại số cốc nước bạn uống để đạt mục tiêu hằng ngày.",
        zh: "记录喝了几杯水，跟踪每日饮水目标的完成进度。",
        zh_TW: "記錄喝了幾杯水，追蹤每日飲水目標的達成進度。",
    });

    section({
        en: "Draw a quick sketch and save it as a PNG.",
        ar_SA: "ارسم مخططًا سريعًا واحفظه بصيغة PNG.",
        az: "Tez bir eskiz çəkin və onu PNG formatında saxlayın.",
        bn: "ঝটপট একটি স্কেচ আঁকুন এবং PNG ফাইল হিসেবে সংরক্ষণ করুন।",
        cs: "Nakreslete rychlý náčrt a uložte ho jako PNG.",
        de: "Zeichne eine schnelle Skizze und speichere sie als PNG.",
        el: "Σχεδιάστε ένα γρήγορο σκίτσο και αποθηκεύστε το ως PNG.",
        es: "Haz un boceto rápido y guárdalo como PNG.",
        fa: "طرحی سریع بکشید و آن را با فرمت PNG ذخیره کنید.",
        fr: "Faites un croquis rapide et enregistrez-le au format PNG.",
        hi: "झटपट स्केच बनाएँ और उसे PNG फ़ाइल के रूप में सेव करें।",
        hu: "Készíts gyors vázlatot, és mentsd el PNG-ként.",
        hy: "Արագ ուրվագիծ նկարեք և պահեք այն PNG ձևաչափով։",
        idn: "Buat sketsa cepat dan simpan sebagai PNG.",
        it: "Fai uno schizzo veloce e salvalo in formato PNG.",
        ja: "手早くスケッチを描いて PNG 形式で保存します。",
        ko: "간단한 스케치를 그려 PNG 파일로 저장해 보세요.",
        mr: "झटपट रेखाटन करा आणि ते PNG स्वरूपात जतन करा.",
        ne: "छिट्टै एउटा रेखाचित्र कोर्नुहोस् र PNG का रूपमा सुरक्षित गर्नुहोस्।",
        pl: "Zrób szybki szkic i zapisz go jako plik PNG.",
        pt: "Faça um esboço rápido e salve-o como PNG.",
        ru: "Сделайте быстрый набросок и сохраните его в формате PNG.",
        sl: "Narišite hitro skico in jo shranite v obliki PNG.",
        sv: "Rita en snabb skiss och spara den som en PNG-fil.",
        ta: "விரைவாக ஒரு வரைபடம் வரைந்து அதை PNG கோப்பாகச் சேமியுங்கள்.",
        th: "วาดภาพร่างอย่างรวดเร็วแล้วบันทึกเป็นไฟล์ PNG",
        tr: "Hızlıca bir eskiz çizin ve PNG olarak kaydedin.",
        uk: "Зробіть швидкий начерк і збережіть його у форматі PNG.",
        ur: "جلدی سے ایک خاکہ بنائیں اور اسے PNG فائل کے طور پر محفوظ کریں۔",
        uz: "Tezda eskiz chizing va uni PNG formatida saqlang.",
        vi: "Vẽ nhanh một bản phác thảo và lưu dưới dạng PNG.",
        zh: "快速绘制草图并保存为 PNG 图片。",
        zh_TW: "快速繪製草圖並儲存為 PNG 圖片。",
    });

    section({
        en: "Build a color scheme and copy hex values.",
        ar_SA: "أنشئ مجموعة ألوان وانسخ رموزها السداسية العشرية.",
        az: "Rəng sxemi yaradın və rənglərin onaltılıq kodlarını kopyalayın.",
        bn: "রঙের সমন্বয় তৈরি করুন এবং হেক্স কোডগুলো কপি করুন।",
        cs: "Vytvořte barevné schéma a zkopírujte hexadecimální kódy barev.",
        de: "Erstelle ein Farbschema und kopiere die Hexwerte.",
        el: "Δημιουργήστε έναν συνδυασμό χρωμάτων και αντιγράψτε τις δεκαεξαδικές τιμές τους.",
        es: "Crea una combinación de colores y copia sus valores hexadecimales.",
        fa: "ترکیب رنگ بسازید و کدهای هگز رنگ‌ها را کپی کنید.",
        fr: "Créez une palette de couleurs et copiez les codes hexadécimaux.",
        hi: "रंगों का संयोजन बनाएँ और उनके हेक्स कोड कॉपी करें।",
        hu: "Állíts össze egy színsémát, és másold ki a hexadecimális színkódokat.",
        hy: "Ստեղծեք գունային համադրություն և պատճենեք գույների տասնվեցական կոդերը։",
        idn: "Buat skema warna dan salin kode heksadesimalnya.",
        it: "Crea una combinazione di colori e copia i valori esadecimali.",
        ja: "配色を作成し、各色の16進数コードをコピーします。",
        ko: "색상 조합을 만들고 각 색상의 16진수 코드를 복사해 보세요.",
        mr: "रंगसंगती तयार करा आणि रंगांचे हेक्स कोड कॉपी करा.",
        ne: "रङहरूको संयोजन बनाउनुहोस् र तिनका हेक्स कोडहरू कपी गर्नुहोस्।",
        pl: "Utwórz zestaw kolorów i skopiuj ich kody szesnastkowe.",
        pt: "Crie um esquema de cores e copie os valores hexadecimais.",
        ru: "Подберите сочетание цветов и скопируйте их шестнадцатеричные коды.",
        sl: "Ustvarite barvno shemo in kopirajte šestnajstiške vrednosti barv.",
        sv: "Skapa ett färgschema och kopiera färgernas hexkoder.",
        ta: "வண்ணக் கலவையை உருவாக்கி அவற்றின் ஹெக்ஸ் குறியீடுகளை நகலெடுங்கள்.",
        th: "สร้างชุดสีและคัดลอกรหัสสีฐานสิบหก",
        tr: "Bir renk şeması oluşturun ve renklerin onaltılık kodlarını kopyalayın.",
        uk: "Доберіть поєднання кольорів і скопіюйте їхні шістнадцяткові коди.",
        ur: "رنگوں کا امتزاج بنائیں اور ان کے ہیکس کوڈز کاپی کریں۔",
        uz: "Ranglar uyg‘unligini yarating va ularning o‘n oltilik kodlarini nusxalang.",
        vi: "Tạo bảng phối màu và sao chép mã màu hệ thập lục phân.",
        zh: "创建配色方案并复制十六进制色值。",
        zh_TW: "建立配色方案並複製十六進位色碼。",
    });

    section({
        en: "Theme|Mode|Reset theme|Import theme|Export theme|Wallpaper collections|Collection|Add images|Clear wallpaper",
        ar_SA: "السمة|الوضع|إعادة ضبط السمة|استيراد سمة|تصدير السمة|مجموعات الخلفيات|المجموعة|إضافة صور|إزالة الخلفية",
        az: "Mövzu|Rejim|Mövzunu sıfırla|Mövzunu idxal et|Mövzunu ixrac et|Divar kağızı kolleksiyaları|Kolleksiya|Şəkillər əlavə et|Divar kağızını sil",
        bn: "থিম|মোড|থিম রিসেট করুন|থিম আমদানি করুন|থিম রপ্তানি করুন|ওয়ালপেপার সংগ্রহ|সংগ্রহ|ছবি যোগ করুন|ওয়ালপেপার সরান",
        cs: "Motiv|Režim|Obnovit motiv|Importovat motiv|Exportovat motiv|Sbírky tapet|Sbírka|Přidat obrázky|Odebrat tapetu",
        de: "Design|Modus|Design zurücksetzen|Design importieren|Design exportieren|Hintergrundsammlungen|Sammlung|Bilder hinzufügen|Hintergrund entfernen",
        el: "Θέμα|Λειτουργία|Επαναφορά θέματος|Εισαγωγή θέματος|Εξαγωγή θέματος|Συλλογές ταπετσαριών|Συλλογή|Προσθήκη εικόνων|Αφαίρεση ταπετσαρίας",
        es: "Tema|Modo|Restablecer tema|Importar tema|Exportar tema|Colecciones de fondos|Colección|Añadir imágenes|Quitar fondo",
        fa: "پوسته|حالت|بازنشانی پوسته|وارد کردن پوسته|خروجی گرفتن از پوسته|مجموعه‌های تصویر زمینه|مجموعه|افزودن تصویر|حذف تصویر زمینه",
        fr: "Thème|Mode|Réinitialiser le thème|Importer un thème|Exporter le thème|Collections de fonds d’écran|Collection|Ajouter des images|Retirer le fond d’écran",
        hi: "थीम|मोड|थीम रीसेट करें|थीम आयात करें|थीम निर्यात करें|वॉलपेपर संग्रह|संग्रह|इमेज जोड़ें|वॉलपेपर हटाएँ",
        hu: "Téma|Mód|Téma visszaállítása|Téma importálása|Téma exportálása|Háttérképgyűjtemények|Gyűjtemény|Képek hozzáadása|Háttérkép eltávolítása",
        hy: "Թեմա|Ռեժիմ|Վերակայել թեման|Ներմուծել թեմա|Արտահանել թեման|Պաստառների հավաքածուներ|Հավաքածու|Ավելացնել նկարներ|Հեռացնել պաստառը",
        idn: "Tema|Mode|Setel ulang tema|Impor tema|Ekspor tema|Koleksi wallpaper|Koleksi|Tambahkan gambar|Hapus wallpaper",
        it: "Tema|Modalità|Ripristina tema|Importa tema|Esporta tema|Raccolte di sfondi|Raccolta|Aggiungi immagini|Rimuovi sfondo",
        ja: "テーマ|モード|テーマをリセット|テーマをインポート|テーマをエクスポート|壁紙コレクション|コレクション|画像を追加|壁紙を解除",
        ko: "테마|모드|테마 초기화|테마 가져오기|테마 내보내기|배경화면 모음|모음|이미지 추가|배경화면 제거",
        mr: "थीम|मोड|थीम रीसेट करा|थीम आयात करा|थीम निर्यात करा|वॉलपेपर संग्रह|संग्रह|चित्रे जोडा|वॉलपेपर काढा",
        ne: "थिम|मोड|थिम रिसेट गर्नुहोस्|थिम आयात गर्नुहोस्|थिम निर्यात गर्नुहोस्|वालपेपर सङ्ग्रहहरू|सङ्ग्रह|तस्बिर थप्नुहोस्|वालपेपर हटाउनुहोस्",
        pl: "Motyw|Tryb|Resetuj motyw|Importuj motyw|Eksportuj motyw|Kolekcje tapet|Kolekcja|Dodaj obrazy|Usuń tapetę",
        pt: "Tema|Modo|Redefinir tema|Importar tema|Exportar tema|Coleções de papéis de parede|Coleção|Adicionar imagens|Remover papel de parede",
        ru: "Тема|Режим|Сбросить тему|Импортировать тему|Экспортировать тему|Коллекции обоев|Коллекция|Добавить изображения|Убрать обои",
        sl: "Tema|Način|Ponastavi temo|Uvozi temo|Izvozi temo|Zbirke ozadij|Zbirka|Dodaj slike|Odstrani ozadje",
        sv: "Tema|Läge|Återställ tema|Importera tema|Exportera tema|Bakgrundssamlingar|Samling|Lägg till bilder|Ta bort bakgrund",
        ta: "தீம்|பயன்முறை|தீமை மீட்டமை|தீமை இறக்குமதி செய்|தீமை ஏற்றுமதி செய்|பின்னணிப் படத் தொகுப்புகள்|தொகுப்பு|படங்களைச் சேர்|பின்னணிப் படத்தை அகற்று",
        th: "ธีม|โหมด|รีเซ็ตธีม|นำเข้าธีม|ส่งออกธีม|คอลเลกชันวอลเปเปอร์|คอลเลกชัน|เพิ่มรูปภาพ|ล้างวอลเปเปอร์",
        tr: "Tema|Mod|Temayı sıfırla|Temayı içe aktar|Temayı dışa aktar|Duvar kâğıdı koleksiyonları|Koleksiyon|Görsel ekle|Duvar kâğıdını kaldır",
        uk: "Тема|Режим|Скинути тему|Імпортувати тему|Експортувати тему|Колекції шпалер|Колекція|Додати зображення|Прибрати шпалери",
        ur: "تھیم|موڈ|تھیم ری سیٹ کریں|تھیم درآمد کریں|تھیم برآمد کریں|وال پیپر کے مجموعے|مجموعہ|تصاویر شامل کریں|وال پیپر ہٹائیں",
        uz: "Mavzu|Rejim|Mavzuni tiklash|Mavzuni import qilish|Mavzuni eksport qilish|Fon rasmlari to‘plamlari|To‘plam|Rasmlar qo‘shish|Fon rasmini olib tashlash",
        vi: "Giao diện|Chế độ|Đặt lại giao diện|Nhập giao diện|Xuất giao diện|Bộ sưu tập hình nền|Bộ sưu tập|Thêm ảnh|Xóa hình nền",
        zh: "主题|模式|重置主题|导入主题|导出主题|壁纸集|集合|添加图片|清除壁纸",
        zh_TW: "主題|模式|重設主題|匯入主題|匯出主題|桌布集|收藏集|新增圖片|清除桌布",
    });

    section({
        en: "Light wallpaper|Dark wallpaper|Match colors to wallpaper|Choose an image|Use {} for both modes|Remove {}",
        ar_SA: "خلفية الوضع الفاتح|خلفية الوضع الداكن|مطابقة الألوان مع الخلفية|اختر صورة|استخدام {} للوضعين|إزالة {}",
        az: "Açıq rejim fonu|Tünd rejim fonu|Rəngləri fona uyğunlaşdır|Şəkil seç|Hər iki rejim üçün {} istifadə et|{} şəklini sil",
        bn: "হালকা মোডের ওয়ালপেপার|গাঢ় মোডের ওয়ালপেপার|ওয়ালপেপারের সঙ্গে রং মেলান|একটি ছবি বেছে নিন|উভয় মোডে {} ব্যবহার করুন|{} সরান",
        cs: "Světlá tapeta|Tmavá tapeta|Sladit barvy s tapetou|Vyberte obrázek|Použít {} pro oba režimy|Odebrat {}",
        de: "Heller Hintergrund|Dunkler Hintergrund|Farben an den Hintergrund anpassen|Bild auswählen|{} für beide Modi verwenden|{} entfernen",
        el: "Φωτεινή ταπετσαρία|Σκούρα ταπετσαρία|Ταίριασμα χρωμάτων με την ταπετσαρία|Επιλέξτε εικόνα|Χρήση {} και στις δύο λειτουργίες|Αφαίρεση {}",
        es: "Fondo claro|Fondo oscuro|Adaptar colores al fondo|Elegir una imagen|Usar {} en ambos modos|Quitar {}",
        fa: "پس‌زمینهٔ روشن|پس‌زمینهٔ تیره|هماهنگی رنگ‌ها با پس‌زمینه|انتخاب تصویر|استفاده از {} در هر دو حالت|حذف {}",
        fr: "Fond clair|Fond sombre|Adapter les couleurs au fond d’écran|Choisir une image|Utiliser {} pour les deux modes|Retirer {}",
        hi: "हल्के मोड का वॉलपेपर|गहरे मोड का वॉलपेपर|वॉलपेपर से रंग मिलाएँ|इमेज चुनें|दोनों मोड में {} का इस्तेमाल करें|{} हटाएँ",
        hu: "Világos háttérkép|Sötét háttérkép|Színek igazítása a háttérképhez|Kép kiválasztása|{} használata mindkét módban|{} eltávolítása",
        hy: "Բաց պաստառ|Մուգ պաստառ|Գույները հարմարեցնել պաստառին|Ընտրել նկար|Օգտագործել {} երկու ռեժիմներում|Հեռացնել {}",
        idn: "Wallpaper terang|Wallpaper gelap|Sesuaikan warna dengan wallpaper|Pilih gambar|Gunakan {} untuk kedua mode|Hapus {}",
        it: "Sfondo chiaro|Sfondo scuro|Abbina i colori allo sfondo|Scegli un’immagine|Usa {} per entrambe le modalità|Rimuovi {}",
        ja: "ライト用の壁紙|ダーク用の壁紙|壁紙に色を合わせる|画像を選択|両方のモードで {} を使用|{} を削除",
        ko: "밝은 모드 배경화면|어두운 모드 배경화면|배경화면에 맞춰 색상 조정|이미지 선택|두 모드에 {} 사용|{} 삭제",
        mr: "उजळ मोडचा वॉलपेपर|गडद मोडचा वॉलपेपर|वॉलपेपरशी रंग जुळवा|चित्र निवडा|दोन्ही मोडसाठी {} वापरा|{} काढा",
        ne: "उज्यालो मोडको वालपेपर|अँध्यारो मोडको वालपेपर|वालपेपरसँग रङ मिलाउनुहोस्|तस्बिर छान्नुहोस्|दुवै मोडमा {} प्रयोग गर्नुहोस्|{} हटाउनुहोस्",
        pl: "Jasna tapeta|Ciemna tapeta|Dopasuj kolory do tapety|Wybierz obraz|Użyj {} w obu trybach|Usuń {}",
        pt: "Fundo claro|Fundo escuro|Combinar cores com o papel de parede|Escolher imagem|Usar {} nos dois modos|Remover {}",
        ru: "Светлые обои|Тёмные обои|Подобрать цвета под обои|Выбрать изображение|Использовать «{}» в обоих режимах|Удалить «{}»",
        sl: "Svetlo ozadje|Temno ozadje|Prilagodi barve ozadju|Izberi sliko|Uporabi {} za oba načina|Odstrani {}",
        sv: "Ljus bakgrund|Mörk bakgrund|Anpassa färger efter bakgrunden|Välj en bild|Använd {} för båda lägena|Ta bort {}",
        ta: "வெளிர் பின்னணி|அடர் பின்னணி|பின்னணிக்கு வண்ணங்களைப் பொருத்து|படத்தைத் தேர்ந்தெடு|இரு முறைகளிலும் {} பயன்படுத்து|{} அகற்று",
        th: "วอลเปเปอร์โหมดสว่าง|วอลเปเปอร์โหมดมืด|ปรับสีให้เข้ากับวอลเปเปอร์|เลือกรูปภาพ|ใช้ {} กับทั้งสองโหมด|นำ {} ออก",
        tr: "Açık mod duvar kâğıdı|Koyu mod duvar kâğıdı|Renkleri duvar kâğıdıyla eşleştir|Görsel seç|Her iki modda {} kullan|{} görselini kaldır",
        uk: "Світлі шпалери|Темні шпалери|Підібрати кольори до шпалер|Вибрати зображення|Використати «{}» для обох режимів|Видалити «{}»",
        ur: "ہلکے موڈ کا وال پیپر|گہرے موڈ کا وال پیپر|رنگ وال پیپر سے ملائیں|تصویر منتخب کریں|دونوں موڈز کے لیے {} استعمال کریں|{} ہٹائیں",
        uz: "Yorug‘ rejim foni|Qorong‘i rejim foni|Ranglarni fon rasmiga moslash|Rasm tanlash|Ikkala rejimda {} rasmini ishlatish|{} rasmini olib tashlash",
        vi: "Hình nền sáng|Hình nền tối|Khớp màu với hình nền|Chọn ảnh|Dùng {} cho cả hai chế độ|Xóa {}",
        zh: "浅色模式壁纸|深色模式壁纸|让颜色与壁纸匹配|选择图片|两种模式都使用“{}”|移除“{}”",
        zh_TW: "淺色模式桌布|深色模式桌布|配合桌布調整顏色|選擇圖片|兩種模式都使用「{}」|移除「{}」",
    });

    section({
        en: "Saved albums|Recover album {}|Download saved data|Reset layout|default|system|serif|mono|Light|Dark",
        ar_SA: "الألبومات المحفوظة|استعادة الألبوم {}|تنزيل البيانات المحفوظة|إعادة ضبط التخطيط|افتراضي|النظام|مذيّل|ثابت العرض|فاتح|داكن",
        az: "Saxlanmış albomlar|{} nömrəli albomu bərpa et|Saxlanmış məlumatları endir|Düzəni sıfırla|Standart|Sistem|Serif|Bərabər enli|Açıq|Tünd",
        bn: "সংরক্ষিত অ্যালবাম|অ্যালবাম {} পুনরুদ্ধার করুন|সংরক্ষিত ডেটা ডাউনলোড করুন|লেআউট রিসেট করুন|ডিফল্ট|সিস্টেম|সেরিফ|সমপ্রস্থ|হালকা|গাঢ়",
        cs: "Uložená alba|Obnovit album {}|Stáhnout uložená data|Obnovit rozvržení|Výchozí|Systémové|Patkové|Neproporcionální|Světlý|Tmavý",
        de: "Gespeicherte Alben|Album {} wiederherstellen|Gespeicherte Daten herunterladen|Layout zurücksetzen|Standard|System|Serifenschrift|Festbreite|Hell|Dunkel",
        el: "Αποθηκευμένα άλμπουμ|Ανάκτηση άλμπουμ {}|Λήψη αποθηκευμένων δεδομένων|Επαναφορά διάταξης|Προεπιλογή|Σύστημα|Με πατούρες|Σταθερού πλάτους|Φωτεινό|Σκούρο",
        es: "Álbumes guardados|Recuperar álbum {}|Descargar datos guardados|Restablecer diseño|Predeterminada|Sistema|Con serifa|Monoespaciada|Claro|Oscuro",
        fa: "آلبوم‌های ذخیره‌شده|بازیابی آلبوم {}|دانلود داده‌های ذخیره‌شده|بازنشانی چیدمان|پیش‌فرض|سیستم|سریف|تک‌فاصله|روشن|تیره",
        fr: "Albums enregistrés|Récupérer l’album {}|Télécharger les données enregistrées|Réinitialiser la disposition|Par défaut|Système|Avec empattement|Chasse fixe|Clair|Sombre",
        hi: "सहेजे गए एल्बम|एल्बम {} वापस पाएँ|सहेजा गया डेटा डाउनलोड करें|लेआउट रीसेट करें|डिफ़ॉल्ट|सिस्टम|सेरिफ़|मोनोस्पेस|हल्का|गहरा",
        hu: "Mentett albumok|{}. album helyreállítása|Mentett adatok letöltése|Elrendezés visszaállítása|Alapértelmezett|Rendszer|Talpas|Fix szélességű|Világos|Sötét",
        hy: "Պահված ալբոմներ|Վերականգնել {} ալբոմը|Ներբեռնել պահված տվյալները|Վերակայել դասավորությունը|Լռելյայն|Համակարգային|Ծայրատներով|Հավասարաչափ|Բաց|Մուգ",
        idn: "Album tersimpan|Pulihkan album {}|Unduh data tersimpan|Setel ulang tata letak|Bawaan|Sistem|Serif|Monospace|Terang|Gelap",
        it: "Album salvati|Recupera album {}|Scarica dati salvati|Ripristina layout|Predefinito|Sistema|Con grazie|Monospazio|Chiaro|Scuro",
        ja: "保存済みアルバム|アルバム {} を復元|保存データをダウンロード|レイアウトをリセット|既定|システム|セリフ|等幅|ライト|ダーク",
        ko: "저장된 앨범|앨범 {} 복원|저장된 데이터 다운로드|레이아웃 초기화|기본값|시스템|명조체|고정폭|밝게|어둡게",
        mr: "जतन केलेले अल्बम|अल्बम {} पुनर्प्राप्त करा|जतन केलेला डेटा डाउनलोड करा|मांडणी रीसेट करा|डीफॉल्ट|सिस्टम|सेरिफ|समान रुंदी|उजळ|गडद",
        ne: "सुरक्षित एल्बमहरू|एल्बम {} फिर्ता ल्याउनुहोस्|सुरक्षित डाटा डाउनलोड गर्नुहोस्|लेआउट रिसेट गर्नुहोस्|पूर्वनिर्धारित|प्रणाली|सेरिफ|एकनास चौडाइ|उज्यालो|अँध्यारो",
        pl: "Zapisane albumy|Odzyskaj album {}|Pobierz zapisane dane|Resetuj układ|Domyślny|Systemowy|Szeryfowy|Stała szerokość|Jasny|Ciemny",
        pt: "Álbuns salvos|Recuperar álbum {}|Baixar dados salvos|Redefinir layout|Padrão|Sistema|Com serifa|Monoespaçada|Claro|Escuro",
        ru: "Сохранённые альбомы|Восстановить альбом {}|Скачать сохранённые данные|Сбросить макет|По умолчанию|Системный|С засечками|Моноширинный|Светлый|Тёмный",
        sl: "Shranjeni albumi|Obnovi album {}|Prenesi shranjene podatke|Ponastavi postavitev|Privzeto|Sistem|Serifna|Enoširinska|Svetlo|Temno",
        sv: "Sparade album|Återställ album {}|Ladda ned sparade data|Återställ layout|Standard|System|Seriff|Fast bredd|Ljust|Mörkt",
        ta: "சேமித்த ஆல்பங்கள்|ஆல்பம் {} மீட்டெடு|சேமித்த தரவைப் பதிவிறக்கு|தளவமைப்பை மீட்டமை|இயல்புநிலை|கணினி|செரிஃப்|சம அகலம்|வெளிர்|அடர்",
        th: "อัลบั้มที่บันทึกไว้|กู้คืนอัลบั้ม {}|ดาวน์โหลดข้อมูลที่บันทึกไว้|รีเซ็ตเค้าโครง|ค่าเริ่มต้น|ระบบ|มีเชิง|ความกว้างคงที่|สว่าง|มืด",
        tr: "Kayıtlı albümler|{} numaralı albümü kurtar|Kayıtlı verileri indir|Düzeni sıfırla|Varsayılan|Sistem|Tırnaklı|Eş aralıklı|Açık|Koyu",
        uk: "Збережені альбоми|Відновити альбом {}|Завантажити збережені дані|Скинути макет|Типовий|Системний|Із засічками|Моноширинний|Світлий|Темний",
        ur: "محفوظ البمز|البم {} بحال کریں|محفوظ ڈیٹا ڈاؤن لوڈ کریں|لے آؤٹ ری سیٹ کریں|طے شدہ|سسٹم|سیرف|یکساں چوڑائی|ہلکا|گہرا",
        uz: "Saqlangan albomlar|{}-albomni tiklash|Saqlangan ma’lumotlarni yuklab olish|Joylashuvni tiklash|Standart|Tizim|Serif|Bir xil kenglik|Yorug‘|Qorong‘i",
        vi: "Album đã lưu|Khôi phục album {}|Tải dữ liệu đã lưu xuống|Đặt lại bố cục|Mặc định|Hệ thống|Có chân|Đơn cách|Sáng|Tối",
        zh: "已保存的相册|恢复相册 {}|下载已保存的数据|重置布局|默认|系统|衬线|等宽|浅色|深色",
        zh_TW: "已儲存的相簿|復原相簿 {}|下載已儲存的資料|重設版面配置|預設|系統|襯線|等寬|淺色|深色",
    });

    section({
        en: "existing settings|Offline|Internet on request|Uses weather settings and location|Files you choose|Device battery",
        ar_SA: "الإعدادات الحالية|دون اتصال|الإنترنت عند الطلب|يستخدم إعدادات الطقس والموقع|ملفات تختارها|بطارية الجهاز",
        az: "cari ayarlar|Oflayn|Sorğu ilə internet|Hava ayarlarından və məkandan istifadə edir|Seçdiyiniz fayllar|Cihazın batareyası",
        bn: "বর্তমান সেটিংস|অফলাইন|অনুরোধে ইন্টারনেট|আবহাওয়ার সেটিংস ও অবস্থান ব্যবহার করে|আপনার বাছাই করা ফাইল|ডিভাইসের ব্যাটারি",
        cs: "stávající nastavení|Offline|Internet na vyžádání|Používá nastavení počasí a polohu|Vámi vybrané soubory|Baterie zařízení",
        de: "bestehende Einstellungen|Offline|Internet auf Anfrage|Nutzt Wettereinstellungen und Standort|Ausgewählte Dateien|Geräteakku",
        el: "υπάρχουσες ρυθμίσεις|Εκτός σύνδεσης|Διαδίκτυο κατόπιν αιτήματος|Χρησιμοποιεί ρυθμίσεις καιρού και τοποθεσία|Αρχεία που επιλέγετε|Μπαταρία συσκευής",
        es: "ajustes actuales|Sin conexión|Internet bajo petición|Usa los ajustes del clima y la ubicación|Archivos que elijas|Batería del dispositivo",
        fa: "تنظیمات فعلی|آفلاین|اینترنت در صورت درخواست|استفاده از تنظیمات آب‌وهوا و مکان|پرونده‌های انتخابی شما|باتری دستگاه",
        fr: "paramètres actuels|Hors ligne|Internet sur demande|Utilise les réglages météo et la position|Fichiers de votre choix|Batterie de l’appareil",
        hi: "मौजूदा सेटिंग|ऑफ़लाइन|अनुरोध पर इंटरनेट|मौसम सेटिंग और स्थान का उपयोग करता है|आपकी चुनी हुई फ़ाइलें|डिवाइस की बैटरी",
        hu: "meglévő beállítások|Offline|Internet kérésre|Időjárási beállításokat és helyadatokat használ|Kiválasztott fájlok|Eszköz akkumulátora",
        hy: "առկա կարգավորումներ|Անցանց|Ինտերնետ ըստ պահանջի|Օգտագործում է եղանակի կարգավորումներն ու տեղադրությունը|Ընտրված ֆայլեր|Սարքի մարտկոց",
        idn: "setelan saat ini|Luring|Internet sesuai permintaan|Menggunakan setelan cuaca dan lokasi|File yang Anda pilih|Baterai perangkat",
        it: "impostazioni attuali|Offline|Internet su richiesta|Usa le impostazioni meteo e la posizione|File scelti da te|Batteria del dispositivo",
        ja: "現在の設定|オフライン|要求時にインターネット接続|天気の設定と位置情報を使用|選択したファイル|端末のバッテリー",
        ko: "기존 설정|오프라인|요청 시 인터넷 연결|날씨 설정 및 위치 사용|선택한 파일|기기 배터리",
        mr: "सध्याची सेटिंग्ज|ऑफलाइन|विनंती केल्यावर इंटरनेट|हवामान सेटिंग्ज आणि स्थान वापरते|तुम्ही निवडलेल्या फाइल|डिव्हाइसची बॅटरी",
        ne: "हालको सेटिङ|अफलाइन|अनुरोधमा इन्टरनेट|मौसम सेटिङ र स्थान प्रयोग गर्छ|तपाईंले छानेका फाइल|यन्त्रको ब्याट्री",
        pl: "bieżące ustawienia|Offline|Internet na żądanie|Używa ustawień pogody i lokalizacji|Wybrane pliki|Bateria urządzenia",
        pt: "configurações atuais|Offline|Internet sob demanda|Usa as configurações de clima e a localização|Arquivos que você escolher|Bateria do dispositivo",
        ru: "текущие настройки|Офлайн|Интернет по запросу|Использует настройки погоды и местоположение|Выбранные вами файлы|Батарея устройства",
        sl: "obstoječe nastavitve|Brez povezave|Internet na zahtevo|Uporablja nastavitve vremena in lokacijo|Izbrane datoteke|Baterija naprave",
        sv: "befintliga inställningar|Offline|Internet på begäran|Använder väderinställningar och plats|Filer du väljer|Enhetens batteri",
        ta: "தற்போதைய அமைப்புகள்|இணையமின்றி|கோரும்போது இணையம்|வானிலை அமைப்புகளையும் இருப்பிடத்தையும் பயன்படுத்தும்|தேர்ந்தெடுத்த கோப்புகள்|சாதன மின்கலம்",
        th: "การตั้งค่าเดิม|ออฟไลน์|ใช้อินเทอร์เน็ตเมื่อร้องขอ|ใช้การตั้งค่าสภาพอากาศและตำแหน่ง|ไฟล์ที่คุณเลือก|แบตเตอรี่ของอุปกรณ์",
        tr: "mevcut ayarlar|Çevrimdışı|İstek üzerine internet|Hava durumu ayarlarını ve konumu kullanır|Seçtiğiniz dosyalar|Cihaz pili",
        uk: "поточні налаштування|Офлайн|Інтернет на запит|Використовує налаштування погоди й місцеположення|Вибрані вами файли|Батарея пристрою",
        ur: "موجودہ ترتیبات|آف لائن|درخواست پر انٹرنیٹ|موسم کی ترتیبات اور مقام استعمال کرتا ہے|آپ کی منتخب کردہ فائلیں|آلے کی بیٹری",
        uz: "joriy sozlamalar|Oflayn|So‘rov bo‘yicha internet|Ob-havo sozlamalari va joylashuvdan foydalanadi|Siz tanlagan fayllar|Qurilma batareyasi",
        vi: "cài đặt hiện tại|Ngoại tuyến|Internet theo yêu cầu|Dùng cài đặt thời tiết và vị trí|Tệp bạn chọn|Pin thiết bị",
        zh: "当前设置|离线|按需联网|使用天气设置和位置|你选择的文件|设备电池",
        zh_TW: "目前設定|離線|按需連線|使用天氣設定與位置|你選取的檔案|裝置電池",
    });

    section({
        en: "Hide|Show|Show widget",
        ar_SA: "إخفاء|إظهار|إظهار الأداة",
        az: "Gizlət|Göstər|Vidceti göstər",
        bn: "লুকান|দেখান|উইজেট দেখান",
        cs: "Skrýt|Zobrazit|Zobrazit widget",
        de: "Ausblenden|Einblenden|Widget einblenden",
        el: "Απόκρυψη|Εμφάνιση|Εμφάνιση στοιχείου",
        es: "Ocultar|Mostrar|Mostrar widget",
        fa: "پنهان کردن|نمایش|نمایش ابزارک",
        fr: "Masquer|Afficher|Afficher le widget",
        hi: "छिपाएँ|दिखाएँ|विजेट दिखाएँ",
        hu: "Elrejtés|Megjelenítés|Modul megjelenítése",
        hy: "Թաքցնել|Ցույց տալ|Ցույց տալ վիջեթը",
        idn: "Sembunyikan|Tampilkan|Tampilkan widget",
        it: "Nascondi|Mostra|Mostra widget",
        ja: "非表示|表示|ウィジェットを表示",
        ko: "숨기기|표시|위젯 표시",
        mr: "लपवा|दाखवा|विजेट दाखवा",
        ne: "लुकाउनुहोस्|देखाउनुहोस्|विजेट देखाउनुहोस्",
        pl: "Ukryj|Pokaż|Pokaż widżet",
        pt: "Ocultar|Mostrar|Mostrar widget",
        ru: "Скрыть|Показать|Показать виджет",
        sl: "Skrij|Prikaži|Prikaži gradnik",
        sv: "Dölj|Visa|Visa widget",
        ta: "மறை|காட்டு|விட்ஜெட்டைக் காட்டு",
        th: "ซ่อน|แสดง|แสดงวิดเจ็ต",
        tr: "Gizle|Göster|Widget’ı göster",
        uk: "Приховати|Показати|Показати віджет",
        ur: "چھپائیں|دکھائیں|ویجٹ دکھائیں",
        uz: "Yashirish|Ko‘rsatish|Vidjetni ko‘rsatish",
        vi: "Ẩn|Hiện|Hiện tiện ích",
        zh: "隐藏|显示|显示小组件",
        zh_TW: "隱藏|顯示|顯示小工具",
    });

    section({
        en: "Custom widget|Widget Studio|Create widget|Discover packs|Remix|Edit design|Add to dashboard",
        ar_SA: "أداة مخصّصة|استوديو الأدوات|إنشاء أداة|استكشاف الحزم|إنشاء نسخة معدّلة|تعديل التصميم|إضافة إلى لوحة التحكم",
        az: "Fərdi vidcet|Vidcet studiyası|Vidcet yarat|Paketləri kəşf et|Yenidən işlə|Dizaynı redaktə et|Panelə əlavə et",
        bn: "কাস্টম উইজেট|উইজেট স্টুডিও|উইজেট তৈরি করুন|প্যাক খুঁজুন|নিজের মতো সাজান|ডিজাইন সম্পাদনা করুন|ড্যাশবোর্ডে যোগ করুন",
        cs: "Vlastní widget|Studio widgetů|Vytvořit widget|Procházet balíčky|Vytvořit variantu|Upravit návrh|Přidat na nástěnku",
        de: "Eigenes Widget|Widget-Studio|Widget erstellen|Pakete entdecken|Neu gestalten|Design bearbeiten|Zum Dashboard hinzufügen",
        el: "Προσαρμοσμένο γραφικό στοιχείο|Στούντιο γραφικών στοιχείων|Δημιουργία γραφικού στοιχείου|Ανακάλυψη πακέτων|Δημιουργία παραλλαγής|Επεξεργασία σχεδίου|Προσθήκη στον πίνακα",
        es: "Widget personalizado|Estudio de widgets|Crear widget|Descubrir paquetes|Crear una variante|Editar el diseño|Añadir al panel",
        fa: "ابزارک سفارشی|استودیوی ابزارک|ایجاد ابزارک|کاوش بسته‌ها|ساخت نسخهٔ جدید|ویرایش طرح|افزودن به داشبورد",
        fr: "Widget personnalisé|Studio de widgets|Créer un widget|Découvrir des packs|Créer une variante|Modifier le design|Ajouter au tableau de bord",
        hi: "कस्टम विजेट|विजेट स्टूडियो|विजेट बनाएँ|पैक खोजें|रीमिक्स करें|डिज़ाइन संपादित करें|डैशबोर्ड में जोड़ें",
        hu: "Egyéni modul|Modulstúdió|Modul létrehozása|Csomagok felfedezése|Változat készítése|Terv szerkesztése|Hozzáadás az irányítópulthoz",
        hy: "Անհատական վիջեթ|Վիջեթների ստուդիա|Ստեղծել վիջեթ|Բացահայտել փաթեթներ|Ստեղծել տարբերակ|Խմբագրել դիզայնը|Ավելացնել վահանակին",
        idn: "Widget khusus|Studio Widget|Buat widget|Jelajahi paket|Buat variasi|Edit desain|Tambahkan ke dasbor",
        it: "Widget personalizzato|Studio dei widget|Crea widget|Scopri pacchetti|Crea una variante|Modifica design|Aggiungi alla bacheca",
        ja: "カスタムウィジェット|ウィジェットスタジオ|ウィジェットを作成|パックを探す|リミックス|デザインを編集|ダッシュボードに追加",
        ko: "맞춤 위젯|위젯 스튜디오|위젯 만들기|팩 둘러보기|리믹스|디자인 편집|대시보드에 추가",
        mr: "सानुकूल विजेट|विजेट स्टुडिओ|विजेट तयार करा|पॅक शोधा|रीमिक्स करा|डिझाइन संपादित करा|डॅशबोर्डवर जोडा",
        ne: "अनुकूलित विजेट|विजेट स्टुडियो|विजेट बनाउनुहोस्|प्याकहरू खोज्नुहोस्|रिमिक्स गर्नुहोस्|डिजाइन सम्पादन गर्नुहोस्|ड्यासबोर्डमा थप्नुहोस्",
        pl: "Własny widżet|Studio widżetów|Utwórz widżet|Odkryj pakiety|Stwórz wariant|Edytuj projekt|Dodaj do pulpitu",
        pt: "Widget personalizado|Estúdio de widgets|Criar widget|Descobrir pacotes|Criar uma variação|Editar design|Adicionar ao painel",
        ru: "Свой виджет|Студия виджетов|Создать виджет|Найти пакеты|Создать вариант|Изменить дизайн|Добавить на панель",
        sl: "Gradnik po meri|Studio gradnikov|Ustvari gradnik|Razišči pakete|Ustvari različico|Uredi zasnovo|Dodaj na nadzorno ploščo",
        sv: "Egen widget|Widgetstudion|Skapa widget|Upptäck paket|Skapa en variant|Redigera design|Lägg till på panelen",
        ta: "தனிப்பயன் விட்ஜெட்|விட்ஜெட் ஸ்டுடியோ|விட்ஜெட்டை உருவாக்கு|தொகுப்புகளைத் தேடு|மாற்றியமை|வடிவமைப்பைத் திருத்து|முகப்புப் பலகையில் சேர்",
        th: "วิดเจ็ตแบบกำหนดเอง|สตูดิโอวิดเจ็ต|สร้างวิดเจ็ต|สำรวจแพ็ก|สร้างฉบับดัดแปลง|แก้ไขดีไซน์|เพิ่มลงในแดชบอร์ด",
        tr: "Özel widget|Widget Stüdyosu|Widget oluştur|Paketleri keşfet|Yeniden tasarla|Tasarımı düzenle|Panoya ekle",
        uk: "Власний віджет|Студія віджетів|Створити віджет|Знайти пакети|Створити варіант|Редагувати дизайн|Додати на панель",
        ur: "حسبِ ضرورت ویجٹ|ویجٹ اسٹوڈیو|ویجٹ بنائیں|پیک تلاش کریں|ریمکس کریں|ڈیزائن میں ترمیم کریں|ڈیش بورڈ میں شامل کریں",
        uz: "Maxsus vidjet|Vidjet studiyasi|Vidjet yaratish|Paketlarni ko‘rib chiqish|Yangi variant yaratish|Dizaynni tahrirlash|Panelga qo‘shish",
        vi: "Tiện ích tùy chỉnh|Studio tiện ích|Tạo tiện ích|Khám phá gói|Tạo biến thể|Chỉnh sửa thiết kế|Thêm vào bảng điều khiển",
        zh: "自定义小组件|小组件工作室|创建小组件|发现组件包|改编|编辑设计|添加到仪表板",
        zh_TW: "自訂小工具|小工具工作室|建立小工具|探索套件|改編|編輯設計|新增至儀表板",
    });

    section({
        en: "Combine text, clocks, counters and links in Widget Studio.",
        ar_SA: "اجمع بين النصوص والساعات والعدّادات والروابط في استوديو الأدوات.",
        az: "Vidcet studiyasında mətnləri, saatları, sayğacları və keçidləri birləşdirin.",
        bn: "উইজেট স্টুডিওতে লেখা, ঘড়ি, কাউন্টার ও লিঙ্ক একসঙ্গে সাজান।",
        cs: "Ve Studiu widgetů zkombinujte text, hodiny, počítadla a odkazy.",
        de: "Kombiniere Text, Uhren, Zähler und Links im Widget-Studio.",
        el: "Συνδυάστε κείμενο, ρολόγια, μετρητές και συνδέσμους στο Στούντιο γραφικών στοιχείων.",
        es: "Combina texto, relojes, contadores y enlaces en el Estudio de widgets.",
        fa: "در استودیوی ابزارک، متن، ساعت، شمارنده و پیوند را با هم ترکیب کنید.",
        fr: "Combinez du texte, des horloges, des compteurs et des liens dans le Studio de widgets.",
        hi: "विजेट स्टूडियो में टेक्स्ट, घड़ियाँ, काउंटर और लिंक एक साथ जोड़ें।",
        hu: "Kombinálj szöveget, órákat, számlálókat és hivatkozásokat a Modulstúdióban.",
        hy: "Վիջեթների ստուդիայում համադրեք տեքստ, ժամացույցներ, հաշվիչներ և հղումներ։",
        idn: "Gabungkan teks, jam, penghitung, dan tautan di Studio Widget.",
        it: "Combina testo, orologi, contatori e link nello Studio dei widget.",
        ja: "ウィジェットスタジオでテキスト、時計、カウンター、リンクを組み合わせます。",
        ko: "위젯 스튜디오에서 텍스트, 시계, 카운터, 링크를 조합하세요.",
        mr: "विजेट स्टुडिओमध्ये मजकूर, घड्याळे, काउंटर आणि दुवे एकत्र करा.",
        ne: "विजेट स्टुडियोमा पाठ, घडी, काउन्टर र लिङ्कहरू मिलाउनुहोस्।",
        pl: "Połącz tekst, zegary, liczniki i odnośniki w Studiu widżetów.",
        pt: "Combine texto, relógios, contadores e links no Estúdio de widgets.",
        ru: "Объединяйте текст, часы, счётчики и ссылки в Студии виджетов.",
        sl: "V Studiu gradnikov združite besedilo, ure, števce in povezave.",
        sv: "Kombinera text, klockor, räknare och länkar i Widgetstudion.",
        ta: "விட்ஜெட் ஸ்டுடியோவில் உரை, கடிகாரங்கள், எண்ணிகள் மற்றும் இணைப்புகளை ஒன்றிணைக்கவும்.",
        th: "รวมข้อความ นาฬิกา ตัวนับ และลิงก์ไว้ด้วยกันในสตูดิโอวิดเจ็ต",
        tr: "Widget Stüdyosu’nda metinleri, saatleri, sayaçları ve bağlantıları bir araya getirin.",
        uk: "Поєднуйте текст, годинники, лічильники й посилання в Студії віджетів.",
        ur: "ویجٹ اسٹوڈیو میں متن، گھڑیاں، کاؤنٹر اور لنکس یکجا کریں۔",
        uz: "Vidjet studiyasida matn, soatlar, hisoblagichlar va havolalarni birlashtiring.",
        vi: "Kết hợp văn bản, đồng hồ, bộ đếm và liên kết trong Studio tiện ích.",
        zh: "在小组件工作室中组合文字、时钟、计数器和链接。",
        zh_TW: "在小工具工作室中組合文字、時鐘、計數器和連結。",
    });

    section({
        en: "My dashboards|Search engines|Restore defaults|Save a copy|Back to Classic|New dashboard|Preview|Open Studio|Edit in Studio|Favorite|Favorites",
        ar_SA: "لوحات التحكم الخاصة بي|محركات البحث|استعادة الإعدادات الافتراضية|حفظ نسخة|العودة إلى الواجهة الكلاسيكية|لوحة تحكم جديدة|معاينة|فتح الاستوديو|تعديل في الاستوديو|إضافة إلى المفضلة|المفضلة",
        az: "Panellərim|Axtarış sistemləri|İlkin parametrləri bərpa et|Surətini saxla|Klassik görünüşə qayıt|Yeni panel|Önizləmə|Studiyanı aç|Studiyada redaktə et|Seçilmişlərə əlavə et|Seçilmişlər",
        bn: "আমার ড্যাশবোর্ডসমূহ|সার্চ ইঞ্জিন|ডিফল্ট সেটিংস ফিরিয়ে আনুন|একটি কপি সংরক্ষণ করুন|ক্লাসিকে ফিরুন|নতুন ড্যাশবোর্ড|প্রিভিউ|স্টুডিও খুলুন|স্টুডিওতে সম্পাদনা করুন|পছন্দে যোগ করুন|পছন্দের তালিকা",
        cs: "Moje nástěnky|Vyhledávače|Obnovit výchozí nastavení|Uložit kopii|Zpět na klasické zobrazení|Nová nástěnka|Náhled|Otevřít Studio|Upravit ve Studiu|Přidat k oblíbeným|Oblíbené",
        de: "Meine Dashboards|Suchmaschinen|Standardeinstellungen wiederherstellen|Kopie speichern|Zurück zur klassischen Ansicht|Neues Dashboard|Vorschau|Studio öffnen|Im Studio bearbeiten|Als Favorit markieren|Favoriten",
        el: "Οι πίνακές μου|Μηχανές αναζήτησης|Επαναφορά προεπιλογών|Αποθήκευση αντιγράφου|Επιστροφή στην κλασική προβολή|Νέος πίνακας|Προεπισκόπηση|Άνοιγμα Στούντιο|Επεξεργασία στο Στούντιο|Προσθήκη στα αγαπημένα|Αγαπημένα",
        es: "Mis paneles|Motores de búsqueda|Restaurar valores predeterminados|Guardar una copia|Volver a la vista clásica|Nuevo panel|Vista previa|Abrir el Estudio|Editar en el Estudio|Añadir a favoritos|Favoritos",
        fa: "داشبوردهای من|موتورهای جستجو|بازیابی تنظیمات پیش‌فرض|ذخیرهٔ یک کپی|بازگشت به نمای کلاسیک|داشبورد جدید|پیش‌نمایش|باز کردن استودیو|ویرایش در استودیو|افزودن به علاقه‌مندی‌ها|علاقه‌مندی‌ها",
        fr: "Mes tableaux de bord|Moteurs de recherche|Rétablir les valeurs par défaut|Enregistrer une copie|Revenir à la vue classique|Nouveau tableau de bord|Aperçu|Ouvrir le Studio|Modifier dans le Studio|Ajouter aux favoris|Favoris",
        hi: "मेरे डैशबोर्ड|सर्च इंजन|डिफ़ॉल्ट सेटिंग्स बहाल करें|एक कॉपी सेव करें|क्लासिक पर लौटें|नया डैशबोर्ड|पूर्वावलोकन|स्टूडियो खोलें|स्टूडियो में संपादित करें|पसंदीदा में जोड़ें|पसंदीदा",
        hu: "Irányítópultjaim|Keresőmotorok|Alapértékek visszaállítása|Másolat mentése|Vissza a klasszikus nézethez|Új irányítópult|Előnézet|Stúdió megnyitása|Szerkesztés a Stúdióban|Kedvencekhez adás|Kedvencek",
        hy: "Իմ վահանակները|Որոնման համակարգեր|Վերականգնել լռելյայն կարգավորումները|Պահել պատճենը|Վերադառնալ դասական տեսքին|Նոր վահանակ|Նախադիտում|Բացել ստուդիան|Խմբագրել ստուդիայում|Ավելացնել ընտրյալներին|Ընտրյալներ",
        idn: "Dasbor saya|Mesin pencari|Pulihkan setelan default|Simpan salinan|Kembali ke tampilan klasik|Dasbor baru|Pratinjau|Buka Studio|Edit di Studio|Tambahkan ke favorit|Favorit",
        it: "Le mie bacheche|Motori di ricerca|Ripristina impostazioni predefinite|Salva una copia|Torna alla vista classica|Nuova bacheca|Anteprima|Apri lo Studio|Modifica nello Studio|Aggiungi ai preferiti|Preferiti",
        ja: "マイダッシュボード|検索エンジン|初期設定に戻す|コピーを保存|クラシック表示に戻る|新しいダッシュボード|プレビュー|スタジオを開く|スタジオで編集|お気に入りに追加|お気に入り",
        ko: "내 대시보드|검색 엔진|기본값 복원|사본 저장|클래식 보기로 돌아가기|새 대시보드|미리 보기|스튜디오 열기|스튜디오에서 편집|즐겨찾기에 추가|즐겨찾기",
        mr: "माझे डॅशबोर्ड|शोध इंजिने|मूळ सेटिंग्ज पुनर्संचयित करा|प्रत जतन करा|क्लासिक दृश्यावर परत जा|नवीन डॅशबोर्ड|पूर्वावलोकन|स्टुडिओ उघडा|स्टुडिओमध्ये संपादित करा|आवडींमध्ये जोडा|आवडी",
        ne: "मेरा ड्यासबोर्डहरू|खोज इन्जिनहरू|पूर्वनिर्धारित सेटिङहरू पुनर्स्थापना गर्नुहोस्|प्रतिलिपि सुरक्षित गर्नुहोस्|क्लासिक दृश्यमा फर्कनुहोस्|नयाँ ड्यासबोर्ड|पूर्वावलोकन|स्टुडियो खोल्नुहोस्|स्टुडियोमा सम्पादन गर्नुहोस्|मनपर्नेमा थप्नुहोस्|मनपर्नेहरू",
        pl: "Moje pulpity|Wyszukiwarki|Przywróć ustawienia domyślne|Zapisz kopię|Wróć do widoku klasycznego|Nowy pulpit|Podgląd|Otwórz Studio|Edytuj w Studiu|Dodaj do ulubionych|Ulubione",
        pt: "Meus painéis|Mecanismos de pesquisa|Restaurar padrões|Salvar uma cópia|Voltar à visualização clássica|Novo painel|Prévia|Abrir o Estúdio|Editar no Estúdio|Adicionar aos favoritos|Favoritos",
        ru: "Мои панели|Поисковые системы|Восстановить настройки по умолчанию|Сохранить копию|Вернуться к классическому виду|Новая панель|Предпросмотр|Открыть Студию|Изменить в Студии|Добавить в избранное|Избранное",
        sl: "Moje nadzorne plošče|Iskalniki|Obnovi privzete nastavitve|Shrani kopijo|Nazaj na klasični pogled|Nova nadzorna plošča|Predogled|Odpri Studio|Uredi v Studiu|Dodaj med priljubljene|Priljubljeni",
        sv: "Mina paneler|Sökmotorer|Återställ standardinställningar|Spara en kopia|Tillbaka till klassisk vy|Ny panel|Förhandsvisning|Öppna studion|Redigera i studion|Lägg till som favorit|Favoriter",
        ta: "எனது முகப்புப் பலகைகள்|தேடுபொறிகள்|இயல்புநிலைகளை மீட்டமை|நகலைச் சேமி|கிளாசிக் காட்சிக்குத் திரும்பு|புதிய முகப்புப் பலகை|முன்னோட்டம்|ஸ்டுடியோவைத் திற|ஸ்டுடியோவில் திருத்து|பிடித்தவற்றில் சேர்|பிடித்தவை",
        th: "แดชบอร์ดของฉัน|เครื่องมือค้นหา|คืนค่าเริ่มต้น|บันทึกสำเนา|กลับไปที่มุมมองคลาสสิก|แดชบอร์ดใหม่|ตัวอย่าง|เปิดสตูดิโอ|แก้ไขในสตูดิโอ|เพิ่มในรายการโปรด|รายการโปรด",
        tr: "Panolarım|Arama motorları|Varsayılanları geri yükle|Bir kopyasını kaydet|Klasik görünüme dön|Yeni pano|Önizleme|Stüdyoyu aç|Stüdyoda düzenle|Favorilere ekle|Favoriler",
        uk: "Мої панелі|Пошукові системи|Відновити типові налаштування|Зберегти копію|Повернутися до класичного вигляду|Нова панель|Попередній перегляд|Відкрити Студію|Редагувати в Студії|Додати до обраного|Обране",
        ur: "میرے ڈیش بورڈز|سرچ انجن|پہلے سے طے شدہ ترتیبات بحال کریں|ایک نقل محفوظ کریں|کلاسک منظر پر واپس جائیں|نیا ڈیش بورڈ|پیش منظر|اسٹوڈیو کھولیں|اسٹوڈیو میں ترمیم کریں|پسندیدہ میں شامل کریں|پسندیدہ",
        uz: "Panellarim|Qidiruv tizimlari|Standart sozlamalarni tiklash|Nusxasini saqlash|Klassik ko‘rinishga qaytish|Yangi panel|Oldindan ko‘rish|Studiyani ochish|Studiyada tahrirlash|Sevimlilarga qo‘shish|Sevimlilar",
        vi: "Bảng điều khiển của tôi|Công cụ tìm kiếm|Khôi phục mặc định|Lưu bản sao|Quay lại giao diện cổ điển|Bảng điều khiển mới|Xem trước|Mở Studio|Chỉnh sửa trong Studio|Thêm vào mục yêu thích|Yêu thích",
        zh: "我的仪表板|搜索引擎|恢复默认设置|保存副本|返回经典视图|新建仪表板|预览|打开工作室|在工作室中编辑|添加到收藏|收藏夹",
        zh_TW: "我的儀表板|搜尋引擎|還原預設值|儲存副本|返回經典檢視|新增儀表板|預覽|開啟工作室|在工作室中編輯|加入最愛|我的最愛",
    });

    section({
        en: "Widget title",
        ar_SA: "عنوان الأداة",
        az: "Vidcet başlığı",
        bn: "উইজেটের শিরোনাম",
        cs: "Název widgetu",
        de: "Widget-Titel",
        el: "Τίτλος γραφικού στοιχείου",
        es: "Título del widget",
        fa: "عنوان ابزارک",
        fr: "Titre du widget",
        hi: "विजेट का शीर्षक",
        hu: "A widget címe",
        hy: "Վիջեթի վերնագիր",
        idn: "Judul widget",
        it: "Titolo del widget",
        ja: "ウィジェットのタイトル",
        ko: "위젯 제목",
        mr: "विजेटचे शीर्षक",
        ne: "विजेटको शीर्षक",
        pl: "Tytuł widżetu",
        pt: "Título do widget",
        ru: "Заголовок виджета",
        sl: "Naslov gradnika",
        sv: "Widgetrubrik",
        ta: "விட்ஜெட் தலைப்பு",
        th: "ชื่อวิดเจ็ต",
        tr: "Widget başlığı",
        uk: "Заголовок віджета",
        ur: "ویجیٹ کا عنوان",
        uz: "Vidjet sarlavhasi",
        vi: "Tiêu đề tiện ích",
        zh: "小组件标题",
        zh_TW: "小工具標題",
    });

    section({
        en: "Code widget|Original clock and weather",
        ar_SA: "أداة برمجية|الساعة والطقس الأصليان",
        az: "Kod vidceti|İlkin saat və hava",
        bn: "কোড উইজেট|মূল ঘড়ি ও আবহাওয়া",
        cs: "Widget s kódem|Původní hodiny a počasí",
        de: "Code-Widget|Ursprüngliche Uhr und Wetter",
        el: "Γραφικό στοιχείο κώδικα|Αρχικό ρολόι και καιρός",
        es: "Widget de código|Reloj y clima originales",
        fa: "ابزارک کد|ساعت و آب‌وهوای اصلی",
        fr: "Widget de code|Horloge et météo d’origine",
        hi: "कोड विजेट|मूल घड़ी और मौसम",
        hu: "Kódwidget|Eredeti óra és időjárás",
        hy: "Կոդի վիջեթ|Սկզբնական ժամացույց և եղանակ",
        idn: "Widget kode|Jam dan cuaca asli",
        it: "Widget di codice|Orologio e meteo originali",
        ja: "コードウィジェット|元の時計と天気",
        ko: "코드 위젯|기본 시계 및 날씨",
        mr: "कोड विजेट|मूळ घड्याळ आणि हवामान",
        ne: "कोड विजेट|मूल घडी र मौसम",
        pl: "Widżet z kodem|Oryginalny zegar i pogoda",
        pt: "Widget de código|Relógio e clima originais",
        ru: "Виджет с кодом|Исходные часы и погода",
        sl: "Gradnik s kodo|Prvotna ura in vreme",
        sv: "Kodwidget|Ursprunglig klocka och väder",
        ta: "குறியீட்டு விட்ஜெட்|அசல் கடிகாரம் மற்றும் வானிலை",
        th: "วิดเจ็ตโค้ด|นาฬิกาและสภาพอากาศเดิม",
        tr: "Kod widget’ı|Orijinal saat ve hava durumu",
        uk: "Віджет із кодом|Початковий годинник і погода",
        ur: "کوڈ ویجیٹ|اصل گھڑی اور موسم",
        uz: "Kod vidjeti|Asl soat va ob-havo",
        vi: "Tiện ích mã|Đồng hồ và thời tiết gốc",
        zh: "代码小组件|原版时钟和天气",
        zh_TW: "程式碼小工具|原版時鐘和天氣",
    });
    section({
        en: "Design a card with HTML and CSS.",
        ar_SA: "صمّم بطاقة باستخدام HTML وCSS.",
        az: "HTML və CSS ilə kart yaradın.",
        bn: "HTML ও CSS দিয়ে কার্ড তৈরি করুন।",
        cs: "Navrhněte kartu pomocí HTML a CSS.",
        de: "Gestalte eine Karte mit HTML und CSS.",
        el: "Σχεδιάστε μια κάρτα με HTML και CSS.",
        es: "Diseña una tarjeta con HTML y CSS.",
        fa: "با HTML و CSS یک کارت طراحی کنید.",
        fr: "Créez une carte en HTML et CSS.",
        hi: "HTML और CSS से कार्ड बनाएँ।",
        hu: "Készíts kártyát HTML és CSS segítségével.",
        hy: "Ստեղծեք քարտ HTML-ի և CSS-ի միջոցով։",
        idn: "Rancang kartu dengan HTML dan CSS.",
        it: "Crea una scheda con HTML e CSS.",
        ja: "HTML と CSS でカードをデザインします。",
        ko: "HTML과 CSS로 카드를 만드세요.",
        mr: "HTML आणि CSS सह कार्ड तयार करा.",
        ne: "HTML र CSS प्रयोग गरी कार्ड बनाउनुहोस्।",
        pl: "Zaprojektuj kartę w HTML i CSS.",
        pt: "Crie um cartão com HTML e CSS.",
        ru: "Создайте карточку с помощью HTML и CSS.",
        sl: "Oblikujte kartico s HTML in CSS.",
        sv: "Skapa ett kort med HTML och CSS.",
        ta: "HTML மற்றும் CSS மூலம் அட்டையை வடிவமைக்கவும்.",
        th: "ออกแบบการ์ดด้วย HTML และ CSS",
        tr: "HTML ve CSS ile kart oluşturun.",
        uk: "Створіть картку за допомогою HTML і CSS.",
        ur: "HTML اور CSS کے ساتھ کارڈ بنائیں۔",
        uz: "HTML va CSS yordamida karta yarating.",
        vi: "Thiết kế thẻ bằng HTML và CSS.",
        zh: "使用 HTML 和 CSS 设计卡片。",
        zh_TW: "使用 HTML 和 CSS 設計卡片。",
    });
    section({
        en: "Quick search|Shortcut collection",
        ar_SA: "بحث سريع|مجموعة اختصارات",
        az: "Sürətli axtarış|Qısayol kolleksiyası",
        bn: "দ্রুত অনুসন্ধান|শর্টকাটের সংগ্রহ",
        cs: "Rychlé vyhledávání|Sbírka zkratek",
        de: "Schnellsuche|Verknüpfungssammlung",
        el: "Γρήγορη αναζήτηση|Συλλογή συντομεύσεων",
        es: "Búsqueda rápida|Colección de accesos directos",
        fa: "جستجوی سریع|مجموعهٔ میان‌برها",
        fr: "Recherche rapide|Collection de raccourcis",
        hi: "त्वरित खोज|शॉर्टकट संग्रह",
        hu: "Gyorskeresés|Parancsikon-gyűjtemény",
        hy: "Արագ որոնում|Դյուրանցումների հավաքածու",
        idn: "Pencarian cepat|Koleksi pintasan",
        it: "Ricerca rapida|Raccolta di scorciatoie",
        ja: "クイック検索|ショートカット集",
        ko: "빠른 검색|바로가기 모음",
        mr: "झटपट शोध|शॉर्टकट संग्रह",
        ne: "द्रुत खोज|सर्टकट सङ्ग्रह",
        pl: "Szybkie wyszukiwanie|Kolekcja skrótów",
        pt: "Pesquisa rápida|Coleção de atalhos",
        ru: "Быстрый поиск|Коллекция ярлыков",
        sl: "Hitro iskanje|Zbirka bližnjic",
        sv: "Snabbsökning|Samling med genvägar",
        ta: "விரைவுத் தேடல்|குறுக்குவழித் தொகுப்பு",
        th: "ค้นหาด่วน|ชุดทางลัด",
        tr: "Hızlı arama|Kısayol koleksiyonu",
        uk: "Швидкий пошук|Колекція ярликів",
        ur: "فوری تلاش|شارٹ کٹس کا مجموعہ",
        uz: "Tezkor qidiruv|Yorliqlar to‘plami",
        vi: "Tìm kiếm nhanh|Bộ sưu tập lối tắt",
        zh: "快速搜索|快捷方式集",
        zh_TW: "快速搜尋|捷徑集",
    });

    section({
        en: "Search with a provider you choose.",
        ar_SA: "ابحث باستخدام محرك البحث الذي تختاره.",
        az: "Seçdiyiniz axtarış sistemindən istifadə edin.",
        bn: "আপনার পছন্দের সার্চ ইঞ্জিন দিয়ে খুঁজুন।",
        cs: "Vyhledávejte pomocí zvoleného vyhledávače.",
        de: "Suche mit einer Suchmaschine deiner Wahl.",
        el: "Αναζητήστε με τη μηχανή αναζήτησης της επιλογής σας.",
        es: "Busca con el motor de búsqueda que prefieras.",
        fa: "با موتور جستجوی دلخواهتان جستجو کنید.",
        fr: "Utilisez le moteur de recherche de votre choix.",
        hi: "अपनी पसंद के सर्च इंजन से खोजें।",
        hu: "Keress az általad választott keresőmotorral.",
        hy: "Որոնեք ձեր ընտրած որոնման համակարգով։",
        idn: "Cari dengan mesin pencari pilihan Anda.",
        it: "Cerca con il motore di ricerca che preferisci.",
        ja: "お好みの検索エンジンで検索します。",
        ko: "원하는 검색 엔진으로 검색하세요.",
        mr: "तुमच्या आवडीच्या शोध इंजिनने शोधा.",
        ne: "आफूले रोजेको खोज इन्जिनबाट खोज्नुहोस्।",
        pl: "Korzystaj z wybranej wyszukiwarki.",
        pt: "Pesquise com o mecanismo de sua escolha.",
        ru: "Ищите с помощью выбранной поисковой системы.",
        sl: "Iščite z izbranim iskalnikom.",
        sv: "Sök med en sökmotor du väljer själv.",
        ta: "நீங்கள் விரும்பும் தேடுபொறியில் தேடுங்கள்.",
        th: "ค้นหาด้วยเครื่องมือค้นหาที่คุณเลือก",
        tr: "Seçtiğiniz arama motoruyla arama yapın.",
        uk: "Шукайте за допомогою вибраної пошукової системи.",
        ur: "اپنی پسند کے سرچ انجن سے تلاش کریں۔",
        uz: "O‘zingiz tanlagan qidiruv tizimi orqali qidiring.",
        vi: "Tìm kiếm bằng công cụ bạn chọn.",
        zh: "使用你选择的搜索引擎进行搜索。",
        zh_TW: "使用你選擇的搜尋引擎進行搜尋。",
    });

    section({
        en: "Group saved shortcuts on this dashboard.",
        ar_SA: "اجمع الاختصارات المحفوظة في لوحة التحكم هذه.",
        az: "Saxlanmış qısayolları bu paneldə qruplaşdırın.",
        bn: "এই ড্যাশবোর্ডে সংরক্ষিত শর্টকাটগুলো একসঙ্গে সাজান।",
        cs: "Seskupte uložené zkratky na této nástěnce.",
        de: "Gruppiere gespeicherte Verknüpfungen auf diesem Dashboard.",
        el: "Ομαδοποιήστε τις αποθηκευμένες συντομεύσεις σε αυτόν τον πίνακα.",
        es: "Agrupa los accesos directos guardados en este panel.",
        fa: "میان‌برهای ذخیره‌شده را در این داشبورد گروه‌بندی کنید.",
        fr: "Regroupez vos raccourcis enregistrés sur ce tableau de bord.",
        hi: "सेव किए गए शॉर्टकट को इस डैशबोर्ड पर एक साथ रखें।",
        hu: "Csoportosítsd a mentett parancsikonokat ezen az irányítópulton.",
        hy: "Խմբավորեք պահված դյուրանցումներն այս վահանակում։",
        idn: "Kelompokkan pintasan yang disimpan di dasbor ini.",
        it: "Raggruppa le scorciatoie salvate su questa bacheca.",
        ja: "保存したショートカットをこのダッシュボードにまとめます。",
        ko: "저장된 바로가기를 이 대시보드에 모아 보세요.",
        mr: "जतन केलेले शॉर्टकट या डॅशबोर्डवर एकत्र करा.",
        ne: "सुरक्षित गरिएका सर्टकटहरू यस ड्यासबोर्डमा समूहबद्ध गर्नुहोस्।",
        pl: "Pogrupuj zapisane skróty na tym pulpicie.",
        pt: "Agrupe os atalhos salvos neste painel.",
        ru: "Объединяйте сохранённые ярлыки в группы на этой панели.",
        sl: "Združite shranjene bližnjice na tej nadzorni plošči.",
        sv: "Gruppera sparade genvägar på den här panelen.",
        ta: "சேமித்த குறுக்குவழிகளை இந்த முகப்புப் பலகையில் குழுவாக்குங்கள்.",
        th: "จัดกลุ่มทางลัดที่บันทึกไว้บนแดชบอร์ดนี้",
        tr: "Kaydedilmiş kısayolları bu panoda gruplandırın.",
        uk: "Групуйте збережені ярлики на цій панелі.",
        ur: "محفوظ کیے گئے شارٹ کٹس کو اس ڈیش بورڈ پر یکجا کریں۔",
        uz: "Saqlangan yorliqlarni ushbu panelda guruhlang.",
        vi: "Nhóm các lối tắt đã lưu trên bảng điều khiển này.",
        zh: "在此仪表板上对已保存的快捷方式进行分组。",
        zh_TW: "在此儀表板上將已儲存的捷徑分組。",
    });

    // These labels are already maintained by the classic settings page.
    for (const [label, key] of Object.entries({
        "Edit palette": "editPalette", "Save": "saveAPI", "Close": "menuCloseText",
        "Search": "enterBtn", "Shortcuts": "shortcutsText"
    })) {
        words.set(label, getTranslation(key, label));
    }
    words.set("System", words.get("system"));
    if (lang === "ne") {
        words.set("Save", "सुरक्षित गर्नुहोस्");
        words.set("Close", "बन्द गर्नुहोस्");
    }
    if (lang === "de" || lang === "ar_SA") addDescriptions(words, lang);
    current = {lang, words};
    return current;
}

function widgetMessages(lang, shared) {
    const words = new Map();
    for (const label of ["Add", "Edit", "Delete", "Save", "Cancel", "Today", "Countdown", "Undo", "Redo", "Search"]) {
        words.set(label, shared.get(label) ?? label);
    }
    const section = sectionFor(lang, words);
    section({
        en: "Choose note|Note text|Write a note…|New note|New|Pin|Unpin|Undo delete|Retry save",
        ar_SA: "اختيار ملاحظة|نص الملاحظة|اكتب ملاحظة…|ملاحظة جديدة|جديد|تثبيت|إلغاء التثبيت|التراجع عن الحذف|إعادة محاولة الحفظ",
        az: "Qeyd seç|Qeydin mətni|Qeyd yazın…|Yeni qeyd|Yeni|Bərkit|Bərkitməni ləğv et|Silməni geri al|Yenidən saxla",
        bn: "নোট বেছে নিন|নোটের লেখা|একটি নোট লিখুন…|নতুন নোট|নতুন|পিন করুন|পিন খুলুন|মোছা পূর্বাবস্থায় ফেরান|আবার সংরক্ষণ করুন",
        cs: "Vybrat poznámku|Text poznámky|Napište poznámku…|Nová poznámka|Nová|Připnout|Odepnout|Vrátit smazání|Zkusit uložit znovu",
        de: "Notiz auswählen|Notiztext|Notiz schreiben…|Neue Notiz|Neu|Anheften|Lösen|Löschen rückgängig machen|Erneut speichern",
        el: "Επιλογή σημείωσης|Κείμενο σημείωσης|Γράψτε μια σημείωση…|Νέα σημείωση|Νέο|Καρφίτσωμα|Ξεκαρφίτσωμα|Αναίρεση διαγραφής|Νέα προσπάθεια αποθήκευσης",
        es: "Elegir nota|Texto de la nota|Escribe una nota…|Nueva nota|Nuevo|Fijar|Desfijar|Deshacer eliminación|Volver a guardar",
        fa: "انتخاب یادداشت|متن یادداشت|یادداشتی بنویسید…|یادداشت جدید|جدید|سنجاق کردن|برداشتن سنجاق|لغو حذف|تلاش دوباره برای ذخیره",
        fr: "Choisir une note|Texte de la note|Écrivez une note…|Nouvelle note|Nouveau|Épingler|Désépingler|Annuler la suppression|Réessayer d’enregistrer",
        hi: "नोट चुनें|नोट का टेक्स्ट|नोट लिखें…|नया नोट|नया|पिन करें|पिन हटाएँ|हटाना पूर्ववत करें|फिर से सेव करें",
        hu: "Jegyzet kiválasztása|Jegyzet szövege|Írj jegyzetet…|Új jegyzet|Új|Rögzítés|Rögzítés feloldása|Törlés visszavonása|Mentés újra",
        hy: "Ընտրել նշումը|Նշման տեքստը|Գրեք նշում…|Նոր նշում|Նոր|Ամրացնել|Ապամրացնել|Չեղարկել ջնջումը|Կրկին փորձել պահել",
        idn: "Pilih catatan|Teks catatan|Tulis catatan…|Catatan baru|Baru|Sematkan|Lepas sematan|Urungkan penghapusan|Coba simpan lagi",
        it: "Scegli nota|Testo della nota|Scrivi una nota…|Nuova nota|Nuovo|Fissa|Rimuovi fissaggio|Annulla eliminazione|Riprova a salvare",
        ja: "メモを選択|メモの本文|メモを書く…|新しいメモ|新規|固定|固定を解除|削除を元に戻す|保存を再試行",
        ko: "메모 선택|메모 내용|메모 작성…|새 메모|새로 만들기|고정|고정 해제|삭제 취소|저장 다시 시도",
        mr: "नोंद निवडा|नोंदीचा मजकूर|नोंद लिहा…|नवीन नोंद|नवीन|पिन करा|पिन काढा|हटवणे पूर्ववत करा|पुन्हा जतन करा",
        ne: "टिपोट छान्नुहोस्|टिपोटको पाठ|टिपोट लेख्नुहोस्…|नयाँ टिपोट|नयाँ|पिन गर्नुहोस्|पिन हटाउनुहोस्|मेटाएको उल्टाउनुहोस्|फेरि सुरक्षित गर्नुहोस्",
        pl: "Wybierz notatkę|Treść notatki|Napisz notatkę…|Nowa notatka|Nowy|Przypnij|Odepnij|Cofnij usunięcie|Spróbuj zapisać ponownie",
        pt: "Escolher nota|Texto da nota|Escreva uma nota…|Nova nota|Novo|Fixar|Desafixar|Desfazer exclusão|Tentar salvar novamente",
        ru: "Выбрать заметку|Текст заметки|Напишите заметку…|Новая заметка|Создать|Закрепить|Открепить|Отменить удаление|Повторить сохранение",
        sl: "Izberi beležko|Besedilo beležke|Napišite beležko…|Nova beležka|Novo|Pripni|Odpni|Razveljavi brisanje|Znova poskusi shraniti",
        sv: "Välj anteckning|Anteckningstext|Skriv en anteckning…|Ny anteckning|Ny|Fäst|Lossa|Ångra borttagning|Försök spara igen",
        ta: "குறிப்பைத் தேர்ந்தெடு|குறிப்பின் உரை|குறிப்பு எழுதுங்கள்…|புதிய குறிப்பு|புதியது|பின் செய்|பின்னை அகற்று|நீக்கத்தைச் செயல்தவிர்|மீண்டும் சேமிக்க முயல்",
        th: "เลือกบันทึก|ข้อความในบันทึก|เขียนบันทึก…|บันทึกใหม่|ใหม่|ปักหมุด|เลิกปักหมุด|เลิกทำการลบ|ลองบันทึกอีกครั้ง",
        tr: "Not seç|Not metni|Bir not yazın…|Yeni not|Yeni|Sabitle|Sabitlemeyi kaldır|Silmeyi geri al|Tekrar kaydet",
        uk: "Вибрати нотатку|Текст нотатки|Напишіть нотатку…|Нова нотатка|Створити|Закріпити|Відкріпити|Скасувати видалення|Повторити збереження",
        ur: "نوٹ منتخب کریں|نوٹ کا متن|نوٹ لکھیں…|نیا نوٹ|نیا|پن کریں|پن ہٹائیں|حذف کرنا واپس لیں|دوبارہ محفوظ کریں",
        uz: "Qaydni tanlash|Qayd matni|Qayd yozing…|Yangi qayd|Yangi|Mahkamlash|Mahkamlashni bekor qilish|O‘chirishni bekor qilish|Qayta saqlash",
        vi: "Chọn ghi chú|Nội dung ghi chú|Viết ghi chú…|Ghi chú mới|Tạo mới|Ghim|Bỏ ghim|Hoàn tác xóa|Thử lưu lại",
        zh: "选择笔记|笔记内容|写笔记…|新建笔记|新建|置顶|取消置顶|撤销删除|重新保存",
        zh_TW: "選擇筆記|筆記內容|撰寫筆記…|新增筆記|新增|釘選|取消釘選|復原刪除|重新儲存",
    });

    section({
        en: "Task title|Add a task…|All tasks|Show less|Undo completion|Tasks completed|Habit name|New habit…|Add habit|Card title|New card…",
        ar_SA: "عنوان المهمة|أضف مهمة…|كل المهام|عرض أقل|التراجع عن الإكمال|المهام المكتملة|اسم العادة|عادة جديدة…|إضافة عادة|عنوان البطاقة|بطاقة جديدة…",
        az: "Tapşırığın adı|Tapşırıq əlavə edin…|Bütün tapşırıqlar|Daha az göstər|Tamamlamanı geri al|Tamamlanmış tapşırıqlar|Vərdişin adı|Yeni vərdiş…|Vərdiş əlavə et|Kartın adı|Yeni kart…",
        bn: "কাজের শিরোনাম|কাজ যোগ করুন…|সব কাজ|কম দেখান|সম্পন্ন চিহ্ন সরান|সম্পন্ন কাজ|অভ্যাসের নাম|নতুন অভ্যাস…|অভ্যাস যোগ করুন|কার্ডের শিরোনাম|নতুন কার্ড…",
        cs: "Název úkolu|Přidat úkol…|Všechny úkoly|Zobrazit méně|Zrušit dokončení|Dokončené úkoly|Název návyku|Nový návyk…|Přidat návyk|Název karty|Nová karta…",
        de: "Aufgabentitel|Aufgabe hinzufügen…|Alle Aufgaben|Weniger anzeigen|Als unerledigt markieren|Erledigte Aufgaben|Name der Gewohnheit|Neue Gewohnheit…|Gewohnheit hinzufügen|Kartentitel|Neue Karte…",
        el: "Τίτλος εργασίας|Προσθήκη εργασίας…|Όλες οι εργασίες|Εμφάνιση λιγότερων|Αναίρεση ολοκλήρωσης|Ολοκληρωμένες εργασίες|Όνομα συνήθειας|Νέα συνήθεια…|Προσθήκη συνήθειας|Τίτλος κάρτας|Νέα κάρτα…",
        es: "Título de la tarea|Añadir una tarea…|Todas las tareas|Mostrar menos|Marcar como pendiente|Tareas completadas|Nombre del hábito|Nuevo hábito…|Añadir hábito|Título de la tarjeta|Nueva tarjeta…",
        fa: "عنوان کار|افزودن کار…|همهٔ کارها|نمایش کمتر|لغو تکمیل|کارهای انجام‌شده|نام عادت|عادت جدید…|افزودن عادت|عنوان کارت|کارت جدید…",
        fr: "Titre de la tâche|Ajouter une tâche…|Toutes les tâches|Afficher moins|Marquer comme à faire|Tâches terminées|Nom de l’habitude|Nouvelle habitude…|Ajouter une habitude|Titre de la carte|Nouvelle carte…",
        hi: "कार्य का शीर्षक|कार्य जोड़ें…|सभी कार्य|कम दिखाएँ|पूरा होने का निशान हटाएँ|पूरे हुए कार्य|आदत का नाम|नई आदत…|आदत जोड़ें|कार्ड का शीर्षक|नया कार्ड…",
        hu: "Feladat címe|Feladat hozzáadása…|Minden feladat|Kevesebb|Befejezés visszavonása|Befejezett feladatok|Szokás neve|Új szokás…|Szokás hozzáadása|Kártya címe|Új kártya…",
        hy: "Առաջադրանքի վերնագիր|Ավելացնել առաջադրանք…|Բոլոր առաջադրանքները|Ցույց տալ ավելի քիչ|Չեղարկել ավարտը|Ավարտված առաջադրանքներ|Սովորության անվանումը|Նոր սովորություն…|Ավելացնել սովորություն|Քարտի վերնագիր|Նոր քարտ…",
        idn: "Judul tugas|Tambahkan tugas…|Semua tugas|Tampilkan lebih sedikit|Batalkan penyelesaian|Tugas selesai|Nama kebiasaan|Kebiasaan baru…|Tambahkan kebiasaan|Judul kartu|Kartu baru…",
        it: "Titolo attività|Aggiungi un’attività…|Tutte le attività|Mostra meno|Segna come da fare|Attività completate|Nome abitudine|Nuova abitudine…|Aggiungi abitudine|Titolo scheda|Nuova scheda…",
        ja: "タスク名|タスクを追加…|すべてのタスク|表示を減らす|未完了に戻す|完了したタスク|習慣名|新しい習慣…|習慣を追加|カード名|新しいカード…",
        ko: "작업 제목|작업 추가…|모든 작업|간략히 보기|완료 취소|완료된 작업|습관 이름|새 습관…|습관 추가|카드 제목|새 카드…",
        mr: "कामाचे शीर्षक|काम जोडा…|सर्व कामे|कमी दाखवा|पूर्ण केल्याची खूण काढा|पूर्ण झालेली कामे|सवयीचे नाव|नवीन सवय…|सवय जोडा|कार्डचे शीर्षक|नवीन कार्ड…",
        ne: "कार्यको शीर्षक|कार्य थप्नुहोस्…|सबै कार्यहरू|कम देखाउनुहोस्|पूरा भएको चिन्ह हटाउनुहोस्|पूरा भएका कार्यहरू|बानीको नाम|नयाँ बानी…|बानी थप्नुहोस्|कार्डको शीर्षक|नयाँ कार्ड…",
        pl: "Tytuł zadania|Dodaj zadanie…|Wszystkie zadania|Pokaż mniej|Cofnij ukończenie|Ukończone zadania|Nazwa nawyku|Nowy nawyk…|Dodaj nawyk|Tytuł karty|Nowa karta…",
        pt: "Título da tarefa|Adicionar uma tarefa…|Todas as tarefas|Mostrar menos|Marcar como pendente|Tarefas concluídas|Nome do hábito|Novo hábito…|Adicionar hábito|Título do cartão|Novo cartão…",
        ru: "Название задачи|Добавить задачу…|Все задачи|Показать меньше|Снять отметку о выполнении|Выполненные задачи|Название привычки|Новая привычка…|Добавить привычку|Название карточки|Новая карточка…",
        sl: "Naslov opravila|Dodaj opravilo…|Vsa opravila|Pokaži manj|Razveljavi dokončanje|Dokončana opravila|Ime navade|Nova navada…|Dodaj navado|Naslov kartice|Nova kartica…",
        sv: "Uppgiftens titel|Lägg till en uppgift…|Alla uppgifter|Visa mindre|Ångra slutförande|Slutförda uppgifter|Vanans namn|Ny vana…|Lägg till vana|Kortets titel|Nytt kort…",
        ta: "பணியின் தலைப்பு|பணியைச் சேர்…|அனைத்துப் பணிகளும்|குறைவாகக் காட்டு|நிறைவு செய்ததைச் செயல்தவிர்|முடித்த பணிகள்|பழக்கத்தின் பெயர்|புதிய பழக்கம்…|பழக்கத்தைச் சேர்|அட்டையின் தலைப்பு|புதிய அட்டை…",
        th: "ชื่องาน|เพิ่มงาน…|งานทั้งหมด|แสดงน้อยลง|ยกเลิกการทำเครื่องหมายว่าเสร็จ|งานที่เสร็จแล้ว|ชื่อนิสัย|นิสัยใหม่…|เพิ่มนิสัย|ชื่อการ์ด|การ์ดใหม่…",
        tr: "Görev başlığı|Görev ekle…|Tüm görevler|Daha az göster|Tamamlamayı geri al|Tamamlanan görevler|Alışkanlık adı|Yeni alışkanlık…|Alışkanlık ekle|Kart başlığı|Yeni kart…",
        uk: "Назва завдання|Додати завдання…|Усі завдання|Показати менше|Скасувати виконання|Виконані завдання|Назва звички|Нова звичка…|Додати звичку|Назва картки|Нова картка…",
        ur: "کام کا عنوان|کام شامل کریں…|تمام کام|کم دکھائیں|تکمیل کا نشان ہٹائیں|مکمل شدہ کام|عادت کا نام|نئی عادت…|عادت شامل کریں|کارڈ کا عنوان|نیا کارڈ…",
        uz: "Vazifa nomi|Vazifa qo‘shish…|Barcha vazifalar|Kamroq ko‘rsatish|Bajarilganlik belgisini olib tashlash|Bajarilgan vazifalar|Odat nomi|Yangi odat…|Odat qo‘shish|Karta nomi|Yangi karta…",
        vi: "Tiêu đề công việc|Thêm công việc…|Tất cả công việc|Thu gọn|Đánh dấu chưa hoàn thành|Công việc đã hoàn thành|Tên thói quen|Thói quen mới…|Thêm thói quen|Tiêu đề thẻ|Thẻ mới…",
        zh: "任务标题|添加任务…|全部任务|收起|撤销完成|已完成的任务|习惯名称|新习惯…|添加习惯|卡片标题|新卡片…",
        zh_TW: "工作標題|新增工作…|所有工作|收合|取消完成|已完成的工作|習慣名稱|新習慣…|新增習慣|卡片標題|新卡片…",
    });

    section({
        en: "Previous month|Next month|Go to today|Calendar days|Event title|Event time (optional)|Add event|Save event|Cancel edit|Weekly schedule|Import calendar|Open calendar file|Import events",
        ar_SA: "الشهر السابق|الشهر التالي|الانتقال إلى اليوم|أيام التقويم|عنوان الحدث|وقت الحدث (اختياري)|إضافة حدث|حفظ الحدث|إلغاء التعديل|الجدول الأسبوعي|استيراد تقويم|فتح ملف تقويم|استيراد الأحداث",
        az: "Əvvəlki ay|Növbəti ay|Bu günə keç|Təqvim günləri|Tədbirin adı|Tədbirin vaxtı (istəyə bağlı)|Tədbir əlavə et|Tədbiri saxla|Redaktəni ləğv et|Həftəlik cədvəl|Təqvimi idxal et|Təqvim faylını aç|Tədbirləri idxal et",
        bn: "আগের মাস|পরের মাস|আজকের তারিখে যান|ক্যালেন্ডারের দিন|ইভেন্টের শিরোনাম|ইভেন্টের সময় (ঐচ্ছিক)|ইভেন্ট যোগ করুন|ইভেন্ট সংরক্ষণ করুন|সম্পাদনা বাতিল করুন|সাপ্তাহিক সময়সূচি|ক্যালেন্ডার আমদানি করুন|ক্যালেন্ডার ফাইল খুলুন|ইভেন্ট আমদানি করুন",
        cs: "Předchozí měsíc|Další měsíc|Přejít na dnešek|Dny v kalendáři|Název události|Čas události (volitelné)|Přidat událost|Uložit událost|Zrušit úpravy|Týdenní plán|Importovat kalendář|Otevřít soubor kalendáře|Importovat události",
        de: "Vorheriger Monat|Nächster Monat|Zu heute springen|Kalendertage|Termintitel|Uhrzeit (optional)|Termin hinzufügen|Termin speichern|Bearbeitung abbrechen|Wochenplan|Kalender importieren|Kalenderdatei öffnen|Termine importieren",
        el: "Προηγούμενος μήνας|Επόμενος μήνας|Μετάβαση στο σήμερα|Ημέρες ημερολογίου|Τίτλος συμβάντος|Ώρα συμβάντος (προαιρετικά)|Προσθήκη συμβάντος|Αποθήκευση συμβάντος|Ακύρωση επεξεργασίας|Εβδομαδιαίο πρόγραμμα|Εισαγωγή ημερολογίου|Άνοιγμα αρχείου ημερολογίου|Εισαγωγή συμβάντων",
        es: "Mes anterior|Mes siguiente|Ir a hoy|Días del calendario|Título del evento|Hora del evento (opcional)|Añadir evento|Guardar evento|Cancelar edición|Horario semanal|Importar calendario|Abrir archivo de calendario|Importar eventos",
        fa: "ماه قبل|ماه بعد|رفتن به امروز|روزهای تقویم|عنوان رویداد|زمان رویداد (اختیاری)|افزودن رویداد|ذخیرهٔ رویداد|لغو ویرایش|برنامهٔ هفتگی|وارد کردن تقویم|باز کردن فایل تقویم|وارد کردن رویدادها",
        fr: "Mois précédent|Mois suivant|Aller à aujourd’hui|Jours du calendrier|Titre de l’événement|Heure de l’événement (facultatif)|Ajouter un événement|Enregistrer l’événement|Annuler la modification|Planning hebdomadaire|Importer un calendrier|Ouvrir un fichier de calendrier|Importer les événements",
        hi: "पिछला महीना|अगला महीना|आज पर जाएँ|कैलेंडर के दिन|इवेंट का शीर्षक|इवेंट का समय (वैकल्पिक)|इवेंट जोड़ें|इवेंट सेव करें|संपादन रद्द करें|साप्ताहिक शेड्यूल|कैलेंडर आयात करें|कैलेंडर फ़ाइल खोलें|इवेंट आयात करें",
        hu: "Előző hónap|Következő hónap|Ugrás a mai napra|Naptári napok|Esemény címe|Esemény ideje (nem kötelező)|Esemény hozzáadása|Esemény mentése|Szerkesztés megszakítása|Heti ütemezés|Naptár importálása|Naptárfájl megnyitása|Események importálása",
        hy: "Նախորդ ամիս|Հաջորդ ամիս|Անցնել այսօրվան|Օրացույցի օրեր|Իրադարձության վերնագիր|Իրադարձության ժամը (ըստ ցանկության)|Ավելացնել իրադարձություն|Պահել իրադարձությունը|Չեղարկել խմբագրումը|Շաբաթական ժամանակացույց|Ներմուծել օրացույց|Բացել օրացույցի ֆայլը|Ներմուծել իրադարձություններ",
        idn: "Bulan sebelumnya|Bulan berikutnya|Ke hari ini|Hari dalam kalender|Judul acara|Waktu acara (opsional)|Tambahkan acara|Simpan acara|Batalkan pengeditan|Jadwal mingguan|Impor kalender|Buka file kalender|Impor acara",
        it: "Mese precedente|Mese successivo|Vai a oggi|Giorni del calendario|Titolo evento|Ora dell’evento (facoltativa)|Aggiungi evento|Salva evento|Annulla modifica|Programma settimanale|Importa calendario|Apri file di calendario|Importa eventi",
        ja: "前の月|次の月|今日に移動|カレンダーの日付|予定のタイトル|予定の時刻（任意）|予定を追加|予定を保存|編集をキャンセル|週間スケジュール|カレンダーをインポート|カレンダーファイルを開く|予定をインポート",
        ko: "이전 달|다음 달|오늘로 이동|달력 날짜|일정 제목|일정 시간(선택 사항)|일정 추가|일정 저장|편집 취소|주간 일정|캘린더 가져오기|캘린더 파일 열기|일정 가져오기",
        mr: "मागील महिना|पुढील महिना|आजच्या दिवसावर जा|दिनदर्शिकेतील दिवस|कार्यक्रमाचे शीर्षक|कार्यक्रमाची वेळ (ऐच्छिक)|कार्यक्रम जोडा|कार्यक्रम जतन करा|संपादन रद्द करा|साप्ताहिक वेळापत्रक|दिनदर्शिका आयात करा|दिनदर्शिका फाइल उघडा|कार्यक्रम आयात करा",
        ne: "अघिल्लो महिना|अर्को महिना|आजको दिनमा जानुहोस्|पात्रोका दिनहरू|कार्यक्रमको शीर्षक|कार्यक्रमको समय (ऐच्छिक)|कार्यक्रम थप्नुहोस्|कार्यक्रम सुरक्षित गर्नुहोस्|सम्पादन रद्द गर्नुहोस्|साप्ताहिक तालिका|पात्रो आयात गर्नुहोस्|पात्रोको फाइल खोल्नुहोस्|कार्यक्रमहरू आयात गर्नुहोस्",
        pl: "Poprzedni miesiąc|Następny miesiąc|Przejdź do dzisiaj|Dni kalendarza|Tytuł wydarzenia|Godzina wydarzenia (opcjonalnie)|Dodaj wydarzenie|Zapisz wydarzenie|Anuluj edycję|Harmonogram tygodniowy|Importuj kalendarz|Otwórz plik kalendarza|Importuj wydarzenia",
        pt: "Mês anterior|Próximo mês|Ir para hoje|Dias do calendário|Título do evento|Horário do evento (opcional)|Adicionar evento|Salvar evento|Cancelar edição|Agenda semanal|Importar calendário|Abrir arquivo de calendário|Importar eventos",
        ru: "Предыдущий месяц|Следующий месяц|Перейти к сегодняшнему дню|Дни календаря|Название события|Время события (необязательно)|Добавить событие|Сохранить событие|Отменить изменения|Расписание на неделю|Импортировать календарь|Открыть файл календаря|Импортировать события",
        sl: "Prejšnji mesec|Naslednji mesec|Pojdi na današnji dan|Dnevi v koledarju|Naslov dogodka|Čas dogodka (neobvezno)|Dodaj dogodek|Shrani dogodek|Prekliči urejanje|Tedenski urnik|Uvozi koledar|Odpri datoteko koledarja|Uvozi dogodke",
        sv: "Föregående månad|Nästa månad|Gå till i dag|Kalenderdagar|Händelsens titel|Tid för händelse (valfritt)|Lägg till händelse|Spara händelse|Avbryt redigering|Veckoschema|Importera kalender|Öppna kalenderfil|Importera händelser",
        ta: "முந்தைய மாதம்|அடுத்த மாதம்|இன்றைய தேதிக்குச் செல்|நாட்காட்டி நாட்கள்|நிகழ்வின் தலைப்பு|நிகழ்வின் நேரம் (விருப்பம்)|நிகழ்வைச் சேர்|நிகழ்வைச் சேமி|திருத்தத்தை ரத்துசெய்|வார அட்டவணை|நாட்காட்டியை இறக்குமதி செய்|நாட்காட்டிக் கோப்பைத் திற|நிகழ்வுகளை இறக்குமதி செய்",
        th: "เดือนก่อนหน้า|เดือนถัดไป|ไปที่วันนี้|วันในปฏิทิน|ชื่อกิจกรรม|เวลากิจกรรม (ไม่บังคับ)|เพิ่มกิจกรรม|บันทึกกิจกรรม|ยกเลิกการแก้ไข|กำหนดการรายสัปดาห์|นำเข้าปฏิทิน|เปิดไฟล์ปฏิทิน|นำเข้ากิจกรรม",
        tr: "Önceki ay|Sonraki ay|Bugüne git|Takvim günleri|Etkinlik başlığı|Etkinlik saati (isteğe bağlı)|Etkinlik ekle|Etkinliği kaydet|Düzenlemeyi iptal et|Haftalık program|Takvimi içe aktar|Takvim dosyasını aç|Etkinlikleri içe aktar",
        uk: "Попередній місяць|Наступний місяць|Перейти до сьогодні|Дні календаря|Назва події|Час події (необов’язково)|Додати подію|Зберегти подію|Скасувати редагування|Тижневий розклад|Імпортувати календар|Відкрити файл календаря|Імпортувати події",
        ur: "پچھلا مہینہ|اگلا مہینہ|آج پر جائیں|کیلنڈر کے دن|ایونٹ کا عنوان|ایونٹ کا وقت (اختیاری)|ایونٹ شامل کریں|ایونٹ محفوظ کریں|ترمیم منسوخ کریں|ہفتہ وار شیڈول|کیلنڈر درآمد کریں|کیلنڈر فائل کھولیں|ایونٹس درآمد کریں",
        uz: "Avvalgi oy|Keyingi oy|Bugunga o‘tish|Taqvim kunlari|Tadbir nomi|Tadbir vaqti (ixtiyoriy)|Tadbir qo‘shish|Tadbirni saqlash|Tahrirni bekor qilish|Haftalik jadval|Taqvimni import qilish|Taqvim faylini ochish|Tadbirlarni import qilish",
        vi: "Tháng trước|Tháng sau|Chuyển đến hôm nay|Các ngày trên lịch|Tiêu đề sự kiện|Giờ diễn ra (không bắt buộc)|Thêm sự kiện|Lưu sự kiện|Hủy chỉnh sửa|Lịch hằng tuần|Nhập lịch|Mở tệp lịch|Nhập sự kiện",
        zh: "上个月|下个月|回到今天|日历日期|日程标题|日程时间（可选）|添加日程|保存日程|取消编辑|每周安排|导入日历|打开日历文件|导入日程",
        zh_TW: "上個月|下個月|回到今天|日曆日期|活動標題|活動時間（選填）|新增活動|儲存活動|取消編輯|每週排程|匯入日曆|開啟日曆檔案|匯入活動",
    });

    section({
        en: "Start|Pause|Resume|Reset|Focus|Break|Session lengths|Focus (min)|Break (min)|Save and reset|Elapsed time|Set countdown|Event name|Local date and time|Clear",
        ar_SA: "بدء|إيقاف مؤقت|استئناف|إعادة ضبط|تركيز|استراحة|مدة الجلسات|التركيز (دقائق)|الاستراحة (دقائق)|حفظ وإعادة ضبط|الوقت المنقضي|ضبط العد التنازلي|اسم الحدث|التاريخ والوقت المحليان|مسح",
        az: "Başlat|Fasilə ver|Davam et|Sıfırla|Diqqət|Fasilə|Seans müddətləri|Diqqət (dəq)|Fasilə (dəq)|Saxla və sıfırla|Keçən vaxt|Geri sayımı qur|Tədbirin adı|Yerli tarix və vaxt|Təmizlə",
        bn: "শুরু করুন|বিরতি দিন|আবার চালু করুন|রিসেট করুন|মনোযোগ|বিরতি|সেশনের দৈর্ঘ্য|মনোযোগ (মিনিট)|বিরতি (মিনিট)|সংরক্ষণ ও রিসেট করুন|অতিবাহিত সময়|কাউন্টডাউন সেট করুন|ইভেন্টের নাম|স্থানীয় তারিখ ও সময়|সাফ করুন",
        cs: "Spustit|Pozastavit|Pokračovat|Obnovit|Soustředění|Přestávka|Délka intervalů|Soustředění (min)|Přestávka (min)|Uložit a obnovit|Uplynulý čas|Nastavit odpočet|Název události|Místní datum a čas|Vymazat",
        de: "Starten|Pausieren|Fortsetzen|Zurücksetzen|Fokus|Pause|Sitzungsdauer|Fokus (Min.)|Pause (Min.)|Speichern und zurücksetzen|Verstrichene Zeit|Countdown festlegen|Terminname|Ortsdatum und -zeit|Leeren",
        el: "Έναρξη|Παύση|Συνέχιση|Επαναφορά|Συγκέντρωση|Διάλειμμα|Διάρκεια συνεδριών|Συγκέντρωση (λεπτά)|Διάλειμμα (λεπτά)|Αποθήκευση και επαναφορά|Χρόνος που πέρασε|Ρύθμιση αντίστροφης μέτρησης|Όνομα συμβάντος|Τοπική ημερομηνία και ώρα|Εκκαθάριση",
        es: "Iniciar|Pausar|Reanudar|Restablecer|Concentración|Descanso|Duración de las sesiones|Concentración (min)|Descanso (min)|Guardar y restablecer|Tiempo transcurrido|Configurar cuenta atrás|Nombre del evento|Fecha y hora locales|Limpiar",
        fa: "شروع|مکث|ادامه|بازنشانی|تمرکز|استراحت|مدت جلسات|تمرکز (دقیقه)|استراحت (دقیقه)|ذخیره و بازنشانی|زمان سپری‌شده|تنظیم شمارش معکوس|نام رویداد|تاریخ و ساعت محلی|پاک کردن",
        fr: "Démarrer|Mettre en pause|Reprendre|Réinitialiser|Concentration|Pause|Durée des sessions|Concentration (min)|Pause (min)|Enregistrer et réinitialiser|Temps écoulé|Régler le compte à rebours|Nom de l’événement|Date et heure locales|Effacer",
        hi: "शुरू करें|रोकें|जारी रखें|रीसेट करें|फ़ोकस|ब्रेक|सत्र की अवधि|फ़ोकस (मिनट)|ब्रेक (मिनट)|सेव और रीसेट करें|बीता समय|काउंटडाउन सेट करें|इवेंट का नाम|स्थानीय तारीख और समय|साफ़ करें",
        hu: "Indítás|Szüneteltetés|Folytatás|Visszaállítás|Összpontosítás|Szünet|Szakaszok hossza|Összpontosítás (perc)|Szünet (perc)|Mentés és visszaállítás|Eltelt idő|Visszaszámlálás beállítása|Esemény neve|Helyi dátum és idő|Törlés",
        hy: "Սկսել|Դադարեցնել|Շարունակել|Վերակայել|Կենտրոնացում|Ընդմիջում|Փուլերի տևողությունը|Կենտրոնացում (րոպե)|Ընդմիջում (րոպե)|Պահել և վերակայել|Անցած ժամանակը|Սահմանել հետհաշվարկը|Իրադարձության անունը|Տեղական ամսաթիվ և ժամ|Մաքրել",
        idn: "Mulai|Jeda|Lanjutkan|Setel ulang|Fokus|Istirahat|Durasi sesi|Fokus (menit)|Istirahat (menit)|Simpan dan setel ulang|Waktu berlalu|Atur hitung mundur|Nama acara|Tanggal dan waktu lokal|Bersihkan",
        it: "Avvia|Pausa|Riprendi|Reimposta|Concentrazione|Pausa|Durata delle sessioni|Concentrazione (min)|Pausa (min)|Salva e reimposta|Tempo trascorso|Imposta conto alla rovescia|Nome evento|Data e ora locali|Cancella",
        ja: "開始|一時停止|再開|リセット|集中|休憩|セッションの長さ|集中（分）|休憩（分）|保存してリセット|経過時間|カウントダウンを設定|予定名|現地の日時|クリア",
        ko: "시작|일시 중지|계속|초기화|집중|휴식|세션 길이|집중(분)|휴식(분)|저장 및 초기화|경과 시간|카운트다운 설정|일정 이름|현지 날짜 및 시간|지우기",
        mr: "सुरू करा|थांबवा|पुढे सुरू ठेवा|रीसेट करा|एकाग्रता|विश्रांती|सत्राचा कालावधी|एकाग्रता (मिनिटे)|विश्रांती (मिनिटे)|जतन करून रीसेट करा|गेलेला वेळ|काउंटडाउन सेट करा|कार्यक्रमाचे नाव|स्थानिक तारीख आणि वेळ|साफ करा",
        ne: "सुरु गर्नुहोस्|रोक्नुहोस्|जारी राख्नुहोस्|रिसेट गर्नुहोस्|एकाग्रता|विश्राम|सत्रको अवधि|एकाग्रता (मिनेट)|विश्राम (मिनेट)|सुरक्षित गरेर रिसेट गर्नुहोस्|बितेको समय|काउन्टडाउन सेट गर्नुहोस्|कार्यक्रमको नाम|स्थानीय मिति र समय|खाली गर्नुहोस्",
        pl: "Rozpocznij|Wstrzymaj|Wznów|Resetuj|Skupienie|Przerwa|Czas trwania sesji|Skupienie (min)|Przerwa (min)|Zapisz i zresetuj|Czas od rozpoczęcia|Ustaw odliczanie|Nazwa wydarzenia|Lokalna data i godzina|Wyczyść",
        pt: "Iniciar|Pausar|Retomar|Redefinir|Foco|Intervalo|Duração das sessões|Foco (min)|Intervalo (min)|Salvar e redefinir|Tempo decorrido|Configurar contagem regressiva|Nome do evento|Data e hora locais|Limpar",
        ru: "Начать|Приостановить|Продолжить|Сбросить|Работа|Перерыв|Длительность сеансов|Работа (мин)|Перерыв (мин)|Сохранить и сбросить|Прошло времени|Настроить обратный отсчёт|Название события|Местные дата и время|Очистить",
        sl: "Začni|Premor|Nadaljuj|Ponastavi|Osredotočenost|Odmor|Trajanje sej|Osredotočenost (min)|Odmor (min)|Shrani in ponastavi|Pretečeni čas|Nastavi odštevanje|Ime dogodka|Lokalni datum in čas|Počisti",
        sv: "Starta|Pausa|Fortsätt|Återställ|Fokus|Rast|Passlängder|Fokus (min)|Rast (min)|Spara och återställ|Förfluten tid|Ställ in nedräkning|Händelsens namn|Lokalt datum och klockslag|Rensa",
        ta: "தொடங்கு|இடைநிறுத்து|தொடர்|மீட்டமை|கவனம்|இடைவேளை|அமர்வு நேரங்கள்|கவனம் (நிமிடம்)|இடைவேளை (நிமிடம்)|சேமித்து மீட்டமை|கடந்த நேரம்|கவுண்ட்டவுனை அமை|நிகழ்வின் பெயர்|உள்ளூர் தேதி மற்றும் நேரம்|அழி",
        th: "เริ่ม|หยุดชั่วคราว|ดำเนินต่อ|รีเซ็ต|โฟกัส|พัก|ระยะเวลาของแต่ละช่วง|โฟกัส (นาที)|พัก (นาที)|บันทึกและรีเซ็ต|เวลาที่ผ่านไป|ตั้งค่านับถอยหลัง|ชื่อกิจกรรม|วันที่และเวลาท้องถิ่น|ล้าง",
        tr: "Başlat|Duraklat|Sürdür|Sıfırla|Odaklanma|Mola|Oturum süreleri|Odaklanma (dk.)|Mola (dk.)|Kaydet ve sıfırla|Geçen süre|Geri sayımı ayarla|Etkinlik adı|Yerel tarih ve saat|Temizle",
        uk: "Почати|Призупинити|Продовжити|Скинути|Зосередження|Перерва|Тривалість сеансів|Зосередження (хв)|Перерва (хв)|Зберегти й скинути|Минуло часу|Налаштувати зворотний відлік|Назва події|Місцеві дата й час|Очистити",
        ur: "شروع کریں|عارضی طور پر روکیں|جاری رکھیں|ری سیٹ کریں|توجہ|وقفہ|سیشن کا دورانیہ|توجہ (منٹ)|وقفہ (منٹ)|محفوظ اور ری سیٹ کریں|گزرا ہوا وقت|الٹی گنتی سیٹ کریں|ایونٹ کا نام|مقامی تاریخ اور وقت|صاف کریں",
        uz: "Boshlash|Pauza|Davom etish|Tiklash|Diqqat|Tanaffus|Seans davomiyligi|Diqqat (daq.)|Tanaffus (daq.)|Saqlash va tiklash|O‘tgan vaqt|Teskari sanoqni sozlash|Tadbir nomi|Mahalliy sana va vaqt|Tozalash",
        vi: "Bắt đầu|Tạm dừng|Tiếp tục|Đặt lại|Tập trung|Nghỉ|Thời lượng phiên|Tập trung (phút)|Nghỉ (phút)|Lưu và đặt lại|Thời gian đã qua|Đặt đếm ngược|Tên sự kiện|Ngày và giờ địa phương|Xóa",
        zh: "开始|暂停|继续|重置|专注|休息|时段长度|专注（分钟）|休息（分钟）|保存并重置|已用时间|设置倒计时|日程名称|本地日期和时间|清空",
        zh_TW: "開始|暫停|繼續|重設|專注|休息|時段長度|專注（分鐘）|休息（分鐘）|儲存並重設|已過時間|設定倒數計時|活動名稱|當地日期和時間|清除",
    });

    section({
        en: "Lap|Laps|Lap time|Split|Couldn’t save the stopwatch.",
        ar_SA: "لفة|اللفات|زمن اللفة|الوقت الإجمالي|تعذّر حفظ حالة ساعة الإيقاف.",
        az: "Dövrə|Dövrələr|Dövrə vaxtı|Ümumi vaxt|Saniyəölçəni saxlamaq mümkün olmadı.",
        bn: "ল্যাপ|ল্যাপের তালিকা|ল্যাপের সময়|মোট সময়|স্টপওয়াচের তথ্য সংরক্ষণ করা যায়নি।",
        cs: "Kolo|Kola|Čas kola|Mezičas|Stav stopek se nepodařilo uložit.",
        de: "Runde|Runden|Rundenzeit|Zwischenzeit|Die Stoppuhr konnte nicht gespeichert werden.",
        el: "Γύρος|Γύροι|Χρόνος γύρου|Συνολικός χρόνος|Δεν ήταν δυνατή η αποθήκευση του χρονομέτρου.",
        es: "Vuelta|Vueltas|Tiempo de vuelta|Tiempo acumulado|No se pudo guardar el estado del cronómetro.",
        fa: "دور|دورها|زمان دور|زمان کل|ذخیرهٔ وضعیت کرنومتر ممکن نبود.",
        fr: "Tour|Tours|Temps au tour|Temps cumulé|Impossible d’enregistrer le chronomètre.",
        hi: "लैप|लैप की सूची|लैप का समय|कुल समय|स्टॉपवॉच का डेटा सेव नहीं हो सका।",
        hu: "Kör|Körök|Köridő|Részidő|Nem sikerült menteni a stopperóra állapotát.",
        hy: "Շրջան|Շրջաններ|Շրջանի ժամանակը|Ընդհանուր ժամանակը|Չհաջողվեց պահել վայրկենաչափի տվյալները։",
        idn: "Putaran|Daftar putaran|Waktu putaran|Total waktu|Data stopwatch tidak dapat disimpan.",
        it: "Giro|Giri|Tempo sul giro|Tempo totale|Impossibile salvare lo stato del cronometro.",
        ja: "ラップ|ラップ一覧|ラップタイム|スプリット|ストップウォッチの記録を保存できませんでした。",
        ko: "랩|랩 목록|랩 시간|누적 시간|스톱워치 기록을 저장하지 못했습니다.",
        mr: "फेरी|फेऱ्या|फेरीचा वेळ|एकूण वेळ|स्टॉपवॉचची नोंद जतन करता आली नाही.",
        ne: "चक्कर|चक्करहरू|चक्करको समय|कुल समय|स्टपवाचको विवरण सुरक्षित गर्न सकिएन।",
        pl: "Okrążenie|Okrążenia|Czas okrążenia|Międzyczas|Nie udało się zapisać stanu stopera.",
        pt: "Volta|Voltas|Tempo da volta|Tempo acumulado|Não foi possível salvar o cronômetro.",
        ru: "Круг|Круги|Время круга|Общее время|Не удалось сохранить данные секундомера.",
        sl: "Krog|Krogi|Čas kroga|Vmesni čas|Stanja štoparice ni bilo mogoče shraniti.",
        sv: "Varv|Varvtider|Varvtid|Mellantid|Det gick inte att spara stoppurets tider.",
        ta: "சுற்று|சுற்றுகள்|சுற்று நேரம்|மொத்த நேரம்|நிறுத்துக் கடிகாரத்தின் தரவைச் சேமிக்க முடியவில்லை.",
        th: "รอบ|รายการรอบ|เวลาต่อรอบ|เวลารวม|บันทึกข้อมูลนาฬิกาจับเวลาไม่ได้",
        tr: "Tur|Turlar|Tur süresi|Toplam süre|Kronometre verileri kaydedilemedi.",
        uk: "Коло|Кола|Час кола|Загальний час|Не вдалося зберегти дані секундоміра.",
        ur: "چکر|چکروں کی فہرست|چکر کا وقت|کل وقت|اسٹاپ واچ کا ڈیٹا محفوظ نہیں ہو سکا۔",
        uz: "Davra|Davralar|Davra vaqti|Jami vaqt|Sekundomer ma’lumotlarini saqlab bo‘lmadi.",
        vi: "Vòng|Các vòng|Thời gian vòng|Tổng thời gian|Không thể lưu dữ liệu đồng hồ bấm giờ.",
        zh: "计圈|计圈记录|单圈用时|累计用时|无法保存秒表记录。",
        zh_TW: "計圈|計圈紀錄|單圈時間|累計時間|無法儲存碼錶紀錄。",
    });

    section({
        en: "Local date|Local time|Now|Meeting time|Time zone 1|Time zone 2|Shared hours|09:00–17:00 in each time zone|No overlap",
        ar_SA: "التاريخ المحلي|الوقت المحلي|الآن|وقت الاجتماع|المنطقة الزمنية ١|المنطقة الزمنية ٢|الساعات المشتركة|من 09:00 إلى 17:00 في كل منطقة زمنية|لا وقت مشترك",
        az: "Yerli tarix|Yerli vaxt|İndi|Görüş vaxtı|1-ci saat qurşağı|2-ci saat qurşağı|Ortaq saatlar|Hər saat qurşağında 09:00–17:00|Ortaq vaxt yoxdur",
        bn: "স্থানীয় তারিখ|স্থানীয় সময়|এখন|সভার সময়|সময় অঞ্চল ১|সময় অঞ্চল ২|সবার জন্য উপযুক্ত সময়|প্রতিটি সময় অঞ্চলে ০৯:০০–১৭:০০|সময় মিলছে না",
        cs: "Místní datum|Místní čas|Nyní|Čas schůzky|Časové pásmo 1|Časové pásmo 2|Společná pracovní doba|09:00–17:00 v každém časovém pásmu|Bez překryvu",
        de: "Lokales Datum|Ortszeit|Jetzt|Besprechungszeit|Zeitzone 1|Zeitzone 2|Gemeinsame Arbeitszeit|09:00–17:00 Uhr in jeder Zeitzone|Keine Überschneidung",
        el: "Τοπική ημερομηνία|Τοπική ώρα|Τώρα|Ώρα συνάντησης|Ζώνη ώρας 1|Ζώνη ώρας 2|Κοινές ώρες|09:00–17:00 σε κάθε ζώνη ώρας|Δεν υπάρχουν κοινές ώρες",
        es: "Fecha local|Hora local|Ahora|Hora de la reunión|Zona horaria 1|Zona horaria 2|Horario común|De 09:00 a 17:00 en cada zona horaria|Sin coincidencias",
        fa: "تاریخ محلی|وقت محلی|اکنون|زمان جلسه|منطقهٔ زمانی ۱|منطقهٔ زمانی ۲|ساعات مشترک|از ۰۹:۰۰ تا ۱۷:۰۰ در هر منطقهٔ زمانی|بدون هم‌پوشانی",
        fr: "Date locale|Heure locale|Maintenant|Heure de la réunion|Fuseau horaire 1|Fuseau horaire 2|Horaires communs|De 09:00 à 17:00 dans chaque fuseau horaire|Aucun créneau commun",
        hi: "स्थानीय तारीख|स्थानीय समय|अभी|मीटिंग का समय|टाइम ज़ोन 1|टाइम ज़ोन 2|साझा समय|हर टाइम ज़ोन में 09:00–17:00|कोई साझा समय नहीं",
        hu: "Helyi dátum|Helyi idő|Most|Találkozó időpontja|1. időzóna|2. időzóna|Közös időszak|Minden időzónában 09:00–17:00|Nincs átfedés",
        hy: "Տեղական ամսաթիվ|Տեղական ժամ|Հիմա|Հանդիպման ժամը|Ժամային գոտի 1|Ժամային գոտի 2|Ընդհանուր ժամեր|09:00–17:00 յուրաքանչյուր ժամային գոտում|Ընդհանուր ժամեր չկան",
        idn: "Tanggal lokal|Waktu lokal|Sekarang|Waktu rapat|Zona waktu 1|Zona waktu 2|Jam kerja bersama|09.00–17.00 di setiap zona waktu|Tidak ada waktu yang cocok",
        it: "Data locale|Ora locale|Adesso|Ora della riunione|Fuso orario 1|Fuso orario 2|Orari in comune|Dalle 09:00 alle 17:00 in ogni fuso orario|Nessun orario comune",
        ja: "現地の日付|現地時刻|現在|会議の時刻|タイムゾーン 1|タイムゾーン 2|共通の勤務時間|各タイムゾーンの 09:00～17:00|重なる時間なし",
        ko: "현지 날짜|현지 시간|지금|회의 시간|시간대 1|시간대 2|공통 근무 시간|각 시간대의 09:00~17:00|겹치는 시간 없음",
        mr: "स्थानिक तारीख|स्थानिक वेळ|आत्ता|बैठकीची वेळ|वेळ क्षेत्र १|वेळ क्षेत्र २|सर्वांसाठी समान वेळ|प्रत्येक वेळ क्षेत्रात ०९:००–१७:००|समान वेळ नाही",
        ne: "स्थानीय मिति|स्थानीय समय|अहिले|बैठकको समय|समय क्षेत्र १|समय क्षेत्र २|साझा समय|हरेक समय क्षेत्रमा ०९:००–१७:००|साझा समय छैन",
        pl: "Data lokalna|Czas lokalny|Teraz|Godzina spotkania|Strefa czasowa 1|Strefa czasowa 2|Wspólne godziny pracy|09:00–17:00 w każdej strefie czasowej|Brak wspólnych godzin",
        pt: "Data local|Hora local|Agora|Horário da reunião|Fuso horário 1|Fuso horário 2|Horários em comum|Das 09:00 às 17:00 em cada fuso horário|Sem horário em comum",
        ru: "Местная дата|Местное время|Сейчас|Время встречи|Часовой пояс 1|Часовой пояс 2|Общее рабочее время|09:00–17:00 в каждом часовом поясе|Нет общих часов",
        sl: "Lokalni datum|Lokalni čas|Zdaj|Čas sestanka|Časovni pas 1|Časovni pas 2|Skupne ure|09:00–17:00 v vsakem časovnem pasu|Brez prekrivanja",
        sv: "Lokalt datum|Lokal tid|Nu|Mötestid|Tidszon 1|Tidszon 2|Gemensam arbetstid|09.00–17.00 i varje tidszon|Ingen överlappning",
        ta: "உள்ளூர் தேதி|உள்ளூர் நேரம்|இப்போது|கூட்ட நேரம்|நேர மண்டலம் 1|நேர மண்டலம் 2|பொதுவான நேரம்|ஒவ்வொரு நேர மண்டலத்திலும் 09:00–17:00|பொதுவான நேரம் இல்லை",
        th: "วันที่ท้องถิ่น|เวลาท้องถิ่น|ตอนนี้|เวลาประชุม|เขตเวลา 1|เขตเวลา 2|ช่วงเวลาที่ตรงกัน|09:00–17:00 น. ในแต่ละเขตเวลา|ไม่มีเวลาที่ตรงกัน",
        tr: "Yerel tarih|Yerel saat|Şimdi|Toplantı saati|Saat dilimi 1|Saat dilimi 2|Ortak saatler|Her saat diliminde 09:00–17:00|Ortak saat yok",
        uk: "Місцева дата|Місцевий час|Зараз|Час зустрічі|Часовий пояс 1|Часовий пояс 2|Спільні робочі години|09:00–17:00 у кожному часовому поясі|Немає спільних годин",
        ur: "مقامی تاریخ|مقامی وقت|ابھی|میٹنگ کا وقت|ٹائم زون ۱|ٹائم زون ۲|مشترکہ اوقات|ہر ٹائم زون میں 09:00 سے 17:00 تک|کوئی مشترکہ وقت نہیں",
        uz: "Mahalliy sana|Mahalliy vaqt|Hozir|Uchrashuv vaqti|1-vaqt mintaqasi|2-vaqt mintaqasi|Umumiy ish vaqti|Har bir vaqt mintaqasida 09:00–17:00|Umumiy vaqt yo‘q",
        vi: "Ngày địa phương|Giờ địa phương|Bây giờ|Giờ họp|Múi giờ 1|Múi giờ 2|Khung giờ chung|09:00–17:00 ở mỗi múi giờ|Không có giờ chung",
        zh: "本地日期|本地时间|现在|会议时间|时区 1|时区 2|共同工作时间|各时区的 09:00–17:00|无重叠时段",
        zh_TW: "當地日期|當地時間|現在|會議時間|時區 1|時區 2|共同上班時段|各時區的 09:00–17:00|沒有重疊時段",
    });

    section({
        en: "Couldn’t save the meeting.|Choose a date and time.|This local time is skipped. Choose another time.",
        ar_SA: "تعذّر حفظ الاجتماع.|اختر تاريخًا ووقتًا.|هذا الوقت غير موجود بسبب تغيير التوقيت المحلي. اختر وقتًا آخر.",
        az: "Görüşü saxlamaq mümkün olmadı.|Tarix və vaxt seçin.|Yerli saat dəyişdiyi üçün bu vaxt buraxılır. Başqa vaxt seçin.",
        bn: "সভার তথ্য সংরক্ষণ করা যায়নি।|তারিখ ও সময় বেছে নিন।|স্থানীয় ঘড়ির সময় বদলানোর ফলে এই সময়টি বাদ যায়। অন্য সময় বেছে নিন।",
        cs: "Schůzku se nepodařilo uložit.|Vyberte datum a čas.|Při změně času se tento místní čas přeskočí. Vyberte jiný čas.",
        de: "Die Besprechung konnte nicht gespeichert werden.|Wähle ein Datum und eine Uhrzeit aus.|Diese Ortszeit wird bei der Zeitumstellung übersprungen. Wähle eine andere Uhrzeit.",
        el: "Δεν ήταν δυνατή η αποθήκευση της συνάντησης.|Επιλέξτε ημερομηνία και ώρα.|Η συγκεκριμένη τοπική ώρα παραλείπεται λόγω αλλαγής ώρας. Επιλέξτε άλλη ώρα.",
        es: "No se pudo guardar la reunión.|Elige una fecha y una hora.|Esta hora local se omite por el cambio de hora. Elige otra hora.",
        fa: "ذخیرهٔ جلسه ممکن نبود.|تاریخ و ساعت را انتخاب کنید.|با تغییر ساعت محلی، این زمان رد می‌شود. زمان دیگری انتخاب کنید.",
        fr: "Impossible d’enregistrer la réunion.|Choisissez une date et une heure.|Cette heure locale n’existe pas en raison du changement d’heure. Choisissez une autre heure.",
        hi: "मीटिंग सेव नहीं हो सकी।|तारीख और समय चुनें।|स्थानीय घड़ी आगे बढ़ने पर यह समय छूट जाता है। कोई दूसरा समय चुनें।",
        hu: "Nem sikerült menteni a találkozót.|Válassz dátumot és időpontot.|Az óraátállítás miatt ez a helyi időpont kimarad. Válassz másik időpontot.",
        hy: "Չհաջողվեց պահել հանդիպումը։|Ընտրեք ամսաթիվ և ժամ։|Ժամացույցի փոփոխության պատճառով այս տեղական ժամը բաց է թողնվում։ Ընտրեք այլ ժամ։",
        idn: "Rapat tidak dapat disimpan.|Pilih tanggal dan waktu.|Waktu lokal ini terlewati saat jam dimajukan. Pilih waktu lain.",
        it: "Impossibile salvare la riunione.|Scegli una data e un’ora.|Quest’ora locale viene saltata al cambio dell’ora. Scegli un altro orario.",
        ja: "会議を保存できませんでした。|日付と時刻を選択してください。|時刻の切り替えにより、この現地時刻は存在しません。別の時刻を選択してください。",
        ko: "회의를 저장하지 못했습니다.|날짜와 시간을 선택하세요.|시간 변경으로 건너뛰는 현지 시간입니다. 다른 시간을 선택하세요.",
        mr: "बैठक जतन करता आली नाही.|तारीख आणि वेळ निवडा.|स्थानिक घड्याळ पुढे केल्यामुळे ही वेळ वगळली जाते. दुसरी वेळ निवडा.",
        ne: "बैठक सुरक्षित गर्न सकिएन।|मिति र समय छान्नुहोस्।|स्थानीय घडी अगाडि सार्दा यो समय छुट्छ। अर्को समय छान्नुहोस्।",
        pl: "Nie udało się zapisać spotkania.|Wybierz datę i godzinę.|Ta godzina jest pomijana przy zmianie czasu. Wybierz inną godzinę.",
        pt: "Não foi possível salvar a reunião.|Escolha uma data e um horário.|Este horário local não existe devido à mudança de hora. Escolha outro.",
        ru: "Не удалось сохранить встречу.|Выберите дату и время.|При переводе часов это местное время пропускается. Выберите другое время.",
        sl: "Sestanka ni bilo mogoče shraniti.|Izberite datum in čas.|Ob premiku ure se ta lokalni čas preskoči. Izberite drug čas.",
        sv: "Det gick inte att spara mötet.|Välj datum och tid.|Den här lokala tiden hoppas över vid tidsomställningen. Välj en annan tid.",
        ta: "கூட்டத்தைச் சேமிக்க முடியவில்லை.|தேதியையும் நேரத்தையும் தேர்ந்தெடுங்கள்.|கடிகார நேர மாற்றத்தால் இந்த உள்ளூர் நேரம் தவிர்க்கப்படுகிறது. வேறு நேரத்தைத் தேர்ந்தெடுங்கள்.",
        th: "บันทึกการประชุมไม่ได้|เลือกวันที่และเวลา|เวลาท้องถิ่นนี้ถูกข้ามเมื่อมีการปรับนาฬิกา โปรดเลือกเวลาอื่น",
        tr: "Toplantı kaydedilemedi.|Tarih ve saat seçin.|Saat değişikliğinde bu yerel saat atlanır. Başka bir saat seçin.",
        uk: "Не вдалося зберегти зустріч.|Виберіть дату й час.|Під час переведення годинника цей місцевий час пропускається. Виберіть інший час.",
        ur: "میٹنگ محفوظ نہیں ہو سکی۔|تاریخ اور وقت منتخب کریں۔|مقامی گھڑی آگے کرنے پر یہ وقت چھوٹ جاتا ہے۔ کوئی اور وقت منتخب کریں۔",
        uz: "Uchrashuvni saqlab bo‘lmadi.|Sana va vaqtni tanlang.|Soat oldinga surilganda bu mahalliy vaqt o‘tkazib yuboriladi. Boshqa vaqtni tanlang.",
        vi: "Không thể lưu cuộc họp.|Chọn ngày và giờ.|Giờ địa phương này bị bỏ qua khi chỉnh đồng hồ. Hãy chọn giờ khác.",
        zh: "无法保存会议。|请选择日期和时间。|调整时钟时会跳过这个本地时间。请选择其他时间。",
        zh_TW: "無法儲存會議。|請選擇日期和時間。|調整時鐘時會跳過這個當地時間。請選擇其他時間。",
    });

    section({
        en: "Time remaining|Session duration|Inhale|Exhale|Paused|Glasses today|Daily goal|Add glass|Couldn’t save. Try again.",
        ar_SA: "الوقت المتبقي|مدة الجلسة|شهيق|زفير|توقّف مؤقت|أكواب اليوم|الهدف اليومي|أضف كوبًا|تعذّر الحفظ. حاول مجددًا.",
        az: "Qalan vaxt|Seansın müddəti|Nəfəs al|Nəfəs ver|Fasilə|Bu gün içilən stəkanlar|Gündəlik hədəf|Stəkan əlavə et|Saxlamaq mümkün olmadı. Yenidən cəhd edin.",
        bn: "বাকি সময়|সেশনের সময়কাল|শ্বাস নিন|শ্বাস ছাড়ুন|বিরতি|আজ কত গ্লাস|দৈনিক লক্ষ্য|এক গ্লাস যোগ করুন|সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
        cs: "Zbývající čas|Délka cvičení|Nádech|Výdech|Pozastaveno|Dnes vypité sklenice|Denní cíl|Přidat sklenici|Uložení se nezdařilo. Zkuste to znovu.",
        de: "Verbleibende Zeit|Sitzungsdauer|Einatmen|Ausatmen|Pausiert|Gläser heute|Tagesziel|Glas hinzufügen|Speichern fehlgeschlagen. Versuche es erneut.",
        el: "Χρόνος που απομένει|Διάρκεια συνεδρίας|Εισπνοή|Εκπνοή|Παύση|Ποτήρια σήμερα|Ημερήσιος στόχος|Προσθήκη ποτηριού|Η αποθήκευση απέτυχε. Δοκιμάστε ξανά.",
        es: "Tiempo restante|Duración de la sesión|Inhala|Exhala|En pausa|Vasos de hoy|Meta diaria|Añadir vaso|No se pudo guardar. Inténtalo de nuevo.",
        fa: "زمان باقی‌مانده|مدت جلسه|دم|بازدم|مکث|لیوان‌های امروز|هدف روزانه|افزودن یک لیوان|ذخیره نشد. دوباره تلاش کنید.",
        fr: "Temps restant|Durée de la séance|Inspirez|Expirez|En pause|Verres bus aujourd’hui|Objectif quotidien|Ajouter un verre|Échec de l’enregistrement. Réessayez.",
        hi: "बचा हुआ समय|सत्र की अवधि|साँस लें|साँस छोड़ें|रुका हुआ|आज के गिलास|रोज़ का लक्ष्य|एक गिलास जोड़ें|सेव नहीं हो सका। फिर कोशिश करें।",
        hu: "Hátralévő idő|Gyakorlat időtartama|Belégzés|Kilégzés|Szünet|Ma megivott poharak|Napi cél|Pohár hozzáadása|Nem sikerült menteni. Próbáld újra.",
        hy: "Մնացած ժամանակը|Վարժության տևողությունը|Ներշնչեք|Արտաշնչեք|Դադար|Այսօր խմած բաժակները|Օրվա նպատակը|Ավելացնել բաժակ|Չհաջողվեց պահել։ Կրկին փորձեք։",
        idn: "Sisa waktu|Durasi sesi|Tarik napas|Buang napas|Dijeda|Gelas hari ini|Target harian|Tambah segelas|Gagal menyimpan. Coba lagi.",
        it: "Tempo rimanente|Durata della sessione|Inspira|Espira|In pausa|Bicchieri di oggi|Obiettivo giornaliero|Aggiungi bicchiere|Salvataggio non riuscito. Riprova.",
        ja: "残り時間|セッションの長さ|吸って|吐いて|一時停止中|今日飲んだ杯数|1日の目標|1杯追加|保存できませんでした。もう一度お試しください。",
        ko: "남은 시간|세션 시간|들이쉬기|내쉬기|일시정지됨|오늘 마신 잔 수|하루 목표|한 잔 추가|저장하지 못했습니다. 다시 시도하세요.",
        mr: "उरलेला वेळ|सत्राचा कालावधी|श्वास घ्या|श्वास सोडा|विराम|आजचे ग्लास|रोजचे लक्ष्य|एक ग्लास जोडा|जतन करता आले नाही. पुन्हा प्रयत्न करा.",
        ne: "बाँकी समय|सत्रको अवधि|सास लिनुहोस्|सास छोड्नुहोस्|रोकिएको|आज पिएका गिलास|दैनिक लक्ष्य|एक गिलास थप्नुहोस्|सुरक्षित गर्न सकिएन। फेरि प्रयास गर्नुहोस्।",
        pl: "Pozostały czas|Czas trwania sesji|Wdech|Wydech|Wstrzymano|Szklanki dzisiaj|Cel dzienny|Dodaj szklankę|Nie udało się zapisać. Spróbuj ponownie.",
        pt: "Tempo restante|Duração da sessão|Inspire|Expire|Em pausa|Copos de hoje|Meta diária|Adicionar copo|Não foi possível salvar. Tente novamente.",
        ru: "Осталось времени|Длительность сеанса|Вдох|Выдох|Пауза|Стаканов сегодня|Дневная цель|Добавить стакан|Не удалось сохранить. Повторите попытку.",
        sl: "Preostali čas|Trajanje vaje|Vdih|Izdih|Premor|Danes popiti kozarci|Dnevni cilj|Dodaj kozarec|Shranjevanje ni uspelo. Poskusite znova.",
        sv: "Återstående tid|Passets längd|Andas in|Andas ut|Pausat|Glas i dag|Dagsmål|Lägg till glas|Det gick inte att spara. Försök igen.",
        ta: "மீதமுள்ள நேரம்|பயிற்சி நேரம்|மூச்சை இழுங்கள்|மூச்சை விடுங்கள்|இடைநிறுத்தம்|இன்று குடித்த குவளைகள்|தினசரி இலக்கு|ஒரு குவளை சேர்க்கவும்|சேமிக்க முடியவில்லை. மீண்டும் முயலுங்கள்.",
        th: "เวลาที่เหลือ|ระยะเวลาฝึก|หายใจเข้า|หายใจออก|หยุดพัก|จำนวนแก้ววันนี้|เป้าหมายรายวัน|เพิ่มหนึ่งแก้ว|บันทึกไม่ได้ โปรดลองอีกครั้ง",
        tr: "Kalan süre|Seans süresi|Nefes al|Nefes ver|Duraklatıldı|Bugünkü bardak sayısı|Günlük hedef|Bardak ekle|Kaydedilemedi. Tekrar deneyin.",
        uk: "Залишилося часу|Тривалість сеансу|Вдих|Видих|Пауза|Склянок сьогодні|Денна ціль|Додати склянку|Не вдалося зберегти. Спробуйте ще раз.",
        ur: "باقی وقت|سیشن کا دورانیہ|سانس لیں|سانس چھوڑیں|وقفہ|آج کے گلاس|روزانہ کا ہدف|ایک گلاس شامل کریں|محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔",
        uz: "Qolgan vaqt|Mashg‘ulot davomiyligi|Nafas oling|Nafas chiqaring|Tanaffus|Bugun ichilgan stakanlar|Kunlik maqsad|Bir stakan qo‘shish|Saqlab bo‘lmadi. Qayta urining.",
        vi: "Thời gian còn lại|Thời lượng buổi tập|Hít vào|Thở ra|Tạm dừng|Số cốc hôm nay|Mục tiêu hằng ngày|Thêm một cốc|Không thể lưu. Hãy thử lại.",
        zh: "剩余时间|练习时长|吸气|呼气|已暂停|今日饮水杯数|每日目标|增加一杯|无法保存。请重试。",
        zh_TW: "剩餘時間|練習時間|吸氣|吐氣|已暫停|今日飲水杯數|每日目標|新增一杯|無法儲存，請再試一次。",
    });

    section({
        en: "Drawing canvas|Draw here|Pen color|Pen size|Download PNG|Sketch full. Undo or clear to draw again.|Could not create PNG.",
        ar_SA: "مساحة الرسم|ارسم هنا|لون القلم|سُمك القلم|تنزيل PNG|امتلأت مساحة الرسم. تراجع أو امسح الرسم لتتابع.|تعذّر إنشاء ملف PNG.",
        az: "Rəsm sahəsi|Burada çəkin|Qələmin rəngi|Qələmin qalınlığı|PNG endir|Rəsm sahəsi dolub. Yenidən çəkmək üçün geri qaytarın və ya təmizləyin.|PNG faylı yaratmaq mümkün olmadı.",
        bn: "আঁকার ক্যানভাস|এখানে আঁকুন|কলমের রং|কলমের পুরুত্ব|PNG ডাউনলোড করুন|স্কেচের জায়গা পূর্ণ। আবার আঁকতে আগের ধাপ বাতিল করুন বা সব মুছুন।|PNG ফাইল তৈরি করা যায়নি।",
        cs: "Kreslicí plátno|Kreslete sem|Barva pera|Tloušťka pera|Stáhnout PNG|Skica je plná. Vraťte poslední tah nebo plátno vymažte a kreslete dál.|Soubor PNG se nepodařilo vytvořit.",
        de: "Zeichenfläche|Hier zeichnen|Stiftfarbe|Stiftstärke|PNG herunterladen|Skizze voll. Mache einen Schritt rückgängig oder leere die Zeichenfläche, um weiterzuzeichnen.|PNG-Datei konnte nicht erstellt werden.",
        el: "Καμβάς σχεδίασης|Σχεδιάστε εδώ|Χρώμα πένας|Πάχος πένας|Λήψη PNG|Το σκίτσο έφτασε το όριο. Αναιρέστε μια κίνηση ή καθαρίστε τον καμβά για να συνεχίσετε.|Δεν ήταν δυνατή η δημιουργία αρχείου PNG.",
        es: "Lienzo de dibujo|Dibuja aquí|Color del lápiz|Grosor del lápiz|Descargar PNG|El boceto está lleno. Deshaz un trazo o borra el dibujo para seguir.|No se pudo crear el archivo PNG.",
        fa: "بوم نقاشی|اینجا بکشید|رنگ قلم|ضخامت قلم|دانلود PNG|ظرفیت طرح پر شده است. برای ادامه، آخرین حرکت را لغو کنید یا بوم را پاک کنید.|ایجاد فایل PNG ممکن نبود.",
        fr: "Zone de dessin|Dessinez ici|Couleur du stylo|Épaisseur du trait|Télécharger le PNG|Limite du croquis atteinte. Annulez un trait ou effacez le dessin pour continuer.|Impossible de créer le fichier PNG.",
        hi: "ड्रॉइंग कैनवस|यहाँ बनाएँ|पेन का रंग|पेन की मोटाई|PNG डाउनलोड करें|स्केच की जगह भर गई। फिर से बनाने के लिए पिछला कदम वापस लें या स्केच साफ़ करें।|PNG फ़ाइल नहीं बनाई जा सकी।",
        hu: "Rajzvászon|Rajzolj ide|Tollszín|Tollvastagság|PNG letöltése|A vázlat megtelt. A folytatáshoz vond vissza az utolsó vonást, vagy töröld a rajzot.|Nem sikerült létrehozni a PNG-fájlt.",
        hy: "Նկարչական կտավ|Նկարեք այստեղ|Գրչի գույնը|Գծի հաստությունը|Ներբեռնել PNG|Ուրվագիծը հասել է սահմանաչափին։ Շարունակելու համար հետարկեք վերջին գիծը կամ մաքրեք կտավը։|Չհաջողվեց ստեղծել PNG ֆայլը։",
        idn: "Kanvas gambar|Gambar di sini|Warna pena|Ketebalan pena|Unduh PNG|Sketsa penuh. Urungkan goresan atau bersihkan kanvas untuk menggambar lagi.|Tidak dapat membuat berkas PNG.",
        it: "Area di disegno|Disegna qui|Colore penna|Spessore penna|Scarica PNG|Hai raggiunto il limite del disegno. Annulla un tratto o cancella il disegno per continuare.|Impossibile creare il file PNG.",
        ja: "描画キャンバス|ここに描く|ペンの色|ペンの太さ|PNG をダウンロード|描画の上限に達しました。元に戻すか、キャンバスを消去してから描いてください。|PNG ファイルを作成できませんでした。",
        ko: "그림 캔버스|여기에 그리세요|펜 색상|펜 굵기|PNG 다운로드|스케치가 가득 찼습니다. 계속 그리려면 실행을 취소하거나 그림을 지우세요.|PNG 파일을 만들 수 없습니다.",
        mr: "रेखाटनाचा कॅनव्हास|येथे रेखाटा|पेनचा रंग|पेनची जाडी|PNG डाउनलोड करा|रेखाटनाची मर्यादा गाठली आहे. पुढे रेखाटण्यासाठी मागील कृती पूर्ववत करा किंवा चित्र पुसा.|PNG फाइल तयार करता आली नाही.",
        ne: "चित्र कोर्ने क्यानभास|यहाँ कोर्नुहोस्|कलमको रङ|कलमको मोटाइ|PNG डाउनलोड गर्नुहोस्|स्केचको सीमा पुग्यो। फेरि कोर्न अन्तिम रेखा हटाउनुहोस् वा चित्र मेटाउनुहोस्।|PNG फाइल बनाउन सकिएन।",
        pl: "Płótno do rysowania|Rysuj tutaj|Kolor pisaka|Grubość pisaka|Pobierz PNG|Osiągnięto limit szkicu. Cofnij ostatnią kreskę lub wyczyść płótno, aby rysować dalej.|Nie udało się utworzyć pliku PNG.",
        pt: "Tela de desenho|Desenhe aqui|Cor da caneta|Espessura da caneta|Baixar PNG|O esboço atingiu o limite. Desfaça um traço ou limpe a tela para continuar.|Não foi possível criar o arquivo PNG.",
        ru: "Холст для рисования|Рисуйте здесь|Цвет пера|Толщина пера|Скачать PNG|Достигнут предел штрихов. Отмените действие или очистите холст, чтобы продолжить.|Не удалось создать файл PNG.",
        sl: "Risalno platno|Rišite tukaj|Barva pisala|Debelina pisala|Prenesi PNG|Skica je polna. Razveljavite zadnjo potezo ali počistite platno za nadaljevanje.|Datoteke PNG ni bilo mogoče ustvariti.",
        sv: "Rityta|Rita här|Pennfärg|Pennbredd|Hämta PNG|Skissen är full. Ångra ett streck eller rensa för att rita igen.|Det gick inte att skapa PNG-filen.",
        ta: "வரைவுப் பகுதி|இங்கே வரையுங்கள்|பேனா வண்ணம்|கோட்டின் தடிமன்|PNG பதிவிறக்கம்|வரைபடத்தின் வரம்பை எட்டிவிட்டீர்கள். தொடர்ந்து வரையக் கடைசிக் கோட்டை நீக்குங்கள் அல்லது வரைபடத்தை அழியுங்கள்.|PNG கோப்பை உருவாக்க முடியவில்லை.",
        th: "พื้นที่วาดภาพ|วาดที่นี่|สีปากกา|ขนาดปากกา|ดาวน์โหลด PNG|ภาพร่างเต็มแล้ว เลิกทำหรือล้างภาพเพื่อวาดต่อ|สร้างไฟล์ PNG ไม่ได้",
        tr: "Çizim alanı|Buraya çizin|Kalem rengi|Kalem kalınlığı|PNG indir|Çizim sınırına ulaşıldı. Devam etmek için son işlemi geri alın veya çizimi temizleyin.|PNG dosyası oluşturulamadı.",
        uk: "Полотно для малювання|Малюйте тут|Колір пера|Товщина пера|Завантажити PNG|Досягнуто ліміту штрихів. Скасуйте останню дію або очистьте полотно, щоб продовжити.|Не вдалося створити файл PNG.",
        ur: "ڈرائنگ کا کینوس|یہاں بنائیں|قلم کا رنگ|قلم کی موٹائی|PNG ڈاؤن لوڈ کریں|خاکہ بھر گیا ہے۔ مزید بنانے کے لیے آخری عمل واپس لیں یا خاکہ صاف کریں۔|PNG فائل نہیں بن سکی۔",
        uz: "Chizish maydoni|Shu yerga chizing|Qalam rangi|Qalam qalinligi|PNG yuklab olish|Eskiz to‘ldi. Chizishni davom ettirish uchun oxirgi amalni bekor qiling yoki maydonni tozalang.|PNG faylini yaratib bo‘lmadi.",
        vi: "Vùng vẽ|Vẽ ở đây|Màu bút|Độ dày nét bút|Tải PNG xuống|Bản vẽ đã đầy. Hãy hoàn tác hoặc xóa để vẽ tiếp.|Không thể tạo tệp PNG.",
        zh: "绘图画布|在这里绘制|画笔颜色|画笔粗细|下载 PNG|草图已达上限。请撤销操作或清空画布以继续绘制。|无法创建 PNG 文件。",
        zh_TW: "繪圖畫布|在這裡畫圖|畫筆顏色|畫筆粗細|下載 PNG|草圖已達上限。請復原操作或清除畫布以繼續繪製。|無法建立 PNG 檔案。",
    });

    section({
        en: "Move with arrow keys. Press Space to start or stop drawing.",
        ar_SA: "تحرّك بمفاتيح الأسهم. اضغط على مفتاح المسافة لبدء الرسم أو إيقافه.",
        az: "Ox düymələri ilə hərəkət edin. Çəkməyə başlamaq və ya dayanmaq üçün boşluq düyməsini basın.",
        bn: "তীরচিহ্নের কীগুলো দিয়ে সরান। আঁকা শুরু বা বন্ধ করতে স্পেসবার চাপুন।",
        cs: "Pohybujte se šipkami. Mezerníkem začnete nebo přestanete kreslit.",
        de: "Bewege den Stift mit den Pfeiltasten. Mit der Leertaste beginnst oder beendest du das Zeichnen.",
        el: "Μετακινηθείτε με τα βελάκια. Πατήστε το πλήκτρο διαστήματος για έναρξη ή διακοπή της σχεδίασης.",
        es: "Muévete con las flechas. Pulsa la barra espaciadora para empezar o dejar de dibujar.",
        fa: "با کلیدهای جهت‌نما حرکت کنید. برای شروع یا توقف رسم، کلید فاصله را بزنید.",
        fr: "Déplacez-vous avec les flèches. Appuyez sur la barre d’espace pour commencer ou arrêter de dessiner.",
        hi: "ऐरो कुंजियों से पेन चलाएँ। चित्र बनाना शुरू या बंद करने के लिए स्पेसबार दबाएँ।",
        hu: "Mozogj a nyílbillentyűkkel. A szóközzel kezdheted el vagy állíthatod le a rajzolást.",
        hy: "Տեղաշարժվեք սլաքների ստեղներով։ Նկարելը սկսելու կամ դադարեցնելու համար սեղմեք բացատանիշը։",
        idn: "Gerakkan pena dengan tombol panah. Tekan Spasi untuk mulai atau berhenti menggambar.",
        it: "Muoviti con i tasti freccia. Premi la barra spaziatrice per iniziare o smettere di disegnare.",
        ja: "矢印キーで移動します。スペースキーで描画を開始または停止します。",
        ko: "방향키로 이동하세요. 스페이스바를 누르면 그리기를 시작하거나 멈출 수 있습니다.",
        mr: "बाणाच्या कळांनी पेन हलवा. रेखाटन सुरू किंवा थांबवण्यासाठी स्पेसबार दाबा.",
        ne: "तीर कुञ्जीहरूले कलम सार्नुहोस्। कोर्न सुरु गर्न वा रोक्न स्पेसबार थिच्नुहोस्।",
        pl: "Poruszaj się strzałkami. Naciśnij spację, aby zacząć lub przestać rysować.",
        pt: "Mova com as teclas de seta. Pressione a barra de espaço para começar ou parar de desenhar.",
        ru: "Перемещайте перо клавишами со стрелками. Нажмите пробел, чтобы начать или закончить рисование.",
        sl: "Premikajte se s smernimi tipkami. S preslednico začnete ali končate risanje.",
        sv: "Flytta med piltangenterna. Tryck på mellanslag för att börja eller sluta rita.",
        ta: "அம்புக்குறி விசைகளால் நகர்த்துங்கள். வரையத் தொடங்க அல்லது நிறுத்த இடைவெளி விசையை அழுத்துங்கள்.",
        th: "ใช้ปุ่มลูกศรเพื่อเลื่อน กดแป้นเว้นวรรคเพื่อเริ่มหรือหยุดวาด",
        tr: "Ok tuşlarıyla hareket edin. Çizime başlamak veya durmak için boşluk tuşuna basın.",
        uk: "Переміщуйте перо клавішами зі стрілками. Натисніть пробіл, щоб почати або припинити малювання.",
        ur: "تیر والے بٹنوں سے قلم حرکت دیں۔ ڈرائنگ شروع کرنے یا روکنے کے لیے اسپیس بار دبائیں۔",
        uz: "Strelka tugmalari bilan harakatlaning. Chizishni boshlash yoki to‘xtatish uchun bo‘sh joy tugmasini bosing.",
        vi: "Di chuyển bằng các phím mũi tên. Nhấn phím cách để bắt đầu hoặc dừng vẽ.",
        zh: "使用方向键移动。按空格键开始或停止绘制。",
        zh_TW: "使用方向鍵移動。按空白鍵開始或停止繪製。",
    });

    section({
        en: "Seed color|Hex color|Regenerate|Lock color|Unlock color|Not saved|Copied {}|Color selected. Use your device’s Copy command.",
        ar_SA: "اللون الأساسي|رمز اللون السداسي العشري|إعادة التوليد|تثبيت اللون|إلغاء تثبيت اللون|لم يُحفظ|تم نسخ {}|تم تحديد اللون. استخدم أمر النسخ على جهازك.",
        az: "Əsas rəng|Rəngin onaltılıq kodu|Yenidən yarat|Rəngi kilidlə|Rəngin kilidini aç|Saxlanmadı|{} kopyalandı|Rəng seçildi. Cihazınızın kopyalama əmrindən istifadə edin.",
        bn: "মূল রং|হেক্স রঙের কোড|আবার তৈরি করুন|রং লক করুন|রং আনলক করুন|সংরক্ষিত হয়নি|{} কপি করা হয়েছে|রং নির্বাচন করা হয়েছে। আপনার ডিভাইসের কপি কমান্ড ব্যবহার করুন।",
        cs: "Základní barva|Hexadecimální kód barvy|Vygenerovat znovu|Zamknout barvu|Odemknout barvu|Neuloženo|Zkopírováno {}|Barva je vybraná. Použijte příkaz Kopírovat na zařízení.",
        de: "Ausgangsfarbe|Hex-Farbwert|Neu erzeugen|Farbe sperren|Farbe entsperren|Nicht gespeichert|{} kopiert|Farbe ausgewählt. Verwende den Befehl „Kopieren“ auf deinem Gerät.",
        el: "Αρχικό χρώμα|Δεκαεξαδικός κωδικός χρώματος|Νέα δημιουργία|Κλείδωμα χρώματος|Ξεκλείδωμα χρώματος|Δεν αποθηκεύτηκε|Αντιγράφηκε το {}|Το χρώμα επιλέχθηκε. Χρησιμοποιήστε την εντολή αντιγραφής της συσκευής σας.",
        es: "Color base|Color hexadecimal|Regenerar|Bloquear color|Desbloquear color|Sin guardar|Se ha copiado {}|Color seleccionado. Usa el comando Copiar de tu dispositivo.",
        fa: "رنگ پایه|کد هگز رنگ|تولید دوباره|قفل کردن رنگ|باز کردن قفل رنگ|ذخیره نشد|{} کپی شد|رنگ انتخاب شد. از فرمان کپی دستگاهتان استفاده کنید.",
        fr: "Couleur de base|Code couleur hexadécimal|Régénérer|Verrouiller la couleur|Déverrouiller la couleur|Non enregistré|{} copié|Couleur sélectionnée. Utilisez la commande Copier de votre appareil.",
        hi: "मूल रंग|रंग का हेक्स कोड|फिर से बनाएँ|रंग लॉक करें|रंग अनलॉक करें|सेव नहीं हुआ|{} कॉपी किया गया|रंग चुना गया। अपने डिवाइस पर कॉपी कमांड का इस्तेमाल करें।",
        hu: "Alapszín|Hexadecimális színkód|Újragenerálás|Szín zárolása|Szín feloldása|Nincs mentve|{} másolva|Szín kijelölve. Használd az eszközöd Másolás parancsát.",
        hy: "Հիմնական գույն|Գույնի տասնվեցական կոդը|Վերստեղծել|Կողպել գույնը|Ապակողպել գույնը|Չի պահվել|{} կոդը պատճենվեց|Գույնն ընտրված է։ Օգտագործեք ձեր սարքի «Պատճենել» հրամանը։",
        idn: "Warna dasar|Kode warna heksadesimal|Buat ulang|Kunci warna|Buka kunci warna|Belum disimpan|{} disalin|Warna dipilih. Gunakan perintah Salin di perangkat Anda.",
        it: "Colore di base|Colore esadecimale|Rigenera|Blocca colore|Sblocca colore|Non salvato|{} copiato|Colore selezionato. Usa il comando Copia del dispositivo.",
        ja: "基準色|16進数のカラーコード|再生成|色を固定|色の固定を解除|未保存|{} をコピーしました|色を選択しました。お使いの端末のコピー機能を使用してください。",
        ko: "기준 색상|16진수 색상 코드|다시 생성|색상 잠금|색상 잠금 해제|저장되지 않음|{} 복사됨|색상이 선택되었습니다. 기기의 복사 명령을 사용하세요.",
        mr: "मूळ रंग|रंगाचा हेक्स कोड|पुन्हा तयार करा|रंग लॉक करा|रंग अनलॉक करा|जतन झाले नाही|{} कॉपी केले|रंग निवडला आहे. तुमच्या डिव्हाइसवरील कॉपी आदेश वापरा.",
        ne: "आधार रङ|रङको हेक्स कोड|फेरि बनाउनुहोस्|रङ लक गर्नुहोस्|रङ अनलक गर्नुहोस्|सुरक्षित भएन|{} कपी गरियो|रङ छानियो। आफ्नो उपकरणको कपी आदेश प्रयोग गर्नुहोस्।",
        pl: "Kolor bazowy|Szesnastkowy kod koloru|Wygeneruj ponownie|Zablokuj kolor|Odblokuj kolor|Nie zapisano|Skopiowano {}|Wybrano kolor. Użyj polecenia Kopiuj na urządzeniu.",
        pt: "Cor base|Cor hexadecimal|Gerar novamente|Bloquear cor|Desbloquear cor|Não salvo|{} copiado|Cor selecionada. Use o comando Copiar do dispositivo.",
        ru: "Исходный цвет|Шестнадцатеричный код цвета|Создать заново|Закрепить цвет|Открепить цвет|Не сохранено|Скопировано {}|Цвет выделен. Используйте команду «Копировать» на устройстве.",
        sl: "Osnovna barva|Šestnajstiška koda barve|Ustvari znova|Zakleni barvo|Odkleni barvo|Ni shranjeno|Kopirano {}|Barva je izbrana. V napravi uporabite ukaz Kopiraj.",
        sv: "Grundfärg|Hexkod för färg|Skapa på nytt|Lås färg|Lås upp färg|Inte sparat|{} har kopierats|Färgen har markerats. Använd kommandot Kopiera på enheten.",
        ta: "அடிப்படை வண்ணம்|வண்ணத்தின் ஹெக்ஸ் குறியீடு|மீண்டும் உருவாக்கு|வண்ணத்தைப் பூட்டு|வண்ணப் பூட்டை நீக்கு|சேமிக்கப்படவில்லை|{} நகலெடுக்கப்பட்டது|வண்ணம் தேர்ந்தெடுக்கப்பட்டது. உங்கள் சாதனத்தின் நகலெடுக்கும் கட்டளையைப் பயன்படுத்துங்கள்.",
        th: "สีตั้งต้น|รหัสสีฐานสิบหก|สร้างใหม่|ล็อกสี|ปลดล็อกสี|ยังไม่ได้บันทึก|คัดลอก {} แล้ว|เลือกสีแล้ว ใช้คำสั่งคัดลอกในอุปกรณ์ของคุณ",
        tr: "Temel renk|Onaltılık renk kodu|Yeniden oluştur|Rengi kilitle|Rengin kilidini aç|Kaydedilmedi|{} kopyalandı|Renk seçildi. Cihazınızın Kopyala komutunu kullanın.",
        uk: "Початковий колір|Шістнадцятковий код кольору|Створити знову|Закріпити колір|Відкріпити колір|Не збережено|Скопійовано {}|Колір виділено. Скористайтеся командою «Копіювати» на пристрої.",
        ur: "بنیادی رنگ|رنگ کا ہیکس کوڈ|دوبارہ بنائیں|رنگ لاک کریں|رنگ ان لاک کریں|محفوظ نہیں ہوا|{} کاپی ہو گیا|رنگ منتخب ہو گیا۔ اپنے آلے پر کاپی کی کمانڈ استعمال کریں۔",
        uz: "Asosiy rang|Rangning o‘n oltilik kodi|Qayta yaratish|Rangni qulflash|Rang qulfini ochish|Saqlanmadi|{} nusxalandi|Rang tanlandi. Qurilmangizdagi nusxalash buyrug‘idan foydalaning.",
        vi: "Màu gốc|Mã màu hex|Tạo lại|Khóa màu|Mở khóa màu|Chưa lưu|Đã sao chép {}|Đã chọn màu. Hãy dùng lệnh Sao chép trên thiết bị.",
        zh: "基准色|十六进制色值|重新生成|锁定颜色|解锁颜色|未保存|已复制 {}|已选中颜色。请使用设备上的“复制”命令。",
        zh_TW: "基準色|十六進位色碼|重新產生|鎖定顏色|解除顏色鎖定|尚未儲存|已複製 {}|已選取顏色。請使用裝置上的「複製」指令。",
    });

    section({
        en: "Search provider|Search query|Saved shortcuts|Choose shortcuts|Done|Select links|Retry",
        ar_SA: "محرك البحث|عبارة البحث|الاختصارات المحفوظة|اختيار الاختصارات|تم|اختر الروابط|إعادة المحاولة",
        az: "Axtarış sistemi|Axtarış sorğusu|Saxlanmış qısayollar|Qısayolları seç|Hazırdır|Keçidləri seç|Yenidən cəhd et",
        bn: "সার্চ ইঞ্জিন|অনুসন্ধানের বিষয়|সংরক্ষিত শর্টকাট|শর্টকাট বেছে নিন|সম্পন্ন|লিঙ্ক বেছে নিন|আবার চেষ্টা করুন",
        cs: "Vyhledávač|Vyhledávací dotaz|Uložené zkratky|Vybrat zkratky|Hotovo|Vybrat odkazy|Zkusit znovu",
        de: "Suchmaschine|Suchanfrage|Gespeicherte Verknüpfungen|Verknüpfungen auswählen|Fertig|Links auswählen|Erneut versuchen",
        el: "Μηχανή αναζήτησης|Όρος αναζήτησης|Αποθηκευμένες συντομεύσεις|Επιλογή συντομεύσεων|Τέλος|Επιλογή συνδέσμων|Δοκιμή ξανά",
        es: "Motor de búsqueda|Consulta de búsqueda|Accesos directos guardados|Elegir accesos directos|Listo|Seleccionar enlaces|Reintentar",
        fa: "موتور جستجو|عبارت جستجو|میان‌برهای ذخیره‌شده|انتخاب میان‌برها|انجام شد|انتخاب پیوندها|تلاش دوباره",
        fr: "Moteur de recherche|Requête de recherche|Raccourcis enregistrés|Choisir des raccourcis|Terminé|Sélectionner les liens|Réessayer",
        hi: "सर्च इंजन|खोज क्वेरी|सेव किए गए शॉर्टकट|शॉर्टकट चुनें|हो गया|लिंक चुनें|फिर कोशिश करें",
        hu: "Keresőmotor|Keresőkifejezés|Mentett parancsikonok|Parancsikonok kiválasztása|Kész|Hivatkozások kiválasztása|Újra",
        hy: "Որոնման համակարգ|Որոնման հարցում|Պահված դյուրանցումներ|Ընտրել դյուրանցումները|Պատրաստ է|Ընտրել հղումները|Կրկին փորձել",
        idn: "Mesin pencari|Kueri penelusuran|Pintasan tersimpan|Pilih pintasan|Selesai|Pilih tautan|Coba lagi",
        it: "Motore di ricerca|Termine di ricerca|Scorciatoie salvate|Scegli scorciatoie|Fine|Seleziona link|Riprova",
        ja: "検索エンジン|検索キーワード|保存済みのショートカット|ショートカットを選択|完了|リンクを選択|再試行",
        ko: "검색 엔진|검색어|저장된 바로가기|바로가기 선택|완료|링크 선택|다시 시도",
        mr: "शोध इंजिन|शोध संज्ञा|जतन केलेले शॉर्टकट|शॉर्टकट निवडा|पूर्ण झाले|दुवे निवडा|पुन्हा प्रयत्न करा",
        ne: "खोज इन्जिन|खोज शब्द|सुरक्षित गरिएका सर्टकटहरू|सर्टकटहरू छान्नुहोस्|सम्पन्न|लिङ्कहरू छान्नुहोस्|फेरि प्रयास गर्नुहोस्",
        pl: "Wyszukiwarka|Zapytanie|Zapisane skróty|Wybierz skróty|Gotowe|Wybierz linki|Spróbuj ponownie",
        pt: "Mecanismo de pesquisa|Termo de pesquisa|Atalhos salvos|Escolher atalhos|Concluído|Selecionar links|Tentar novamente",
        ru: "Поисковая система|Поисковый запрос|Сохранённые ярлыки|Выбрать ярлыки|Готово|Выбрать ссылки|Повторить",
        sl: "Iskalnik|Iskalna poizvedba|Shranjene bližnjice|Izberi bližnjice|Končano|Izberi povezave|Poskusi znova",
        sv: "Sökmotor|Sökfråga|Sparade genvägar|Välj genvägar|Klar|Välj länkar|Försök igen",
        ta: "தேடுபொறி|தேடல் சொல்|சேமித்த குறுக்குவழிகள்|குறுக்குவழிகளைத் தேர்ந்தெடு|முடிந்தது|இணைப்புகளைத் தேர்ந்தெடு|மீண்டும் முயல்",
        th: "เครื่องมือค้นหา|คำค้นหา|ทางลัดที่บันทึกไว้|เลือกทางลัด|เสร็จสิ้น|เลือกลิงก์|ลองอีกครั้ง",
        tr: "Arama motoru|Arama sorgusu|Kaydedilen kısayollar|Kısayolları seç|Bitti|Bağlantıları seç|Tekrar dene",
        uk: "Пошукова система|Пошуковий запит|Збережені ярлики|Вибрати ярлики|Готово|Вибрати посилання|Спробувати знову",
        ur: "سرچ انجن|تلاش کا متن|محفوظ شدہ شارٹ کٹس|شارٹ کٹس منتخب کریں|ہو گیا|لنکس منتخب کریں|دوبارہ کوشش کریں",
        uz: "Qidiruv tizimi|Qidiruv so‘rovi|Saqlangan yorliqlar|Yorliqlarni tanlash|Tayyor|Havolalarni tanlash|Qayta urinish",
        vi: "Công cụ tìm kiếm|Cụm từ tìm kiếm|Lối tắt đã lưu|Chọn lối tắt|Xong|Chọn liên kết|Thử lại",
        zh: "搜索引擎|搜索词|已保存的快捷方式|选择快捷方式|完成|选择链接|重试",
        zh_TW: "搜尋引擎|搜尋字詞|已儲存的捷徑|選擇捷徑|完成|選取連結|重試",
    });

    section({
        en: "Display and time zones|Clock face|Hour format|Add a time zone|Calculator mode|Angle unit|Expression|Measurement|Value|From|To|Swap units",
        ar_SA: "العرض والمناطق الزمنية|وجه الساعة|تنسيق الوقت|إضافة منطقة زمنية|وضع الحاسبة|وحدة الزاوية|التعبير الرياضي|القياس|القيمة|من|إلى|تبديل الوحدات",
        az: "Görünüş və saat qurşaqları|Saatın görünüşü|Saat formatı|Saat qurşağı əlavə et|Kalkulyator rejimi|Bucaq vahidi|İfadə|Ölçü|Dəyər|Başlanğıc vahid|Son vahid|Vahidləri dəyiş",
        bn: "প্রদর্শন ও সময় অঞ্চল|ঘড়ির ধরন|ঘণ্টার বিন্যাস|সময় অঞ্চল যোগ করুন|ক্যালকুলেটর মোড|কোণের একক|গাণিতিক রাশি|পরিমাপ|মান|থেকে|এতে|একক অদলবদল করুন",
        cs: "Zobrazení a časová pásma|Ciferník|Formát času|Přidat časové pásmo|Režim kalkulačky|Jednotka úhlu|Výraz|Veličina|Hodnota|Z|Na|Prohodit jednotky",
        de: "Anzeige und Zeitzonen|Zifferblatt|Zeitformat|Zeitzone hinzufügen|Rechnermodus|Winkeleinheit|Rechenausdruck|Messgröße|Wert|Von|Nach|Einheiten tauschen",
        el: "Εμφάνιση και ζώνες ώρας|Καντράν|Μορφή ώρας|Προσθήκη ζώνης ώρας|Λειτουργία αριθμομηχανής|Μονάδα γωνίας|Παράσταση|Μέγεθος|Τιμή|Από|Σε|Εναλλαγή μονάδων",
        es: "Visualización y zonas horarias|Esfera del reloj|Formato de hora|Añadir zona horaria|Modo de calculadora|Unidad angular|Expresión|Magnitud|Valor|De|A|Intercambiar unidades",
        fa: "نمایش و منطقه‌های زمانی|صفحهٔ ساعت|قالب ساعت|افزودن منطقهٔ زمانی|حالت ماشین حساب|واحد زاویه|عبارت ریاضی|کمیت|مقدار|از|به|جابه‌جایی واحدها",
        fr: "Affichage et fuseaux horaires|Cadran|Format de l’heure|Ajouter un fuseau horaire|Mode de calcul|Unité d’angle|Expression|Grandeur|Valeur|De|Vers|Inverser les unités",
        hi: "डिस्प्ले और समय क्षेत्र|घड़ी का डायल|समय का फ़ॉर्मैट|समय क्षेत्र जोड़ें|कैलकुलेटर मोड|कोण की इकाई|गणितीय व्यंजक|माप|मान|से|में|इकाइयाँ बदलें",
        hu: "Megjelenítés és időzónák|Számlap|Időformátum|Időzóna hozzáadása|Számológép módja|Szög mértékegysége|Kifejezés|Mennyiség|Érték|Erről|Erre|Mértékegységek felcserélése",
        hy: "Ցուցադրում և ժամային գոտիներ|Ժամացույցի տեսք|Ժամի ձևաչափ|Ավելացնել ժամային գոտի|Հաշվիչի ռեժիմ|Անկյան միավոր|Արտահայտություն|Մեծություն|Արժեք|Սկզբնական միավոր|Վերջնական միավոր|Տեղերով փոխել միավորները",
        idn: "Tampilan dan zona waktu|Tampilan jam|Format waktu|Tambahkan zona waktu|Mode kalkulator|Satuan sudut|Ekspresi|Besaran|Nilai|Dari|Ke|Tukar satuan",
        it: "Visualizzazione e fusi orari|Quadrante|Formato ora|Aggiungi fuso orario|Modalità calcolatrice|Unità angolare|Espressione|Grandezza|Valore|Da|A|Scambia unità",
        ja: "表示とタイムゾーン|時計の種類|時刻の形式|タイムゾーンを追加|電卓モード|角度の単位|数式|測定項目|値|変換元|変換先|単位を入れ替え",
        ko: "표시 및 시간대|시계 화면|시간 형식|시간대 추가|계산기 모드|각도 단위|수식|측정 항목|값|변환 전|변환 후|단위 바꾸기",
        mr: "प्रदर्शन आणि वेळ क्षेत्रे|घड्याळाचा प्रकार|वेळेचे स्वरूप|वेळ क्षेत्र जोडा|कॅल्क्युलेटर मोड|कोनाचे एकक|गणितीय पदावली|मोजमाप|मूल्य|पासून|मध्ये|एककांची अदलाबदल करा",
        ne: "प्रदर्शन र समय क्षेत्रहरू|घडीको स्वरूप|समयको ढाँचा|समय क्षेत्र थप्नुहोस्|क्याल्कुलेटर मोड|कोणको एकाइ|गणितीय अभिव्यक्ति|मापन|मान|बाट|मा|एकाइ साट्नुहोस्",
        pl: "Wygląd i strefy czasowe|Tarcza zegara|Format godziny|Dodaj strefę czasową|Tryb kalkulatora|Jednostka kąta|Wyrażenie|Wielkość|Wartość|Z|Na|Zamień jednostki",
        pt: "Exibição e fusos horários|Mostrador|Formato de hora|Adicionar fuso horário|Modo da calculadora|Unidade angular|Expressão|Grandeza|Valor|De|Para|Inverter unidades",
        ru: "Отображение и часовые пояса|Циферблат|Формат времени|Добавить часовой пояс|Режим калькулятора|Единица угла|Выражение|Величина|Значение|Из|В|Поменять единицы местами",
        sl: "Prikaz in časovni pasovi|Številčnica|Oblika časa|Dodaj časovni pas|Način računala|Kotna enota|Izraz|Količina|Vrednost|Iz|V|Zamenjaj enoti",
        sv: "Visning och tidszoner|Urtavla|Tidsformat|Lägg till tidszon|Kalkylatorläge|Vinkelenhet|Uttryck|Storhet|Värde|Från|Till|Byt plats på enheterna",
        ta: "காட்சி மற்றும் நேர மண்டலங்கள்|கடிகார முகப்பு|நேர வடிவம்|நேர மண்டலத்தைச் சேர்|கணிப்பான் பயன்முறை|கோண அலகு|கணிதக் கோவை|அளவீடு|மதிப்பு|இதிலிருந்து|இதற்கு|அலகுகளை மாற்று",
        th: "การแสดงผลและเขตเวลา|หน้าปัดนาฬิกา|รูปแบบเวลา|เพิ่มเขตเวลา|โหมดเครื่องคิดเลข|หน่วยมุม|นิพจน์|การวัด|ค่า|จาก|เป็น|สลับหน่วย",
        tr: "Görünüm ve saat dilimleri|Saat kadranı|Saat biçimi|Saat dilimi ekle|Hesap makinesi modu|Açı birimi|İfade|Ölçüm|Değer|Kaynak|Hedef|Birimleri değiştir",
        uk: "Вигляд і часові пояси|Циферблат|Формат часу|Додати часовий пояс|Режим калькулятора|Одиниця кута|Вираз|Величина|Значення|З|У|Поміняти одиниці місцями",
        ur: "ڈسپلے اور ٹائم زونز|گھڑی کا ڈائل|وقت کی شکل|ٹائم زون شامل کریں|کیلکولیٹر موڈ|زاویے کی اکائی|ریاضیاتی عبارت|پیمائش|قدر|سے|میں|اکائیاں بدلیں",
        uz: "Ko‘rinish va vaqt mintaqalari|Soat ko‘rinishi|Vaqt formati|Vaqt mintaqasini qo‘shish|Kalkulyator rejimi|Burchak birligi|Ifoda|O‘lchov|Qiymat|Qaysi birlikdan|Qaysi birlikka|Birliklarni almashtirish",
        vi: "Hiển thị và múi giờ|Mặt đồng hồ|Định dạng giờ|Thêm múi giờ|Chế độ máy tính|Đơn vị góc|Biểu thức|Đại lượng|Giá trị|Từ|Sang|Đổi chỗ đơn vị",
        zh: "显示和时区|表盘|时间格式|添加时区|计算器模式|角度单位|表达式|测量类型|数值|从|到|交换单位",
        zh_TW: "顯示和時區|錶面|時間格式|新增時區|計算機模式|角度單位|運算式|測量類型|數值|從|到|交換單位",
    });

    section({
        en: "Tool|Copy|Format|Minify|Encode|Decode|Generate UUID|Saved snippets|Snippet title|Code|Paste or type code|Confirm delete|Discard edits",
        ar_SA: "أداة|نسخ|تنسيق|تصغير|ترميز|فك الترميز|توليد UUID|المقتطفات المحفوظة|عنوان المقتطف|الكود|الصق الكود أو اكتبه|تأكيد الحذف|تجاهل التعديلات",
        az: "Alət|Kopyala|Formatla|Sıxlaşdır|Kodla|Kodu aç|UUID yarat|Saxlanmış fraqmentlər|Fraqmentin adı|Kod|Kodu yapışdırın və ya yazın|Silməni təsdiqlə|Dəyişiklikləri ləğv et",
        bn: "টুল|কপি করুন|ফরম্যাট করুন|ছোট করুন|এনকোড করুন|ডিকোড করুন|UUID তৈরি করুন|সংরক্ষিত স্নিপেট|স্নিপেটের শিরোনাম|কোড|কোড পেস্ট করুন বা লিখুন|মোছা নিশ্চিত করুন|পরিবর্তন বাতিল করুন",
        cs: "Nástroj|Kopírovat|Formátovat|Zmenšit|Zakódovat|Dekódovat|Vygenerovat UUID|Uložené úryvky|Název úryvku|Kód|Vložte nebo napište kód|Potvrdit smazání|Zahodit změny",
        de: "Werkzeug|Kopieren|Formatieren|Minimieren|Kodieren|Dekodieren|UUID erzeugen|Gespeicherte Code-Snippets|Titel des Snippets|Code|Code einfügen oder eingeben|Löschen bestätigen|Änderungen verwerfen",
        el: "Εργαλείο|Αντιγραφή|Μορφοποίηση|Ελαχιστοποίηση|Κωδικοποίηση|Αποκωδικοποίηση|Δημιουργία UUID|Αποθηκευμένα αποσπάσματα|Τίτλος αποσπάσματος|Κώδικας|Επικολλήστε ή γράψτε κώδικα|Επιβεβαίωση διαγραφής|Απόρριψη αλλαγών",
        es: "Herramienta|Copiar|Formatear|Minificar|Codificar|Decodificar|Generar UUID|Fragmentos guardados|Título del fragmento|Código|Pega o escribe código|Confirmar eliminación|Descartar cambios",
        fa: "ابزار|کپی|قالب‌بندی|کم‌حجم‌سازی|کدگذاری|کدگشایی|ساخت UUID|قطعه‌کدهای ذخیره‌شده|عنوان قطعه‌کد|کد|کد را بچسبانید یا بنویسید|تأیید حذف|نادیده گرفتن تغییرات",
        fr: "Outil|Copier|Formater|Minifier|Encoder|Décoder|Générer un UUID|Extraits enregistrés|Titre de l’extrait|Code|Collez ou saisissez du code|Confirmer la suppression|Ignorer les modifications",
        hi: "टूल|कॉपी करें|फ़ॉर्मैट करें|छोटा करें|एन्कोड करें|डिकोड करें|UUID बनाएँ|सेव किए गए स्निपेट|स्निपेट का शीर्षक|कोड|कोड पेस्ट करें या लिखें|हटाने की पुष्टि करें|बदलाव छोड़ें",
        hu: "Eszköz|Másolás|Formázás|Tömörítés|Kódolás|Dekódolás|UUID létrehozása|Mentett kódrészletek|Kódrészlet címe|Kód|Illeszd be vagy írd be a kódot|Törlés megerősítése|Módosítások elvetése",
        hy: "Գործիք|Պատճենել|Ձևաչափել|Փոքրացնել|Կոդավորել|Ապակոդավորել|Ստեղծել UUID|Պահված հատվածներ|Հատվածի վերնագիր|Կոդ|Տեղադրեք կամ գրեք կոդը|Հաստատել ջնջումը|Չեղարկել փոփոխությունները",
        idn: "Alat|Salin|Format|Perkecil|Enkode|Dekode|Buat UUID|Cuplikan tersimpan|Judul cuplikan|Kode|Tempel atau ketik kode|Konfirmasi penghapusan|Buang perubahan",
        it: "Strumento|Copia|Formatta|Minimizza|Codifica|Decodifica|Genera UUID|Frammenti salvati|Titolo del frammento|Codice|Incolla o digita il codice|Conferma eliminazione|Annulla modifiche",
        ja: "ツール|コピー|整形|圧縮|エンコード|デコード|UUID を生成|保存済みのスニペット|スニペットのタイトル|コード|コードを貼り付けるか入力|削除を確定|変更を破棄",
        ko: "도구|복사|서식 지정|압축|인코딩|디코딩|UUID 생성|저장된 스니펫|스니펫 제목|코드|코드를 붙여넣거나 입력하세요|삭제 확인|변경사항 버리기",
        mr: "साधन|कॉपी करा|स्वरूपित करा|आकार कमी करा|एन्कोड करा|डीकोड करा|UUID तयार करा|जतन केलेले स्निपेट|स्निपेटचे शीर्षक|कोड|कोड पेस्ट करा किंवा टाइप करा|हटवण्याची पुष्टी करा|बदल रद्द करा",
        ne: "उपकरण|प्रतिलिपि गर्नुहोस्|ढाँचा मिलाउनुहोस्|सानो बनाउनुहोस्|इन्कोड गर्नुहोस्|डिकोड गर्नुहोस्|UUID बनाउनुहोस्|सुरक्षित गरिएका स्निपेटहरू|स्निपेटको शीर्षक|कोड|कोड टाँस्नुहोस् वा लेख्नुहोस्|मेटाउने पुष्टि गर्नुहोस्|परिवर्तनहरू त्याग्नुहोस्",
        pl: "Narzędzie|Kopiuj|Formatuj|Minifikuj|Zakoduj|Dekoduj|Wygeneruj UUID|Zapisane fragmenty|Tytuł fragmentu|Kod|Wklej lub wpisz kod|Potwierdź usunięcie|Odrzuć zmiany",
        pt: "Ferramenta|Copiar|Formatar|Minificar|Codificar|Decodificar|Gerar UUID|Trechos salvos|Título do trecho|Código|Cole ou digite o código|Confirmar exclusão|Descartar alterações",
        ru: "Инструмент|Копировать|Форматировать|Сжать|Кодировать|Декодировать|Создать UUID|Сохранённые фрагменты|Название фрагмента|Код|Вставьте или введите код|Подтвердить удаление|Отменить изменения",
        sl: "Orodje|Kopiraj|Oblikuj|Zmanjšaj|Kodiraj|Dekodiraj|Ustvari UUID|Shranjeni izseki|Naslov izseka|Koda|Prilepite ali vnesite kodo|Potrdi brisanje|Zavrzi spremembe",
        sv: "Verktyg|Kopiera|Formatera|Minifiera|Koda|Avkoda|Skapa UUID|Sparade kodavsnitt|Kodavsnittets titel|Kod|Klistra in eller skriv kod|Bekräfta borttagning|Ignorera ändringar",
        ta: "கருவி|நகலெடு|வடிவமை|சுருக்கு|குறியாக்கு|குறிவிலக்கு|UUID உருவாக்கு|சேமித்த குறியீட்டுத் துணுக்குகள்|துணுக்கின் தலைப்பு|குறியீடு|குறியீட்டை ஒட்டவும் அல்லது தட்டச்சு செய்யவும்|நீக்குவதை உறுதிசெய்|மாற்றங்களை நிராகரி",
        th: "เครื่องมือ|คัดลอก|จัดรูปแบบ|ย่อโค้ด|เข้ารหัส|ถอดรหัส|สร้าง UUID|ส่วนโค้ดที่บันทึกไว้|ชื่อส่วนโค้ด|โค้ด|วางหรือพิมพ์โค้ด|ยืนยันการลบ|ละทิ้งการแก้ไข",
        tr: "Araç|Kopyala|Biçimlendir|Küçült|Kodla|Kodu çöz|UUID oluştur|Kayıtlı kod parçaları|Kod parçası başlığı|Kod|Kod yapıştırın veya yazın|Silmeyi onayla|Değişiklikleri at",
        uk: "Інструмент|Копіювати|Форматувати|Стиснути|Кодувати|Декодувати|Створити UUID|Збережені фрагменти|Назва фрагмента|Код|Вставте або введіть код|Підтвердити видалення|Відкинути зміни",
        ur: "ٹول|کاپی کریں|فارمیٹ کریں|مختصر کریں|انکوڈ کریں|ڈی کوڈ کریں|UUID بنائیں|محفوظ شدہ کوڈ کے ٹکڑے|کوڈ کے ٹکڑے کا عنوان|کوڈ|کوڈ پیسٹ یا ٹائپ کریں|حذف کرنے کی تصدیق کریں|تبدیلیاں مسترد کریں",
        uz: "Vosita|Nusxalash|Formatlash|Ixchamlash|Kodlash|Dekodlash|UUID yaratish|Saqlangan kod parchalari|Kod parchasi nomi|Kod|Kodni joylang yoki kiriting|O‘chirishni tasdiqlash|O‘zgarishlarni bekor qilish",
        vi: "Công cụ|Sao chép|Định dạng|Rút gọn|Mã hóa|Giải mã|Tạo UUID|Đoạn mã đã lưu|Tiêu đề đoạn mã|Mã|Dán hoặc nhập mã|Xác nhận xóa|Hủy thay đổi",
        zh: "工具|复制|格式化|压缩|编码|解码|生成 UUID|已保存的代码片段|代码片段标题|代码|粘贴或输入代码|确认删除|放弃更改",
        zh_TW: "工具|複製|格式化|壓縮|編碼|解碼|產生 UUID|已儲存的程式碼片段|程式碼片段標題|程式碼|貼上或輸入程式碼|確認刪除|捨棄變更",
    });

    section({
        en: "Load|Refresh|GitHub username|GitHub view|Hacker News feed|Load stories|Load feed|Refresh feed|Service|Load status|Refresh status|Public RSS or Atom feed URL|Public Statuspage URL",
        ar_SA: "تحميل|تحديث|اسم المستخدم على GitHub|طريقة عرض GitHub|موجز Hacker News|تحميل الأخبار|تحميل الموجز|تحديث الموجز|الخدمة|تحميل الحالة|تحديث الحالة|رابط موجز RSS أو Atom عام|رابط Statuspage عام",
        az: "Yüklə|Yenilə|GitHub istifadəçi adı|GitHub görünüşü|Hacker News lenti|Xəbərləri yüklə|Lenti yüklə|Lenti yenilə|Xidmət|Statusu yüklə|Statusu yenilə|Açıq RSS və ya Atom lentinin ünvanı|Açıq Statuspage ünvanı",
        bn: "লোড করুন|রিফ্রেশ করুন|GitHub ব্যবহারকারীর নাম|GitHub ভিউ|Hacker News ফিড|খবর লোড করুন|ফিড লোড করুন|ফিড রিফ্রেশ করুন|পরিষেবা|স্থিতি লোড করুন|স্থিতি রিফ্রেশ করুন|সর্বজনীন RSS বা Atom ফিডের URL|সর্বজনীন Statuspage URL",
        cs: "Načíst|Obnovit|Uživatelské jméno na GitHubu|Zobrazení GitHubu|Kanál Hacker News|Načíst články|Načíst kanál|Obnovit kanál|Služba|Načíst stav|Obnovit stav|Adresa veřejného kanálu RSS nebo Atom|Veřejná adresa Statuspage",
        de: "Laden|Aktualisieren|GitHub-Benutzername|GitHub-Ansicht|Hacker-News-Feed|Beiträge laden|Feed laden|Feed aktualisieren|Dienst|Status laden|Status aktualisieren|URL eines öffentlichen RSS- oder Atom-Feeds|Öffentliche Statuspage-URL",
        el: "Φόρτωση|Ανανέωση|Όνομα χρήστη GitHub|Προβολή GitHub|Ροή Hacker News|Φόρτωση άρθρων|Φόρτωση ροής|Ανανέωση ροής|Υπηρεσία|Φόρτωση κατάστασης|Ανανέωση κατάστασης|Διεύθυνση δημόσιας ροής RSS ή Atom|Δημόσια διεύθυνση Statuspage",
        es: "Cargar|Actualizar|Nombre de usuario de GitHub|Vista de GitHub|Canal de Hacker News|Cargar noticias|Cargar canal|Actualizar canal|Servicio|Cargar estado|Actualizar estado|URL de un canal RSS o Atom público|URL pública de Statuspage",
        fa: "بارگیری|تازه‌سازی|نام کاربری GitHub|نمای GitHub|خوراک Hacker News|بارگیری خبرها|بارگیری خوراک|تازه‌سازی خوراک|سرویس|بارگیری وضعیت|تازه‌سازی وضعیت|نشانی خوراک عمومی RSS یا Atom|نشانی عمومی Statuspage",
        fr: "Charger|Actualiser|Nom d’utilisateur GitHub|Vue GitHub|Flux Hacker News|Charger les articles|Charger le flux|Actualiser le flux|Service|Charger l’état|Actualiser l’état|URL d’un flux RSS ou Atom public|URL publique de Statuspage",
        hi: "लोड करें|रीफ़्रेश करें|GitHub उपयोगकर्ता नाम|GitHub व्यू|Hacker News फ़ीड|खबरें लोड करें|फ़ीड लोड करें|फ़ीड रीफ़्रेश करें|सेवा|स्थिति लोड करें|स्थिति रीफ़्रेश करें|सार्वजनिक RSS या Atom फ़ीड का URL|सार्वजनिक Statuspage URL",
        hu: "Betöltés|Frissítés|GitHub-felhasználónév|GitHub-nézet|Hacker News-hírfolyam|Cikkek betöltése|Hírfolyam betöltése|Hírfolyam frissítése|Szolgáltatás|Állapot betöltése|Állapot frissítése|Nyilvános RSS- vagy Atom-hírfolyam címe|Nyilvános Statuspage-cím",
        hy: "Բեռնել|Թարմացնել|GitHub-ի օգտանուն|GitHub-ի տեսք|Hacker News-ի լրահոս|Բեռնել նորությունները|Բեռնել լրահոսը|Թարմացնել լրահոսը|Ծառայություն|Բեռնել կարգավիճակը|Թարմացնել կարգավիճակը|Հանրային RSS կամ Atom լրահոսի հասցե|Statuspage-ի հանրային հասցե",
        idn: "Muat|Segarkan|Nama pengguna GitHub|Tampilan GitHub|Feed Hacker News|Muat berita|Muat feed|Segarkan feed|Layanan|Muat status|Segarkan status|URL feed RSS atau Atom publik|URL Statuspage publik",
        it: "Carica|Aggiorna|Nome utente GitHub|Vista GitHub|Feed di Hacker News|Carica notizie|Carica feed|Aggiorna feed|Servizio|Carica stato|Aggiorna stato|URL di un feed RSS o Atom pubblico|URL pubblico di Statuspage",
        ja: "読み込む|更新|GitHub ユーザー名|GitHub の表示内容|Hacker News フィード|記事を読み込む|フィードを読み込む|フィードを更新|サービス|状態を読み込む|状態を更新|公開 RSS または Atom フィードの URL|Statuspage の公開 URL",
        ko: "불러오기|새로고침|GitHub 사용자 이름|GitHub 보기|Hacker News 피드|기사 불러오기|피드 불러오기|피드 새로고침|서비스|상태 불러오기|상태 새로고침|공개 RSS 또는 Atom 피드 URL|공개 Statuspage URL",
        mr: "लोड करा|रीफ्रेश करा|GitHub वापरकर्तानाव|GitHub दृश्य|Hacker News फीड|बातम्या लोड करा|फीड लोड करा|फीड रीफ्रेश करा|सेवा|स्थिती लोड करा|स्थिती रीफ्रेश करा|सार्वजनिक RSS किंवा Atom फीडचा URL|सार्वजनिक Statuspage URL",
        ne: "लोड गर्नुहोस्|ताजा गर्नुहोस्|GitHub प्रयोगकर्ता नाम|GitHub दृश्य|Hacker News फिड|समाचार लोड गर्नुहोस्|फिड लोड गर्नुहोस्|फिड ताजा गर्नुहोस्|सेवा|स्थिति लोड गर्नुहोस्|स्थिति ताजा गर्नुहोस्|सार्वजनिक RSS वा Atom फिडको URL|सार्वजनिक Statuspage URL",
        pl: "Wczytaj|Odśwież|Nazwa użytkownika GitHub|Widok GitHub|Kanał Hacker News|Wczytaj artykuły|Wczytaj kanał|Odśwież kanał|Usługa|Wczytaj stan|Odśwież stan|Adres publicznego kanału RSS lub Atom|Publiczny adres Statuspage",
        pt: "Carregar|Atualizar|Nome de usuário do GitHub|Visualização do GitHub|Feed do Hacker News|Carregar notícias|Carregar feed|Atualizar feed|Serviço|Carregar status|Atualizar status|URL de um feed RSS ou Atom público|URL pública do Statuspage",
        ru: "Загрузить|Обновить|Имя пользователя GitHub|Вид GitHub|Лента Hacker News|Загрузить новости|Загрузить ленту|Обновить ленту|Сервис|Загрузить статус|Обновить статус|Адрес общедоступной ленты RSS или Atom|Общедоступный адрес Statuspage",
        sl: "Naloži|Osveži|Uporabniško ime za GitHub|Pogled GitHub|Vir Hacker News|Naloži novice|Naloži vir|Osveži vir|Storitev|Naloži stanje|Osveži stanje|Naslov javnega vira RSS ali Atom|Javni naslov Statuspage",
        sv: "Läs in|Uppdatera|Användarnamn på GitHub|GitHub-vy|Hacker News-flöde|Läs in artiklar|Läs in flöde|Uppdatera flöde|Tjänst|Läs in status|Uppdatera status|Webbadress till offentligt RSS- eller Atom-flöde|Offentlig Statuspage-adress",
        ta: "ஏற்று|புதுப்பி|GitHub பயனர்பெயர்|GitHub காட்சி|Hacker News ஊட்டம்|செய்திகளை ஏற்று|ஊட்டத்தை ஏற்று|ஊட்டத்தைப் புதுப்பி|சேவை|நிலையை ஏற்று|நிலையைப் புதுப்பி|பொது RSS அல்லது Atom ஊட்டத்தின் URL|பொது Statuspage URL",
        th: "โหลด|รีเฟรช|ชื่อผู้ใช้ GitHub|มุมมอง GitHub|ฟีด Hacker News|โหลดข่าว|โหลดฟีด|รีเฟรชฟีด|บริการ|โหลดสถานะ|รีเฟรชสถานะ|URL ของฟีด RSS หรือ Atom สาธารณะ|URL ของ Statuspage สาธารณะ",
        tr: "Yükle|Yenile|GitHub kullanıcı adı|GitHub görünümü|Hacker News akışı|Haberleri yükle|Akışı yükle|Akışı yenile|Hizmet|Durumu yükle|Durumu yenile|Herkese açık RSS veya Atom akışı adresi|Herkese açık Statuspage adresi",
        uk: "Завантажити|Оновити|Ім’я користувача GitHub|Вигляд GitHub|Стрічка Hacker News|Завантажити новини|Завантажити стрічку|Оновити стрічку|Сервіс|Завантажити стан|Оновити стан|Адреса загальнодоступної стрічки RSS або Atom|Загальнодоступна адреса Statuspage",
        ur: "لوڈ کریں|ریفریش کریں|GitHub صارف کا نام|GitHub منظر|Hacker News فیڈ|خبریں لوڈ کریں|فیڈ لوڈ کریں|فیڈ ریفریش کریں|سروس|حالت لوڈ کریں|حالت ریفریش کریں|عوامی RSS یا Atom فیڈ کا URL|عوامی Statuspage URL",
        uz: "Yuklash|Yangilash|GitHub foydalanuvchi nomi|GitHub ko‘rinishi|Hacker News tasmasi|Yangiliklarni yuklash|Tasmani yuklash|Tasmani yangilash|Xizmat|Holatni yuklash|Holatni yangilash|Ochiq RSS yoki Atom tasmasi manzili|Ochiq Statuspage manzili",
        vi: "Tải|Làm mới|Tên người dùng GitHub|Chế độ xem GitHub|Nguồn tin Hacker News|Tải bài viết|Tải nguồn tin|Làm mới nguồn tin|Dịch vụ|Tải trạng thái|Làm mới trạng thái|URL nguồn tin RSS hoặc Atom công khai|URL Statuspage công khai",
        zh: "加载|刷新|GitHub 用户名|GitHub 视图|Hacker News 订阅源|加载新闻|加载订阅源|刷新订阅源|服务|加载状态|刷新状态|公开的 RSS 或 Atom 订阅源网址|公开的 Statuspage 网址",
        zh_TW: "載入|重新整理|GitHub 使用者名稱|GitHub 檢視|Hacker News 動態消息|載入新聞|載入資訊來源|重新整理資訊來源|服務|載入狀態|重新整理狀態|公開的 RSS 或 Atom 資訊來源網址|公開的 Statuspage 網址",
    });

    section({
        en: "From currency|To currency|Swap currencies|Amount|Load rate|Refresh rate|Focus time remaining|Break time remaining|Switch to break|Switch to focus|Leave blank for an all-day event",
        ar_SA: "العملة الأصلية|العملة المطلوبة|تبديل العملات|المبلغ|تحميل سعر الصرف|تحديث سعر الصرف|وقت التركيز المتبقي|وقت الاستراحة المتبقي|الانتقال إلى الاستراحة|الانتقال إلى التركيز|اتركه فارغًا لحدث يستمر طوال اليوم",
        az: "İlkin valyuta|Hədəf valyuta|Valyutaları dəyiş|Məbləğ|Məzənnəni yüklə|Məzənnəni yenilə|Qalan diqqət vaxtı|Qalan fasilə vaxtı|Fasiləyə keç|Diqqət rejiminə keç|Bütün günlük tədbir üçün boş saxlayın",
        bn: "যে মুদ্রা থেকে|যে মুদ্রায়|মুদ্রা অদলবদল করুন|পরিমাণ|বিনিময় হার লোড করুন|বিনিময় হার রিফ্রেশ করুন|মনোযোগের অবশিষ্ট সময়|বিরতির অবশিষ্ট সময়|বিরতিতে যান|মনোযোগে ফিরুন|সারাদিনের ইভেন্টের জন্য ফাঁকা রাখুন",
        cs: "Výchozí měna|Cílová měna|Prohodit měny|Částka|Načíst kurz|Aktualizovat kurz|Zbývající čas soustředění|Zbývající čas přestávky|Přejít na přestávku|Přejít na soustředění|U celodenní události ponechte prázdné",
        de: "Ausgangswährung|Zielwährung|Währungen tauschen|Betrag|Kurs laden|Kurs aktualisieren|Verbleibende Fokuszeit|Verbleibende Pausenzeit|Zur Pause wechseln|Zum Fokus wechseln|Für einen ganztägigen Termin leer lassen",
        el: "Αρχικό νόμισμα|Νόμισμα προορισμού|Εναλλαγή νομισμάτων|Ποσό|Φόρτωση ισοτιμίας|Ανανέωση ισοτιμίας|Χρόνος συγκέντρωσης που απομένει|Χρόνος διαλείμματος που απομένει|Μετάβαση σε διάλειμμα|Μετάβαση σε συγκέντρωση|Αφήστε κενό για ολοήμερο συμβάν",
        es: "Moneda de origen|Moneda de destino|Intercambiar monedas|Importe|Cargar tipo de cambio|Actualizar tipo de cambio|Tiempo de concentración restante|Tiempo de descanso restante|Pasar al descanso|Pasar a concentración|Deja en blanco si dura todo el día",
        fa: "ارز مبدأ|ارز مقصد|جابه‌جایی ارزها|مبلغ|بارگیری نرخ ارز|تازه‌سازی نرخ ارز|زمان باقی‌ماندهٔ تمرکز|زمان باقی‌ماندهٔ استراحت|رفتن به استراحت|رفتن به تمرکز|برای رویداد تمام‌روز خالی بگذارید",
        fr: "Devise de départ|Devise d’arrivée|Inverser les devises|Montant|Charger le taux|Actualiser le taux|Temps de concentration restant|Temps de pause restant|Passer à la pause|Passer à la concentration|Laissez vide pour un événement sur toute la journée",
        hi: "मूल मुद्रा|लक्ष्य मुद्रा|मुद्राएँ बदलें|राशि|विनिमय दर लोड करें|विनिमय दर रीफ़्रेश करें|फ़ोकस का बचा समय|ब्रेक का बचा समय|ब्रेक पर जाएँ|फ़ोकस पर जाएँ|पूरे दिन के इवेंट के लिए खाली छोड़ें",
        hu: "Kiinduló pénznem|Célpénznem|Pénznemek felcserélése|Összeg|Árfolyam betöltése|Árfolyam frissítése|Hátralévő összpontosítási idő|Hátralévő szünet|Váltás szünetre|Váltás összpontosításra|Egész napos eseménynél hagyd üresen",
        hy: "Սկզբնական արժույթ|Նպատակային արժույթ|Տեղերով փոխել արժույթները|Գումար|Բեռնել փոխարժեքը|Թարմացնել փոխարժեքը|Կենտրոնացման մնացած ժամանակը|Ընդմիջման մնացած ժամանակը|Անցնել ընդմիջման|Անցնել կենտրոնացման|Ամբողջօրյա իրադարձության համար թողեք դատարկ",
        idn: "Mata uang asal|Mata uang tujuan|Tukar mata uang|Jumlah|Muat kurs|Segarkan kurs|Sisa waktu fokus|Sisa waktu istirahat|Beralih ke istirahat|Beralih ke fokus|Kosongkan untuk acara sepanjang hari",
        it: "Valuta di partenza|Valuta di destinazione|Scambia valute|Importo|Carica tasso|Aggiorna tasso|Tempo di concentrazione rimanente|Tempo di pausa rimanente|Passa alla pausa|Passa alla concentrazione|Lascia vuoto per un evento di tutto il giorno",
        ja: "変換元の通貨|変換先の通貨|通貨を入れ替え|金額|レートを読み込む|レートを更新|集中時間の残り|休憩時間の残り|休憩に切り替え|集中に切り替え|終日の予定の場合は空欄にしてください",
        ko: "변환할 통화|변환 후 통화|통화 바꾸기|금액|환율 불러오기|환율 새로고침|남은 집중 시간|남은 휴식 시간|휴식으로 전환|집중으로 전환|종일 일정은 비워 두세요",
        mr: "मूळ चलन|लक्ष्य चलन|चलनांची अदलाबदल करा|रक्कम|विनिमय दर लोड करा|विनिमय दर रीफ्रेश करा|एकाग्रतेचा उरलेला वेळ|विश्रांतीचा उरलेला वेळ|विश्रांतीवर जा|एकाग्रतेवर जा|दिवसभराच्या कार्यक्रमासाठी रिकामे सोडा",
        ne: "सुरुको मुद्रा|लक्षित मुद्रा|मुद्रा साट्नुहोस्|रकम|विनिमय दर लोड गर्नुहोस्|विनिमय दर ताजा गर्नुहोस्|एकाग्रताको बाँकी समय|विश्रामको बाँकी समय|विश्राममा जानुहोस्|एकाग्रतामा जानुहोस्|दिनभरको कार्यक्रमका लागि खाली छोड्नुहोस्",
        pl: "Waluta źródłowa|Waluta docelowa|Zamień waluty|Kwota|Wczytaj kurs|Odśwież kurs|Pozostały czas skupienia|Pozostały czas przerwy|Przejdź do przerwy|Przejdź do skupienia|Pozostaw puste dla wydarzenia całodniowego",
        pt: "Moeda de origem|Moeda de destino|Inverter moedas|Valor|Carregar taxa|Atualizar taxa|Tempo de foco restante|Tempo de intervalo restante|Mudar para intervalo|Mudar para foco|Deixe em branco para um evento de dia inteiro",
        ru: "Исходная валюта|Целевая валюта|Поменять валюты местами|Сумма|Загрузить курс|Обновить курс|Оставшееся время работы|Оставшееся время перерыва|Перейти к перерыву|Перейти к работе|Оставьте пустым для события на весь день",
        sl: "Začetna valuta|Ciljna valuta|Zamenjaj valuti|Znesek|Naloži tečaj|Osveži tečaj|Preostali čas osredotočenosti|Preostali čas odmora|Preklopi na odmor|Preklopi na osredotočenost|Za celodnevni dogodek pustite prazno",
        sv: "Från valuta|Till valuta|Byt plats på valutorna|Belopp|Läs in kurs|Uppdatera kurs|Återstående fokustid|Återstående rasttid|Byt till rast|Byt till fokus|Lämna tomt för en heldagshändelse",
        ta: "மூல நாணயம்|இலக்கு நாணயம்|நாணயங்களை மாற்று|தொகை|மாற்று விகிதத்தை ஏற்று|மாற்று விகிதத்தைப் புதுப்பி|மீதமுள்ள கவன நேரம்|மீதமுள்ள இடைவேளை நேரம்|இடைவேளைக்கு மாறு|கவனத்திற்கு மாறு|முழுநாள் நிகழ்வுக்கு இதைக் காலியாக விடவும்",
        th: "สกุลเงินต้นทาง|สกุลเงินปลายทาง|สลับสกุลเงิน|จำนวนเงิน|โหลดอัตราแลกเปลี่ยน|รีเฟรชอัตราแลกเปลี่ยน|เวลาโฟกัสที่เหลือ|เวลาพักที่เหลือ|เปลี่ยนเป็นช่วงพัก|เปลี่ยนเป็นช่วงโฟกัส|เว้นว่างไว้สำหรับกิจกรรมที่จัดทั้งวัน",
        tr: "Kaynak para birimi|Hedef para birimi|Para birimlerini değiştir|Tutar|Kuru yükle|Kuru yenile|Kalan odaklanma süresi|Kalan mola süresi|Molaya geç|Odaklanmaya geç|Tüm gün süren etkinlikler için boş bırakın",
        uk: "Початкова валюта|Цільова валюта|Поміняти валюти місцями|Сума|Завантажити курс|Оновити курс|Залишок часу зосередження|Залишок часу перерви|Перейти до перерви|Перейти до зосередження|Залиште порожнім для події на весь день",
        ur: "اصل کرنسی|مطلوبہ کرنسی|کرنسیاں بدلیں|رقم|شرح لوڈ کریں|شرح ریفریش کریں|توجہ کا باقی وقت|وقفے کا باقی وقت|وقفے پر جائیں|توجہ پر جائیں|پورے دن کے ایونٹ کے لیے خالی چھوڑیں",
        uz: "Boshlang‘ich valyuta|Maqsadli valyuta|Valyutalarni almashtirish|Miqdor|Kursni yuklash|Kursni yangilash|Qolgan diqqat vaqti|Qolgan tanaffus vaqti|Tanaffusga o‘tish|Diqqat rejimiga o‘tish|Kun bo‘yi davom etadigan tadbir uchun bo‘sh qoldiring",
        vi: "Đồng tiền gốc|Đồng tiền đích|Đổi chỗ tiền tệ|Số tiền|Tải tỷ giá|Làm mới tỷ giá|Thời gian tập trung còn lại|Thời gian nghỉ còn lại|Chuyển sang nghỉ|Chuyển sang tập trung|Để trống nếu sự kiện diễn ra cả ngày",
        zh: "源货币|目标货币|交换货币|金额|加载汇率|刷新汇率|剩余专注时间|剩余休息时间|切换到休息|切换到专注|全天日程请留空",
        zh_TW: "來源貨幣|目標貨幣|交換貨幣|金額|載入匯率|重新整理匯率|剩餘專注時間|剩餘休息時間|切換至休息|切換至專注|全天活動請留空",
    });

    section({
        en: "Play|Stop|Mute|Unmute|Volume|Seek|Playback speed|Ambient sound|Local track|Previous track|Next track|Choose audio|Replace audio|Clear this queue",
        ar_SA: "تشغيل|إيقاف|كتم الصوت|إلغاء الكتم|مستوى الصوت|تغيير موضع التشغيل|سرعة التشغيل|صوت محيطي|مقطع محلي|المقطع السابق|المقطع التالي|اختيار صوت|استبدال الصوت|مسح قائمة الانتظار",
        az: "Səsləndir|Dayandır|Səsi söndür|Səsi aç|Səs səviyyəsi|Mövqeyi dəyiş|Oxutma sürəti|Fon səsi|Yerli trek|Əvvəlki trek|Növbəti trek|Audio seç|Audionu dəyiş|Növbəni təmizlə",
        bn: "চালান|বন্ধ করুন|নিঃশব্দ করুন|শব্দ চালু করুন|ভলিউম|অবস্থান বদলান|প্লেব্যাকের গতি|পরিবেশের শব্দ|স্থানীয় ট্র্যাক|আগের ট্র্যাক|পরের ট্র্যাক|অডিও বেছে নিন|অডিও বদলান|এই সারি সাফ করুন",
        cs: "Přehrát|Zastavit|Ztlumit|Zapnout zvuk|Hlasitost|Posunout přehrávání|Rychlost přehrávání|Zvuk na pozadí|Místní skladba|Předchozí skladba|Další skladba|Vybrat zvuk|Nahradit zvuk|Vymazat frontu",
        de: "Abspielen|Stoppen|Stummschalten|Ton einschalten|Lautstärke|Wiedergabeposition|Wiedergabegeschwindigkeit|Umgebungsgeräusch|Lokaler Titel|Vorheriger Titel|Nächster Titel|Audio auswählen|Audio ersetzen|Warteschlange leeren",
        el: "Αναπαραγωγή|Διακοπή|Σίγαση|Κατάργηση σίγασης|Ένταση|Θέση αναπαραγωγής|Ταχύτητα αναπαραγωγής|Ήχος περιβάλλοντος|Τοπικό κομμάτι|Προηγούμενο κομμάτι|Επόμενο κομμάτι|Επιλογή ήχου|Αντικατάσταση ήχου|Εκκαθάριση ουράς",
        es: "Reproducir|Detener|Silenciar|Activar sonido|Volumen|Posición de reproducción|Velocidad de reproducción|Sonido ambiental|Pista local|Pista anterior|Pista siguiente|Elegir audio|Reemplazar audio|Vaciar esta cola",
        fa: "پخش|توقف|بی‌صدا کردن|وصل صدا|بلندی صدا|موقعیت پخش|سرعت پخش|صدای محیط|قطعهٔ محلی|قطعهٔ قبلی|قطعهٔ بعدی|انتخاب صدا|جایگزینی صدا|پاک کردن صف پخش",
        fr: "Lire|Arrêter|Couper le son|Rétablir le son|Volume|Position de lecture|Vitesse de lecture|Son d’ambiance|Piste locale|Piste précédente|Piste suivante|Choisir un fichier audio|Remplacer l’audio|Vider la file d’attente",
        hi: "चलाएँ|बंद करें|म्यूट करें|आवाज़ चालू करें|वॉल्यूम|प्लेबैक की स्थिति|प्लेबैक की गति|परिवेश की ध्वनि|स्थानीय ट्रैक|पिछला ट्रैक|अगला ट्रैक|ऑडियो चुनें|ऑडियो बदलें|कतार साफ़ करें",
        hu: "Lejátszás|Leállítás|Némítás|Hang bekapcsolása|Hangerő|Lejátszási pozíció|Lejátszási sebesség|Háttérhang|Helyi szám|Előző szám|Következő szám|Hangfájl kiválasztása|Hangfájl cseréje|Lejátszási sor törlése",
        hy: "Նվագարկել|Կանգնեցնել|Անջատել ձայնը|Միացնել ձայնը|Ձայնի ուժգնություն|Նվագարկման դիրք|Նվագարկման արագություն|Միջավայրի ձայն|Տեղային ձայնագրություն|Նախորդ ձայնագրություն|Հաջորդ ձայնագրություն|Ընտրել աուդիո|Փոխարինել աուդիոն|Մաքրել հերթը",
        idn: "Putar|Hentikan|Bisukan|Aktifkan suara|Volume|Posisi pemutaran|Kecepatan pemutaran|Suara latar|Trek lokal|Trek sebelumnya|Trek berikutnya|Pilih audio|Ganti audio|Kosongkan antrean",
        it: "Riproduci|Interrompi|Disattiva audio|Attiva audio|Volume|Posizione di riproduzione|Velocità di riproduzione|Suono ambientale|Brano locale|Brano precedente|Brano successivo|Scegli audio|Sostituisci audio|Svuota la coda",
        ja: "再生|停止|ミュート|ミュート解除|音量|再生位置|再生速度|環境音|ローカルトラック|前のトラック|次のトラック|音声を選択|音声を差し替え|再生待ちリストをクリア",
        ko: "재생|정지|음소거|음소거 해제|볼륨|재생 위치|재생 속도|환경음|로컬 트랙|이전 트랙|다음 트랙|오디오 선택|오디오 교체|재생 대기열 비우기",
        mr: "प्ले करा|बंद करा|आवाज बंद करा|आवाज चालू करा|आवाजाची पातळी|प्लेबॅकचे स्थान|प्लेबॅकचा वेग|सभोवतालचा आवाज|स्थानिक ट्रॅक|मागील ट्रॅक|पुढील ट्रॅक|ऑडिओ निवडा|ऑडिओ बदला|रांग साफ करा",
        ne: "बजाउनुहोस्|बन्द गर्नुहोस्|आवाज बन्द गर्नुहोस्|आवाज खोल्नुहोस्|आवाजको स्तर|प्लेब्याक स्थिति|प्लेब्याक गति|परिवेशको ध्वनि|स्थानीय ट्र्याक|अघिल्लो ट्र्याक|अर्को ट्र्याक|अडियो छान्नुहोस्|अडियो बदल्नुहोस्|यो सूची खाली गर्नुहोस्",
        pl: "Odtwórz|Zatrzymaj|Wycisz|Włącz dźwięk|Głośność|Pozycja odtwarzania|Prędkość odtwarzania|Dźwięk otoczenia|Lokalny utwór|Poprzedni utwór|Następny utwór|Wybierz dźwięk|Zastąp dźwięk|Wyczyść kolejkę",
        pt: "Reproduzir|Parar|Silenciar|Ativar som|Volume|Posição de reprodução|Velocidade de reprodução|Som ambiente|Faixa local|Faixa anterior|Próxima faixa|Escolher áudio|Substituir áudio|Limpar fila",
        ru: "Воспроизвести|Остановить|Выключить звук|Включить звук|Громкость|Позиция воспроизведения|Скорость воспроизведения|Фоновый звук|Локальная запись|Предыдущий трек|Следующий трек|Выбрать аудио|Заменить аудио|Очистить очередь",
        sl: "Predvajaj|Ustavi|Utišaj|Vklopi zvok|Glasnost|Položaj predvajanja|Hitrost predvajanja|Zvok okolice|Lokalna skladba|Prejšnja skladba|Naslednja skladba|Izberi zvok|Zamenjaj zvok|Počisti čakalno vrsto",
        sv: "Spela upp|Stoppa|Stäng av ljudet|Slå på ljudet|Volym|Uppspelningsposition|Uppspelningshastighet|Bakgrundsljud|Lokalt spår|Föregående spår|Nästa spår|Välj ljud|Byt ljud|Töm kön",
        ta: "இயக்கு|நிறுத்து|ஒலியை முடக்கு|ஒலியை இயக்கு|ஒலி அளவு|இயக்க நிலை|இயக்க வேகம்|சுற்றுப்புற ஒலி|உள்ளூர் ஒலித்தடம்|முந்தைய ஒலித்தடம்|அடுத்த ஒலித்தடம்|ஆடியோவைத் தேர்ந்தெடு|ஆடியோவை மாற்று|வரிசையை அழி",
        th: "เล่น|หยุด|ปิดเสียง|เปิดเสียง|ระดับเสียง|ตำแหน่งการเล่น|ความเร็วในการเล่น|เสียงบรรยากาศ|แทร็กในอุปกรณ์|แทร็กก่อนหน้า|แทร็กถัดไป|เลือกเสียง|เปลี่ยนเสียง|ล้างคิวนี้",
        tr: "Oynat|Durdur|Sesi kapat|Sesi aç|Ses düzeyi|Oynatma konumu|Oynatma hızı|Ortam sesi|Yerel parça|Önceki parça|Sonraki parça|Ses seç|Sesi değiştir|Sırayı temizle",
        uk: "Відтворити|Зупинити|Вимкнути звук|Увімкнути звук|Гучність|Позиція відтворення|Швидкість відтворення|Фоновий звук|Локальний трек|Попередній трек|Наступний трек|Вибрати аудіо|Замінити аудіо|Очистити чергу",
        ur: "چلائیں|روکیں|آواز بند کریں|آواز کھولیں|آواز کی سطح|پلے بیک کی پوزیشن|پلے بیک کی رفتار|ماحول کی آواز|مقامی ٹریک|پچھلا ٹریک|اگلا ٹریک|آڈیو منتخب کریں|آڈیو بدلیں|قطار صاف کریں",
        uz: "Ijro etish|To‘xtatish|Ovozni o‘chirish|Ovozni yoqish|Ovoz balandligi|Ijro pozitsiyasi|Ijro tezligi|Fon ovozi|Mahalliy trek|Avvalgi trek|Keyingi trek|Audio tanlash|Audioni almashtirish|Navbatni tozalash",
        vi: "Phát|Dừng|Tắt tiếng|Bật tiếng|Âm lượng|Vị trí phát|Tốc độ phát|Âm thanh môi trường|Bản nhạc trên thiết bị|Bản nhạc trước|Bản nhạc tiếp theo|Chọn âm thanh|Thay âm thanh|Xóa hàng đợi",
        zh: "播放|停止|静音|取消静音|音量|播放位置|播放速度|环境音|本地曲目|上一首|下一首|选择音频|替换音频|清空播放队列",
        zh_TW: "播放|停止|靜音|取消靜音|音量|播放位置|播放速度|環境音效|本機曲目|上一首|下一首|選擇音訊|替換音訊|清空播放佇列",
    });

    section({
        en: "Previous|Next|Previous photo|Next photo|Choose photos|Replace photos|Time per photo|Play slideshow|Pause slideshow|Delete saved photos from this browser|Previous fact|Next fact|Previous word|Next word",
        ar_SA: "السابق|التالي|الصورة السابقة|الصورة التالية|اختيار صور|استبدال الصور|مدة عرض كل صورة|تشغيل عرض الشرائح|إيقاف عرض الشرائح مؤقتًا|حذف الصور المحفوظة من هذا المتصفح|الحقيقة السابقة|الحقيقة التالية|الكلمة السابقة|الكلمة التالية",
        az: "Əvvəlki|Növbəti|Əvvəlki şəkil|Növbəti şəkil|Şəkilləri seç|Şəkilləri dəyiş|Hər şəklin müddəti|Slayd nümayişini başlat|Slayd nümayişinə fasilə ver|Saxlanmış şəkilləri bu brauzerdən sil|Əvvəlki fakt|Növbəti fakt|Əvvəlki söz|Növbəti söz",
        bn: "আগের|পরের|আগের ছবি|পরের ছবি|ছবি বেছে নিন|ছবি বদলান|প্রতি ছবির সময়|স্লাইডশো চালান|স্লাইডশোতে বিরতি দিন|এই ব্রাউজার থেকে সংরক্ষিত ছবি মুছুন|আগের তথ্য|পরের তথ্য|আগের শব্দ|পরের শব্দ",
        cs: "Předchozí|Další|Předchozí fotka|Další fotka|Vybrat fotky|Nahradit fotky|Čas na fotku|Spustit prezentaci|Pozastavit prezentaci|Smazat uložené fotky z tohoto prohlížeče|Předchozí zajímavost|Další zajímavost|Předchozí slovo|Další slovo",
        de: "Zurück|Weiter|Vorheriges Foto|Nächstes Foto|Fotos auswählen|Fotos ersetzen|Dauer pro Foto|Diashow starten|Diashow pausieren|Gespeicherte Fotos aus diesem Browser löschen|Vorheriger Fakt|Nächster Fakt|Vorheriges Wort|Nächstes Wort",
        el: "Προηγούμενο|Επόμενο|Προηγούμενη φωτογραφία|Επόμενη φωτογραφία|Επιλογή φωτογραφιών|Αντικατάσταση φωτογραφιών|Χρόνος ανά φωτογραφία|Έναρξη παρουσίασης|Παύση παρουσίασης|Διαγραφή αποθηκευμένων φωτογραφιών από αυτό το πρόγραμμα περιήγησης|Προηγούμενη πληροφορία|Επόμενη πληροφορία|Προηγούμενη λέξη|Επόμενη λέξη",
        es: "Anterior|Siguiente|Foto anterior|Foto siguiente|Elegir fotos|Reemplazar fotos|Duración por foto|Iniciar presentación|Pausar presentación|Eliminar las fotos guardadas en este navegador|Dato anterior|Siguiente dato|Palabra anterior|Siguiente palabra",
        fa: "قبلی|بعدی|عکس قبلی|عکس بعدی|انتخاب عکس‌ها|جایگزینی عکس‌ها|زمان نمایش هر عکس|پخش اسلایدها|مکث نمایش اسلایدها|حذف عکس‌های ذخیره‌شده از این مرورگر|دانستنی قبلی|دانستنی بعدی|واژهٔ قبلی|واژهٔ بعدی",
        fr: "Précédent|Suivant|Photo précédente|Photo suivante|Choisir des photos|Remplacer les photos|Durée par photo|Lancer le diaporama|Suspendre le diaporama|Supprimer les photos enregistrées dans ce navigateur|Anecdote précédente|Anecdote suivante|Mot précédent|Mot suivant",
        hi: "पिछला|अगला|पिछली फ़ोटो|अगली फ़ोटो|फ़ोटो चुनें|फ़ोटो बदलें|हर फ़ोटो का समय|स्लाइडशो चलाएँ|स्लाइडशो रोकें|इस ब्राउज़र में सेव की गई फ़ोटो हटाएँ|पिछला तथ्य|अगला तथ्य|पिछला शब्द|अगला शब्द",
        hu: "Előző|Következő|Előző fotó|Következő fotó|Fotók kiválasztása|Fotók cseréje|Fotónkénti idő|Diavetítés indítása|Diavetítés szüneteltetése|Mentett fotók törlése ebből a böngészőből|Előző érdekesség|Következő érdekesség|Előző szó|Következő szó",
        hy: "Նախորդը|Հաջորդը|Նախորդ լուսանկարը|Հաջորդ լուսանկարը|Ընտրել լուսանկարներ|Փոխարինել լուսանկարները|Լուսանկարի ցուցադրման ժամանակը|Սկսել սահիկաշարը|Դադարեցնել սահիկաշարը|Ջնջել այս դիտարկիչում պահված լուսանկարները|Նախորդ փաստը|Հաջորդ փաստը|Նախորդ բառը|Հաջորդ բառը",
        idn: "Sebelumnya|Berikutnya|Foto sebelumnya|Foto berikutnya|Pilih foto|Ganti foto|Durasi per foto|Putar tayangan slide|Jeda tayangan slide|Hapus foto yang disimpan di browser ini|Fakta sebelumnya|Fakta berikutnya|Kata sebelumnya|Kata berikutnya",
        it: "Precedente|Successivo|Foto precedente|Foto successiva|Scegli foto|Sostituisci foto|Durata per foto|Avvia presentazione|Metti in pausa la presentazione|Elimina le foto salvate in questo browser|Curiosità precedente|Curiosità successiva|Parola precedente|Parola successiva",
        ja: "前へ|次へ|前の写真|次の写真|写真を選択|写真を差し替え|写真の表示時間|スライドショーを再生|スライドショーを一時停止|このブラウザーに保存した写真を削除|前の雑学|次の雑学|前の単語|次の単語",
        ko: "이전|다음|이전 사진|다음 사진|사진 선택|사진 교체|사진당 표시 시간|슬라이드 쇼 재생|슬라이드 쇼 일시 중지|이 브라우저에 저장된 사진 삭제|이전 상식|다음 상식|이전 단어|다음 단어",
        mr: "मागील|पुढील|मागील फोटो|पुढील फोटो|फोटो निवडा|फोटो बदला|प्रत्येक फोटोचा कालावधी|स्लाइडशो सुरू करा|स्लाइडशो थांबवा|या ब्राउझरमधील जतन केलेले फोटो हटवा|मागील तथ्य|पुढील तथ्य|मागील शब्द|पुढील शब्द",
        ne: "अघिल्लो|अर्को|अघिल्लो फोटो|अर्को फोटो|फोटोहरू छान्नुहोस्|फोटोहरू बदल्नुहोस्|प्रति फोटो समय|स्लाइड शो सुरु गर्नुहोस्|स्लाइड शो रोक्नुहोस्|यस ब्राउजरमा सुरक्षित गरिएका फोटोहरू मेटाउनुहोस्|अघिल्लो तथ्य|अर्को तथ्य|अघिल्लो शब्द|अर्को शब्द",
        pl: "Wstecz|Dalej|Poprzednie zdjęcie|Następne zdjęcie|Wybierz zdjęcia|Zastąp zdjęcia|Czas na zdjęcie|Uruchom pokaz slajdów|Wstrzymaj pokaz slajdów|Usuń zdjęcia zapisane w tej przeglądarce|Poprzednia ciekawostka|Następna ciekawostka|Poprzednie słowo|Następne słowo",
        pt: "Anterior|Próximo|Foto anterior|Próxima foto|Escolher fotos|Substituir fotos|Tempo por foto|Iniciar apresentação|Pausar apresentação|Excluir fotos salvas neste navegador|Curiosidade anterior|Próxima curiosidade|Palavra anterior|Próxima palavra",
        ru: "Назад|Далее|Предыдущее фото|Следующее фото|Выбрать фото|Заменить фото|Время показа фото|Запустить слайд-шоу|Приостановить слайд-шоу|Удалить фотографии, сохранённые в этом браузере|Предыдущий факт|Следующий факт|Предыдущее слово|Следующее слово",
        sl: "Prejšnji|Naslednji|Prejšnja fotografija|Naslednja fotografija|Izberi fotografije|Zamenjaj fotografije|Čas na fotografijo|Začni diaprojekcijo|Začasno ustavi diaprojekcijo|Izbriši fotografije, shranjene v tem brskalniku|Prejšnje dejstvo|Naslednje dejstvo|Prejšnja beseda|Naslednja beseda",
        sv: "Föregående|Nästa|Föregående foto|Nästa foto|Välj foton|Byt foton|Tid per foto|Starta bildspel|Pausa bildspel|Radera sparade foton från den här webbläsaren|Föregående fakta|Nästa fakta|Föregående ord|Nästa ord",
        ta: "முந்தையது|அடுத்தது|முந்தைய படம்|அடுத்த படம்|படங்களைத் தேர்ந்தெடு|படங்களை மாற்று|படத்திற்கான நேரம்|ஸ்லைடுஷோவைத் தொடங்கு|ஸ்லைடுஷோவை இடைநிறுத்து|இந்த உலாவியில் சேமித்த படங்களை நீக்கு|முந்தைய தகவல்|அடுத்த தகவல்|முந்தைய சொல்|அடுத்த சொல்",
        th: "ก่อนหน้า|ถัดไป|รูปก่อนหน้า|รูปถัดไป|เลือกรูปภาพ|เปลี่ยนรูปภาพ|เวลาต่อรูป|เล่นสไลด์โชว์|หยุดสไลด์โชว์ชั่วคราว|ลบรูปภาพที่บันทึกไว้ในเบราว์เซอร์นี้|เกร็ดความรู้ก่อนหน้า|เกร็ดความรู้ถัดไป|คำก่อนหน้า|คำถัดไป",
        tr: "Önceki|Sonraki|Önceki fotoğraf|Sonraki fotoğraf|Fotoğrafları seç|Fotoğrafları değiştir|Fotoğraf başına süre|Slayt gösterisini başlat|Slayt gösterisini duraklat|Bu tarayıcıda kayıtlı fotoğrafları sil|Önceki bilgi|Sonraki bilgi|Önceki kelime|Sonraki kelime",
        uk: "Назад|Далі|Попереднє фото|Наступне фото|Вибрати фото|Замінити фото|Час показу фото|Запустити показ слайдів|Призупинити показ слайдів|Видалити фотографії, збережені в цьому браузері|Попередній факт|Наступний факт|Попереднє слово|Наступне слово",
        ur: "پچھلا|اگلا|پچھلی تصویر|اگلی تصویر|تصاویر منتخب کریں|تصاویر بدلیں|فی تصویر وقت|سلائیڈ شو چلائیں|سلائیڈ شو روکیں|اس براؤزر میں محفوظ تصاویر حذف کریں|پچھلی حقیقت|اگلی حقیقت|پچھلا لفظ|اگلا لفظ",
        uz: "Avvalgi|Keyingi|Avvalgi surat|Keyingi surat|Suratlarni tanlash|Suratlarni almashtirish|Har bir surat vaqti|Slaydshouni boshlash|Slaydshouni pauza qilish|Bu brauzerda saqlangan suratlarni o‘chirish|Avvalgi fakt|Keyingi fakt|Avvalgi so‘z|Keyingi so‘z",
        vi: "Trước|Tiếp|Ảnh trước|Ảnh tiếp theo|Chọn ảnh|Thay ảnh|Thời lượng mỗi ảnh|Phát trình chiếu|Tạm dừng trình chiếu|Xóa ảnh đã lưu khỏi trình duyệt này|Thông tin trước|Thông tin tiếp theo|Từ trước|Từ tiếp theo",
        zh: "上一个|下一个|上一张照片|下一张照片|选择照片|替换照片|每张照片的显示时间|播放幻灯片|暂停幻灯片|删除此浏览器中保存的照片|上一条知识|下一条知识|上一个单词|下一个单词",
        zh_TW: "上一個|下一個|上一張相片|下一張相片|選擇相片|替換相片|每張相片的顯示時間|播放幻燈片|暫停幻燈片|刪除此瀏覽器中儲存的相片|上一則小知識|下一則小知識|上一個單字|下一個單字",
    });

    return words;
}

// Longer explanatory copy falls back to the original where untranslated.
function addDescriptions(words, lang) {
    const add = (source, german, arabic) => words.set(source, lang === "de" ? german : arabic);

    add("Check off tasks from your existing list.",
        "Hake Aufgaben aus deiner bestehenden Liste ab.", "أنجز مهامك من قائمتك الحالية وضع علامة عليها.");
    add("Pin ideas and save changes as you type.",
        "Halte Ideen fest. Änderungen werden beim Tippen gespeichert.", "دوّن أفكارك واحفظ التغييرات أثناء الكتابة.");
    add("Browse the month and plan local events.",
        "Blättere durch die Monate und plane Termine auf diesem Gerät.", "تصفّح الشهر وخطّط لمواعيدك على هذا الجهاز.");
    add("Alternate focus sessions and breaks.",
        "Wechsle zwischen konzentriertem Arbeiten und Pausen.", "ناوب بين فترات التركيز والاستراحة.");
    add("Keep an upcoming date in view.",
        "Behalte einen wichtigen Termin im Blick.", "تابع الوقت المتبقي حتى موعد قادم.");
    add("Track daily routines and streaks.",
        "Verfolge deine täglichen Gewohnheiten und Serien.", "تابع عاداتك اليومية وعدد الأيام المتتالية.");
    add("Move work between columns.",
        "Verschiebe Aufgaben zwischen Spalten.", "انقل المهام بين الأعمدة.");
    add("Digital and analog time across time zones.",
        "Sieh die Uhrzeit in verschiedenen Zeitzonen analog oder digital.", "اعرض الوقت رقميًا أو بالعقارب في مناطق زمنية مختلفة.");
    add("See details from your existing forecast.",
        "Sieh dir die Details deiner Wettervorhersage an.", "اطّلع على تفاصيل توقعات الطقس الحالية.");
    add("Run basic and scientific calculations.",
        "Löse einfache und wissenschaftliche Rechenaufgaben.", "أجرِ حسابات أساسية وعلمية.");
    add("Convert measurements offline.",
        "Rechne Maßeinheiten offline um.", "حوّل وحدات القياس دون اتصال بالإنترنت.");
    add("Check the charge on supported browsers.",
        "Prüfe den Ladestand in unterstützten Browsern.", "تحقّق من مستوى الشحن في المتصفحات المدعومة.");
    add("See how much of the month and year has passed.",
        "Sieh, wie viel vom Monat und Jahr schon vergangen ist.", "تعرّف على مقدار ما مضى من الشهر والسنة.");
    add("Look up public activity and projects.",
        "Sieh dir öffentliche Aktivitäten und Projekte an.", "استعرض الأنشطة والمشاريع العامة.");
    add("Read top technology stories.",
        "Lies die wichtigsten Techniknachrichten.", "اقرأ أبرز أخبار التقنية.");
    add("Read a feed from a site you choose.",
        "Lies den Feed einer Website deiner Wahl.", "اقرأ موجزًا من موقع تختاره.");
    add("Convert using cached exchange rates.",
        "Rechne mit zwischengespeicherten Wechselkursen um.", "حوّل العملات بأسعار الصرف المخزّنة مؤقتًا.");
    add("Check a service you choose.",
        "Prüfe die Verfügbarkeit eines Dienstes deiner Wahl.", "تحقّق من حالة خدمة تختارها.");
    add("Format JSON, convert Base64 and generate UUIDs.",
        "Formatiere JSON, konvertiere Base64 und erstelle UUIDs.", "نسّق JSON وحوّل Base64 وأنشئ معرّفات UUID.");
    add("Keep reusable code on this device.",
        "Speichere wiederverwendbaren Code auf diesem Gerät.", "احتفظ بمقاطع برمجية على هذا الجهاز لإعادة استخدامها.");
    add("Play a slideshow of local photos.",
        "Zeige Fotos von diesem Gerät als Diashow.", "اعرض صور هذا الجهاز في عرض شرائح.");
    add("Play audio files from your device.",
        "Spiele Audiodateien von deinem Gerät ab.", "شغّل ملفات صوتية من جهازك.");
    add("Choose a background sound for focus.",
        "Wähle ein Hintergrundgeräusch zum Konzentrieren.", "اختر صوتًا في الخلفية يساعدك على التركيز.");
    add("Read a thought for today.",
        "Lies einen Gedanken für den heutigen Tag.", "اقرأ فكرة لهذا اليوم.");
    add("Learn a word each day.",
        "Lerne jeden Tag ein neues Wort.", "تعلّم كلمة جديدة كل يوم.");
    add("Discover something new.",
        "Entdecke etwas Neues.", "اكتشف شيئًا جديدًا.");

    add("A layout uses the search, shortcuts and weather preferences in Settings. Editing a dashboard unlocks its cards until you save or cancel.",
        "Das Layout übernimmt deine Einstellungen für Suche, Shortcuts und Wetter. Beim Bearbeiten kannst du die Karten bis zum Speichern oder Abbrechen verschieben und anpassen.",
        "يستخدم التخطيط تفضيلات البحث والاختصارات والطقس المحددة في الإعدادات. يمكنك تعديل بطاقات لوحة التحكم حتى تحفظ التغييرات أو تلغيها.");
    add("Only the layout is shared. Widget data stays on this device.",
        "Nur das Layout wird geteilt. Die Widget-Daten bleiben auf diesem Gerät.",
        "تتم مشاركة التخطيط فقط. تبقى بيانات الأدوات على هذا الجهاز.");
    add("Removing a widget clears its local data when you save. Duplicates start with fresh data.",
        "Beim Speichern werden die lokalen Daten entfernter Widgets gelöscht. Kopien starten ohne die bisherigen Daten.",
        "عند حفظ التغييرات، تُحذف البيانات المحلية للأداة التي أزلتها. تبدأ النسخ دون بيانات الأداة الأصلية.");
    add("Removing Today leaves your shared task list intact.",
        "Wenn du „Heute“ entfernst, bleibt deine gemeinsame Aufgabenliste erhalten.",
        "تبقى قائمة المهام المشتركة عند إزالة أداة «اليوم».");
    add("Removing the frame keeps your album. Use Clear in the frame to erase photos.",
        "Dein Album bleibt erhalten, wenn du den Rahmen entfernst. Wähle im Rahmen „Clear“, um die Fotos zu löschen.",
        "يبقى ألبومك عند إزالة الإطار. لحذف الصور، اختر «Clear» داخل الإطار.");
    add("Recover a removed photo frame. To erase its images, open the frame and choose Clear.",
        "Stelle einen entfernten Fotorahmen wieder her. Öffne den Rahmen und wähle „Clear“, um die Bilder zu löschen.",
        "استعد إطار صور أزلته سابقًا. لحذف صوره، افتح الإطار واختر «Clear».");
    add("No removed frames to recover.",
        "Es gibt keine entfernten Fotorahmen zum Wiederherstellen.", "لا توجد إطارات محذوفة لاستعادتها.");
    add("Your dashboard settings couldn’t be read. Classic is still available. Download the saved data before resetting the layout.",
        "Deine Dashboard-Einstellungen konnten nicht gelesen werden. Classic ist weiterhin verfügbar. Lade die gespeicherten Daten herunter, bevor du das Layout zurücksetzt.",
        "تعذّرت قراءة إعدادات لوحة التحكم. لا يزال التخطيط Classic متاحًا. نزّل البيانات المحفوظة قبل إعادة ضبط التخطيط.");
    add("Theme files include colors and mode. Images stay on this device.",
        "Designdateien enthalten Farben und Modus. Bilder bleiben auf diesem Gerät.",
        "تتضمن ملفات السمة الألوان والوضع. تبقى الصور على هذا الجهاز.");
    add("Choose JPEG, PNG, WebP or AVIF images up to 12 MB each. Select a thumbnail for both modes.",
        "Wähle JPEG-, PNG-, WebP- oder AVIF-Bilder mit jeweils bis zu 12 MB. Ein Klick auf die Vorschau legt das Bild für beide Modi fest.",
        "اختر صور JPEG أو PNG أو WebP أو AVIF بحجم لا يتجاوز 12 ميغابايت لكل صورة. اختر صورة مصغّرة لاستخدامها في الوضعين.");
    add("Add images to start a collection on this device.",
        "Füge Bilder hinzu, um eine Sammlung auf diesem Gerät anzulegen.", "أضف صورًا لإنشاء مجموعة على هذا الجهاز.");
}
