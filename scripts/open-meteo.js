// Skylight · GPL-3.0
// Open-Meteo returns WMO codes. The icon strings are keys for dashboard/weather-art.js.
(() => {
    const icons = {
        0: 113, 1: 113, 2: 116, 3: 122, 45: 248, 48: 260,
        51: 263, 53: 266, 55: 266, 56: 281, 57: 284,
        61: 296, 63: 302, 65: 308, 66: 311, 67: 314,
        71: 326, 73: 332, 75: 338, 77: 350,
        80: 353, 81: 356, 82: 359, 85: 368, 86: 371,
        95: 200, 96: 386, 97: 389, 99: 389
    };

    function condition(code, isDay, labels) {
        if (!Object.hasOwn(icons, code)) return {text: labels.unknown, icon: undefined};
        const night = isDay === 0;
        const text = night && code === 0 ? labels.clear : night && code === 1 ? labels.mostlyClear : labels[code];
        return {text, icon: `/${night ? "night" : "day"}/${icons[code]}.png`};
    }

    function forecast({current, hourly, daily, timezone, utc_offset_seconds = 0}, name, language) {
        const {temperature_2m: temp_c, apparent_temperature: feelslike_c, relative_humidity_2m: humidity} = current;
        const mintemp_c = daily.temperature_2m_min[0];
        const maxtemp_c = daily.temperature_2m_max[0];
        if (![temp_c, feelslike_c, humidity, mintemp_c, maxtemp_c, current.weather_code].every(Number.isFinite)) {
            throw new Error("Incomplete forecast");
        }
        const fahrenheit = c => Number.isFinite(c) ? Math.round(c * 18 + 320) / 10 : undefined;
        let clock;
        try {
            if (timezone) clock = new Intl.DateTimeFormat("en-GB", {timeZone: timezone, hour: "2-digit", minute: "2-digit"});
        } catch {
            // Older browsers may lack the provider's time zone.
        }
        function localTime(epoch) {
            if (!Number.isSafeInteger(epoch) || epoch <= 0) return undefined;
            return clock ? clock.format(epoch * 1000)
                : new Date((epoch + utc_offset_seconds) * 1000).toISOString().slice(11, 16);
        }

        const labels = weatherLabels(language);
        const hour = (hourly?.time ?? []).map((time_epoch, i) => ({
            time_epoch, time: localTime(time_epoch),
            temp_c: hourly.temperature_2m[i], temp_f: fahrenheit(hourly.temperature_2m[i]),
            chance_of_rain: hourly.precipitation_probability?.[i],
            condition: condition(hourly.weather_code?.[i], hourly.is_day?.[i], labels)
        }));
        return {
            location: {name: name || labels.location, tz_id: timezone},
            current: {
                temp_c, temp_f: fahrenheit(temp_c), feelslike_c, feelslike_f: fahrenheit(feelslike_c), humidity,
                condition: condition(current.weather_code, current.is_day, labels),
                last_updated_epoch: current.time, last_updated: localTime(current.time)
            },
            forecast: {forecastday: [{
                day: {mintemp_c, mintemp_f: fahrenheit(mintemp_c), maxtemp_c, maxtemp_f: fahrenheit(maxtemp_c)},
                astro: {sunrise: localTime(daily.sunrise?.[0]), sunset: localTime(daily.sunset?.[0])},
                hour
            }]}
        };
    }

    globalThis.openMeteoForecast = async ({location, city, language = "en", signal, consent}) => {
        if (consent !== true) throw new Error("Open-Meteo consent required");
        async function request(endpoint, params) {
            signal?.throwIfAborted();
            const response = await fetch(endpoint + "?" + new URLSearchParams(params), {
                signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error"
            });
            if (!response.ok) throw new Error("Open-Meteo request failed");
            const data = await response.json();
            signal?.throwIfAborted();
            if (data.error) throw new Error("Open-Meteo request failed");
            return data;
        }

        const query = typeof location === "string" && location.trim();
        const missing = Object.assign(new Error("Location not found"), {code: "location"});
        if (!query || query === "auto:ip") throw missing;
        let latitude, longitude;
        let name = city?.trim();
        if (query.includes(",") && /^[\d+.,eE\s-]+$/.test(query)) {
            const parts = query.split(",").map(part => part.trim());
            if (parts.length !== 2 || parts.includes("")) throw missing;
            const [lat, lon] = parts.map(Number);
            if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw missing;
            // Bound precision even if a caller passes unrounded GPS coordinates.
            latitude = lat.toFixed(1);
            longitude = lon.toFixed(1);
        } else {
            const lang = language.split(/[-_]/)[0].toLowerCase();
            const {results} = await request("https://geocoding-api.open-meteo.com/v1/search", {
                name: query, count: 1, language: lang === "idn" ? "id" : lang
            });
            const match = results?.[0];
            if (!Number.isFinite(match?.latitude) || !Number.isFinite(match.longitude)) throw missing;
            ({latitude, longitude} = match);
            name = match.name || query;
        }
        const data = await request("https://api.open-meteo.com/v1/forecast", {
            latitude, longitude, timezone: "auto", timeformat: "unixtime", forecast_days: 1,
            current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day",
            hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
            daily: "temperature_2m_min,temperature_2m_max,sunrise,sunset"
        });
        return forecast(data, name, language);
    };

    // Build only the selected locale's labels, once for both current and hourly weather.
    function weatherLabels(language) {
        const [base, ...parts] = String(language).toLowerCase().split(/[-_]/);
        const traditional = base === "zh" && (parts.includes("hant") ||
            (!parts.includes("hans") && parts.some(part => ["tw", "hk", "mo"].includes(part))));
        switch (traditional ? "zh_TW" : base) {
            case "ar": return {
                location: "الموقع الحالي", unknown: "غير معروف", clear: "صافٍ", mostlyClear: "صافٍ غالبًا",
                0: "مشمس", 1: "مشمس غالبًا", 2: "غائم جزئيًا", 3: "غائم كليًا",
                45: "ضباب", 48: "ضباب متجمد",
                51: "رذاذ خفيف", 53: "رذاذ", 55: "رذاذ كثيف",
                56: "رذاذ متجمد", 57: "رذاذ متجمد كثيف",
                61: "أمطار خفيفة", 63: "أمطار", 65: "أمطار غزيرة",
                66: "أمطار متجمدة خفيفة", 67: "أمطار متجمدة غزيرة",
                71: "ثلوج خفيفة", 73: "ثلوج", 75: "ثلوج كثيفة", 77: "حبيبات ثلجية",
                80: "زخات مطر خفيفة", 81: "زخات مطر", 82: "زخات مطر غزيرة",
                85: "زخات ثلج خفيفة", 86: "زخات ثلج كثيفة",
                95: "عاصفة رعدية", 96: "عاصفة رعدية مع بَرَد",
                97: "عاصفة رعدية شديدة", 99: "عاصفة رعدية مع بَرَد كثيف"
            };
            case "az": return {
                location: "Hazırkı məkan", unknown: "Naməlum", clear: "Açıq", mostlyClear: "Əsasən açıq",
                0: "Günəşli", 1: "Əsasən günəşli", 2: "Qismən buludlu", 3: "Tam buludlu",
                45: "Duman", 48: "Donan duman",
                51: "Zəif çiskin", 53: "Çiskin", 55: "Güclü çiskin",
                56: "Donan çiskin", 57: "Güclü donan çiskin",
                61: "Zəif yağış", 63: "Yağış", 65: "Güclü yağış",
                66: "Zəif donan yağış", 67: "Güclü donan yağış",
                71: "Zəif qar", 73: "Qar", 75: "Güclü qar", 77: "Qar dənəcikləri",
                80: "Zəif leysan", 81: "Leysan", 82: "Güclü leysan",
                85: "Arabir zəif qar", 86: "Arabir güclü qar",
                95: "İldırımlı yağış", 96: "Dolu ilə ildırımlı yağış",
                97: "Güclü ildırımlı yağış", 99: "Güclü dolu ilə ildırımlı yağış"
            };
            case "bn": return {
                location: "বর্তমান অবস্থান", unknown: "অজানা", clear: "পরিষ্কার আকাশ", mostlyClear: "আকাশ প্রায় পরিষ্কার",
                0: "রৌদ্রোজ্জ্বল", 1: "বেশিরভাগ সময় রোদ", 2: "আংশিক মেঘলা", 3: "সম্পূর্ণ মেঘলা",
                45: "কুয়াশা", 48: "হিমায়িত কুয়াশা",
                51: "হালকা গুঁড়ি গুঁড়ি বৃষ্টি", 53: "গুঁড়ি গুঁড়ি বৃষ্টি", 55: "ঘন গুঁড়ি গুঁড়ি বৃষ্টি",
                56: "বরফজমা গুঁড়ি গুঁড়ি বৃষ্টি", 57: "ঘন বরফজমা গুঁড়ি গুঁড়ি বৃষ্টি",
                61: "হালকা বৃষ্টি", 63: "বৃষ্টি", 65: "ভারী বৃষ্টি",
                66: "হালকা বরফজমা বৃষ্টি", 67: "ভারী বরফজমা বৃষ্টি",
                71: "হালকা তুষারপাত", 73: "তুষারপাত", 75: "ভারী তুষারপাত", 77: "তুষারকণা",
                80: "পশলা হালকা বৃষ্টি", 81: "পশলা বৃষ্টি", 82: "পশলা ভারী বৃষ্টি",
                85: "মাঝে মাঝে হালকা তুষারপাত", 86: "মাঝে মাঝে ভারী তুষারপাত",
                95: "বজ্রঝড়", 96: "শিলাবৃষ্টিসহ বজ্রঝড়",
                97: "প্রবল বজ্রঝড়", 99: "প্রবল শিলাবৃষ্টিসহ বজ্রঝড়"
            };
            case "cs": return {
                location: "Aktuální poloha", unknown: "Neznámé", clear: "Jasno", mostlyClear: "Skoro jasno",
                0: "Slunečno", 1: "Převážně slunečno", 2: "Polojasno", 3: "Zataženo",
                45: "Mlha", 48: "Mrznoucí mlha",
                51: "Slabé mrholení", 53: "Mrholení", 55: "Silné mrholení",
                56: "Mrznoucí mrholení", 57: "Silné mrznoucí mrholení",
                61: "Slabý déšť", 63: "Déšť", 65: "Silný déšť",
                66: "Slabý mrznoucí déšť", 67: "Silný mrznoucí déšť",
                71: "Slabé sněžení", 73: "Sněžení", 75: "Silné sněžení", 77: "Sněhová zrna",
                80: "Slabé přeháňky", 81: "Přeháňky", 82: "Silné přeháňky",
                85: "Slabé sněhové přeháňky", 86: "Silné sněhové přeháňky",
                95: "Bouřka", 96: "Bouřka s kroupami",
                97: "Silná bouřka", 99: "Bouřka se silným krupobitím"
            };
            case "de": return {
                location: "Aktueller Standort", unknown: "Unbekannt", clear: "Klar", mostlyClear: "Meist klar",
                0: "Sonnig", 1: "Meist sonnig", 2: "Teilweise bewölkt", 3: "Bedeckt",
                45: "Nebel", 48: "Gefrierender Nebel",
                51: "Leichter Nieselregen", 53: "Nieselregen", 55: "Starker Nieselregen",
                56: "Gefrierender Nieselregen", 57: "Starker gefrierender Nieselregen",
                61: "Leichter Regen", 63: "Regen", 65: "Starker Regen",
                66: "Leichter gefrierender Regen", 67: "Starker gefrierender Regen",
                71: "Leichter Schneefall", 73: "Schneefall", 75: "Starker Schneefall", 77: "Schneegriesel",
                80: "Leichte Regenschauer", 81: "Regenschauer", 82: "Starke Regenschauer",
                85: "Leichte Schneeschauer", 86: "Starke Schneeschauer",
                95: "Gewitter", 96: "Gewitter mit Hagel",
                97: "Starkes Gewitter", 99: "Gewitter mit starkem Hagel"
            };
            case "el": return {
                location: "Τρέχουσα τοποθεσία", unknown: "Άγνωστο", clear: "Αίθριος καιρός", mostlyClear: "Κυρίως αίθριος καιρός",
                0: "Ηλιοφάνεια", 1: "Κυρίως ηλιοφάνεια", 2: "Λίγες νεφώσεις", 3: "Συννεφιά",
                45: "Ομίχλη", 48: "Παγωμένη ομίχλη",
                51: "Ασθενές ψιλόβροχο", 53: "Ψιλόβροχο", 55: "Έντονο ψιλόβροχο",
                56: "Παγωμένο ψιλόβροχο", 57: "Έντονο παγωμένο ψιλόβροχο",
                61: "Ασθενής βροχή", 63: "Βροχή", 65: "Ισχυρή βροχή",
                66: "Ασθενής παγωμένη βροχή", 67: "Ισχυρή παγωμένη βροχή",
                71: "Ασθενής χιονόπτωση", 73: "Χιονόπτωση", 75: "Ισχυρή χιονόπτωση", 77: "Κόκκοι χιονιού",
                80: "Ασθενείς μπόρες", 81: "Μπόρες", 82: "Ισχυρές μπόρες",
                85: "Ασθενείς μπόρες χιονιού", 86: "Ισχυρές μπόρες χιονιού",
                95: "Καταιγίδα", 96: "Καταιγίδα με χαλάζι",
                97: "Ισχυρή καταιγίδα", 99: "Καταιγίδα με έντονη χαλαζόπτωση"
            };
            case "es": return {
                location: "Ubicación actual", unknown: "Desconocido", clear: "Despejado", mostlyClear: "Mayormente despejado",
                0: "Soleado", 1: "Mayormente soleado", 2: "Parcialmente nublado", 3: "Cubierto",
                45: "Niebla", 48: "Niebla engelante",
                51: "Llovizna ligera", 53: "Llovizna", 55: "Llovizna intensa",
                56: "Llovizna engelante", 57: "Llovizna engelante intensa",
                61: "Lluvia ligera", 63: "Lluvia", 65: "Lluvia intensa",
                66: "Lluvia engelante ligera", 67: "Lluvia engelante intensa",
                71: "Nevada ligera", 73: "Nieve", 75: "Nevada intensa", 77: "Cinarra",
                80: "Chubascos ligeros", 81: "Chubascos", 82: "Chubascos intensos",
                85: "Chubascos de nieve ligeros", 86: "Chubascos de nieve intensos",
                95: "Tormenta eléctrica", 96: "Tormenta con granizo",
                97: "Tormenta eléctrica fuerte", 99: "Tormenta con granizo intenso"
            };
            case "fa": return {
                location: "موقعیت فعلی", unknown: "نامشخص", clear: "صاف", mostlyClear: "عمدتاً صاف",
                0: "آفتابی", 1: "عمدتاً آفتابی", 2: "نیمه‌ابری", 3: "تمام‌ابری",
                45: "مه", 48: "مه یخ‌زن",
                51: "نم‌نم باران خفیف", 53: "نم‌نم باران", 55: "نم‌نم باران شدید",
                56: "نم‌نم باران یخ‌زن", 57: "نم‌نم باران یخ‌زن شدید",
                61: "باران خفیف", 63: "باران", 65: "باران شدید",
                66: "باران یخ‌زن خفیف", 67: "باران یخ‌زن شدید",
                71: "برف خفیف", 73: "برف", 75: "برف سنگین", 77: "برف دانه‌ای",
                80: "رگبار خفیف باران", 81: "رگبار باران", 82: "رگبار شدید باران",
                85: "رگبار خفیف برف", 86: "رگبار شدید برف",
                95: "رعد و برق", 96: "رعد و برق با تگرگ",
                97: "رعد و برق شدید", 99: "رعد و برق با تگرگ شدید"
            };
            case "fr": return {
                location: "Position actuelle", unknown: "Inconnu", clear: "Ciel dégagé", mostlyClear: "Ciel plutôt dégagé",
                0: "Ensoleillé", 1: "Plutôt ensoleillé", 2: "Partiellement nuageux", 3: "Couvert",
                45: "Brouillard", 48: "Brouillard givrant",
                51: "Bruine légère", 53: "Bruine", 55: "Bruine forte",
                56: "Bruine verglaçante", 57: "Forte bruine verglaçante",
                61: "Pluie légère", 63: "Pluie", 65: "Forte pluie",
                66: "Faible pluie verglaçante", 67: "Forte pluie verglaçante",
                71: "Neige légère", 73: "Neige", 75: "Forte neige", 77: "Neige en grains",
                80: "Faibles averses", 81: "Averses", 82: "Fortes averses",
                85: "Faibles averses de neige", 86: "Fortes averses de neige",
                95: "Orage", 96: "Orage avec grêle",
                97: "Violent orage", 99: "Orage avec forte grêle"
            };
            case "hi": return {
                location: "वर्तमान स्थान", unknown: "अज्ञात", clear: "साफ़ आसमान", mostlyClear: "ज़्यादातर साफ़",
                0: "धूप", 1: "ज़्यादातर धूप", 2: "आंशिक बादल", 3: "घने बादल",
                45: "कोहरा", 48: "जमने वाला कोहरा",
                51: "हल्की बूंदाबांदी", 53: "बूंदाबांदी", 55: "तेज़ बूंदाबांदी",
                56: "जमने वाली बूंदाबांदी", 57: "जमने वाली तेज़ बूंदाबांदी",
                61: "हल्की बारिश", 63: "बारिश", 65: "भारी बारिश",
                66: "जमने वाली हल्की बारिश", 67: "जमने वाली भारी बारिश",
                71: "हल्की बर्फ़बारी", 73: "बर्फ़बारी", 75: "भारी बर्फ़बारी", 77: "बर्फ़ के कण",
                80: "हल्की बौछारें", 81: "बौछारें", 82: "तेज़ बौछारें",
                85: "बर्फ़ की हल्की बौछारें", 86: "बर्फ़ की तेज़ बौछारें",
                95: "गरज के साथ बारिश", 96: "गरज के साथ ओलावृष्टि",
                97: "गरज के साथ भारी बारिश", 99: "गरज के साथ भारी ओलावृष्टि"
            };
            case "hu": return {
                location: "Jelenlegi hely", unknown: "Ismeretlen", clear: "Derült", mostlyClear: "Többnyire derült",
                0: "Napos", 1: "Többnyire napos", 2: "Részben felhős", 3: "Borult",
                45: "Köd", 48: "Zúzmarás köd",
                51: "Gyenge szitálás", 53: "Szitálás", 55: "Erős szitálás",
                56: "Ónos szitálás", 57: "Erős ónos szitálás",
                61: "Gyenge eső", 63: "Eső", 65: "Heves eső",
                66: "Gyenge ónos eső", 67: "Heves ónos eső",
                71: "Gyenge havazás", 73: "Havazás", 75: "Erős havazás", 77: "Hódara",
                80: "Gyenge zápor", 81: "Zápor", 82: "Heves zápor",
                85: "Gyenge hózápor", 86: "Heves hózápor",
                95: "Zivatar", 96: "Zivatar jégesővel",
                97: "Heves zivatar", 99: "Zivatar heves jégesővel"
            };
            case "hy": return {
                location: "Ներկա գտնվելու վայր", unknown: "Անհայտ", clear: "Պարզ", mostlyClear: "Հիմնականում պարզ",
                0: "Արևոտ", 1: "Հիմնականում արևոտ", 2: "Մասամբ ամպամած", 3: "Ամբողջովին ամպամած",
                45: "Մառախուղ", 48: "Սառցակալող մառախուղ",
                51: "Թույլ մաղող անձրև", 53: "Մաղող անձրև", 55: "Ուժեղ մաղող անձրև",
                56: "Սառցակալող մաղող անձրև", 57: "Ուժեղ սառցակալող մաղող անձրև",
                61: "Թույլ անձրև", 63: "Անձրև", 65: "Ուժեղ անձրև",
                66: "Թույլ սառցակալող անձրև", 67: "Ուժեղ սառցակալող անձրև",
                71: "Թույլ ձյուն", 73: "Ձյուն", 75: "Առատ ձյուն", 77: "Ձյան հատիկներ",
                80: "Կարճատև թույլ անձրև", 81: "Կարճատև անձրև", 82: "Կարճատև ուժեղ անձրև",
                85: "Կարճատև թույլ ձյուն", 86: "Կարճատև առատ ձյուն",
                95: "Ամպրոպ", 96: "Ամպրոպ կարկուտով",
                97: "Ուժեղ ամպրոպ", 99: "Ամպրոպ ուժեղ կարկուտով"
            };
            case "id":
            case "idn": return {
                location: "Lokasi saat ini", unknown: "Tidak diketahui", clear: "Langit cerah", mostlyClear: "Langit umumnya cerah",
                0: "Cerah", 1: "Umumnya cerah", 2: "Cerah berawan", 3: "Mendung",
                45: "Kabut", 48: "Kabut beku",
                51: "Gerimis ringan", 53: "Gerimis", 55: "Gerimis lebat",
                56: "Gerimis beku", 57: "Gerimis beku lebat",
                61: "Hujan ringan", 63: "Hujan", 65: "Hujan lebat",
                66: "Hujan beku ringan", 67: "Hujan beku lebat",
                71: "Salju ringan", 73: "Salju", 75: "Salju lebat", 77: "Butiran salju",
                80: "Hujan ringan sesaat", 81: "Hujan sesaat", 82: "Hujan lebat sesaat",
                85: "Salju ringan sesaat", 86: "Salju lebat sesaat",
                95: "Badai petir", 96: "Badai petir disertai hujan es",
                97: "Badai petir hebat", 99: "Badai petir disertai hujan es lebat"
            };
            case "it": return {
                location: "Posizione attuale", unknown: "Sconosciuto", clear: "Sereno", mostlyClear: "Prevalentemente sereno",
                0: "Soleggiato", 1: "Prevalentemente soleggiato", 2: "Parzialmente nuvoloso", 3: "Coperto",
                45: "Nebbia", 48: "Nebbia congelantesi",
                51: "Pioviggine debole", 53: "Pioviggine", 55: "Pioviggine intensa",
                56: "Pioviggine gelata", 57: "Pioviggine gelata intensa",
                61: "Pioggia debole", 63: "Pioggia", 65: "Pioggia intensa",
                66: "Pioggia gelata debole", 67: "Pioggia gelata intensa",
                71: "Neve debole", 73: "Neve", 75: "Neve intensa", 77: "Nevischio",
                80: "Rovesci deboli", 81: "Rovesci", 82: "Rovesci intensi",
                85: "Rovesci di neve deboli", 86: "Rovesci di neve intensi",
                95: "Temporale", 96: "Temporale con grandine",
                97: "Forte temporale", 99: "Temporale con forte grandinata"
            };
            case "ja": return {
                location: "現在地", unknown: "不明", clear: "快晴", mostlyClear: "おおむね晴れ",
                0: "晴れ", 1: "おおむね晴れ", 2: "晴れ時々曇り", 3: "曇り",
                45: "霧", 48: "着氷性の霧",
                51: "弱い霧雨", 53: "霧雨", 55: "強い霧雨",
                56: "着氷性の霧雨", 57: "強い着氷性の霧雨",
                61: "小雨", 63: "雨", 65: "大雨",
                66: "弱い着氷性の雨", 67: "強い着氷性の雨",
                71: "小雪", 73: "雪", 75: "大雪", 77: "霧雪",
                80: "弱いにわか雨", 81: "にわか雨", 82: "強いにわか雨",
                85: "弱いにわか雪", 86: "強いにわか雪",
                95: "雷雨", 96: "ひょうを伴う雷雨",
                97: "激しい雷雨", 99: "激しい降ひょうを伴う雷雨"
            };
            case "ko": return {
                location: "현재 위치", unknown: "알 수 없음", clear: "맑음", mostlyClear: "대체로 맑음",
                0: "맑음", 1: "대체로 맑음", 2: "구름 조금", 3: "흐림",
                45: "안개", 48: "어는 안개",
                51: "약한 이슬비", 53: "이슬비", 55: "강한 이슬비",
                56: "어는 이슬비", 57: "강한 어는 이슬비",
                61: "약한 비", 63: "비", 65: "강한 비",
                66: "약한 어는 비", 67: "강한 어는 비",
                71: "약한 눈", 73: "눈", 75: "많은 눈", 77: "가루눈",
                80: "약한 소나기", 81: "소나기", 82: "강한 소나기",
                85: "약한 소낙눈", 86: "강한 소낙눈",
                95: "뇌우", 96: "우박을 동반한 뇌우",
                97: "강한 뇌우", 99: "심한 우박을 동반한 뇌우"
            };
            case "mr": return {
                location: "सध्याचे स्थान", unknown: "अज्ञात", clear: "निरभ्र आकाश", mostlyClear: "बहुतांश निरभ्र",
                0: "ऊन", 1: "बहुतांश वेळ ऊन", 2: "अंशतः ढगाळ", 3: "पूर्णपणे ढगाळ",
                45: "धुके", 48: "गोठणारे धुके",
                51: "हलकी रिमझिम", 53: "रिमझिम पाऊस", 55: "जोरदार रिमझिम",
                56: "गोठणारा रिमझिम पाऊस", 57: "गोठणारी जोरदार रिमझिम",
                61: "हलका पाऊस", 63: "पाऊस", 65: "मुसळधार पाऊस",
                66: "गोठणारा हलका पाऊस", 67: "गोठणारा मुसळधार पाऊस",
                71: "हलकी हिमवृष्टी", 73: "हिमवृष्टी", 75: "जोरदार हिमवृष्टी", 77: "हिमकण",
                80: "पावसाच्या हलक्या सरी", 81: "पावसाच्या सरी", 82: "पावसाच्या जोरदार सरी",
                85: "हिमाच्या हलक्या सरी", 86: "हिमाच्या जोरदार सरी",
                95: "विजांच्या कडकडाटासह पाऊस", 96: "विजांच्या कडकडाटासह गारपीट",
                97: "विजांच्या कडकडाटासह मुसळधार पाऊस", 99: "विजांच्या कडकडाटासह जोरदार गारपीट"
            };
            case "ne": return {
                location: "हालको स्थान", unknown: "अज्ञात", clear: "आकाश सफा", mostlyClear: "आकाश प्रायः सफा",
                0: "घाम लागेको", 1: "प्रायः घाम लागेको", 2: "आंशिक बदली", 3: "पूर्ण बदली",
                45: "कुहिरो", 48: "जम्ने कुहिरो",
                51: "हल्का सिमसिमे पानी", 53: "सिमसिमे पानी", 55: "बाक्लो सिमसिमे पानी",
                56: "जम्ने सिमसिमे पानी", 57: "जम्ने बाक्लो सिमसिमे पानी",
                61: "हल्का वर्षा", 63: "वर्षा", 65: "भारी वर्षा",
                66: "जम्ने हल्का वर्षा", 67: "जम्ने भारी वर्षा",
                71: "हल्का हिमपात", 73: "हिमपात", 75: "भारी हिमपात", 77: "हिउँका कण",
                80: "छिटपुट हल्का वर्षा", 81: "छिटपुट वर्षा", 82: "छिटपुट भारी वर्षा",
                85: "छिटपुट हल्का हिमपात", 86: "छिटपुट भारी हिमपात",
                95: "मेघगर्जनसहित वर्षा", 96: "मेघगर्जनसहित असिना",
                97: "मेघगर्जनसहित भारी वर्षा", 99: "मेघगर्जनसहित बाक्लो असिना"
            };
            case "pl": return {
                location: "Bieżąca lokalizacja", unknown: "Nieznane", clear: "Bezchmurnie", mostlyClear: "Prawie bezchmurnie",
                0: "Słonecznie", 1: "Przeważnie słonecznie", 2: "Częściowe zachmurzenie", 3: "Całkowite zachmurzenie",
                45: "Mgła", 48: "Marznąca mgła",
                51: "Słaba mżawka", 53: "Mżawka", 55: "Silna mżawka",
                56: "Marznąca mżawka", 57: "Silna marznąca mżawka",
                61: "Słaby deszcz", 63: "Deszcz", 65: "Silny deszcz",
                66: "Słaby marznący deszcz", 67: "Silny marznący deszcz",
                71: "Słaby śnieg", 73: "Śnieg", 75: "Obfity śnieg", 77: "Śnieg ziarnisty",
                80: "Słabe przelotne opady deszczu", 81: "Przelotny deszcz", 82: "Silne przelotne opady deszczu",
                85: "Słabe przelotne opady śniegu", 86: "Silne przelotne opady śniegu",
                95: "Burza", 96: "Burza z gradem",
                97: "Silna burza", 99: "Burza z silnym gradobiciem"
            };
            case "pt": return {
                location: "Localização atual", unknown: "Desconhecido", clear: "Céu limpo", mostlyClear: "Céu quase limpo",
                0: "Ensolarado", 1: "Predominantemente ensolarado", 2: "Parcialmente nublado", 3: "Encoberto",
                45: "Nevoeiro", 48: "Nevoeiro congelante",
                51: "Garoa fraca", 53: "Garoa", 55: "Garoa forte",
                56: "Garoa congelante", 57: "Garoa congelante forte",
                61: "Chuva fraca", 63: "Chuva", 65: "Chuva forte",
                66: "Chuva congelante fraca", 67: "Chuva congelante forte",
                71: "Neve fraca", 73: "Neve", 75: "Neve intensa", 77: "Neve granulada",
                80: "Pancadas de chuva fraca", 81: "Pancadas de chuva", 82: "Pancadas de chuva forte",
                85: "Pancadas de neve fraca", 86: "Pancadas de neve intensa",
                95: "Trovoada", 96: "Trovoada com granizo",
                97: "Trovoada forte", 99: "Trovoada com granizo intenso"
            };
            case "ru": return {
                location: "Текущее местоположение", unknown: "Неизвестно", clear: "Ясно", mostlyClear: "Преимущественно ясно",
                0: "Солнечно", 1: "Преимущественно солнечно", 2: "Переменная облачность", 3: "Пасмурно",
                45: "Туман", 48: "Замерзающий туман",
                51: "Слабая морось", 53: "Морось", 55: "Сильная морось",
                56: "Переохлаждённая морось", 57: "Сильная переохлаждённая морось",
                61: "Небольшой дождь", 63: "Дождь", 65: "Сильный дождь",
                66: "Слабый ледяной дождь", 67: "Сильный ледяной дождь",
                71: "Небольшой снег", 73: "Снег", 75: "Сильный снег", 77: "Снежные зёрна",
                80: "Слабый ливень", 81: "Ливень", 82: "Сильный ливень",
                85: "Слабый ливневый снег", 86: "Сильный ливневый снег",
                95: "Гроза", 96: "Гроза с градом",
                97: "Сильная гроза", 99: "Гроза с сильным градом"
            };
            case "sl": return {
                location: "Trenutna lokacija", unknown: "Neznano", clear: "Jasno", mostlyClear: "Pretežno jasno",
                0: "Sončno", 1: "Pretežno sončno", 2: "Delno oblačno", 3: "Oblačno",
                45: "Megla", 48: "Megla, ki zmrzuje",
                51: "Rahlo rosenje", 53: "Rosenje", 55: "Močno rosenje",
                56: "Rosenje, ki zmrzuje", 57: "Močno rosenje, ki zmrzuje",
                61: "Rahel dež", 63: "Dež", 65: "Močan dež",
                66: "Rahel dež, ki zmrzuje", 67: "Močan dež, ki zmrzuje",
                71: "Rahlo sneženje", 73: "Sneženje", 75: "Močno sneženje", 77: "Zrnat sneg",
                80: "Rahle plohe", 81: "Plohe", 82: "Močne plohe",
                85: "Rahle snežne plohe", 86: "Močne snežne plohe",
                95: "Nevihta", 96: "Nevihta s točo",
                97: "Močna nevihta", 99: "Nevihta z močno točo"
            };
            case "sv": return {
                location: "Nuvarande plats", unknown: "Okänt", clear: "Klart", mostlyClear: "Mestadels klart",
                0: "Soligt", 1: "Mestadels soligt", 2: "Halvklart", 3: "Mulet",
                45: "Dimma", 48: "Underkyld dimma",
                51: "Lätt duggregn", 53: "Duggregn", 55: "Kraftigt duggregn",
                56: "Underkylt duggregn", 57: "Kraftigt underkylt duggregn",
                61: "Lätt regn", 63: "Regn", 65: "Kraftigt regn",
                66: "Lätt underkylt regn", 67: "Kraftigt underkylt regn",
                71: "Lätt snöfall", 73: "Snöfall", 75: "Kraftigt snöfall", 77: "Kornsnö",
                80: "Lätta regnskurar", 81: "Regnskurar", 82: "Kraftiga regnskurar",
                85: "Lätta snöbyar", 86: "Kraftiga snöbyar",
                95: "Åska", 96: "Åska med hagel",
                97: "Kraftig åska", 99: "Åska med kraftigt hagel"
            };
            case "ta": return {
                location: "தற்போதைய இடம்", unknown: "தெரியவில்லை", clear: "தெளிவான வானம்", mostlyClear: "பெரும்பாலும் தெளிவு",
                0: "வெயில்", 1: "பெரும்பாலும் வெயில்", 2: "ஓரளவு மேகமூட்டம்", 3: "முழு மேகமூட்டம்",
                45: "மூடுபனி", 48: "உறையும் மூடுபனி",
                51: "லேசான தூறல்", 53: "தூறல்", 55: "பலத்த தூறல்",
                56: "உறையும் தூறல்", 57: "உறையும் பலத்த தூறல்",
                61: "லேசான மழை", 63: "மழை", 65: "கனமழை",
                66: "உறையும் லேசான மழை", 67: "உறையும் கனமழை",
                71: "லேசான பனிப்பொழிவு", 73: "பனிப்பொழிவு", 75: "பலத்த பனிப்பொழிவு", 77: "பனித் துகள்கள்",
                80: "விட்டு விட்டு லேசான மழை", 81: "விட்டு விட்டு மழை", 82: "விட்டு விட்டு கனமழை",
                85: "விட்டு விட்டு லேசான பனிப்பொழிவு", 86: "விட்டு விட்டு பலத்த பனிப்பொழிவு",
                95: "இடியுடன் மழை", 96: "இடியுடன் ஆலங்கட்டி மழை",
                97: "இடியுடன் கனமழை", 99: "இடியுடன் பலத்த ஆலங்கட்டி மழை"
            };
            case "th": return {
                location: "ตำแหน่งปัจจุบัน", unknown: "ไม่ทราบ", clear: "ท้องฟ้าแจ่มใส", mostlyClear: "ท้องฟ้าโปร่งเป็นส่วนใหญ่",
                0: "มีแดด", 1: "มีแดดเป็นส่วนใหญ่", 2: "มีเมฆบางส่วน", 3: "มีเมฆมากเต็มท้องฟ้า",
                45: "หมอก", 48: "หมอกเยือกแข็ง",
                51: "ฝนปรอยเล็กน้อย", 53: "ฝนปรอย", 55: "ฝนปรอยหนาแน่น",
                56: "ฝนปรอยเยือกแข็ง", 57: "ฝนปรอยเยือกแข็งหนาแน่น",
                61: "ฝนตกเล็กน้อย", 63: "ฝนตก", 65: "ฝนตกหนัก",
                66: "ฝนเยือกแข็งเล็กน้อย", 67: "ฝนเยือกแข็งตกหนัก",
                71: "หิมะตกเล็กน้อย", 73: "หิมะตก", 75: "หิมะตกหนัก", 77: "เม็ดหิมะ",
                80: "ฝนตกเล็กน้อยเป็นช่วง ๆ", 81: "ฝนตกเป็นช่วง ๆ", 82: "ฝนตกหนักเป็นช่วง ๆ",
                85: "หิมะตกเล็กน้อยเป็นช่วง ๆ", 86: "หิมะตกหนักเป็นช่วง ๆ",
                95: "ฝนฟ้าคะนอง", 96: "ฝนฟ้าคะนองและลูกเห็บตก",
                97: "ฝนฟ้าคะนองรุนแรง", 99: "ฝนฟ้าคะนองและลูกเห็บตกหนัก"
            };
            case "tr": return {
                location: "Mevcut konum", unknown: "Bilinmiyor", clear: "Açık", mostlyClear: "Çoğunlukla açık",
                0: "Güneşli", 1: "Çoğunlukla güneşli", 2: "Parçalı bulutlu", 3: "Kapalı",
                45: "Sisli", 48: "Dondurucu sis",
                51: "Hafif çisenti", 53: "Çisenti", 55: "Yoğun çisenti",
                56: "Donan çisenti", 57: "Yoğun donan çisenti",
                61: "Hafif yağmur", 63: "Yağmur", 65: "Kuvvetli yağmur",
                66: "Hafif donan yağmur", 67: "Kuvvetli donan yağmur",
                71: "Hafif kar", 73: "Kar", 75: "Yoğun kar", 77: "Kar tanecikleri",
                80: "Hafif sağanak", 81: "Sağanak", 82: "Kuvvetli sağanak",
                85: "Hafif kar sağanağı", 86: "Kuvvetli kar sağanağı",
                95: "Gök gürültülü sağanak", 96: "Dolu ve gök gürültülü sağanak",
                97: "Kuvvetli gök gürültülü sağanak", 99: "Yoğun dolu ve gök gürültülü sağanak"
            };
            case "uk": return {
                location: "Поточне місцезнаходження", unknown: "Невідомо", clear: "Ясно", mostlyClear: "Переважно ясно",
                0: "Сонячно", 1: "Переважно сонячно", 2: "Мінлива хмарність", 3: "Похмуро",
                45: "Туман", 48: "Переохолоджений туман",
                51: "Слабка мряка", 53: "Мряка", 55: "Сильна мряка",
                56: "Переохолоджена мряка", 57: "Сильна переохолоджена мряка",
                61: "Невеликий дощ", 63: "Дощ", 65: "Сильний дощ",
                66: "Слабкий крижаний дощ", 67: "Сильний крижаний дощ",
                71: "Невеликий сніг", 73: "Сніг", 75: "Сильний сніг", 77: "Снігові зерна",
                80: "Слабка злива", 81: "Злива", 82: "Сильна злива",
                85: "Слабкий зливовий сніг", 86: "Сильний зливовий сніг",
                95: "Гроза", 96: "Гроза з градом",
                97: "Сильна гроза", 99: "Гроза із сильним градом"
            };
            case "ur": return {
                location: "موجودہ مقام", unknown: "نامعلوم", clear: "مطلع صاف", mostlyClear: "مطلع زیادہ تر صاف",
                0: "دھوپ", 1: "زیادہ تر دھوپ", 2: "جزوی طور پر ابر آلود", 3: "مکمل ابر آلود",
                45: "دھند", 48: "جمتی ہوئی دھند",
                51: "ہلکی بوندا باندی", 53: "بوندا باندی", 55: "تیز بوندا باندی",
                56: "جمتی ہوئی بوندا باندی", 57: "جمتی ہوئی تیز بوندا باندی",
                61: "ہلکی بارش", 63: "بارش", 65: "موسلادھار بارش",
                66: "جمتی ہوئی ہلکی بارش", 67: "جمتی ہوئی تیز بارش",
                71: "ہلکی برف باری", 73: "برف باری", 75: "شدید برف باری", 77: "برف کے ذرات",
                80: "ہلکی پھواریں", 81: "بارش کی بوچھاڑیں", 82: "بارش کی تیز بوچھاڑیں",
                85: "وقفے وقفے سے ہلکی برف باری", 86: "وقفے وقفے سے شدید برف باری",
                95: "گرج چمک کے ساتھ بارش", 96: "گرج چمک کے ساتھ ژالہ باری",
                97: "گرج چمک کے ساتھ تیز بارش", 99: "گرج چمک کے ساتھ شدید ژالہ باری"
            };
            case "uz": return {
                location: "Joriy joylashuv", unknown: "Nomaʼlum", clear: "Ochiq", mostlyClear: "Asosan ochiq",
                0: "Quyoshli", 1: "Asosan quyoshli", 2: "Qisman bulutli", 3: "Bulutli",
                45: "Tuman", 48: "Muzlaydigan tuman",
                51: "Yengil shivalama yomg‘ir", 53: "Shivalama yomg‘ir", 55: "Kuchli shivalama yomg‘ir",
                56: "Muzlaydigan shivalama yomg‘ir", 57: "Kuchli muzlaydigan shivalama yomg‘ir",
                61: "Yengil yomg‘ir", 63: "Yomg‘ir", 65: "Kuchli yomg‘ir",
                66: "Yengil muzlaydigan yomg‘ir", 67: "Kuchli muzlaydigan yomg‘ir",
                71: "Yengil qor", 73: "Qor", 75: "Kuchli qor", 77: "Qor donalari",
                80: "Yengil jala", 81: "Jala", 82: "Kuchli jala",
                85: "Vaqti-vaqti bilan yengil qor", 86: "Vaqti-vaqti bilan kuchli qor",
                95: "Momaqaldiroq", 96: "Do‘l bilan momaqaldiroq",
                97: "Kuchli momaqaldiroq", 99: "Kuchli do‘l bilan momaqaldiroq"
            };
            case "vi": return {
                location: "Vị trí hiện tại", unknown: "Không rõ", clear: "Trời quang", mostlyClear: "Trời khá quang",
                0: "Trời nắng", 1: "Chủ yếu có nắng", 2: "Mây rải rác", 3: "Trời âm u",
                45: "Sương mù", 48: "Sương mù đóng băng",
                51: "Mưa phùn nhẹ", 53: "Mưa phùn", 55: "Mưa phùn dày hạt",
                56: "Mưa phùn đóng băng", 57: "Mưa phùn đóng băng dày hạt",
                61: "Mưa nhỏ", 63: "Mưa", 65: "Mưa to",
                66: "Mưa nhỏ đóng băng", 67: "Mưa to đóng băng",
                71: "Tuyết nhẹ", 73: "Tuyết rơi", 75: "Tuyết rơi dày", 77: "Tuyết hạt",
                80: "Mưa rào nhẹ", 81: "Mưa rào", 82: "Mưa rào nặng hạt",
                85: "Tuyết nhẹ từng đợt", 86: "Tuyết dày từng đợt",
                95: "Dông", 96: "Dông kèm mưa đá",
                97: "Dông mạnh", 99: "Dông kèm mưa đá lớn"
            };
            case "zh": return {
                location: "当前位置", unknown: "未知", clear: "晴朗", mostlyClear: "大致晴朗",
                0: "晴", 1: "大致晴", 2: "多云", 3: "阴",
                45: "雾", 48: "冻雾",
                51: "轻微毛毛雨", 53: "毛毛雨", 55: "较强毛毛雨",
                56: "冻毛毛雨", 57: "较强冻毛毛雨",
                61: "小雨", 63: "中雨", 65: "大雨",
                66: "小冻雨", 67: "强冻雨",
                71: "小雪", 73: "中雪", 75: "大雪", 77: "米雪",
                80: "小阵雨", 81: "阵雨", 82: "强阵雨",
                85: "小阵雪", 86: "强阵雪",
                95: "雷雨", 96: "雷雨伴冰雹",
                97: "强雷雨", 99: "雷雨伴大冰雹"
            };
            case "zh_TW": return {
                location: "目前位置", unknown: "未知", clear: "晴朗", mostlyClear: "大致晴朗",
                0: "晴", 1: "大致晴", 2: "多雲", 3: "陰天",
                45: "霧", 48: "凍霧",
                51: "輕微毛毛雨", 53: "毛毛雨", 55: "較強毛毛雨",
                56: "凍毛毛雨", 57: "較強凍毛毛雨",
                61: "小雨", 63: "中雨", 65: "大雨",
                66: "輕微凍雨", 67: "強凍雨",
                71: "小雪", 73: "中雪", 75: "大雪", 77: "米雪",
                80: "小陣雨", 81: "陣雨", 82: "強陣雨",
                85: "小陣雪", 86: "強陣雪",
                95: "雷雨", 96: "雷雨伴隨冰雹",
                97: "強雷雨", 99: "雷雨伴隨大冰雹"
            };
            default: return {
                location: "Current location", unknown: "Unknown", clear: "Clear", mostlyClear: "Mostly clear",
                0: "Sunny", 1: "Mostly sunny", 2: "Partly cloudy", 3: "Overcast",
                45: "Fog", 48: "Freezing fog",
                51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
                56: "Freezing drizzle", 57: "Heavy freezing drizzle",
                61: "Light rain", 63: "Rain", 65: "Heavy rain",
                66: "Light freezing rain", 67: "Heavy freezing rain",
                71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
                80: "Light rain showers", 81: "Rain showers", 82: "Heavy rain showers",
                85: "Light snow showers", 86: "Heavy snow showers",
                95: "Thunderstorm", 96: "Thunderstorm with hail",
                97: "Heavy thunderstorm", 99: "Thunderstorm with heavy hail"
            };
        }
    }
})();
