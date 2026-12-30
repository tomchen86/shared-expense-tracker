# 設計

iOS 上，app 的每個畫面照 Apple 自己的 app 做（ADR-0056）。這份文件記三件事：

- 每個畫面、每個共用元件對照哪個原廠畫面，以及看那個畫面時的 iOS 版本。
- 哪些地方因為需求而和原廠不同。
- 哪些還沒有對照，寫「未定」。

這裡不記：

- 數值。顏色在 `apps/mobile/src/ui/theme.ios.ts` 和 `theme.ts`（ADR-0054），字級和圓角在 `apps/mobile/src/ui/sizes.ts`（ADR-0057），其他數值在各畫面的程式碼。
- 畫面要顯示什麼。那是 spec 的事；這份文件和 spec 不一致時，以 spec 為準，改這份文件。
- 截圖。這個 repo 是公開的，原廠 app 和手機的截圖放在 repo 外面。「參考檔」一欄是 owner 的參考資料夾 `2026-12-08-stock-app-references` 裡的檔名；沒有那個資料夾時，照「對照」一欄在模擬器上打開同一個畫面。
- Android。ADR-0056 沒有決定 Android 照什麼。

改了外觀，或在 `apps/mobile/src/ui/` 加了共用元件，就在同一個 PR 更新這份文件。

Apple 的設計指南（Human Interface Guidelines）要讀 `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<頁面>.json`：一般的網頁用抓網頁的工具只拿得到標題。

## 基準的 iOS 版本

設計和檢查都以 iOS 27 的樣子為準（owner 2026-12-22 在 issue 482 的決定）。app 支援的最低 iOS 版本不因此改變，舊版本照系統給的樣子。

下面各表寫著 26.5 的對照，是當時看的版本：改到那個畫面或元件時，在 iOS 27 上重新看過對照的原廠畫面，再更新那一列的版本和參考檔。

## Token

| 種類 | 定義在哪裡 | 對照 |
| --- | --- | --- |
| 顏色 | `theme.ios.ts`：每個顏色都是系統的語意顏色（ADR-0054） | 系統的語意顏色 |
| 字級 | `sizes.ts` 的 `fontSizes`（ADR-0057）。用 iOS 文字樣式命名的是原廠的字級；用 Material 3 樣式命名的（例如 `labelLarge`）只有 Android 的檔案用；用用途命名的（例如 `cardTitle`）是和原廠不同的地方 | iOS 的文字樣式，預設文字大小 |
| 圓角 | `sizes.ts` 的 `radii`（ADR-0057），用它圓的東西命名 | 頁面上的卡片和區塊（`pageCard`）：Settings 的首頁的區塊（26.5）。其他未定 |
| 間距 | 各畫面自己的樣式，沒有共用的定義 | 未定 |

## 畫面

| 我們的畫面 | 對照的原廠畫面 | iOS 版本 | 參考檔 |
| --- | --- | --- | --- |
| Groups 根畫面 | Reminders 的首頁 | 27.2.1 | `ios27-groups-list__reminders-home-dark.jpg` |
| 空的清單和 + 按鈕 | Reminders 裡一個空的列表 | 26.5 | `sim26-empty-list-and-add-button__reminders-empty-list.png` |
| 歡迎頁（第一次打開 app） | Reminders 第一次打開時的歡迎頁：粗體的大標題靠左；下面每列左邊是圖示，自己一欄，上緣和名稱對齊，右邊是半粗體的名稱，再下面是內文大小的灰色說明；最下面一顆和內容一樣寬、填滿強調色的膠囊按鈕「Continue」；沒有關閉鈕，也沒有別的東西。內容比畫面高時在按鈕上面捲動（SHELL-141.1、SHELL-144.1、SHELL-148.1、SHELL-149.1）。和原廠不同：標題只有「Welcome」，沒有 app 的名稱；原廠是上面露出一截後面畫面的 sheet，我們的蓋住整個畫面，也不能往下滑掉；原廠每列的圖示各有自己的顏色，我們的都用強調色；字最大時，原廠的圖示留在左邊、跟著放大，我們的移到名稱上面、不放大，和 26.5 的原廠一樣；原廠的按鈕在內容的最後面，字最大時要捲到底才看得到，我們的一直在畫面上。圖示用 app 已經有的，由上到下是 `plus`、`person.3`、`doc.viewfinder`、`creditcard`，在 Android 上是 `add`、`groups`、`document_scanner`、`payments` | 27.2 | `sim27-welcome__reminders.png`、`sim27-welcome-dark__reminders.png`、`sim27-welcome-largest-text__reminders.png`；26.5 的是 `sim26-welcome__reminders.png`、`sim26-welcome-dark__reminders.png` |
| Settings 根畫面 | Settings 的首頁。Period Menu 沿用分組列和系統開關，Fortnight 下的 Payday 用共用的日期欄位（SHELL-88.2、SHELL-89.1） | 26.5 | `sim26-settings__settings-root.png` |
| Settings 根畫面的 Language 列 | App 區塊的第一列：左邊是「Language」，右邊是灰色的目前選項，點了從這一列跳出系統選單（`MenuField`），選了馬上換語言，不推入畫面（SHELL-92.2、SHELL-93.2）。未定：還沒有在 iOS 27 上對照原廠的選單列 | | |
| Settings 根畫面的 Scan Receipts 那一區 | Period Menu 和 Data 之間自己一區，沒有標題：一列系統開關，下面是灰色的小字說明，和其他區塊的說明同一種樣式（SHELL-110.1）。手機不能掃描，或地區的貨幣沒有兩位小數時，整區不顯示。未定：還沒有在原廠 app 裡找過對照的畫面 | | |
| Settings 根畫面的 Record Payments Automatically 列 | 緊接在 Data 前面自己一區，沒有標題：一列，左邊是名稱，右邊是灰色的「On」或「Off」和 ›，點了推入一頁（SHELL-120.3）。照 Settings › Accessibility 裡 VoiceOver 那一列。iPhone 沒有那個動作，或 build 沒有捷徑的連結時，整區不顯示。iPhone 上開著、但還沒有收到過付款時，右邊是「Not Finished」，一樣是灰色，不用警告的顏色（SHELL-152.1）。它比「On」長，402 點寬的手機上英文的名稱因此折成兩行。Android 上開著、但還沒允許存取通知時，右邊是「Not Allowed」；允許了、但系統沒有接上時，是「Not Recording」。字很大時，值和 › 移到名稱下面、靠右，和 Language 那一列一樣；原廠在輔助使用的大字級也把「Off」移到名稱下面 | 27.2 | |
| Settings 根畫面的 Account 列 | 照 Settings › Accessibility 裡 VoiceOver 那一列。名字的說明下方自己一張卡，左邊是「Account」，右邊是灰色的「Not Signed In」或「Apple」和 ›。還沒讀到或讀不到時，右邊只留 ›（SHELL-169.1）。字很大時，值和 › 移到名稱下面、靠右，和 Language 那一列一樣 | 27.2 | |
| 帳號那一頁 | 未登入時只有 Apple 的原生按鈕，和內容一樣寬，淺色外觀用黑色，深色用白色。Apple 讓 app 選高度和圓角，這裡和歡迎頁的「Continue」一樣高，也是膠囊。按鈕上的字由 iOS 畫，大小跟著按鈕的高度，所以字級變大時按鈕跟著變高，最高到平常的 1.6 倍：再高，375 點寬的手機上英文的字也不會再變大。已登入時一張卡裡只有不能點的「Signed in with Apple」，下面的紅字「Sign Out」自己一張卡。登入、登出或查詢時按鈕不能點：Apple 的按鈕變淡，「Sign Out」變成灰色，內容下面有系統的轉圈（ACCOUNTS-35.1、ACCOUNTS-36.1）。未定：沒有找過對照的原廠畫面；iOS 27.2 的模擬器上看過，還沒在手機上看過 | | |
| 自動記帳那一頁（Record Payments Automatically） | 照 Settings › Accessibility › VoiceOver：最上面是一列系統開關，下面是灰色的小字說明；開著時，下面依序是三個步驟和「Add Your Bank's App」，每個自己一區，下面是灰色的小字說明。前兩個步驟和「Add Your Bank's App」是按鈕，一列強調色的字，像原廠那一頁的「VoiceOver Tutorial」和我們的 Data 區塊；第三步「3. Make a Payment」不能點，字是一般文字的顏色，沒有 ›（SHELL-150.1）；開過再關掉時，下面是兩段灰色的小字（SHELL-121.2、SHELL-122.3）。做完的步驟，那一列右邊有強調色的勾（系統符號 `checkmark`，跟著字級放大），離開這一頁也還在（SHELL-126.2、SHELL-153.1、SHELL-154.1）。第三步還沒做完時，下面的小字以「Not finished yet.」開頭；前兩步都有勾時，它下面再多一段小字，說付款沒出現要看哪裡（SHELL-157.1）；收到付款後兩段都不見，只剩名稱和勾。第三步的黑字和前後按鈕的藍字分得開，深色外觀也是。兩段小字之間隔 8 點，跟開過再關掉時的兩段一樣：平常的字級看得出是兩段，最大字級時只看得出前一段的最後一行沒有寫滿。402 點寬的 iPhone 上，第二段中文五行、英文六行，這時要往下捲才看得到「Add Your Bank's App」的整段說明；中文還沒有那一段時，整頁剛好放得下。375 點寬的手機上，英文的標題放得下，開關那一列的名稱折成兩行；最大字級時標題後面變成「…」，整個名稱在開關那一列 | 27.2 | |
| 自動記帳那一頁在 Android 上（SHELL-130.2、SHELL-131.1、SHELL-135.2、SHELL-151.1） | ADR-0056 不管 Android，這一列只記這一頁和 iPhone 不同的地方。要照的是 Android 自己的「設定」裡「通知存取權」那一頁：開關和它的說明和 iPhone 一樣，下面沒有步驟，改成一列「Notification Access」，右邊是灰色的「Allowed」或「Not Allowed」，點了去系統的那一頁；還沒允許、或允許了但系統沒有接上時，下面一句灰色的小字。收得到付款時，再下面自己一區是「Make a Payment」一列，沒有編號，不能點，字是一般文字的顏色：還沒收到過付款時，下面是兩段灰色的小字；收到以後兩段都不見，右邊是和 iPhone 一樣的勾（Material Symbols 的 `check`）。「Notification Access」旁邊沒有勾，「Allowed」就是它的標記。411 dp 寬的手機上，等第一次付款時整頁不用捲；360×640 dp 的手機上，App 的清單要往下捲。勾的外框跟著字級變大，因為 Android 的圖示是字型裡的字，固定大小的外框在最大字級時會把它切掉。最下面是一區手機上會記錄的 App，每列只有 App 的名稱，不能點，標題和小字照這一頁別的區塊；手機上一個都沒有時，那裡只有一句灰色的小字，開關關著時也在。第一次打開、或還沒允許時，先跳系統的對話框，問過才打開系統設定。和 Android 15 自己的那一頁不同：原廠是大標題、我們的圖示和一個開關，下面是通知種類的核取方塊；這一頁照 App 裡別的頁，用一樣的區塊和灰色小字。App 名稱旁邊沒有圖示。英文標題在 360 dp 寬的手機上放不下 Android 的 20，所以這一頁是 18；最大字級時標題後面變成「…」，整個名稱在開關那一列 | | |
| Manage Categories（調整順序） | Settings › General › Language & Region | 26.5 | `sim26-reorder-list-and-value-rows__settings-language-region.png` |
| New Expense、Edit Expense、New Repayment、Edit Repayment | Calendar 的 New Event | 26.5、27.2.1 | `sim26-new-expense-form__calendar-new-event.png`、`sim26-new-expense-form__calendar-new-event-keyboard.png`、`ios27-new-expense-form__calendar-new-event-dark.jpg` |
| New Expense、Edit Expense 的分攤那一區：Split 那一列、每位分攤的人的百分比欄位、By amount 時每位的分攤的金額欄位、By item 時的品項、「Add Item」和 Discount 那一列、Left over 那一列和它下面的 Between 或 Left over 的百分比欄位、表單最下面的 Result 區塊（LEDGER-282.3、LEDGER-283.2、LEDGER-291.1 到 LEDGER-295.1、LEDGER-300.3 到 LEDGER-303.1、LEDGER-612.2、LEDGER-614.1、LEDGER-617.1、LEDGER-618.1、LEDGER-286.4） | Split、Left over、Between 和每個品項的 For 都是 `MenuField`，和表單的其他清單一樣。百分比欄位、分攤的金額欄位和 Left over 的百分比欄位照同一張表單上付款人的金額欄位畫，Result 的列照支出明細的區塊畫，標題是共用的區塊標題。欄位下面說加起來差多少的那句話（LEDGER-251.2、LEDGER-285.3、LEDGER-296.2）是小字：不夠時是次要文字的顏色，超過時是紅色；百分比的那句在開始填之前不顯示。一個品項是一列：左邊是紅色的減號按鈕（Remove item）和名稱欄位，右邊是靠右的金額欄位，字很大時金額欄位換到下一行，下面是 For 那一列；「Add Item」是一列藍色文字按鈕；它下面的 Discount 也照付款人的金額欄位畫，左邊是名稱、右邊是靠右的金額欄位。這一列下面的小字裡，品項超過金額（LEDGER-302.3）和折扣超過品項的那兩句是紅色，讀到的品項對不上和品項沒有名稱的那兩句是次要文字的顏色；兩種顏色各最多一句，都有時紅色的在上面。都未定：沒有在原廠 app 裡找過對照的畫面，也還沒在手機上看過 | | |
| New Expense、Edit Expense 的品項區塊 Items（LEDGER-630.2、LEDGER-631.1） | 「Split with others」關著、表單上又有品項時才有：在分攤那一區的下面自己一個區塊，標題是共用的區塊標題，和 Result 一樣。列和 By item 的一樣，只是沒有 For 那一列；「Add Item」和 Discount 那一列也一樣。最下面最多一句小字，永遠是次要文字的顏色，沒有紅色的句子。未定：沒有在原廠 app 裡找過對照的畫面；iOS 27.2 的模擬器上看過，還沒在手機上看過 | | |
| New Expense 讀取收據時的那一列 | 表單最上面自己一個區塊：左邊是系統的轉圈，中間是「Reading Receipt…」，右邊是強調色的系統符號 `stop.circle`，按了就停止讀取（LEDGER-579.1、LEDGER-587.1）；讀完或停止後整個區塊消失。未定：沒有在原廠 app 裡找過對照的畫面 | | |
| 從待確認的付款打開的 New Expense（LEDGER-730.1） | 和平常的 New Expense 只有一處不同：標題、金額和店家那個區塊的下面多一個區塊，放付款通知的原文（LEDGER-749.2）。標題是「Notification」，中文是「通知內容」，是共用的區塊標題，和 Result 一樣；下面每段文字各自一行，長的換行，不截斷，也不是欄位。放在這裡，是為了開著鍵盤輸入金額時也看得到：在 iPhone SE（第 3 代）上看得到標題和內文的前兩行，更長的往下捲就看得到，鍵盤不會收起。未定：沒有在原廠 app 裡找過對照的畫面；iOS 27.2 的模擬器上看過，還沒在手機上看過 | | |
| New Expense、Edit Expense 的 Store 列 | 表單的清單列之一，和 Category 一樣用 `MenuField`：選單列出最近用過的店家、No Store 和 Search Stores…；有地址時灰色的地址在這一列下面。選單裡同一個店名的分店各是一個選項，只有表單上的那一家有選取的記號；選項只顯示店名，選單裡另有選項的店名一字不差地相同時，有地址的那幾個才在店名下面放簡短地址，沒有簡短地址的放地址（LEDGER-253.7、LEDGER-480.1），同店名的選項會顯示同一行字時各放各的地址（LEDGER-481.1）；簡短地址只在這個選單出現（LEDGER-482.1）：這一行是系統選單畫的副標題，灰色、比店名小，怎麼排由系統選單決定：系統選單不理會行數限制，長的地址會換行，更長的排到第三行後以「…」截斷（模擬器 26.5 上看過）；Android 的選單是自己畫的，這一行最多兩行，放不下時在結尾以「…」截斷（LEDGER-274.6）；系統選單不替 `Picker` 的選項畫副標題，所以有這一行的選單，選項是放在 `Section` 裡的 `Toggle`，和 Search Stores… 之間有系統的分隔線。沒有對照的原廠畫面：互動是 owner 在 prototype 上確認的（issue 306） | | |
| Store（選 Search Stores… 打開的 sheet） | 共用的 `Sheet`，標題列左邊 Cancel、右邊 Done；搜尋欄位是 sheet 內容裡的文字欄位，不是系統的搜尋列，下面的每一列是一家店。一打開就是整個可用高度，列出或拿掉什麼高度都不變，照 Calendar 的 Location 搜尋（LEDGER-420.1），所以是不透明的 sheet；沒有截過對照的圖。其他沒有對照的原廠畫面：同上 | | |
| 支出明細的店家卡片 | 一個區塊：店家有位置時最上面是和區塊一樣寬、160 點高的小地圖（Apple 地圖畫的圖片，圖釘在店家，跟著淺色或深色外觀，畫好之前是空白，畫不出來就沒有），下面是一條分隔線；接著是一列，照 Settings 裡顯示值的列：左邊「Store」，右邊次要文字顏色的店名和同色的系統符號 `chevron.right`，沒有強調色，整列是一個連結（LEDGER-263.3）；地址在下面，不在連結裡。按這一列或地圖，在 iOS 18 以上顯示 Apple 地圖的地點卡片（系統的 `MKMapItemDetailViewController`，從下方出現），之前的 iOS 打開地圖 App；找卡片時整列和地圖變淡（不透明度 0.7，和按著時一樣），最多 3 秒，沒有網路時不找，直接打開地圖 App（LEDGER-270.3、LEDGER-418.1、LEDGER-419.1）。地圖照 Wallet 裡一筆付款的地點小地圖畫，沒有在原廠 app 裡截過對照的圖；其他沒有對照的原廠畫面：同上 | | |
| 支出明細「How It Was Split」裡 By item 的品項列和折扣那一列 | 明細的列，左邊名稱下面多一行較小的灰字，是給誰的人（LEDGER-66.8），右邊是金額；折扣在品項下面，左邊「Discount」、右邊前面有負號的金額，沒有第二行；未定：照原廠的副標題列做，沒有找過對照的畫面；iOS 27.2 的模擬器上看過，還沒在手機上看過 | | |
| 支出明細的品項區塊 Items（LEDGER-638.2） | 只有個人支出有，在店家卡片和 Note 之間：每個品項一列，左邊是名稱，右邊是金額，沒有第二行；折扣在最後一列，金額前面有負號。名稱太長時往下換行，金額不被擠掉；字很大、名稱剩不到那一列的五分之二時，金額移到名稱的下一行，靠右。比整列還寬的金額，在字最大時自己也斷成兩行，每個數字都在。未定：沒有找過對照的畫面 | | |
| Members | Contacts 的聯絡人列表。Invite with Link 直接開啟 sheet，這一列沒有向右的箭頭（GROUPS-106.4） | 26.5 | `sim26-members-list-and-bottom-search__contacts-list.png` |
| Members 最下面的「Notifications」區塊：三列各一個開關（GROUPS-215.1、SHARING-460.2 到 SHARING-466.1） | Reminders 裡共享列表的「Notify When」區塊，每種通知一個開關；開關是系統的。只從系統檔的字串知道有這個區塊和它的兩個開關，版面還沒有對照過：模擬器沒有 Reminders，共享列表也要登入 Apple 帳號。對照以前，列照同一張 sheet 的 Requests 區塊畫，標題和它一樣是共用的區塊標題，列之間沒有分隔線，和 Members 的其他列一樣。通知在系統設定裡關掉、還沒問過、或讀不到設定時，那一句和按鈕自己一張卡片：上面是一般文字，下面是一列強調色的文字按鈕，和「Add Member」一樣，不是警告的顏色；只有按鈕時（Android 關掉其中一種）卡片裡只有那一列。原廠怎麼排那一句：未定 | 27.2（字串） | |
| Invite | 依 issue 333 確認的設計，未定原廠對照。共用的 `Sheet` 用群組名稱當標題，左邊是關閉鈕，右邊是系統選單。邀請區塊裡的 QR 碼可以原地放大，下面是帶圖示的實心分享鈕和核准說明。分隔線下方左邊是到期日，右邊是紅色的撤銷按鈕。收到的申請沿用 Members 的區塊（SHARING-91.2、SHARING-98.2、SHARING-425.1、SHARING-429.1、SHARING-432.1） | | |
| Join Group 的表單 | 標題列和 New Expense 一樣，照 Calendar 的 New Event：左邊是關閉鈕，右邊是填滿強調色的 ✓，內容裡沒有送出的按鈕（SHARING-536.1）。內容最上面是群組名稱，下面用次要文字顯示歡迎詞（SHARING-434.1）；接著是共用的區塊標題「Join as」和一個區塊，每個可以選的身分一列。選著「New Member」時，它下面多一列，和它前面的分隔線一起往內縮，看得出它屬於「New Member」：左邊是次要文字的「Name」，後面是名稱欄位，文字靠左；選了已有的成員就沒有這一列（SHARING-535.1），sheet 跟著變矮。區塊下面是灰色的小字說明，和 Settings 各區塊的說明同一種樣式（SHARING-125.4、SHARING-129.3、SHARING-320.2）。重新選擇時，說明下面還有 Cancel Request（SHARING-212.3）。owner 2026-12-30 在 issue 333 的決定。和 iOS 27.2 的 inset grouped 清單（SwiftUI 的 `List`，放在 sheet 裡）比過：區塊標題和下面的小字一樣，標題列的兩個按鈕也一樣；列比原廠矮一點、圓角小一點，那是共用的 `GroupedSection` 的樣子。往內縮的那一列在原廠 app 裡沒有找過對照的畫面 | | |
| Join Group 的狀態：等待核准、已核准、申請遭拒、邀請已失效 | 四種同一個版面，照 iOS 自己的空畫面和狀態畫面（SwiftUI 的 `ContentUnavailableView`）：置中，由上到下是灰色的系統符號、標題、一句灰色的說明、按鈕（SHARING-537.1）。符號：等待核准是 `hourglass`，已核准是 `checkmark.circle`，另外兩種是 `xmark.circle`。沙漏轉一圈、停一下、再轉，iOS 18 以前和開了「減少動態效果」時不動（SHARING-538.1）。owner 2026-12-30 在 issue 333 的決定。在 iOS 27.2 上和 `ContentUnavailableView` 放在 sheet 裡的樣子並排看過，和它不同的地方照 owner 同意的圖：符號大一點，標題和說明之間空一點，說明是一般內文的大小，按鈕也是內文的大小。字放到最大時，原廠不畫符號，我們還畫，大小不變 | | |
| Expenses、群組和 Insights 的期間列 | 未定。共用的玻璃膠囊，期間名稱打開系統選單，前後箭頭留在兩端。選月份和年份用同一種 sheet，選月份時年份在格子上方（LEDGER-108.4、LEDGER-434.1 至 LEDGER-437.1、INSIGHTS-28.3） | | |
| Expenses 和群組的總額 | 未定。只有金額右邊有「›」。筆數和「—」是文字。整個期間的群組總額只在沒套用篩選條件時叫 Group Total（LEDGER-35.7、GROUPS-68.10、LEDGER-108.4） | | |
| Expenses 和群組的搜尋結果 | 未定。只在備註找到的文字在標題下多一行，符合的部分用粗體。Expenses 的群組按鈕另列在卡片或沒有結果的說明下，打開後還在 Expenses 分頁（LEDGER-440.1 至 LEDGER-442.1） | | |
| Filters 的 Store 和清單上的 Store 膠囊 | 跟 Category 用同一種多選選單，在其他條件後面（LEDGER-109.3、LEDGER-133.3、LEDGER-443.1） | | |
| Insights 和每一列的支出 | 未定。期間列與總額之間沿用清單的篩選膠囊。總額下面的分析方式是一個系統選單，只有一種時是文字。多種幣別才在各圖表上方寫幣別，是共用的區塊標題。沒有分析方式時和打開一列後，都沿用清單的日期和支出卡片（INSIGHTS-48.2、INSIGHTS-49.2、INSIGHTS-61.1 至 INSIGHTS-69.1） | | |
| Filters 的金額範圍 | Health › Add Data。原廠 app 裡沒有找到輸入數字範圍的畫面，這是最接近的數字輸入。大字級時照 New Expense 的金額列，把 Min 和 Max 一起移到 Amount 下方，兩欄仍左右並排（LEDGER-131.2） | 26.5 | `sim26-amount-entry__health-add-data-dark.png` |
| Filters 最後的兩個動作 | 沒有卡片，直接在 sheet 的底上，置中，一上一下：「Save Current Filter…」，下面是圓圈裡一個減號和「Remove Filters」；沒有篩選條件時兩個都是灰色（LEDGER-139.2、LEDGER-445.1）。「Remove Filters」的用字和減號照 Photos 的篩選選單。owner 2026-12-22 在 issue 482 的決定，沒有截過對照的圖 | | |
| Filters 的 Saved Filters 列 | 一列只有名稱，套用中的有打勾；往左滑出現刪除，和類別的列一樣，沒有減號按鈕，刪除前不問（LEDGER-446.1、LEDGER-447.1） | | |
| 群組的畫面上你的淨額的卡片 | 我們自己的 Insights 的卡片：最上面是灰色的「Balances」和「›」，下面每個幣別一行，金額大，後面是灰色的「You owe」或「You're owed」（GROUPS-69.7）。owner 2026-12-22 在 issue 482 的決定 | | |
| Balances | 一個人兩行：名字和淨額在同一行，下面一行是灰色的 Paid、Share、Repaid、Received，是 0 的不寫，放不下時整項換行（GROUPS-71.4、GROUPS-207.1）。沒有對照的原廠畫面，是 owner 2026-12-22 在 issue 482 的決定 | | |
| Insights 的總額卡片上的「Your share」 | 灰色、一般粗細，只有總額是大字（INSIGHTS-72.1）。owner 2026-12-22 在 issue 482 的決定 | | |
| 群組的畫面上的提示（在你的淨額下面） | 沒有：原廠 app 裡沒有找到對照的畫面，是 owner 2026-12-08 的決定 | | |
| 支出清單和群組的畫面的排序鈕（在第一個日期那一行） | 沒有：原廠 app 裡沒有找到對照的畫面，是 owner 2026-12-08 的決定 | | |
| 支出清單上待確認的付款的列 | 和支出的卡片一樣，用同一個元件：類別的 emoji，上面一行是店名和金額，下面一行是類別顏色的圓點和類別（LEDGER-722.2）。只有兩處不同，跟 Wallet 的交易清單裡還在處理中的交易一樣（owner 2026-12-22 在 issue 488 的決定）：金額是灰色，下面一行的右邊寫灰色的「Pending」，中文是「待確認」。不寫是哪張卡片或哪個 app。這個外觀在 iOS 27.2 的模擬器上看過。點了打開 New Expense（LEDGER-730.1）。往左滑出現紅色圓圈，和卡片的刪除是同一個元件，下面的字是「Dismiss」，中文是「不記帳」（LEDGER-743.1），圓圈裡是減號（iOS 的 `minus`、Android 的 `remove`），不是垃圾桶：iOS 編輯清單時拿掉一列也是紅色的減號，而這裡只是把這一列從清單拿掉，沒有刪掉支出；之後的復原訊息和刪除支出後的是同一個（LEDGER-744.1）。未定：還沒有截過 Wallet 的對照圖，也還沒在手機上看過 | | |
| 群組的畫面和 Deleted Expenses 上還款的列 | 沒有：是支出的卡片的外觀，放 emoji 的地方換成系統的符號，是按鈕，點了推入還款的明細，在 Deleted Expenses 是唯讀明細（LEDGER-350.3、LEDGER-370.1、LEDGER-379.1）。還沒上傳時，「<還的人> paid <收的人>」和金額之間是支出的卡片的那個時鐘（LEDGER-388.1）；需要確認時，「Repayment」下面多支出的卡片的那一行標記（LEDGER-384.1） | | |
| 還款的明細和唯讀明細 | 沒有：照支出的明細畫，用同一組樣式。最上面是「<還的人> paid <收的人>」，下面一列是金額和灰色的日期，再下面是一個區塊，裡面是 Group，群組只能看時多一列 Status；標題列是 Edit 和 Repayment actions 選單。唯讀明細在最上面多一行說明和 Restore，標題列沒有動作（LEDGER-371.1、LEDGER-376.1、LEDGER-380.1）。需要確認的還款，明細最上面多支出的明細的那個標記的區塊，用同一組元件：「Current」和「Yours」各是金額和「<還的人> paid <收的人>」，下面是 Keep Current 和 Use Mine（LEDGER-385.3、LEDGER-386.1）。支出的明細本身還沒有對照，這兩個畫面也還沒在手機上看過 | | |
| Changes Not Applied 的區塊 | 沒有：和支出的明細最上面那個標記的區塊用同一組元件。「Expense」、「Repayment」和「You Entered」照那裡的「Current」和「Yours」畫，是灰色的小字，下面的內容是一般文字（GROUPS-171.2、LEDGER-790.1）。不是第一個的標籤，上面多留一點空，看得出它屬於下面的內容。未定：iOS 27.2 的模擬器上看過，還沒在手機上看過 | | |
| New Category、Edit Category | Reminders 的 New List 和 List Info：由上到下是名稱、顏色的格子、圖示的格子（owner 2026-12-12 在 issue 296 的決定）。和它不同的地方：圖示是 emoji，沒有底色，不是放在顏色圓底上的符號（CATEGORIES-64.1）；「Icon」下第一個是「Automatic icon」，Reminders 沒有（CATEGORIES-66.3）；表單最上面沒有 Reminders 那個大的預覽圓。圖示的格子和顏色的格子是同一種排法；選著的圖示和選著的顏色一樣，外面多一圈強調色的框；別的類別在用的顏色變淡，選著的顏色也是別的類別在用的時候，變淡的只有顏色，那一圈框和其他選著的顏色的一樣清楚（CATEGORIES-72.1）；格子裡的 emoji 和卡片上的一樣大；「Automatic」那一顆比較寬，寫著「Automatic」和名稱給的 emoji。未定：還沒有在模擬器上對照 Reminders 的畫面，表單在 iOS 27.2 的模擬器上看過，還沒在手機上看過，文字放大時圖示的格子怎麼排也還沒看過 | | |
| 其他畫面 | 未定 | | |

各功能資料夾裡自己畫的列和卡片（`ledger/`、`groups/`、`categories/`、`sharing/`、`shell/`、`insights/`）跟著它所在的畫面。

## 共用元件

`apps/mobile/src/ui/` 裡畫面直接用的元件，在 iOS 上的畫法。只給別的元件用的檔案、hook 和 Android 專用的檔案不列。

| 元件 | iOS 上誰畫 | 對照的原廠畫面（iOS 版本） | 需求 |
| --- | --- | --- | --- |
| 分頁列（`app/(tabs)/_layout.tsx`） | 系統 | 未定 | SHELL-6.1 |
| 分頁裡各畫面的導覽列（`app/(tabs)/` 下三個分頁的 `_layout.tsx`） | 系統 | 內容往上捲到導覽列後面時淡掉，沒有線（iOS 26 起，系統的 soft 邊緣）。和原廠不同：iOS 27 自己選的是 hard 邊緣，導覽列下面有一條線，把後面的內容切齊，Settings 的首頁就是這樣（27.2），參考檔 `sim27-header-while-scrolling__settings-dark.png`。我們的清單是一張張卡片，那條線會把卡片切斷，所以用淡出的，是 owner 2026-12-30 的決定。打開「減少透明度」時和更早的 iOS 照系統的樣子 | SHELL-168.1 |
| `HeaderActions` | 系統 | 篩選鈕照 Photos：自己一個玻璃圓，不和旁邊的搜尋鈕或選單鈕連成一個膠囊，那兩個也各自一個圓；有篩選條件時，玻璃圓裡是系統藍的圓底和白色的線，是系統畫的雙色符號，不是圖片，所以跟著深色外觀和「增加對比」變。沒有截過對照的圖。沒有篩選鈕的導覽列照系統的樣子，其他按鈕未定 | SHELL-47.2、SHELL-72.3、SHELL-90.1、SHELL-91.1 |
| `HeaderActions` 的掃描鈕 | 系統（SwiftUI 的 `Menu`，放在導覽列自己的一個玻璃圓裡） | 只有 New Expense 有，在 ✓ 的左邊：符號是 `doc.viewfinder`，顏色和大小跟導覽列其他的圖示一樣，不能按時跟它們一樣變灰。點一下就掃描，按住才從按鈕打開系統選單，兩個選項各有系統符號（照片、檔案夾）。owner 看過圖決定的樣子（issue 487），沒有截過原廠的圖 | SHELL-114.1、LEDGER-575.1 至 LEDGER-578.1 |
| `HeaderSearch` | 系統，隨著導覽列展開或收起 | 搜尋鈕照 Photos，自己一個玻璃圓。沒有截過對照的圖 | SHELL-73.2、SHELL-90.1、LEDGER-128.1、LEDGER-441.1 |
| `PeriodBar`、`PeriodName` | `GlassSurface` 上自己畫名稱和箭頭，名稱上疊系統選單 | 未定 | LEDGER-108.4、LEDGER-110.2、LEDGER-114.3、LEDGER-434.1、INSIGHTS-28.3、INSIGHTS-33.3 |
| `PeriodArrow` | 自己畫，期間列和選月份的年份兩邊用同一種 | 未定 | LEDGER-108.4、LEDGER-436.1 |
| `PeriodPicker` | 共用的 `Sheet`，裡面自己畫每列三個的年份或月份按鈕，年份選單用 `MenuField` | 未定 | LEDGER-435.1 至 LEDGER-437.1、SHELL-47.2 |
| `MenuFace` | 自己畫名稱和向下的箭頭，是不在表單裡的 `MenuField` 的外觀：選月份的年份、Insights 的分析方式 | 未定 | LEDGER-436.1、INSIGHTS-62.1 |
| 篩選膠囊（`CapsuleMenu`、`AmountCapsule`、`CapsuleButton`） | 膠囊自己畫，上面疊系統的選單和小視窗（SwiftUI） | 未定 | LEDGER-133.3、LEDGER-145.2、LEDGER-443.1、INSIGHTS-61.1 |
| `Sheet`、`ListSheet`、`formPresentation` | 系統 | Calendar 的 New Event（26.5、27.2.1）。沒有桿子：Calendar 的行事曆列表和 Photos 的分享 sheet（26.5），參考檔 `sim26-sheet-without-grabber__calendar-calendars-list.png`、`sim26-sheet-without-grabber__photos-share-sheet.png`；Apple 的設計指南只在能改變高度的 sheet 放桿子。比整個可用高度矮時整張是玻璃：Maps 的地點卡（26.5），參考檔 `sim26-glass-sheet__maps-place-card.png`；開到整個可用高度時是系統不透明的 sheet：上面那張 Calendar 的行事曆列表。內容捲到標題後面淡掉，和分頁的導覽列用同一種 soft 邊緣（iOS 26 起）：UIKit 的對照 app 裡，放在 sheet 的清單往上捲（26.5），參考檔 `sim26-scroll-edge-in-sheet__uikit-list-in-sheet.png`。鍵盤把 sheet 推到整個可用高度時，列也變成不透明 sheet 上的樣子：UIKit 的對照 app 裡的 inset grouped 清單和 SwiftUI 的 Form（26.5），參考檔 `sim26-keyboard-full-height-rows__uikit-list-and-swiftui-form.png`。Store 的 sheet 不貼合內容，一打開就是整個可用高度（`Sheet` 的 `fullHeight`，LEDGER-420.1） | SHELL-66.3、SHELL-67.5、LEDGER-420.1 |
| `showActionMenu` | 系統 | 未定 | |
| `useFilterNamePrompt` | 系統 | 未定 | |
| `BottomNotice` | 自己畫，底是 `GlassSurface` | 未定 | |
| `MenuField` | 列自己畫，上面疊一個看不見的系統選單（SwiftUI） | Calendar 的 New Event 裡的 Calendar 選單（26.5），參考檔 `sim26-picker-menu-in-form__calendar-calendar-menu.png` | |
| `DateField` | 標籤自己畫，日期是系統（SwiftUI） | 未定 | LEDGER-109.3、SHELL-88.2 |
| `DateRange` | 兩個 `DateField` 中間隔著「–」，並排放不下時上下排 | 未定 | LEDGER-112.2、INSIGHTS-46.3 |
| `AppearancePicker` | 系統（SwiftUI） | 未定 | SHELL-27.2 |
| `AddButton` | 自己畫，底是 `GlassSurface`；按住時的選單是系統的（SwiftUI 的 `Menu`，疊在按鈕上，看不見） | 按鈕照 Reminders 裡一個空的列表（26.5）。可以掃描收據時，在 Expenses 和群組的畫面按住它，系統選單從按鈕往上打開，三個選項各有系統符號：離按鈕最近的是 Scan Receipt（`doc.viewfinder`），往上是 Choose Photo（`photo.on.rectangle`）和 Choose File（`folder`），順序交給系統排。owner 看過圖決定的樣子（issue 487），沒有截過原廠的圖 | SHELL-41.1、SHELL-42.1、SHELL-44.1、SHELL-45.1、LEDGER-640.1、LEDGER-641.1 |
| 按鈕旁的提示，每一種只出現一次：➕ 旁的「記第一筆」和「可以按住」，掃描鈕旁的「掃描會做什麼」和「可以按住」，群組畫面「…」旁的「怎麼邀請」，Expenses 總額旁的「看錢花在哪些分類」 | 系統（TipKit，iOS 17 起；iOS 16 沒有提示） | 系統的提示本來的樣子：一句話，右邊是系統的灰色 ✕，沒有標題、圖示和其他按鈕。➕ 的在按鈕上方，尖端向下指著它，不蓋住分頁列；掃描鈕的在表單的上緣外面，尖端向下指著它，蓋住後面畫面的一部分，不蓋住表單的按鈕。「…」的在導覽列下面，尖端向上指著它，不指旁邊的篩選鈕；「…」是導覽列自己的按鈕，不是 app 的 view，所以位置是向系統問來的。總額的在上面或下面由系統決定，尖端指著它中間，不蓋住它；在上面時會蓋住期間那一列。提示出現時，旁邊那顆按鈕照樣可以按。沒有截過原廠 app 的圖 | LEDGER-670.2 至 LEDGER-673.3、LEDGER-675.3 至 LEDGER-677.2、LEDGER-770.1 至 LEDGER-773.1、GROUPS-225.1 |
| `SwipeAction` | 自己畫 | 未定 | SHELL-69.1、SHELL-70.1、SHELL-74.1、SHELL-75.2、LEDGER-447.1、LEDGER-743.1 |
| `InviteAction` | React Native 的 `Button` | 未定 | |
| `PageButton` | 系統（SwiftUI）：iOS 26 起是玻璃的強調色按鈕，之前是一般的 | Reminders 歡迎頁最下面的「Continue」（27.2） | SHELL-141.1、SHELL-148.1 |
| `ShareInvite` | 系統（SwiftUI） | 未定 | SHARING-98.2 |
| `SectionHeading`：區塊上面說它是什麼的那一行（樣子在 `heading-look`）。清單上每一天的日期不用它 | 自己畫 | iOS 26 和 27 的 Settings 裡區塊上面的標題，27.2 是 Accessibility 那一頁的「Hearing」：照原樣寫，不用大寫，半粗體，內文的字級，次要文字的顏色。在 Android 上照系統自己的「設定」：照原樣寫，字比內文小，中等粗細，強調色。清單上的日期在兩個系統上都不用它，是一般粗細的小字，次要文字的顏色：日期要比金額安靜，而且在 Android 上，旁邊的排序鈕用強調色表示順序不是 Newest First（LEDGER-122.6）。字最大時放不下就換行，ⓘ 和排序鈕留在同一行的右邊，不被擠掉；篩選或搜尋時，排序鈕左邊還有筆數，日期至少留那一行的 45%，筆數自己換行 | SHELL-160.2 至 SHELL-163.1 |
| `GroupedSection`、`OpaqueSection` | 自己畫 | Settings 的首頁的區塊（26.5）。在 sheet 裡：UIKit 的對照 app 裡，inset grouped 清單放在 sheet 裡的列（26.5），參考檔 `sim26-rows-in-sheet__uikit-inset-grouped-list-in-sheet.png` | SHELL-74.1、SHELL-75.2；在 sheet 裡 SHELL-36.1、SHELL-67.5 |
| `StateSymbol`：說明狀態的畫面最上面那個灰色的大符號，現在只有 Join Group 用 | 系統的符號（SwiftUI 的 `Image`，轉動是系統的 `symbolEffect`） | SwiftUI 的 `ContentUnavailableView`（27.2），比它大一點 | SHARING-537.1、SHARING-538.1 |
| `Switch` | 系統 | 系統的開關 | |
| `GlassSurface` | 系統 | 未定 | SHELL-36.1 |
| `FadeText` | 自己畫。備註的摘要放不下時先縮小，讓符合的部分不被漸層蓋住 | 沒有：原廠顯示「…」 | SHELL-68.1、LEDGER-442.1 |
| `CategoryChart` | 自己畫，圖表和列首的圓點用同一個顏色 | 未定 | INSIGHTS-23.5、INSIGHTS-24.2、INSIGHTS-66.1 |
| `CategoryEmoji` | 系統的 emoji 字 | 未定 | LEDGER-33.6、CATEGORIES-63.4、CATEGORIES-64.1 |
| `QrCode` | 自己畫。邀請連結的 QR 碼中央放彩色的應用程式圖示 | 未定 | SHARING-435.1 |

## 因為需求而和原廠不同的地方

要改這些，先改需求。

| 我們 | 原廠 | 需求 |
| --- | --- | --- |
| 不在 sheet 裡的卡片和區塊的外框有一條光從上面來的細邊 | Settings 的區塊沒有邊 | SHELL-75.2 |
| 分頁裡的內容往上捲到導覽列後面時淡掉 | iOS 27 的 Settings 在導覽列下面有一條線，內容在那裡切齊 | SHELL-168.1 |
| + 按鈕在畫面底部的正中間 | Reminders 放在右下角，Contacts 放在底部搜尋列的旁邊，Calendar 放在上方的工具列 | SHELL-41.1 |
| Sheet 的初始高度貼合內容，比整個可用高度矮時是玻璃，區塊和列是半透明的灰底；Store 的 sheet 例外，一打開就是整個可用高度（LEDGER-420.1） | Calendar 的 New Event 一打開就是整個高度，是不透明的 sheet，區塊和列也不透明 | SHELL-66.3、SHELL-67.5 |
| 搜尋命中備註深處時，開頭用「…」省略整段前文，直接接上粗體的符合文字 | 一般單行文字在尾端截短 | LEDGER-442.1 |
| 月份和年份的選擇器在同一種 sheet 裡用格子選，只有自訂期間使用兩個日期欄位 | 系統的日期選擇器選到日 | LEDGER-435.1、LEDGER-436.1、LEDGER-112.2、INSIGHTS-46.3 |
| 歡迎頁最下面的「Continue」在字最大時也一直在畫面上 | Reminders 的在內容的最後面，跟著捲走 | SHELL-148.1 |
| 只佔一行、放不下的文字在尾端漸層消失 | 顯示「…」 | SHELL-68.1 |
| 在支出表單選了群組、多了付款人，或換了會多出欄位的分法之後，sheet 先長高，放不下時表單往上捲，把多出來的列捲進看得見的範圍 | 未定：沒有在原廠 app 裡找過選了選項、下面多出列時會不會自己捲動 | LEDGER-400.2 |
| 支出表單、New Repayment 和 Edit Repayment 打開時沒有欄位取得焦點，按了欄位鍵盤才出現 | Calendar 的 New Event 一打開，標題欄位就有焦點，鍵盤也出現 | 支出表單沒有需求，是 owner 的要求；New Repayment 是 LEDGER-341.2，Edit Repayment 是 LEDGER-372.1 |
