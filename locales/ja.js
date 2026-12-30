// Japanese
const ja = {
    // Appearance, language and proxy settings
    "systemLanguage": "システムの言語",
    "editPalette": "パレットを編集",
    "palette_primary": "メイン",
    "palette_secondary": "サブ",
    "palette_background": "背景",
    "palette_accent": "アクセント",
    "palette_text": "文字",
    "palette_highlight": "サーフェス",
    "generatePalette": "メインの色から生成",
    "loadPalette": "保存したパレットを読み込む",
    "paletteContrast": "コントラストが低いです。文字色か背景色を変更してください。",
    "classicBackdropText": "滝の背景",
    "selectWallpaperHint": "先にカスタム壁紙を選択してください。",
    "shortcutMinimumHint": "ショートカットを1つ以上残してください。",
    "enableSettingHint": "先に「{setting}」をオンにしてください。",
    "disableSettingHint": "先に「{setting}」をオフにしてください。",
    "eitherSettingHint": "{first}または{second}",
    "classicWidgetsTitle": "Classic のウィジェット",
    "copyAnswer": "コピー",
    "copiedAnswer": "コピーしました",
    "weatherSetup": "天気を設定",
    "meteoTitle": "Open-Meteo を使う",
    "meteoHint": "API キーなしで地域の天気予報を取得できます。",
    "meteoConsent": "天気予報を取得するため、保存した都市名またはおおよその位置座標を Open-Meteo に送信してもよろしいですか？都市が未設定の場合、Skylight は IPinfo を使って現在地を推定します。GPS が有効な場合、Skylight は座標の値を丸めてから送信します。この許可は「天気」の設定で Open-Meteo をオフにするまで、新しいタブにも適用されます。",
    "meteoGPS": "Open-Meteo の天気予報に GPS を使いますか？Skylight は座標の値を丸めてから送信します。GPS が使えない場合は、代わりに IPinfo が現在地を推定します。",
    "weatherRetry": "再試行",
    "weatherCityError": "都市が見つかりません",
    "weatherKeyError": "WeatherAPI キーを確認してください",
    "weatherLimit": "WeatherAPI の上限に達しました",
    "weatherUnavailable": "天気情報を取得できません",
    "enableOnlineWeather": "オンラインの天気情報を有効にする",
    "firefoxAdaptiveText": "Firefox のテーマに合わせる",
    "fallbackProxyText": "候補の取得に失敗したら別のプロキシで再試行",

    // Title
    "newTabTitle": "新しいタブ",

    // Body - Weather
    "conditionText": "こんにちは！本日の調子はいかがですか？",
    "humidityLevel": "湿度",
    "feelsLike": "体感",
    "minMaxTemp": "最低 ~ 最高",
    "location": "地球",

    // Body - Search
    "enterBtn": "検索",
    "searchPlaceholder": "検索キーワードを入力...",
    "listenPlaceholder": "聴き取り中...",
    "searchWithHint": "検索モード",
    "searchOnHint": "次で検索",

    // Search Engines
    "defaultEngine": "既定",
    "googleEngine": "Google",
    "duckEngine": "Duck",
    "bingEngine": "Bing",
    "braveEngine": "Brave",
    "youtubeEngine": "YouTube",
    "gImagesEngine": "画像",
    "redditEngine": "Reddit",
    "wikipediaEngine": "Wikipedia",
    "quoraEngine": "Quora",

    // Body - Left Section
    // Greeting
    greeting: {
        "morning": "おはようございます！",
        "afternoon": "こんにちは！",
        "evening": "こんばんは！"
    },

    // Calendar
    "days": ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'],
    "months": ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],

    // Footer Toast
    "footerToastTitle": "下部にバナーが表示されていますか？",
    "footerToastMessage": "非表示にするには、バナーを右クリックして「新しいタブページのフッターを非表示にする」をクリックしてください。",

    // Prompts and Alerts
    "okText": "OK",
    "yesText": "はい",
    "noText": "いいえ",
    "agreeText": "同意",
    "cancelText": "キャンセル",
    "saveAPI": "保存",

    // Menu Items
    "github": "GitHub",
    "feedback": "フィードバック",

    // Shortcuts
    "shortcutsText": "ショートカット",
    "enableShortcutsText": "保存されたショートカットを表示",
    "editShortcutsText": "ショートカットを編集",
    "shortcutsInfoText": "表示するショートカットを選択",
    "editShortcutsList": "保存されたショートカット",
    "editShortcutsListInfo": "\"+\" アイコンをクリックして新しいショートカットを追加したり、名前やURLをクリックして既存のものを編集できます。\nアイコンをリセットするには、画像のURLを空にしてください。",
    "adaptiveIconText": "アダプティブアイコン",
    "adaptiveIconInfoText": "ショートカットアイコンをテーマに適応させます",
    "mostVisitedText": "よくアクセスするページ",
    "mostVisitedInfo": "ショートカットによくアクセスするページを表示",
    "mostVisitedCountText": "よくアクセスするページの件数",
    "mostVisitedCountInfo": "表示するよくアクセスするページの件数",
    "mostVisitedUnsupported": "お使いのブラウザではよくアクセスするページはサポートされていません。",
    "decrease": "減らす",
    "increase": "増やす",

    // Shortcuts Placeholder
    "shortcutDefaultName": "新しいショートカット",
    "shortcutInputName": "ショートカット名",
    "shortcutInputUrl": "ショートカットのURL",
    "shortcutInputIcon": "カスタムアイコン: URL または SVG (任意)",

    // Shortcuts Tooltips
    "addShortcut": "ショートカットを追加",
    "resetShortcuts": "ショートカットをリセット",
    "deleteShortcut": "ショートカットを削除",
    "uploadIcon": "アイコンを読み込む",

    // Shortcuts Alerts
    "resetShortcutsPrompt": "すべての保存済みショートカットが削除され、デフォルトにリセットされます。続行しますか？",
    "invalidFileTypeMessage": "有効な画像ファイルを選択してください。",
    "invalidSvgMessage": "挿入されたSVGが無効か、安全でないコンテンツが含まれているため、アイコンとして使用できません。",
    "invalidIconUrlMessage": "有効な画像のURLを入力してください（https://、http://、またはdata:image/で始まる必要があります）。",
    "iconFileTooLargeMessage": "選択されたファイルが大きすぎます: {size} KB。{max} KB 未満のファイルを使用してください。",
    "iconStorageQuotaMessage": "ストレージ制限に達したため、アイコンを保存できませんでした。いくつかのカスタムアイコンを削除するか、より小さな画像を使用してください。",

    // Personalization
    "personalizationSectionTitle": "カスタマイズ",

    // Bookmarks
    "bookmarksText": "ブックマーク",
    "bookmarksInfo": "ブックマークのサイドバーを表示",
    "UnsupportedBrowser": "お使いのブラウザではブックマークは利用できません",

    // Bookmarks - Sidebar
    "bookmarksHeading": "ブックマーク",
    "bookmarkSearch": "ブックマークを検索",
    "favoriteBookmarks": "お気に入り",
    "recentlyAddedBookmarks": "最近追加された項目",
    "foldersSection": "フォルダ",
    "readingListSection": "リーディングリスト",
    "readingListUnread": "未読",
    "readingListRead": "既読",

    // Bookmarks - Options menu
    "bookmarkDisplay": "表示",
    "bookmarkSortBy": "並び替え",
    "sortDefault": "ブラウザの順序",
    "sortAlphabetical": "A-Z",
    "sortAlphabeticalDesc": "Z-A",
    "sortTimeAdded": "追加順",
    "sortTimeAddedDesc": "新しい順",
    "bookmarkViewAs": "表示形式",
    "bookmarkViewGrid": "グリッド",
    "bookmarkViewList": "リスト",
    "addBookmark": "ブックマークを追加",
    "showRecent": "最近の項目を表示",
    "recentCount": "最近の件数",
    "showFavorites": "お気に入りを表示",
    "showReadingList": "リーディングリストを表示",
    "showFolderCount": "フォルダ内の件数を表示",
    "readingListUnsupported": "お使いのブラウザではリーディングリストはサポートされていません。",

    // Bookmarks - Item and section menus
    "hideFavorites": "お気に入りを非表示にする",
    "hideRecent": "最近の項目を非表示にする",
    "hideReadingList": "リーディングリストを非表示にする",
    "addToFavorite": "お気に入りに追加",
    "removeFromFavorite": "お気に入りから削除",
    "moveFavoriteUp": "上へ移動",
    "moveFavoriteDown": "下へ移動",
    "addToShortcuts": "ショートカットに追加",
    "addToReadingList": "リーディングリストに追加",
    "addToBookmarks": "ブックマークに追加",
    "shortcutLimitReached": "ショートカットに追加できませんでした。ショートカットの上限（{max}件）に達しています。",
    "editBookmarkLabel": "ブックマークを編集",
    "deleteBookmarkLabel": "ブックマークを削除",
    "deleteBookmarkFolderLabel": "フォルダとブックマークを削除",
    "markAsRead": "既読にする",
    "markAsUnread": "未読にする",
    "removeFromReadingListLabel": "リーディングリストから削除",
    "markAllAsRead": "すべて既読にする",
    "clearAllRead": "既読をすべてクリア",
    "clearAllReadConfirm": "リーディングリストから既読の{count}件をすべて削除してもよろしいですか？",

    // Bookmarks - Modal
    "editBookmarkHeading": "ブックマークを編集",
    "editBookmarkName": "ブックマーク名",
    "editBookmarkURL": "ブックマークのURL",
    "deleteBookmark": "ブックマーク「{title}」を削除してもよろしいですか？",

    // Bookmarks - Folder picker
    "addBookmarkHeading": "ブックマークを追加",
    "bookmarkFolder": "フォルダ",
    "newFolderName": "新しいフォルダ名",
    "newFolderIn": "作成場所",
    "untitledFolder": "無題のフォルダ",
    "deleteBookmarkFolder": "フォルダ「{title}」とその中の{count}件のブックマークを削除してもよろしいですか？この操作は元に戻せません。",
    "invalidBookmarkUrl": "有効なURLを入力してください",
    "newFolderButton": "新しいフォルダ",
    "createFolderButton": "フォルダを作成",

    // AI Tools
    "ai_tools_button": "AIツール",
    "enable_ai_tools": "AIツールのショートカットを表示",
    "aiToolsSettingsText": "AIツール設定",
    "aiToolsSettingsInfo": "AIツールのショートカットを管理",

    // AI Tools - Pills
    "chatGPT": "ChatGPT",
    "gemini": "Gemini",
    "copilot": "Copilot",
    "claude": "Claude",
    "grok": "Grok",
    "perplexity": "Perplexity",
    "deepseek": "DeepSeek",
    "metaAI": "Meta AI",

    // AI Tools - Modal
    "ai_tools": "AIツール",
    "aiSettingsIntro": "表示するAIツールを選択",
    "aiToolAddButton": "AIツールを追加",
    "aiToolAddTitle": "AIツールを追加します",
    "aiToolEditTitle": "AIツールを編集",
    "aiToolAddConfirm": "追加",
    "aiToolName": "名前",
    "aiToolUrl": "URL",
    "aiToolIcon": "アイコンのURLまたはSVG（任意）",
    "aiToolEditLabel": "{name}を編集",
    "aiToolDeleteLabel": "{name}を削除",
    "resetAISettingsBtn": "リセット",

    // To-do List
    "todoListHover": "To Doリスト",
    "todoPlaceholder": "タスクを追加...",
    "todoListText": "To Doリスト",
    "todoListInfo": "毎日のTo Doリストを表示",

    // Google Apps
    "googleAppsHover": "Googleアプリ",
    "googleAppsMenuText": "Googleアプリ",
    "googleAppsMenuInfo": "Googleアプリのショートカットを表示",

    // Clock
    "clockSectionTitle": "時計",
    "hideClockBox": "時計を非表示",

    // Digital Clock
    "hideClockBoxInfo": "時計と日付を非表示にする",
    "digitalclocktitle": "デジタル時計",
    "digitalclockinfo": "デジタル時計に切り替え",
    "timeformattitle": "12時間形式",
    "timeformatinfo": "12時間形式を使用する",
    "greetingtitle": "あいさつ",
    "greetinginfo": "カスタムテキストの下にあいさつを表示",

    // User Text
    "userText": "カスタムテキストを編集",
    "userTextTitle": "カスタムテキスト",
    "userTextInfo": "時計の下にカスタムテキストを表示",

    // Search
    "searchSectionTitle": "検索",
    "micIconTitle": "音声入力を非表示",
    "micIconInfo": "音声入力が動作しない場合",
    "aiModeIconTitle": "AIモードボタンを非表示",
    "aiModeIconInfo": "Google AIモードの検索ボタンを非表示にする",
    "hideSearchWith": "検索エンジンを非表示にする",
    "hideSearchWithInfo": "アイコンをクリックして検索エンジンを切り替える",

    // Quotes
    "motivationalQuotesText": "モチベーションの名言",
    "motivationalQuotesInfo": "検索バーの下に名言を表示",
    "newQuoteOnRefreshText": "毎日の名言",
    "newQuoteOnRefreshInfo": "更新のたびではなく、1日1つの名言を表示",

    // Search Suggestions
    "search_suggestions_button": "検索候補",
    "search_suggestions_text": "検索候補を有効にする",

    // Proxy
    "useproxytitletext": "プロキシバイパス",
    "useproxyText": "検索候補が機能しない場合",
    "ProxyText": "CORSバイパスプロキシ",
    "ProxySubtext": "独自のCORSバイパスプロキシを追加",
    "HostproxyButton": "独自のプロキシをホスト",
    "ProxyDisclaimer": "すべてのプロキシ機能は既定では無効になっています。\n\n検索候補やCORSバイパスプロキシを有効にする場合は、プライバシー保護のために独自のプロキシをホストすることを強くお勧めします。\n\nデフォルトでは https://mynt-proxy.rhythmcorehq.com が使用され、検索候補がこのサービスを通過するため、安全上の問題が発生する可能性があります。",

    // Weather
    "weatherSectionTitle": "天気",
    "hideWeatherTitle": "天気を非表示",
    "hideWeatherInfo": "天気ウィジェットを無効にする",
    "hideWeatherBox": "天気カードを非表示",
    "hideWeatherBoxInfo": "気温のピルのみを表示",
    "minMaxTempText": "最低・最高気温",
    "minMaxTempSubText": "「体感温度」を最低・最高気温に置き換える",

    // Fahrenheit
    "fahrenheitCelsiusCheckbox": "華氏に切り替え",
    "fahrenheitCelsiusText": "変更を適用するにはページを再読み込みしてください",

    // Location
    "UserLocText": "場所を入力",
    "UserLocSubtext": "天気の地域が正しくない場合",
    "userLoc": "都市または座標（緯度、経度）",
    "PrivacyPolicy": "プライバシーポリシー",

    // GPS
    "useGPS": "GPSを使う",
    "useGPSInfo": "ライブ位置情報更新用にGPSを有効にする",
    "GPSDisclaimer": "地域の天気を取得するために GPS 座標を WeatherAPI に送信しますか？ GPS が使えない場合、Skylight は IP アドレスからおおよその位置を推定します。自動検出した座標は保存されません。",

    // WeatherAPI
    "WeatherApiText": "WeatherAPIキーを入力",
    "WeatherApiSubtext": "WeatherAPI の予報に必要です",
    "userAPI": "WeatherAPIキー",
    "LearnMoreButton": "詳細情報",

    // Appearance
    "appearanceSectionTitle": "テーマ",

    // Theme
    "lightThemed": "ライト",
    "darkThemed": "ダーク",
    "systemThemed": "デバイス",
    "rangColor": "色を選択",

    // Wallpaper
    "uploadWallpaperText": "壁紙を読み込む",
    "opacityTitle": "不透明度",
    "adjustOpacityDesc": "背景の透明度を調整",

    // Wallpaper Alerts
    "confirmWallpaper": "新しい画像を今日の壁紙として設定しますか？",
    "Nobackgroundset": "背景画像が設定されていません。",
    "clearbackgroundimage": "背景画像を削除しますか？",

    // Settings
    "settingsSectionTitle": "設定",
    "backupText": "バックアップ",
    "restoreText": "復元",
    "resetsettings": "設定をリセット",
    "menuCloseText": "閉じる",

    // Backup and Restore Alerts
    "failedbackup": "バックアップに失敗しました: ",
    "restorecompleted": "復元が完了しました！",
    "restorefailed": "復元に失敗しました: ",
    "invalidBackup": "非対応のバックアップファイルが選択されました。",
    "confirmRestore": "この拡張機能のすべての設定を初期化しますか？この操作は元に戻せません。",

    // Tips
    "switchSearchModes": "検索エンジンを切り替え",
    "switchSearchModesInfo": "「検索モード」をクリックして検索エンジンを変更できます。",
    "adjustZoom": "サイズ調整",
    "adjustZoomInfo": "Ctrl + 「+」またはCtrl + 「-」でズームを調整できます。",

    // Tips - Theme
    "changeBrowserTheme": "ブラウザテーマを変更",
    "chromeThemeInfo": "「⋮」＞その他のツール＞Chromeのカスタマイズから、テーマに合った色を選択してください。",
    "edgeThemeInfo": "設定＞外観から、テーマに合った色を選択してください。",
    "braveThemeInfo": "<a href=\"https://chromewebstore.google.com/category/themes/\" target=\"_blank\">Chrome テーマストア</a>からテーマを適用してください。",
    "firefoxThemeInfo": "<a href=\"https://addons.mozilla.org/firefox/themes/\" target=\"_blank\">Firefox テーマ</a>からテーマを適用してください。",

    // Tips - Firefox
    "updateFirefoxHomepage": "ホームページを更新",
    "updateFirefoxHomepageInfo": "ホームページも新しいタブと同じように変更するには、<a href=\"https://github.com/Thunder-Blaze/Skylight#firefox\" target=\"_blank\">こちらのリンク</a>の手順に従ってください。",
    "dontShowTips": "今後表示しない"
};
