# Backup

## Purpose

手動匯出入：把這支手機的全部資料存成一個檔案，以及用一個檔案的內容取代這支手機的資料。兩者都只讀寫手機上的東西，不連任何伺服器（ADR-0005）。入口是 Settings 根畫面 DATA 區塊的「Export Data」和「Import Data」兩列（SHELL-71.3）。

全部資料是本機資料（shell）裡的所有內容：個人和群組的支出連同它們的付款、分攤、存著的分法（ledger 的 LEDGER-287.4）、最後修改時間和店家，垃圾桶裡的也算，以及支出清單和每個群組的畫面的排序、篩選和存起來的篩選（ledger）；每個空間的分類，封存的也算（categories）；群組和成員，封存的群組和前成員也算（groups）；本機身分和它的名字、外觀選項（shell）和 Insights 的圖表類型（insights）；以及這份資料跑過的 migration 紀錄（ADR-0006）。匯出檔是 app 匯出時產生的檔案：一個 SQLite 資料庫檔，內容是全部資料在同一個時間點的複本，另外記著匯出時間，也就是產生它的那一刻（ADR-0020）。匯出檔的版本是它的 migration 紀錄：紀錄是 app 的 migration 清單開頭的一部分，就是比 app 舊；紀錄包含整份清單，後面還有 app 沒有的 migration，就是比 app 新。

分享畫面是系統用來把檔案存到別處或交給其他 app 的畫面。檔案選擇畫面是系統讓使用者選一個檔案的畫面，它交給 app 的是那個檔案的複本。暫存檔是 app 為了一次匯出或匯入寫在手機上、本機資料以外的檔案，包括交給分享畫面的匯出檔和檔案選擇畫面交來的複本。匯出的暫存檔在分享畫面關閉之後還留著，到 app 下一次啟動或下一次匯出時才刪（BACKUP-25.1）。匯出正在進行，是從點「Export Data」到分享畫面關閉，或到跳出匯出失敗的提示框。匯入正在進行，是從點「Import Data」到下面其中一件事發生：使用者在檔案選擇畫面取消、跳出不能匯入的提示框、使用者在確認框按「Cancel」、匯入完成，或跳出匯入失敗的提示框。裝置所在的時區、手機地區的日期格式和手機的地區，都和 ledger 的定義一樣。

Scenario 裡「Taylor 的資料」是指：名字是「Taylor」，外觀選項是 Dark，Insights 的圖表類型是 Bar；群組 Brisbane 有成員 Taylor、Casey 和已經被移出的 Blake，另有封存的群組 Tokyo；個人空間多了分類「Gym」、封存了「Travel」，Brisbane 多了分類「Flights」；個人支出有 Coffee run 8.75 USD 和 Train 3.00 USD，Brisbane 有 Casey 付、三位成員分攤的 Dinner 100.01 USD，垃圾桶裡有個人支出 Lunch 12.00 USD。它有 2 個群組，不在垃圾桶裡的支出有 3 筆。

全部資料也包括裝置身分的紀錄（SHARING-46.1）和共同帳本的同步資料（sync）。共同帳本、紀錄、單位、時間戳記、刪除紀錄、手機看過的最新時間戳記、待上傳的事件、套用，以及不套用的事件留下的紀錄，都和 sync 的定義一樣。同步資料是本機資料替同步記著的東西：哪些群組是共同帳本和這支手機在裡面用的裝置 ID、每筆紀錄每個單位的值和時間戳記、刪除紀錄、手機看過的最新時間戳記、待上傳的事件，以及不套用的事件留下的紀錄。匯出檔裡的共同帳本，是匯出檔的同步資料記成共同帳本的群組。匯入之後這支手機的同步資料回到匯出那一刻，只有手機看過的最新時間戳記不倒退（BACKUP-13.3、BACKUP-27.1、ADR-0025）。

唯讀副本和授權失效都和 sync、sharing 的定義一樣。這支手機在一個共同帳本裡，是指那個共同帳本在這支手機上不是唯讀副本：API 還把這支手機當成它的成員手機。匯入有兩處要看共同帳本（ADR-0042）：這支手機在裡面的共同帳本，匯入之後會不見時，不讓它匯入（BACKUP-28.1）；匯入之後這支手機授權失效時，匯出檔裡的共同帳本成為唯讀副本（BACKUP-29.1）。兩處都只看本機資料、匯出檔和 secure store，不連任何伺服器。

換機（sharing 的 SHARING-340.2 到 SHARING-387.1）用同一種匯出檔把資料搬到新手機：舊手機照 BACKUP-3.1 和 BACKUP-4.1 寫出匯出檔，放進打包；新手機照 BACKUP-15.1 到 BACKUP-18.1 和 BACKUP-24.1 檢查它，照 BACKUP-11.3 的寫法顯示摘要，取代資料時和匯入不同的地方見 SHARING-352.2。換機、匯出和匯入一次只進行一個（SHARING-358.2）。這裡的 requirement 說的都是「Export Data」和「Import Data」。

有共同帳本的 Scenario 裡，T 是 `2026-11-18T06:32:00Z` 的毫秒數；Taylor 的手機的裝置 ID 是 `phone-a`，別支手機是 `phone-b`；Brisbane 是 Taylor 建立、依序加入 Casey 和 Blake 的群組，在校正後的時間 T 變成共同帳本，Tokyo 是另一個群組，不是共同帳本；時間戳記的寫法和 sync 一樣，例如 `T+60000/0/phone-a`。Lunch 是 `phone-b` 新增的 Brisbane 的支出，3000 USD，除非另外說明，Casey 付款、Taylor 和 Casey 各分攤 1500，收到時間是它的時間戳記的毫秒。

全部資料也包括每個群組的還款（ledger），垃圾桶裡的也算，連同每筆還款在不在垃圾桶裡和它的最後修改時間。還款、還的人、收的人和淨額，都和 ledger、groups 的定義一樣。有還款的 Scenario 裡，「Taylor 的資料加上還款」是指 Taylor 的資料之外，Brisbane 還有一筆 `2026-11-14` Taylor 還 Casey 的 20.00 USD 的還款：Dinner 是 Casey 付、Taylor、Casey 和 Blake 分攤的 100.01 USD，Taylor 的份額是 33.34，所以 Taylor 在 Brisbane 的淨額是欠 13.34 USD。

## Requirements

### Requirement: BACKUP-1.1 點 Export Data 時產生匯出檔並打開分享畫面

WHEN 使用者在 Settings 根畫面點「Export Data」，the mobile app SHALL 把這支手機的全部資料寫成一個匯出檔，再打開分享畫面分享這個檔案；本機資料不變。

#### Scenario: 匯出

- **WHEN** 手機上是 Taylor 的資料，點「Export Data」
- **THEN** 分享畫面打開，分享的是一個匯出檔；本機資料和點之前一樣

#### Scenario: 還沒記過任何東西

- **WHEN** 第一次打開 app 就點「Export Data」
- **THEN** 分享畫面打開，分享的是一個匯出檔

### Requirement: BACKUP-2.1 匯出檔的檔名

The mobile app SHALL 把匯出檔命名為「Expenses Backup」、匯出時間的日期 `YYYY-MM-DD`、24 小時制的時和分 `HHmm`，中間各隔一個空白，副檔名是 `.sqlite`；日期和時間是裝置所在時區的。

#### Scenario: 下午

- **WHEN** 裝置在台北，現在是 `2026-11-18T06:32:00Z`，點「Export Data」
- **THEN** 檔名是 `Expenses Backup 2026-11-18 1432.sqlite`

#### Scenario: 當地還是前一天

- **WHEN** 裝置在洛杉磯，現在是 `2026-11-19T06:05:00Z`，點「Export Data」
- **THEN** 檔名是 `Expenses Backup 2026-11-18 2205.sqlite`

#### Scenario: 午夜過後

- **WHEN** 裝置在台北，現在是 `2026-11-18T16:07:00Z`，點「Export Data」
- **THEN** 檔名是 `Expenses Backup 2026-11-19 0007.sqlite`

### Requirement: BACKUP-3.1 匯出檔裡有全部資料

The mobile app SHALL 讓匯出檔是一個 SQLite 資料庫檔，本機資料的每一張表都在裡面，每一張表的每一列、每一欄都和本機資料一樣，migration 紀錄也在裡面（ADR-0020）。

#### Scenario: Taylor 的資料

- **WHEN** 手機上是 Taylor 的資料，點「Export Data」
- **THEN** 匯出檔裡有本機資料的每一張表，內容和本機資料完全一樣：四筆支出（垃圾桶裡的 Lunch 也在）和它們的付款、分攤，三個空間的分類（封存的 Travel 也在），Brisbane 和封存的 Tokyo，Brisbane 的三位成員（被移出的 Blake 也在），本機身分的三個 ID、名字「Taylor」、外觀選項 Dark、圖表類型 Bar，以及 migration 紀錄

#### Scenario: 還沒記過任何東西

- **WHEN** 第一次打開 app 就點「Export Data」
- **THEN** 匯出檔裡有本機身分、個人空間的預設分類和 migration 紀錄，和本機資料完全一樣

### Requirement: BACKUP-4.1 匯出檔是同一個時間點的資料

The mobile app SHALL 讓匯出檔的內容是本機資料在同一個時間點的樣子：匯出途中存進本機資料的一次修改，在匯出檔裡不是整個都在，就是整個都不在。

#### Scenario: 匯出途中存下一筆群組支出

- **WHEN** 匯出正在讀本機資料時，Brisbane 存下一筆 Casey 付、Taylor 和 Casey 分攤的 Taxi 30.00 USD
- **THEN** 匯出檔裡不是有 Taxi 連同它的一筆付款和兩筆分攤，就是完全沒有 Taxi、也沒有它的付款和分攤；不管這次修改落在匯出的哪一步之前都一樣

### Requirement: BACKUP-5.1 沒有網路時照常匯出

WHILE 手機沒有網路，the mobile app SHALL 照常匯出，過程中不發出任何網路請求。

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，手機上是 Taylor 的資料，點「Export Data」
- **THEN** 分享畫面打開，匯出檔的內容和本機資料完全一樣；app 沒有發出任何網路請求

### Requirement: BACKUP-6.1 分享畫面關閉後不提示，暫存檔先留著

WHEN 分享畫面關閉，不論使用者分享了檔案還是取消，the mobile app SHALL 不顯示任何提示，也不刪這次匯出的暫存檔，因為分享畫面關閉時，接手的 app 可能還沒讀完檔案；它留到 BACKUP-25.1 的時候才刪。

#### Scenario: 分享畫面還開著

- **WHEN** 點「Export Data」，分享畫面還開著
- **THEN** 交給分享畫面的檔案還在，別的 app 讀得到它

#### Scenario: 分享畫面關閉之後

- **WHEN** 點「Export Data」，在分享畫面把檔案交給別的 app，或取消，分享畫面關閉
- **THEN** 沒有提示框；交給分享畫面的檔案還在，內容沒有變

### Requirement: BACKUP-25.1 啟動時和下一次匯出時刪掉之前的暫存檔

WHEN app 啟動，或使用者點「Export Data」，the mobile app SHALL 先刪掉之前的匯出和匯入留在手機上的暫存檔，所以手機上最多只有一次匯出的暫存檔；刪不掉時照常啟動、照常匯出，不顯示提示。

#### Scenario: 再匯出一次

- **WHEN** 匯出一次，分享畫面關閉之後再點「Export Data」
- **THEN** 手機上只有第二次匯出的暫存檔

#### Scenario: 重新啟動

- **WHEN** 匯出之後關掉 app，再打開
- **THEN** 手機上沒有暫存檔

#### Scenario: 分享到一半 app 被結束

- **WHEN** 分享畫面還開著時 app 被系統結束，再打開 app
- **THEN** 手機上沒有暫存檔

#### Scenario: 匯入到一半 app 被結束

- **WHEN** 檔案選擇畫面交來的複本還在手機上時 app 被系統結束，再打開 app
- **THEN** 手機上沒有暫存檔

#### Scenario: 刪不掉

- **WHEN** 之前的暫存檔刪不掉時打開 app，再點「Export Data」
- **THEN** app 照常顯示畫面，分享畫面照常打開，沒有提示框

### Requirement: BACKUP-7.1 匯出失敗時提示，不留下暫存檔

IF 匯出檔寫不出來，或分享畫面打不開，THEN the mobile app SHALL 跳出標題「Unable to Export Data」、內容「Your data could not be exported. Please try again.」的提示框，並刪掉這次匯出的暫存檔；本機資料不變。

#### Scenario: 手機沒有空間

- **WHEN** 手機沒有空間寫暫存檔時點「Export Data」
- **THEN** 跳出這個提示框，分享畫面沒有打開，手機上沒有留下暫存檔，本機資料和點之前一樣

#### Scenario: 分享畫面打不開

- **WHEN** 匯出檔寫好了，但分享畫面打不開
- **THEN** 跳出這個提示框，手機上沒有留下暫存檔

#### Scenario: 再試一次

- **WHEN** 匯出失敗之後手機恢復正常，再點一次「Export Data」
- **THEN** 分享畫面打開，分享的是一個匯出檔

### Requirement: BACKUP-8.1 匯出中鎖住 DATA 區塊

WHILE 匯出正在進行，the mobile app SHALL 讓「Export Data」和「Import Data」兩列停用，所以點兩次只匯出一次。

#### Scenario: 分享畫面還開著

- **WHEN** 點「Export Data」，分享畫面還開著
- **THEN** 「Export Data」和「Import Data」都是停用的；分享畫面關閉之後，兩列恢復可以點

#### Scenario: 連點兩次

- **WHEN** 連點兩次「Export Data」
- **THEN** 只打開一次分享畫面，只寫了一個匯出檔

#### Scenario: 匯出失敗之後

- **WHEN** 匯出失敗，跳出「Unable to Export Data」
- **THEN** 兩列恢復可以點

### Requirement: BACKUP-9.1 (manual) 匯出檔裡沒有私鑰和群組鑰匙

The mobile app SHALL 不把這支手機的私鑰和任何一把群組鑰匙放進匯出檔；它們只存在 `expo-secure-store`（ADR-0015），匯出檔裡只有本機資料的內容和匯出時間。

#### Scenario: 已經加入共同帳本的手機

- **WHEN** 手機有裝置身分，也加入了共同帳本，點「Export Data」
- **THEN** 在匯出檔的位元組裡找不到這支手機的種子和任何一把群組鑰匙，不論是原始位元組、十六進位還是 Base64

### Requirement: BACKUP-10.1 點 Import Data 時打開檔案選擇畫面

WHEN 使用者在 Settings 根畫面點「Import Data」，the mobile app SHALL 打開檔案選擇畫面，讓使用者選任何一個檔案，使用者取消時什麼都不做。

#### Scenario: 打開

- **WHEN** 點「Import Data」
- **THEN** 檔案選擇畫面打開，還沒有任何提示框

#### Scenario: 取消

- **WHEN** 點「Import Data」，在檔案選擇畫面取消
- **THEN** 沒有提示框，本機資料和點之前一樣，停在 Settings 根畫面

### Requirement: BACKUP-26.1 檔案選擇畫面打不開或交不出檔案時提示

IF 使用者點「Import Data」之後檔案選擇畫面打不開，或它交不出使用者所選檔案的複本，THEN the mobile app SHALL 不寫入任何資料，本機資料和畫面都不變，並跳出標題「Unable to Import Data」、內容「Your data could not be imported. Your data was not changed.」的提示框。

#### Scenario: 打不開

- **WHEN** 點「Import Data」，檔案選擇畫面打不開
- **THEN** 跳出這個提示框；本機資料和點之前一樣，停在 Settings 根畫面，「Export Data」和「Import Data」恢復可以點

#### Scenario: 交不出複本

- **WHEN** 點「Import Data」並選了 Taylor 的資料的匯出檔，但檔案選擇畫面交不出它的複本，例如手機沒有空間放複本
- **THEN** 跳出這個提示框，沒有確認框，本機資料不變

#### Scenario: 再試一次

- **WHEN** 檔案選擇畫面恢復正常之後，再點「Import Data」並選同一個匯出檔
- **THEN** 跳出「Replace All Data?」

### Requirement: BACKUP-11.3 寫入之前顯示摘要並確認

WHEN 使用者選了一個可以匯入的匯出檔，而它沒有被 BACKUP-28.1 擋下，the mobile app SHALL 在寫入任何資料之前跳出確認框：標題「Replace All Data?」，內容「This file was exported on <匯出時間> and has <群組數> and <支出數>. Importing it replaces all the data on this phone. This cannot be undone.」，選項是「Cancel」和破壞性的「Replace」。匯出時間是手機地區的日期格式（LEDGER-30.2）的日期、「at」、和英文加手機的地區所用的短時間格式的時和分，手機回報不出地區或平台沒有這個地區的英文格式時只用英文，都以裝置所在的時區顯示；群組數是匯出檔裡的群組有幾個，封存的也算，寫成「1 group」或「2 groups」；支出數是匯出檔裡個人和群組的支出有幾筆，垃圾桶裡的不算，寫成「1 expense」或「2 expenses」，0 也用複數。IF 匯入會讓這支手機還沒送出的變更不見，THEN the mobile app SHALL 在內容後面空一行，再接一段：不見的是一個時，「1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again.」；其他時候，「<個數> changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.」。會不見的有兩種，個數是兩種加起來的。一種是這支手機在裡面的共同帳本的待上傳事件裡，事件 ID 不是匯出檔的待上傳事件的那些：匯出檔裡的那些跟著匯入回來，之後照常上傳（BACKUP-13.3）。另一種是群組還沒有整筆的還款，垃圾桶裡的也算，匯出檔沒有存著同一筆的：一筆算一個。群組還沒有整筆的還款，是共同帳本或唯讀副本存著、本機資料沒有它的刪除紀錄，而且日期、金額那一組和在不在垃圾桶裡這三個單位裡，至少有一個是群組還沒有的還款。群組還沒有的單位有兩種：本機資料沒替這筆還款記著的單位（sync 的 SYNC-427.2 說的紀錄還缺單位，沒有紀錄的還款三個都是）；和記著、卻只有這支手機待上傳的事件寫過的單位，也就是寫過它的事件每一個都還在待上傳的事件裡，它也不來自收到的事件、快照或群組變成共同帳本的時候（SYNC-420.1）。唯讀副本裡，這樣的還款每一筆都算，不管指著它的待上傳事件有幾個：沒送出過的（sharing 的 SHARING-226.4），沒有紀錄也沒有事件的，和只送出一部分單位的，例如只記在這支手機上的還款改了金額，改金額的事件送出了，其他單位還沒寫成事件，或寫成的事件（SYNC-427.2）還沒送出，這支手機就不在群組裡了（事件一批一批上傳，SYNC-76.1）。這支手機再加入那個群組時，這些還款都留著，群組還沒有的單位之後送給其他成員（ledger 的 LEDGER-354.4、sharing 的 SHARING-289.6）；匯入把它們連同副本換掉（BACKUP-13.3），它們就不在了，所以先說。三個單位群組都有的還款不算，這支手機對它還有沒送出的修改、刪除或還原也一樣：再加入時它照群組的（LEDGER-354.4）。唯讀副本的待上傳事件本來就送不出去，再加入時也不留著（SHARING-226.4），都不算：指著群組還沒有整筆的還款的那些，算的是那筆還款。這支手機在裡面的共同帳本裡，這樣的還款只算沒有待上傳事件指著的，例如還款還不同步的 app 留下、還沒有紀錄的：下一次同步下載做完之後才替它寫事件送出（SYNC-427.2），匯入之後它就不在了；有待上傳事件指著的，算的是那些事件，照第一種，不再多算一個。匯出檔存著同一筆，是指匯出檔裡群組 ID 相同的群組有 ID 相同的還款，還的人、收的人、金額、幣別、日期和在不在垃圾桶裡都相同：它跟著匯入回來。IF 會不見的全是唯讀副本的還款，THEN the mobile app SHALL 讓那一段只有第一句：一個時「1 change in your shared groups hasn't been sent yet and will be lost.」，其他時候「<個數> changes in your shared groups haven't been sent yet and will be lost.」，沒有「To send it first」或「To send them first」那一句：唯讀副本不同步（sync 的 SYNC-302.1），連上網路再打開 app 也送不出它們。會不見的有任何一個是共同帳本的事件或還款時，那一段兩句都有，個數是全部加起來的，唯讀副本的還款也在內。匯入不替使用者同步：它不連任何伺服器。

#### Scenario: Taylor 的資料

- **WHEN** 手機第一個偏好的語言和地區是英文（美國），裝置在台北；選了 `2026-11-18T06:32:00Z` 匯出的 Taylor 的資料
- **THEN** 跳出「Replace All Data?」，內容是「This file was exported on Nov 18, 2026 at 2:32 PM and has 2 groups and 3 expenses. Importing it replaces all the data on this phone. This cannot be undone.」，選項是 Cancel 和破壞性的 Replace；本機資料還沒有任何改變

#### Scenario: 手機的語言不是英文

- **WHEN** 手機第一個偏好的語言和地區是繁體中文（澳洲），裝置在台北，選了同一個匯出檔
- **THEN** 內容裡的匯出時間是「18 Nov 2026 at 2:32 pm」

#### Scenario: 手機回報不出地區

- **WHEN** 手機第一個偏好的語言是日文，沒有地區，裝置在台北，選了同一個匯出檔
- **THEN** 內容裡的匯出時間是「Nov 18, 2026 at 2:32 PM」，不是日文的寫法

#### Scenario: 裝置在別的時區

- **WHEN** 手機是英文（美國），裝置在洛杉磯，選了同一個匯出檔
- **THEN** 內容裡的匯出時間是「Nov 17, 2026 at 10:32 PM」

#### Scenario: 有還沒送出的變更

- **WHEN** Taylor 的手機匯出之後把 Brisbane 改名為「Brissie」，這個事件還沒上傳；選自己剛才的匯出檔
- **THEN** 內容是原本那一段、空一行，和「1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again.」

#### Scenario: 三個還沒送出的變更

- **WHEN** 匯出之後改名三次，三個事件都還沒上傳；選自己剛才的匯出檔
- **THEN** 第二段是「3 changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.」

#### Scenario: 匯出檔裡也有的不算

- **WHEN** Taylor 的手機把 Brisbane 改名為「Brissie」之後才匯出，這個事件一直沒上傳；選這個匯出檔
- **THEN** 內容只有原本那一段

#### Scenario: 唯讀副本的不算

- **WHEN** Brisbane 是唯讀副本，有一個待上傳的事件，是改群組名稱的；選 Taylor 的資料的匯出檔
- **THEN** 內容只有原本那一段

#### Scenario: 唯讀副本裡沒送出過的還款

- **WHEN** Taylor 的手機沒有網路時在共同帳本 Brisbane 記下 Taylor 還 Casey 的 20.00 USD，記下它的事件還沒上傳，Brisbane 就成為唯讀副本；選 Taylor 的資料的匯出檔，裡面沒有這筆還款
- **THEN** 內容是原本那一段、空一行，和「1 change in your shared groups hasn't been sent yet and will be lost.」，後面沒有「To send it first」那一句

#### Scenario: 改過、刪過的還款也只算一個

- **WHEN** 同上，但那筆還款記下之後又把金額改成 25.00，另外記下一筆 Blake 還 Taylor 的 5.00 USD 再刪除它，四個事件都還沒上傳；選同一個匯出檔
- **THEN** 第二段是「2 changes in your shared groups haven't been sent yet and will be lost.」

#### Scenario: 每個單位都改過的還款

- **WHEN** 同上那筆 20.00 USD 的還款，記下之後把金額改成 25.00，再把日期改成 11 月 15 日，然後刪除它，四個事件都還沒上傳：三個單位最後都是改它們的事件寫的，那些事件都接著記下它的事件，沒有一個單位還是記下它的事件寫的；Brisbane 就成為唯讀副本，選同一個匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 沒有紀錄也沒有事件的還款

- **WHEN** 唯讀副本 Brisbane 存著一筆 Taylor 還 Casey 的 20.00 USD，本機資料沒有它的紀錄，也沒有指著它的待上傳事件，像還款還不同步的 app 留下的；選同一個匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 紀錄只有待上傳的事件寫下的單位

- **WHEN** Brisbane 還是共同帳本時存著那筆沒有紀錄的還款，把金額改成 25.00，這個事件還沒上傳，紀錄只有金額那一組，Brisbane 就成為唯讀副本；選同一個匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 只送出一部分單位，紀錄還缺單位

- **WHEN** 同上，但改金額的事件上傳了，日期和在不在垃圾桶裡還沒寫成事件，Brisbane 就成為唯讀副本，沒有待上傳的事件；選同一個匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 只送出一部分單位，紀錄三個單位到齊

- **WHEN** 同上，但成為唯讀副本之前又把日期改成 11 月 15 日、再刪除這筆還款，這兩個事件還沒上傳：紀錄三個單位到齊，群組只有金額那一組；選同一個匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 群組已經有的還款不算

- **WHEN** Brisbane 還是共同帳本時，那筆 20.00 USD 的還款記下它的事件上傳了；之後把金額改成 25.00，這個事件還沒上傳，Brisbane 就成為唯讀副本；選同一個匯出檔
- **THEN** 內容只有原本那一段

#### Scenario: 匯出檔也存著那筆還款

- **WHEN** Taylor 的手機的唯讀副本 Brisbane 存著那筆沒送出過的 20.00 USD 的還款，這時匯出；選自己剛才的匯出檔
- **THEN** 內容只有原本那一段

#### Scenario: 匯出之後改了那筆還款

- **WHEN** Taylor 的手機沒有網路時在 Brisbane 記下那筆 Taylor 還 Casey、11 月 14 日的 20.00 USD 的還款，匯出，再改它：金額改成 25.00；或日期改成 11 月 15 日；或還的人改成 Blake；或收的人改成 Blake；或幣別改成 EUR；或刪除它。事件都還沒上傳，Brisbane 就成為唯讀副本；選自己剛才的匯出檔
- **THEN** 每一種的第二段都是「1 change in your shared groups hasn't been sent yet and will be lost.」

#### Scenario: 兩筆一樣的還款，匯出檔只存著一筆

- **WHEN** Taylor 的手機沒有網路時在 Brisbane 記下那筆 Taylor 還 Casey、11 月 14 日的 20.00 USD 的還款，匯出，再記下一筆一樣的：還的人、收的人、金額、幣別和日期都相同，只有 ID 不同（ledger 的 LEDGER-344.1）。事件都還沒上傳，Brisbane 就成為唯讀副本；選自己剛才的匯出檔
- **THEN** 第二段是「1 change in your shared groups hasn't been sent yet and will be lost.」：匯出檔存著的只有第一筆

#### Scenario: 唯讀副本的還款和共同帳本的事件都有

- **WHEN** Taylor 的手機的唯讀副本 Brisbane 和唯讀副本 Paris 各存著一筆沒送出過的還款；它在裡面的共同帳本 Tokyo 沒有網路時記下一筆還款，記下它的事件還沒上傳；選一個匯出檔，裡面三個群組都是這支手機的共同帳本，沒有這三筆還款，也沒有那個事件
- **THEN** 第二段是「3 changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.」：Tokyo 的那筆算的是它的事件，只算一次

#### Scenario: 共同帳本裡還沒有事件的還款

- **WHEN** Taylor 的手機在裡面的共同帳本 Brisbane 存著一筆沒有紀錄的還款，沒有指著它的待上傳事件，像還款還不同步的 app 留下、還沒同步過的；或它的紀錄只有金額那一組，改金額的事件上傳了，其他單位還沒寫成事件；選一個較早的自己的匯出檔，裡面沒有這筆還款
- **THEN** 兩種的第二段都是「1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again.」

#### Scenario: 共同帳本裡還沒有事件的還款，匯出檔也存著

- **WHEN** 同上那筆沒有紀錄的還款，這時匯出；選自己剛才的匯出檔
- **THEN** 內容只有原本那一段

#### Scenario: 看到之後按 Replace

- **WHEN** 唯讀副本裡沒送出過的還款那個 Scenario 的確認框跳出之後，按「Replace」
- **THEN** 本機資料是匯出檔的內容，沒有那筆還款（BACKUP-13.3）

#### Scenario: 看到之後按 Cancel

- **WHEN** 同一個確認框跳出之後，按「Cancel」
- **THEN** 那筆還款還在，內容和在不在垃圾桶裡都不變，記下它的事件仍在待上傳的事件裡，Brisbane 仍是唯讀副本（BACKUP-12.1）

#### Scenario: 一個群組和一筆支出

- **WHEN** 匯出檔裡只有一個群組和一筆不在垃圾桶裡的支出
- **THEN** 內容寫的是「has 1 group and 1 expense」

#### Scenario: 沒有群組也沒有支出

- **WHEN** 匯出檔是第一次打開 app 就匯出的
- **THEN** 內容寫的是「has 0 groups and 0 expenses」

### Requirement: BACKUP-12.1 按 Cancel 時不匯入

WHEN 使用者在確認框按「Cancel」，the mobile app SHALL 不寫入任何資料，本機資料和畫面都不變。

#### Scenario: 取消

- **WHEN** 手機上有名字「Sam」和個人支出 Bus，選了 Taylor 的資料的匯出檔，在確認框按「Cancel」
- **THEN** 本機資料和選檔案之前一樣，仍停在 Settings 根畫面，名字欄位仍是「Sam」，沒有再跳出提示框

### Requirement: BACKUP-13.3 按 Replace 時用匯出檔的內容取代全部資料

WHEN 使用者在確認框按「Replace」，the mobile app SHALL 在一個 transaction 裡把本機資料的全部內容換成匯出檔的內容：換完之後，除了手機看過的最新時間戳記（BACKUP-27.1），和授權失效的手機上共同帳本成為唯讀副本這件事（BACKUP-29.1），本機資料的每一張表都和匯出時的本機資料一樣，原本在這支手機上、匯出檔裡沒有的資料都不在了，本機身分也是匯出檔裡的那一個。同步資料也在內，所以匯入之後：匯出檔裡的共同帳本是共同帳本，其中的唯讀副本仍是唯讀副本、原因不變，其他群組都不是；每筆紀錄每個單位的值和時間戳記、刪除紀錄、待上傳的事件連同它們的事件 ID 和順序、不套用的事件留下的紀錄，都是匯出檔裡的；匯出之後才寫下的待上傳事件，和匯出之後的其他修改一樣不在了。

#### Scenario: 新手機

- **WHEN** 在一支第一次打開 app 的手機上，選了 Taylor 的資料的匯出檔並按「Replace」
- **THEN** 這支手機的本機資料和 Taylor 的手機匯出時完全一樣，本機身分的三個 ID 也一樣；原本新手機自己的本機身分和預設分類都不在了

#### Scenario: 手機上原本有資料

- **WHEN** 手機上有名字「Sam」、群組 Osaka、個人支出 Bus 和垃圾桶裡的 Tea，選了 Taylor 的資料的匯出檔並按「Replace」
- **THEN** 本機資料和 Taylor 的手機匯出時完全一樣，沒有 Sam、Osaka、Bus 和 Tea

#### Scenario: 匯出之後又改了資料

- **WHEN** Taylor 的手機匯出之後，又新增支出 Taxi、把 Brisbane 改名為「Sydney」，再選自己匯出的檔案並按「Replace」
- **THEN** 本機資料回到匯出時的樣子：沒有 Taxi，群組叫 Brisbane

#### Scenario: 同一個檔案匯入兩次

- **WHEN** 匯入 Taylor 的資料的匯出檔之後，再匯入同一個檔案一次
- **THEN** 本機資料和第一次匯入之後完全一樣

#### Scenario: 匯入之後再匯出

- **WHEN** 新手機匯入 Taylor 的資料的匯出檔之後，點「Export Data」
- **THEN** 新的匯出檔裡，本機資料的每一張表都和原本的匯出檔一樣

#### Scenario: 匯入自己之前的匯出檔，手機上有共同帳本

- **WHEN** Taylor 的手機把 Brisbane 改名為「Brissie」，套用了 Lunch 的第一個事件和一個標題是空字串、所以不套用的事件，然後匯出；之後再把群組改名為「Sydney」、又套用一個不套用的事件，再匯入自己剛才的匯出檔
- **THEN** 待上傳的事件只有改名為「Brissie」的那一個，事件 ID 和匯出時一樣；不套用的事件留下的紀錄只有匯出時的那一筆；群組叫 Brissie，Lunch 還在；之後替 Tokyo 改名不寫事件，替 Brissie 改名寫出一個事件，名稱根據的版本是改名為「Brissie」那個事件的時間戳記

#### Scenario: 重裝之後匯入自己的匯出檔

- **WHEN** Taylor 的手機重裝了 app，本機資料是新的，secure store 裡它的 seed 和 Brisbane 的群組鑰匙都還在；它匯入上面那個匯出檔，再替 Brissie 改名
- **THEN** 匯入之後這支手機待上傳的事件、不套用的事件留下的紀錄都和匯出時一樣；改名寫出的事件屬於 Brisbane 的群組 ID，時間戳記的裝置 ID 是 `phone-a`，名稱根據的版本是改名為「Brissie」那個事件的時間戳記

#### Scenario: 匯出檔裡的唯讀副本

- **WHEN** Taylor 的手機上 Brisbane 成為唯讀副本、原因是不是成員之後匯出；再匯入這個匯出檔
- **THEN** Brisbane 仍是唯讀副本，原因是不是成員

#### Scenario: 照百分比分的支出

- **WHEN** 名字是「Taylor」的手機上，Brisbane 有一筆 Casey 付款、存成 By percentage、Taylor 70、Casey 30 的 100.01 USD 的 Lunch；在一支第一次打開 app 的手機上選它的匯出檔並按「Replace」
- **THEN** 新手機的本機資料和匯出時完全一樣，Lunch 的分攤依序是 Taylor 7001、Casey 3000，它的 Edit Expense 是「Split between, 2 people」和「Split, By percentage」，欄位是「70」和「30」

#### Scenario: By amount 的支出

- **WHEN** 名字是「Taylor」的手機上，Brisbane 有三筆 Casey 付款、分給 Taylor、Casey 和 Blake 的 100.01 USD 的支出，都存成 By amount、Taylor 20、Casey 10：Lunch 的 Left over 是 Shared equally、由 Casey 和 Blake 分，Tea 的是 By percentage、50、30 和 20，Cake 的是 In proportion；在一支第一次打開 app 的手機上選它的匯出檔並按「Replace」
- **THEN** 新手機的本機資料和匯出時完全一樣；三筆的 Edit Expense 都是「Split, By amount」，欄位依序是「20.00」、「10.00」和空的；Lunch 是「Left over $70.01, Shared equally」和「Between, 2 people」，Tea 是「Left over $70.01, By percentage」，Left over 的百分比欄位是「50」、「30」和「20」，Cake 是「Left over $70.01, In proportion」

#### Scenario: By item 的支出

- **WHEN** 名字是「Taylor」的手機上，Brisbane 有一筆 Casey 付款、分給 Taylor、Casey 和 Blake、存成 By item 的 100.01 USD 的 Lunch：「Wine」30.01 給 Taylor 和 Casey，另一個沒有名稱的 12 給每一位，Left over 是 In proportion；在一支第一次打開 app 的手機上選它的匯出檔並按「Replace」
- **THEN** 新手機的本機資料和匯出時完全一樣；Lunch 的分攤依序是 Taylor 4525、Casey 4524、Blake 952；它的 Edit Expense 是「Split, By item」，第一個品項是「Wine」、「30.01」和「For, Taylor (You) and Casey」，第二個的名稱欄位是空的，金額是「12.00」，是「For, Everyone」，是「Left over $58.00, In proportion」；它的明細在「By item」下面依序是「Wine」、「Taylor (You), Casey」、「$30.01」、「Item 2」、「Everyone」、「$12.00」、「Left over $58.00」和「In proportion」

#### Scenario: iPhone 和 Android 之間

- **WHEN** 一支 Android 手機匯入 iPhone 匯出、Coffee run 的店家是 Starbucks Taipei 101（有地址和位置）的帳本；或一支手機匯入 Android 匯出、Snack 的店家是只有店名的 Night market stall 的帳本
- **THEN** 匯入之後 Coffee run 的店名、地址和位置都和匯出時一樣，Android 的明細顯示它（ledger 的 LEDGER-276.1）；Snack 的店家只有店名 Night market stall

### Requirement: BACKUP-27.1 匯入不讓手機看過的最新時間戳記倒退

WHEN 使用者在確認框按「Replace」，the mobile app SHALL 在寫入匯出檔內容的同一個 transaction 裡，讓手機看過的最新時間戳記（SYNC-15.1）是匯出檔裡的和這支手機匯入之前的兩個裡比較晚的那一個（SYNC-1.1）；只有一邊有就用那一個，兩邊都沒有就沒有。所以匯入之後新修改的時間戳記（SYNC-2.1），比這支手機匯入之前寫過和看過的時間戳記都晚，也比匯出檔記著的看過的最新時間戳記晚。

#### Scenario: 匯入自己之前的匯出檔

- **WHEN** Taylor 的手機在校正後的時間 T+60000 匯出；之後套用時間戳記是 `T+360000/0/phone-b` 的 Lunch 的第一個事件，再把 Brisbane 改名為「Brissie」，這個事件的時間戳記是 `T+360000/1/phone-a`；然後匯入自己剛才的匯出檔，在校正後的時間 T+120000 把 Brisbane 改名為「Sydney」
- **THEN** 這個事件的時間戳記是 `T+360000/2/phone-a`，不是 `T+120000/0/phone-a`；名稱根據的版本是匯出檔裡的，毫秒是 T；待上傳的事件只有這一個

#### Scenario: 匯出檔裡的比較晚

- **WHEN** Taylor 的手機套用時間戳記是 `T+360000/0/phone-b` 的 Lunch 的第一個事件之後才匯出；它重裝了 app，本機資料是新的，secure store 裡它的 seed 和 Brisbane 的群組鑰匙都還在；它匯入這個匯出檔，在校正後的時間 T+120000 把 Brisbane 改名為「Sydney」
- **THEN** 這個事件的時間戳記是 `T+360000/1/phone-a`

#### Scenario: 匯出檔沒有共同帳本

- **WHEN** Taylor 的手機寫過時間戳記 `T+360000/1/phone-a` 的事件之後，Brisbane 成為唯讀副本；它匯入 Taylor 的資料的匯出檔，它沒有共同帳本；在校正後的時間 T+120000，Brisbane 變成共同帳本，裝置 ID 是 `phone-a`，再把它改名為「Sydney」
- **THEN** 這個事件的時間戳記和名稱根據的版本，毫秒都是 T+360000

#### Scenario: 兩邊都沒有

- **WHEN** 沒有共同帳本的手機匯入 Taylor 的資料的匯出檔，在校正後的時間 T+120000，Brisbane 變成共同帳本，再把它改名為「Sydney」
- **THEN** 這個事件的時間戳記和名稱根據的版本，毫秒都是 T+120000

### Requirement: BACKUP-28.1 匯入之後這支手機在裡面的共同帳本會不見時，不能匯入

IF 使用者選了一個可以匯入的匯出檔，而這支手機在裡面的共同帳本有任何一個，在匯出檔裡不是這支手機的共同帳本，THEN the mobile app SHALL 不跳出確認框，不寫入任何資料，本機資料和畫面都不變，並跳出標題「Leave Shared Groups First」的提示框。內容在這樣的共同帳本只有一個時是「This phone is still a member of <名稱>, and this file would remove that group from it. Leave the group first, then import the file again.」；有幾個時是「This phone is still a member of <名稱>, and this file would remove those groups from it. Leave them first, then import the file again.」，名稱依它們在這支手機上建立的先後，兩個時用「 and 」連接，三個以上時前面的用「, 」隔開、最後兩個用「 and 」連接。在匯出檔裡是這支手機的共同帳本，是指匯出檔的同步資料把同一個群組 ID 記成共同帳本，它在匯出檔裡不是唯讀副本，這支手機在裡面用的裝置 ID 也和本機資料裡的一樣。有一種情況另外不算：secure store 裡有這支手機現在替它記著的鑰匙世代的群組鑰匙（sync 的 SYNC-94.1），卻沒有匯出檔替它記著的那個鑰匙世代的那一把。這支手機連現在的那一把都沒有時，或 secure store 讀不了時（sharing 的 SHARING-30.1），不看這一項。不能用的檔案和比 app 新的匯出檔先照 BACKUP-15.1 和 BACKUP-17.1 處理。

不擋的話，匯入之後本機資料裡沒有那個共同帳本，或它成了唯讀副本，API 卻還把這支手機當成它的成員手機：別的成員看到一支不再同步的手機，要有人把它移除；這支手機之後用邀請連結再加入時，API 說它已經是成員（SHARING-222.1）。匯出檔是這支手機上一次在那個群組裡時留下的——它離開過，又被同意回來——也擋：那時的群組鑰匙在它成為唯讀副本時刪掉了（SYNC-302.1），匯入之後它解不開下載的事件，也沒有鑰匙可以上傳（SYNC-95.1），API 沒有接得上的 box（sharing 的 SHARING-279.1），兩邊都停住，畫面上卻沒有任何說明。使用者先退出那個群組（groups 的 GROUPS-152.2），它成為唯讀副本，就可以匯入。這支手機自己的匯出檔，裡面那些共同帳本都還是它的，照常匯入，之後接著同步（SYNC-92.2）。

#### Scenario: 加入之前的匯出檔

- **WHEN** Taylor 的手機匯出之後，Tokyo 也變成共同帳本；選自己剛才的匯出檔
- **THEN** 沒有跳出「Replace All Data?」；跳出「Leave Shared Groups First」，內容是「This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again.」；本機資料和之前完全一樣

#### Scenario: 別支手機的匯出檔

- **WHEN** 一支手機有自己的共同帳本 Osaka，裝置 ID 是 `phone-s`；選 Taylor 的手機的匯出檔，裡面沒有 Osaka
- **THEN** 跳出「Leave Shared Groups First」，內容說的是 Osaka

#### Scenario: 同一個群組，別支手機

- **WHEN** Casey 的手機在 Brisbane 裡，裝置 ID 是 `phone-b`；選 Taylor 的手機的匯出檔，裡面 Brisbane 是共同帳本，裝置 ID 是 `phone-a`
- **THEN** 跳出「Leave Shared Groups First」，內容說的是 Brisbane

#### Scenario: 匯出檔裡它是唯讀副本

- **WHEN** Taylor 的手機在 Brisbane 成為唯讀副本時匯出，之後它又在 Brisbane 裡；選那個匯出檔
- **THEN** 跳出「Leave Shared Groups First」，內容說的是 Brisbane

#### Scenario: 幾個群組

- **WHEN** 這支手機依序建立了 Osaka、Kyoto 和 Nara，都是它在裡面的共同帳本；選一個裡面都沒有它們的匯出檔；或只有 Osaka 和 Nara 是
- **THEN** 內容分別是「This phone is still a member of Osaka, Kyoto and Nara, and this file would remove those groups from it. Leave them first, then import the file again.」和「This phone is still a member of Osaka and Nara, and this file would remove those groups from it. Leave them first, then import the file again.」

#### Scenario: 自己的匯出檔

- **WHEN** Taylor 的手機在 Brisbane 裡，匯出之後又改了資料；選自己剛才的匯出檔
- **THEN** 跳出「Replace All Data?」

#### Scenario: 上一次在群組裡時的匯出檔

- **WHEN** Taylor 的手機在 Brisbane 的鑰匙世代是 1 時匯出；之後它離開、又被同意回來，現在替 Brisbane 記著的鑰匙世代是 2，secure store 裡有鑰匙世代 2 的群組鑰匙，沒有鑰匙世代 1 的；選那個匯出檔
- **THEN** 跳出「Leave Shared Groups First」，內容說的是 Brisbane；本機資料和之前完全一樣

#### Scenario: 換鑰匙之前的匯出檔，鑰匙都還在

- **WHEN** Taylor 的手機在 Brisbane 的鑰匙世代是 1 時匯出；之後群組換了鑰匙，它一直在裡面，secure store 裡有鑰匙世代 1 和 2 的群組鑰匙；選那個匯出檔
- **THEN** 跳出「Replace All Data?」

#### Scenario: 唯讀副本不擋

- **WHEN** 這支手機的 Osaka 是唯讀副本，它沒有別的共同帳本；選 Taylor 的手機的匯出檔
- **THEN** 跳出「Replace All Data?」

### Requirement: BACKUP-29.1 匯入之後授權失效的手機上，匯出檔裡的共同帳本是唯讀副本

WHEN 使用者在確認框按「Replace」，而匯入之後這支手機授權失效，也就是匯出檔有裝置身分的紀錄，它的裝置 ID 在這支手機的 secure store 裡沒有 seed（SHARING-29.1），the mobile app SHALL 在寫入匯出檔內容的同一個 transaction 裡，把匯出檔裡每個共同帳本記成唯讀副本，原因是授權失效（sync 的 SYNC-301.1、SYNC-302.1）；匯出檔裡已經是唯讀副本的，原因不變。所以匯入一完成，它們就只能看（groups 的 GROUPS-155.5、GROUPS-156.2），不等下一次同步：別支手機的匯出檔在這支手機上同步不了，中間寫下的變更永遠送不出去。它們待上傳的事件照匯出檔留著，不上傳。IF 這時 secure store 讀不了（SHARING-30.1），THEN the mobile app SHALL 照常匯入，不把共同帳本記成唯讀副本；之後的同步照 SYNC-301.1。WHILE 匯入之後這支手機不是授權失效——匯出檔沒有裝置身分的紀錄，或它的 seed 在這支手機的 secure store 裡——匯出檔裡的共同帳本 SHALL 照匯出檔，不因為匯入而成為唯讀副本：這支手機自己的匯出檔是這樣，它接著同步（SYNC-92.2），API 說它不是成員時才成為唯讀副本（SYNC-300.1）。

#### Scenario: 別支手機的匯出檔

- **WHEN** Taylor 的手機的匯出檔裡 Brisbane 是共同帳本，有一個待上傳的事件；一支第一次打開 app 的手機匯入它
- **THEN** 匯入完成時 Brisbane 是唯讀副本，原因是授權失效；它的畫面的橫幅是「This phone can't sync this group anymore. This copy is read-only and won't update.」，下面是「1 change made on this phone was never sent to the group.」；那個待上傳的事件還在；app 沒有發出任何網路請求

#### Scenario: 自己的匯出檔

- **WHEN** Taylor 的手機重裝了 app，secure store 裡它的 seed 還在；它匯入自己的匯出檔
- **THEN** Brisbane 不是唯讀副本，它的畫面有「Add expense」

#### Scenario: 匯出檔裡已經是唯讀副本

- **WHEN** 匯出檔裡 Brisbane 是唯讀副本，原因是不是成員，Tokyo 是共同帳本；一支第一次打開 app 的手機匯入它
- **THEN** Brisbane 的原因仍是不是成員；Tokyo 是唯讀副本，原因是授權失效

#### Scenario: secure store 讀不了

- **WHEN** 讀 secure store 時它回報錯誤，一支手機匯入 Taylor 的手機的匯出檔
- **THEN** 匯入完成，Brisbane 不是唯讀副本

### Requirement: BACKUP-14.1 匯入完成後回到 app 載入後的樣子，顯示匯入的資料

WHEN 匯入完成，the mobile app SHALL 不必重新啟動就回到 app 載入後的樣子（SHELL-6.1）：選中 Expenses 分頁，每個分頁只剩根畫面，沒有蓋在上面的表單；每個畫面顯示的都是匯入的資料，app 用的本機身分、名字、外觀和 Insights 的圖表類型也立即是匯入的；不顯示完成的提示。

#### Scenario: 匯入 Taylor 的資料

- **WHEN** 在名字是「Sam」、有個人支出 Bus 的手機上，從 Settings 匯入 Taylor 的資料的匯出檔
- **THEN** 選中的是 Expenses 分頁，支出清單有 Coffee run、Train 和 Dinner，沒有 Bus；Groups 分頁列出 Brisbane；Settings 根畫面的名字欄位是「Taylor」，Archived Groups 是「1」，Trash 是「1」；確認框之後沒有再跳出任何提示框

#### Scenario: 本機身分

- **WHEN** 匯入完成
- **THEN** app 裡讀取本機身分的地方，立即拿到匯出檔裡的三個 ID 和名字「Taylor」，圖表類型是 Bar

#### Scenario: 外觀

- **WHEN** 手機是淺色模式、外觀選項是 System，匯入外觀選項是 Dark 的 Taylor 的資料
- **THEN** app 立即變成深色，app 用的外觀選項是 Dark

#### Scenario: 匯入前推入了別的畫面

- **WHEN** 匯入前在 Groups 分頁打開了群組 Osaka 的畫面，再到 Settings 匯入 Taylor 的資料
- **THEN** Groups 分頁只剩根畫面，列出 Brisbane

### Requirement: BACKUP-15.1 不能用的檔案不寫入

IF 使用者選的檔案不能用，THEN the mobile app SHALL 不寫入任何資料，本機資料和畫面都不變，並跳出標題「Unable to Import Data」、內容「This file is damaged or was not exported by this app. Your data was not changed.」的提示框。檔案不能用，是指它符合下面任何一項：不是 SQLite 資料庫檔；不完整或損壞；沒有 migration 紀錄，或它的 migration 紀錄和 app 的 migration 清單開頭對不上；裡面有 BACKUP-24.1 不允許的東西；沒有匯出時間，或匯出時間不是一個有效的時刻；內容違反 BACKUP-16.7 的規則，或還款違反 BACKUP-31.1 的規則。沒有損壞、版本比 app 新的匯出檔不算在這裡，照 BACKUP-17.1 處理。開發版也一樣，不會因為 migration 對不上就刪掉本機資料（SHELL-5.1）。

#### Scenario: 不是資料庫

- **WHEN** 選了一個空檔案、一個純文字檔，或一張照片
- **THEN** 跳出這個提示框，本機資料和選檔案之前一樣，沒有確認框

#### Scenario: 只有前半

- **WHEN** 選了一個只剩前半的匯出檔
- **THEN** 跳出這個提示框，本機資料不變

#### Scenario: 中間壞了

- **WHEN** 選了一個中間一段位元組被蓋掉的匯出檔
- **THEN** 跳出這個提示框，本機資料不變

#### Scenario: 別的資料庫

- **WHEN** 選了一個別的程式做的 SQLite 資料庫檔，或一個 migration 紀錄的內容和 app 的不同的資料庫檔
- **THEN** 跳出這個提示框，本機資料不變

#### Scenario: 沒有匯出時間

- **WHEN** 選了一個直接從手機複製出來的本機資料庫檔，它的 migration 紀錄和 app 的一樣，但沒有匯出時間；或一個匯出時間被刪掉的匯出檔
- **THEN** 跳出這個提示框，本機資料不變

#### Scenario: 匯出時間不是時刻

- **WHEN** 選了一個匯出檔，它記的匯出時間被改成不是時刻的值，例如文字「not a time」
- **THEN** 跳出這個提示框，本機資料不變

#### Scenario: 開發版

- **WHEN** 在開發版選了一個 migration 紀錄對不上的資料庫檔
- **THEN** 跳出這個提示框，本機資料不變

### Requirement: BACKUP-24.1 匯出檔裡只能有預期的表和索引

IF 使用者選的資料庫檔裡，除了 app 的 migration 建出來的表和索引、以及匯出檔記匯出時間的那一張表之外還有別的東西，或其中一張表、一個索引的定義和 migration 建出來的不一樣，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。別的東西是指任何 view、任何 trigger、多出來的表和多出來的索引；定義包括欄位、型別、預設值和限制。版本比 app 舊的匯出檔，view 和 trigger 在升級之前就不能有，表和索引是拿升級之後的和 migration 建出來的比（BACKUP-18.1）；版本比 app 新的匯出檔不照這一條檢查（BACKUP-17.1）。

#### Scenario: 多了一個 trigger

- **WHEN** 選了一個匯出檔，它的資料和 migration 紀錄都沒有問題，但多了一個會在寫入 expenses 時刪掉所有分類的 trigger
- **THEN** 跳出「Unable to Import Data」，沒有確認框，本機資料不變

#### Scenario: 有 view

- **WHEN** 選了一個多了一個 view 的匯出檔；或一個有一張表被換成同名 view 的匯出檔
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 多了一張表或一個索引

- **WHEN** 選了一個多了一張表 `notes` 的匯出檔；或一個在 expenses 上多了一個索引的匯出檔
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 表的定義不一樣

- **WHEN** 選了一個匯出檔，它的 expenses 少了 `note` 欄位，或多了一個欄位；或它的 groups 沒有了 `archived` 只能是 0 或 1 的限制
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 比 app 舊的匯出檔

- **WHEN** 選了一個版本比 app 舊、多了一個 trigger 的匯出檔
- **THEN** 跳出「Unable to Import Data」，本機資料不變

### Requirement: BACKUP-16.7 內容違反規則的匯出檔不寫入

IF 匯出檔的內容違反規則，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。還款的規則見 BACKUP-31.1，存著的分法是 By amount 的支出另外有 BACKUP-35.2 的規則，By item 的有 BACKUP-44.2 的，支出和還款自己的 ID 有 BACKUP-46.2 的，每個分類的 ID 有 BACKUP-49.2 的，每個群組和每位成員的 ID 有 BACKUP-50.1 的，本機身分的使用者 ID 有 BACKUP-51.1 的，群組的支出存著的分法裡的人和共同帳本的事件從本機資料拿的其他 ID 有 BACKUP-52.2 的，共同帳本存著的紀錄的 ID 和時間戳記有 BACKUP-48.3 的，每個欄位存著的值的型別有 BACKUP-53.2 的，名稱、標題和備註裡的控制字元有 BACKUP-54.1 的，共同帳本存著的紀錄裡群組和成員的 ID 和文字有 BACKUP-55.1 的；其他內容的規則只有這些：資料庫自己的限制都成立，也就是每張表的 CHECK、NOT NULL、UNIQUE、主鍵和 foreign key；有本機身分；每個分類和每筆支出所屬的空間，是本機身分的個人空間或匯出檔裡的一個群組；個人空間的支出，付款和分攤都記在個人 participant 下；不是共同帳本的群組的支出，付款和分攤都記在那個群組的成員下，前成員也算；每筆支出的付款加總和分攤加總都等於它的金額；存著的分法是 By percentage 的支出（LEDGER-287.4），每位分攤的人各有一個百分比，沒有記在別人下面的百分比，每個百分比都是 0 到 100 的整數，加起來是 100；每筆支出的幣別是支援的幣別（LEDGER-1.1）；每筆支出的日期是有效的支出日期（LEDGER-9.1）；每筆支出的店家（LEDGER-252.2）有的話，店名不是空的，有地址時地址不是空的，緯度和經度兩個都有或都沒有，緯度是 −90 到 90、經度是 −180 到 180 的數字，沒有店名時也沒有地址和位置。匯出檔裡的共同帳本的支出，付款和分攤記在誰下面都不算違反規則，其他規則照舊，記在下面的也都要是 ID（BACKUP-52.2）：套用事件之後，它們可以記在這支手機上不是那個群組成員的 ID 下（ADR-0021），這樣的手機匯出的檔案也要匯得回去（ADR-0025）。

#### Scenario: 分攤加起來不等於金額

- **WHEN** 匯出檔裡 Dinner 的金額是 10001，分攤被改成 3334、3333、3333
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 付款加起來不等於金額

- **WHEN** 匯出檔裡 Dinner 的金額是 10001，Casey 的付款被改成 10002
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 沒有分攤

- **WHEN** 匯出檔裡 Coffee run 的分攤都被刪掉
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 幣別不支援

- **WHEN** 匯出檔裡 Coffee run 的幣別被改成 `XYZ`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 日期無效

- **WHEN** 匯出檔裡 Coffee run 的日期被改成 `2025-02-30`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 店家違反規則

- **WHEN** 匯出檔裡 Coffee run 的店名被改成空的；或它的店家只有地址、沒有店名；或店名是「Starbucks」、地址是空的；或它只有緯度 25.033964、沒有經度；或緯度是 91、經度是 121.564468；或緯度是 25.033964、經度是 −181；或緯度是「north」
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規則的店家

- **WHEN** 匯出檔裡 Coffee run 的店家只有店名「Night market stall」；或店名「Starbucks」、地址「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」、緯度 25.033964、經度 121.564468
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 違反資料庫的限制

- **WHEN** 匯出檔裡 Coffee run 的金額被改成 0；或它的分類被改成一個不存在的分類；或有一位成員屬於一個不存在的群組
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 沒有本機身分

- **WHEN** 匯出檔裡的本機身分被刪掉
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 空間不存在

- **WHEN** 匯出檔裡 Coffee run 所屬的空間被改成一個不是個人空間、也不是任何群組的 ID；或個人空間的分類 Shopping 所屬的空間被改成這樣的 ID
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 付款或分攤的人不在那個空間

- **WHEN** 匯出檔是 Taylor 的資料，裡面沒有共同帳本，Dinner 的付款被記在一個不是 Brisbane 成員的 ID 下；或個人支出 Coffee run 的分攤被記在 Casey 的成員 ID 下
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 前成員

- **WHEN** 匯出檔是 Taylor 的資料，Dinner 的分攤裡有已經被移出的 Blake
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 共同帳本的支出記在這支手機沒有的成員下

- **WHEN** Taylor 的手機套用 `phone-b` 的兩個事件：加入成員 Dana 的事件，時間戳記比收到時間晚一小時，所以不套用（SYNC-9.1）；和 Dana 付款、Taylor 和 Dana 各分攤 1500 的 Lunch 的第一個事件，照常套用（SYNC-31.2）。這支手機匯出，再在自己身上、或在一支第一次打開 app 的手機上選這個匯出檔
- **THEN** 兩支手機都跳出「Replace All Data?」，內容寫的是「has 2 groups and 1 expense」；按「Replace」之後，本機資料和匯出時一樣，Lunch 的付款和 Dana 的那一筆分攤仍記在 Dana 的 ID 下，Brisbane 的成員裡沒有這個 ID

#### Scenario: 手動改過的匯出檔

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，它的 Lunch 的付款被改記在一個不是 Brisbane 成員的 ID 下
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 共同帳本的支出仍要守其他規則

- **WHEN** Dana 付款的那個匯出檔裡，Lunch 的分攤被改成 1500 和 1400；或 Lunch 的幣別被改成 `XYZ`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 同一個匯出檔裡不是共同帳本的群組和個人支出

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，Tokyo 不是；Tokyo 的支出 Sushi 的付款被記在一個不是 Tokyo 成員的 ID 下；或個人支出 Coffee run 的分攤被記在那個 ID 下
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 照百分比分的支出，有前成員，也有 0

- **WHEN** 匯出檔裡 Brisbane 有存成 By percentage、Taylor 70、Blake 30 的 Lunch，是 Blake 被移出之前記的，還有存成 By percentage、Taylor 100、Casey 0 的 Tea
- **THEN** 不算違反規則，跳出的是「Replace All Data?」；按「Replace」之後本機資料和匯出時一樣，Tea 的 Edit Expense 是「Split, By percentage」，欄位是「100」和「0」

#### Scenario: 百分比加起來不是 100

- **WHEN** 匯出檔裡 By percentage 的 Lunch 存著的百分比被改成 70 和 20；或 Casey 的百分比被改記在一個不是它分攤的人的 ID 下
- **THEN** 跳出「Unable to Import Data」，本機資料不變

### Requirement: BACKUP-35.2 By amount 的分法違反規則的匯出檔不寫入

IF 匯出檔裡有一筆支出存著的分法是 By amount（ledger 的 LEDGER-287.4），而跟著它存的東西違反規則，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。規則是：這筆支出沒有同時存著另一種分法（Equally 或 By percentage）；每個存著的分攤的金額記在這筆支出的一位分攤的人下面，每位最多一個，是 1 到 999,999,999,999 的整數，加起來不超過這筆支出的金額；存著的 Left over 的分法是 Shared equally、By percentage 或 In proportion；是 Shared equally 時，存著分 Left over 的人都是這筆支出的分攤的人，而且不是每一位分攤的人都在裡面，因為每一位都分時不存人；是 By percentage 時，每位分攤的人各有一個 Left over 的百分比，空著的算沒有；不分攤的人下面不存百分比，空著的也不行；每個都是 0 到 100 的整數，加起來是 100。存著的 Left over 的分法用不到的東西不算違反這一條，也就是 Shared equally 時跟著分 Left over 的人存的百分比，和 In proportion 時存著的分 Left over 的人和百分比；它們記在下面的也都要是 ID（BACKUP-52.2）。這樣的檔案匯得進去，the mobile app 不看它們，下一次存下這筆支出的分法時把它們拿掉（ledger 的 LEDGER-287.4）。這些規則不拿分攤和分法相比：分攤不是照存著的分法算出來的支出也匯得進去（ADR-0058）。分攤的人是前成員不算違反規則；匯出檔裡的共同帳本的支出，分攤可以記在不是那個群組成員的 ID 下（BACKUP-16.7），分法裡的人也只要是這筆支出的分攤的人。

#### Scenario: 有前成員

- **WHEN** 匯出檔裡 Brisbane 有存成 By amount、Taylor 20、Left over 由 Casey 和 Blake 平分的 Lunch，是 Blake 被移出之前記的
- **THEN** 不算違反規則，跳出的是「Replace All Data?」；按「Replace」之後本機資料和匯出時一樣

#### Scenario: 分攤的金額記在不分攤的人下面

- **WHEN** 匯出檔裡 Taylor 付的、分給 Taylor 和 Casey、存成 By amount、Taylor 20 的 100.01 USD 的 Lunch，Taylor 的分攤被拿掉，Casey 的分攤被改成 10001
- **THEN** 檔案裡還有記在 Taylor 下面的 20 時，跳出「Unable to Import Data」，本機資料不變；那個 20 跟著 Taylor 的分攤一起不在檔案裡時，檔案沒有違反規則，匯入之後 Lunch 的明細在「By amount」下面只有「Left over $100.01」和「Shared equally」

#### Scenario: 分攤的金額加起來超過支出的金額

- **WHEN** 匯出檔裡存成 By amount、Taylor 70.01、Casey 30 的 100.01 USD 的 Lunch，金額被改成 5000，付款被改成 5000，分攤被改成 2500 和 2500
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 有一位分攤的人沒有 Left over 的百分比

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By amount、Taylor 20、Left over 是 By percentage、60 和 40 的 Lunch，分攤多了一筆記在 Blake 下面的 0
- **THEN** Blake 在檔案裡沒有 Left over 的百分比時，跳出「Unable to Import Data」，本機資料不變；多出來的那筆分攤自己帶著 0 的百分比時，檔案沒有違反規則，匯入之後 Lunch 的明細在「Left over $80.01」和「By percentage」下面是 Taylor (You)「60%」、Casey「40%」和 Blake「0%」

#### Scenario: Left over 的百分比加起來不是 100

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By amount、Taylor 20、Left over 是 By percentage、60 和 40 的 Lunch，Casey 的 Left over 百分比被改成 50
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 一位分攤的人的 Left over 百分比被拿掉或空著

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By amount、Taylor 20、Left over 是 By percentage、60、40 和空著的 Lunch，Blake 存著的 0 被拿掉，剩下的仍加起來是 100；或 Blake 存著的 0 被改成空的
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 同一筆支出還存著另一種分法

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By amount、Taylor 20 的 Lunch，被加上存著的分法 Equally
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: Left over 的百分比記在不分攤的人下面

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By amount、Taylor 20、Left over 是 By percentage、60、40 和空著的 100.01 USD 的 Lunch，Blake 那一筆 0 的分攤被拿掉
- **THEN** 檔案裡還有記在 Blake 下面的百分比時，跳出「Unable to Import Data」，本機資料不變；它跟著 Blake 的分攤一起不在檔案裡時，檔案沒有違反規則，匯入之後 Lunch 的明細在「Left over $80.01」和「By percentage」下面只有 Taylor (You)「60%」和 Casey「40%」

#### Scenario: 分 Left over 的人不分攤

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By amount、沒有分攤的金額、Left over 只由 Casey 分的 100.01 USD 的 Lunch，Casey 的分攤被拿掉，Taylor 的分攤被改成 10001
- **THEN** 檔案裡還存著 Casey 分 Left over 時，跳出「Unable to Import Data」，本機資料不變；這一項跟著 Casey 的分攤一起不在檔案裡時，檔案沒有違反規則，匯入之後 Lunch 的明細在「By amount」下面只有「Left over $100.01」和「Shared equally」，沒有「Between」

#### Scenario: 分攤不是照分法算出來的

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By amount、Taylor 20、分攤是 6001 和 4000 的 100.01 USD 的 Lunch，分攤被改成 7001 和 3000
- **THEN** 不算違反規則；按「Replace」之後分攤是 7001 和 3000，Lunch 的 Edit Expense 仍是「Split, By amount」，「Taylor (You) amount」是「20.00」，是「Left over $80.01, Shared equally」

#### Scenario: 存著的分 Left over 的人是每一位分攤的人

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By amount、沒有分攤的金額、Left over 由 Casey 和 Blake 平分的 Lunch，Taylor 那一筆 0 的分攤被拿掉
- **THEN** 跳出「Unable to Import Data」，本機資料不變

### Requirement: BACKUP-44.2 By item 的分法違反規則的匯出檔不寫入

IF 匯出檔裡有一筆支出存著的分法是 By item（ledger 的 LEDGER-287.4），而跟著它存的東西違反規則，或一筆支出存著的分法不是 By item 卻存著品項，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。規則是：這筆支出沒有同時存著另一種分法（Equally、By percentage 或 By amount）；存著的品項最多 100 個（ledger 的 LEDGER-303.1）；每個品項的金額是 0 到 999,999,999,999 的整數，加起來不超過這筆支出的金額；品項存著名稱時，名稱去掉頭尾的空白之後不是空的，空白和名稱欄位去掉的一樣（ledger 的 LEDGER-300.1），是 tab、換行（LF、CR、U+2028 和 U+2029）、垂直 tab、換頁、U+FEFF 和 Unicode 的空白分隔字元（Zs，像是空格、不換行空格 U+00A0 和全形空格 U+3000）；品項存著給的人都是這筆支出的分攤的人，同一位在一個品項裡最多一次，而且不是每一位分攤的人都在裡面，因為給每一位時不存人；Left over 的設定守 BACKUP-35.2 對 By amount 的 Left over 的設定的規則，用不到的東西也照 BACKUP-35.2 不算違反這一條，記在下面的也都要是 ID（BACKUP-52.2）：the mobile app 不看它們，下一次存下這筆支出的分法時把它們拿掉（ledger 的 LEDGER-287.4）。這些規則不拿分攤和分法相比：分攤不是照存著的分法算出來的支出也匯得進去（ADR-0058）。分攤的人是前成員不算違反規則；匯出檔裡的共同帳本的支出，分攤可以記在不是那個群組成員的 ID 下（BACKUP-16.7），品項和 Left over 的設定裡的人也只要是這筆支出的分攤的人。

#### Scenario: 有前成員

- **WHEN** 匯出檔裡 Brisbane 有分給 Taylor、Casey 和 Blake、存成 By item、「Wine」30.01 給 Taylor 和 Blake 的 Lunch，是 Blake 被移出之前記的
- **THEN** 不算違反規則，跳出的是「Replace All Data?」；按「Replace」之後本機資料和匯出時一樣

#### Scenario: 品項的金額加起來超過支出的金額

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By item、「Wine」70.01、「Steak」30 的 100.01 USD 的 Lunch，金額被改成 5000，付款被改成 5000，分攤被改成 2500 和 2500
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 品項給不分攤的人

- **WHEN** 匯出檔裡 Taylor 付的、分給 Taylor、Casey 和 Blake、存成 By item、「Wine」30.01 只給 Casey 的 100.01 USD 的 Lunch，Casey 的分攤被拿掉，Taylor 的分攤被改成 7668
- **THEN** 檔案裡「Wine」還存著給 Casey 時，跳出「Unable to Import Data」，本機資料不變；這一項跟著 Casey 的分攤一起不在檔案裡時，「Wine」沒有存著給誰，就是給每一位，檔案沒有違反規則，匯入之後 Lunch 的明細在「By item」下面是「Wine」、「Everyone」、「$30.01」、「Left over $70.00」和「Shared equally」

#### Scenario: Left over 由不分攤的人分

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By item、沒有品項、Left over 只由 Casey 分的 100.01 USD 的 Lunch，Casey 的分攤被拿掉，Taylor 的分攤被改成 10001
- **THEN** 檔案裡分 Left over 的人還存著 Casey 時，跳出「Unable to Import Data」，本機資料不變；這一項跟著 Casey 的分攤一起不在檔案裡時，檔案沒有違反規則，匯入之後 Lunch 的明細在「By item」下面是「Left over $100.01」和「Shared equally」

#### Scenario: 分攤的人沒有 Left over 的百分比

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By item、「Wine」20 只給 Taylor、Left over 是 By percentage、Taylor 60、Casey 40 的 100.01 USD 的 Lunch，多了 Blake 的 0 的分攤
- **THEN** 檔案裡 Blake 沒有 Left over 的百分比時，跳出「Unable to Import Data」，本機資料不變；他的百分比跟著分攤存成 0 時，檔案沒有違反規則，匯入之後 Lunch 的明細在「By item」下面是「Wine」、「Taylor (You)」、「$20.00」、「Left over $80.01」、「By percentage」、「Taylor (You)」、「60%」、「Casey」、「40%」、「Blake」和「0%」

#### Scenario: 品項存著給的人是每一位分攤的人

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By item、一個 100.01 的品項給 Casey 和 Blake 的 100.01 USD 的 Lunch，Taylor 那一筆 0 的分攤被拿掉
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 100 個品項

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By item、「Wine」30.01 給 Taylor 和 Casey 的 100.01 USD 的 Lunch，多了 99 個名稱是「Bread」、金額是 0、給每一位的品項
- **THEN** 不算違反規則；按「Replace」之後 Lunch 存著 100 個品項

#### Scenario: 只有空白的名稱

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By item、「Wine」30.01 給 Taylor 和 Casey 的 100.01 USD 的 Lunch，「Wine」被改成三個空格、一個 tab 或一個全形空格
- **THEN** 三種都跳出「Unable to Import Data」，本機資料不變

#### Scenario: By amount 的支出存著品項

- **WHEN** 匯出檔裡分給 Taylor、Casey 和 Blake、存成 By item、「Wine」30.01 給 Taylor 和 Casey 的 100.01 USD 的 Lunch，存著的分法被改成 By amount
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 分攤不是照分法算出來的

- **WHEN** 匯出檔裡分給 Taylor 和 Casey、存成 By item、「Wine」20 只給 Taylor、分攤是 6001 和 4000 的 100.01 USD 的 Lunch，分攤被改成 7001 和 3000
- **THEN** 不算違反規則；按「Replace」之後分攤是 7001 和 3000，Lunch 的 Edit Expense 仍是「Split, By item」，品項是「Wine」、「20.00」和「For, Taylor (You)」，是「Left over $80.01, Shared equally」

### Requirement: BACKUP-48.3 共同帳本存著的紀錄有不合規定的 ID 或時間戳記的匯出檔不寫入

IF 匯出檔裡一個共同帳本存著的紀錄（sync，ADR-0025），有一筆的 ID，或它的單位的值裡的 ID，不合 sync 的 SYNC-451.1 的規定，一筆邀請紀錄的 ID 不是邀請的代號（SYNC-80.2），或一筆紀錄存著的時間戳記不合 SYNC-4.5 對時間戳記的規定，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。時間戳記的規定是：毫秒和計數器是 0 到 9,007,199,254,740,991 之間的整數，裝置 ID 合 SYNC-451.1；一筆紀錄存著的時間戳記是它每個單位的時間戳記、它的刪除紀錄的時間戳記，和它建立的時間戳記，最後這個記在紀錄旁邊。這支手機改一筆紀錄的單位時，事件帶著那個單位存著的時間戳記，當作它根據的版本（SYNC-4.5）；它做的快照帶著每一個這樣的時間戳記（SYNC-98.7）：不合規定的時間戳記讓那個事件寫不出來，快照也沒有手機能匯入。紀錄旁邊存著的收到的結果（sync 的 SYNC-351.1，這支手機改了那筆紀錄、還沒收到自己的事件時留著的），它的 ID、它的單位的值裡的 ID 和它存著的時間戳記（它建立的時間戳記記在結果裡）也一樣看：這支手機的事件不套用時，紀錄會退回成它。紀錄沒有對應的支出、分類或成員時也一樣看，唯讀副本存著的也一樣看。紀錄和收到的結果的 ID 欄，和它的內容寫的 ID，各自照 SYNC-451.1 看，邀請紀錄的兩個都照 SYNC-80.2 看；存成一段 bytes 的 ID 不合規定，每個 byte 都是 ASCII 可見字元時也一樣：SYNC-451.1 的 ID 在每支手機的本機資料裡都存成同一個 ID，這支手機卻照文字找紀錄，找不到存成 bytes 的那一筆。單位的值裡哪些是 ID，照 ID 欄旁邊存的紀錄種類看，也照內容寫的紀錄種類看，兩個都看。內容不是那種紀錄該有的樣子時——不是 JSON、少了 ID、單位或時間戳記、單位的值的形狀不對——這一條只看找得到的 ID 和時間戳記：找得到的都合規定就不算違反這一條；一個單位讀不出 ID 或時間戳記，不影響其他單位裡的。每支手機都不套用帶著這樣的 ID 或時間戳記的事件和快照（SYNC-4.5、SYNC-451.1、SYNC-98.7），所以帶著這樣的紀錄的匯出檔是被改過的，或是 SYNC-451.1 之前的版本存下了這樣的紀錄：那支手機自己的匯出檔也照這一條不寫入。寫入的話，這支手機存著別的手機都沒有、有的手機也存不對的 ID：它改那筆紀錄時，帶著這樣的 ID 的變更存不下（SYNC-21.1；事件只帶改了的單位，紀錄自己的 ID 每個變更都帶），它做不出這個共同帳本的快照，也就沒有新加入的手機能從它拿到快照（SYNC-98.7）。

#### Scenario: 紀錄的 ID

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，有別的手機新增的 Lunch；檔案裡另外多了一筆和 Lunch 的紀錄一樣、只是 ID 是 Lunch 的 ID 接 NUL 再接 `x` 的紀錄；或 ID 是 Lunch 的 ID 接一個空白再接 `x`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 單位的值裡的 ID

- **WHEN** 那筆多出來的紀錄的 ID 是 `b0000000-0000-4000-8000-0000000000aa`，它的付款和分攤裡 Casey 的成員 ID 後面接 NUL 再接 `x`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 收到的結果裡的 ID

- **WHEN** 匯出檔裡 Lunch 的紀錄合乎規定，它旁邊存著收到的結果；那份結果裡，付款和分攤裡 Casey 的成員 ID 後面接 NUL 再接 `x`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 只有 ID 欄不合規定

- **WHEN** 那筆多出來的紀錄的內容和 Lunch 的紀錄一樣，只是 ID 寫成 `b0000000-0000-4000-8000-0000000000aa`；它的 ID 欄是這個 ID 接 NUL 再接 `x`，或接一個空白，或接 DEL（U+007F）
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 存成 bytes 的 ID

- **WHEN** 那筆多出來的紀錄的 ID 欄存的是 `b0000000-0000-4000-8000-0000000000aa` 這段文字的 bytes，內容寫的 ID 是同一段文字
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 兩種紀錄種類

- **WHEN** 那筆多出來的紀錄的 ID 是 `b0000000-0000-4000-8000-0000000000aa`，ID 欄旁邊存的種類是分類，內容是一筆支出，它的付款和分攤裡 Casey 的成員 ID 後面接 NUL 再接 `x`；或反過來，ID 欄旁邊存的種類是支出，內容寫的種類是分類，其他和那筆支出一樣
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 唯讀副本

- **WHEN** 匯出檔裡 Brisbane 是唯讀副本，有別的手機新增的 Lunch；檔案裡多了一筆 ID 是 `b0000000-0000-4000-8000-0000000000aa` 的紀錄，它的付款和分攤裡 Casey 的成員 ID 後面接 NUL 再接 `x`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 收到的結果寫的紀錄 ID

- **WHEN** Lunch 旁邊存著的收到的結果的 ID 欄是 Lunch 的 ID，它的內容和 Lunch 的紀錄一樣，只是寫的紀錄 ID 是 Lunch 的 ID 接 NUL 再接 `x`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 單位的時間戳記

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，有別的手機新增的 Lunch；Lunch 的紀錄裡標題的時間戳記的裝置 ID 被改成 `phone a`；或毫秒被改成文字 `soon`；或計數器被改成 1.5
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 建立和刪除的時間戳記

- **WHEN** 那個匯出檔裡，Lunch 的紀錄旁邊記著的建立的時間戳記的裝置 ID 被改成 `phone a`；或檔案裡多了一筆 ID 是 `b0000000-0000-4000-8000-0000000000aa`、被永久刪除的支出紀錄，它的刪除紀錄的時間戳記的裝置 ID 是 `phone a`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 讀不出的建立的時間戳記

- **WHEN** 那個匯出檔裡，Lunch 的紀錄旁邊記著的建立的時間戳記被改成文字 `soon`；或只留下它的前 10 個字元
- **THEN** 都跳出「Unable to Import Data」，本機資料不變：建立的時間戳記記在紀錄旁邊，不是紀錄的內容，讀不出來的它就是不合規定的時間戳記

#### Scenario: 收到的結果裡的時間戳記

- **WHEN** Lunch 旁邊存著的收到的結果和 Lunch 的紀錄一樣，只是標題的時間戳記的裝置 ID 是 `phone a`；或只是它建立的時間戳記的裝置 ID 是 `phone a`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 邀請紀錄的 ID

- **WHEN** 那個匯出檔裡多了一筆邀請紀錄，連結的值合 SYNC-80.2 的規定，它的 ID 欄和內容寫的 ID 都是 `!~`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的時間戳記和邀請

- **WHEN** 那個匯出檔裡，Lunch 的紀錄裡標題的時間戳記的裝置 ID 被改成 `!~`；或多的那筆被永久刪除的支出紀錄的刪除紀錄合乎規定；或多的那筆邀請紀錄的 ID 是 `3q2-7wEjRWeJq83vEjRWeA`
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 形狀不對的紀錄

- **WHEN** 那筆多出來的紀錄的 ID 是 `b0000000-0000-4000-8000-0000000000aa`，其他和 Lunch 的紀錄一樣，只是分類那個單位的值是文字 `bad`；或它的內容沒有 ID；或它的內容不是 JSON；或它另外有一個是空值的單位
- **THEN** 都不算違反這一條，跳出的是「Replace All Data?」

#### Scenario: 讀不出 ID 的單位

- **WHEN** 那筆多出來的紀錄另外有一個是空值的單位，它的付款和分攤裡 Casey 的成員 ID 後面接 NUL 再接 `x`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的 ID

- **WHEN** 那筆多出來的紀錄的 ID 是 `b0000000-0000-4000-8000-0000000000aa`，其他和 Lunch 的紀錄一樣；或 Lunch 旁邊存著的收到的結果和 Lunch 的紀錄一樣；或 Brisbane 是唯讀副本，多了那一筆一樣的紀錄
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-17.1 比 app 新的匯出檔不寫入，請使用者更新 app

IF 使用者選的檔案是沒有損壞的 SQLite 資料庫檔，而它的版本比 app 新，THEN the mobile app SHALL 不寫入任何資料，本機資料和畫面都不變，並跳出標題「Unable to Import Data」、內容「This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.」的提示框，不再照 BACKUP-24.1 和 BACKUP-16.7 檢查它，因為新版的匯出檔本來就可能有 app 不認得的表和欄位；開發版也一樣。沒有損壞，是指 SQLite 自己檢查這個檔案的完整性時找不到問題；這項檢查不看 foreign key。

#### Scenario: 違反 foreign key 的新版匯出檔

- **WHEN** 選了一個新版匯出檔，裡面有一位成員屬於一個不存在的群組
- **THEN** 跳出這個提示框，不是「This file is damaged or was not exported by this app.」；本機資料不變

#### Scenario: 新版 app 的匯出檔

- **WHEN** 選了一個多跑了一個 migration、因此多了一張表的 app 所匯出的匯出檔
- **THEN** 跳出這個提示框，不是「This file is damaged or was not exported by this app.」；沒有確認框，本機資料和選檔案之前一樣

#### Scenario: 損壞的新版匯出檔

- **WHEN** 選了一個只剩前半的新版匯出檔
- **THEN** 跳出的是 BACKUP-15.1 的提示框，本機資料不變

#### Scenario: 開發版

- **WHEN** 在開發版選了同一個匯出檔
- **THEN** 跳出這個提示框，本機資料不變

### Requirement: BACKUP-18.1 比 app 舊的匯出檔升級之後匯入

WHEN 使用者選了一個版本比 app 舊的匯出檔，the mobile app SHALL 先在它的複本上跑它還沒跑過的 migration（ADR-0006），再把升級後的內容當成匯出檔，照 BACKUP-11.3 到 BACKUP-16.7 和 BACKUP-24.1 處理；確認框和同一個版本的匯出檔一樣，不另外說明它是舊版的。有一個 migration 跑不完的檔案是不能用的檔案（BACKUP-15.1）。

#### Scenario: 還沒有圖表類型的 app 所匯出的檔案

- **WHEN** 選了一個 app 在加上 Insights 圖表類型的那個 migration 之前所匯出的 Taylor 的資料
- **THEN** 跳出「Replace All Data?」，內容寫的是「has 2 groups and 3 expenses」；按「Replace」之後，支出、分類、群組、成員、本機身分、名字和外觀選項都和匯出時一樣，圖表類型是 Auto，本機資料的 migration 紀錄和 app 的 migration 清單一樣

#### Scenario: 支出還沒有最後修改時間的 app 所匯出的檔案

- **WHEN** 選了一個 app 在支出有最後修改時間（LEDGER-120.1）之前所匯出的匯出檔，裡面有依序新增的個人支出 A、B 和 C，按「Replace」
- **THEN** 照常匯入，支出清單有這三筆；它們沒有最後修改時間，支出清單的排序換成 Recently Edited 時由上而下是 C、B、A

#### Scenario: 還沒有篩選的 app 所匯出的檔案

- **WHEN** 手機上支出清單的 Paid by Me 開著、有存起來的篩選「Mine」，選了一個 app 在清單有篩選（LEDGER-140.1）之前所匯出的匯出檔，按「Replace」
- **THEN** 照常匯入；匯入完成時支出清單沒有篩選，Filters 裡沒有 SAVED FILTERS

#### Scenario: 支出還沒有店家的 app 所匯出的檔案

- **WHEN** 選了一個 app 在支出有店家（ledger 的 LEDGER-252.2）之前所匯出的 Taylor 的資料，按「Replace」
- **THEN** 照常匯入；Coffee run 的明細沒有店家，它的 Edit Expense 的 Store 列是「Store, None」

#### Scenario: 升級後違反規則

- **WHEN** 選了一個比 app 舊的匯出檔，裡面 Dinner 的分攤加起來不等於金額
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: migration 跑不完

- **WHEN** 選了一個比 app 舊的匯出檔，它已經有一個叫 `chartType` 的欄位，所以加上圖表類型的那個 migration 跑不完
- **THEN** 跳出「Unable to Import Data」，本機資料不變

### Requirement: BACKUP-30.1 匯出檔帶著還款，匯入之後還款和淨額不變

The mobile app SHALL 讓匯出檔帶著每個群組的每一筆還款（BACKUP-3.1），匯入時和其他資料一起取代（BACKUP-13.3）：匯入之後，每筆還款的群組、還的人、收的人、金額、幣別和日期，以及它在群組的畫面上同一天裡的位置（ledger 的 LEDGER-350.3），都和匯出時一樣，所以每個群組每個人的淨額也和匯出時一樣；原本在這支手機上、匯出檔裡沒有的還款都不在了。確認框的摘要不算還款：支出數只算支出（BACKUP-11.3）。

#### Scenario: 新手機

- **WHEN** 手機上是 Taylor 的資料加上還款，點「Export Data」；在一支第一次打開 app 的手機上選這個匯出檔並按「Replace」
- **THEN** 新手機的本機資料和匯出時完全一樣；Brisbane 的畫面上你的淨額是「You owe: $13.34」，清單有「You paid Casey」那一列；Balances 上 Taylor 是「Owes $13.34」和「Repaid $20.00 · Received $0.00」，Casey 是「Repaid $0.00 · Received $20.00」

#### Scenario: 摘要

- **WHEN** 選了這個匯出檔
- **THEN** 確認框的內容寫的是「has 2 groups and 3 expenses」：還款不算在支出數裡

#### Scenario: 手機上原本有別的還款

- **WHEN** 匯出之後，Taylor 的手機又記下 Casey 還 Taylor 5.00 USD，再選自己剛才的匯出檔並按「Replace」
- **THEN** Brisbane 的還款只有匯出時的那一筆，你的淨額回到「You owe: $13.34」

#### Scenario: 匯出檔裡沒有還款

- **WHEN** 手機上是 Taylor 的資料加上還款，選了沒有還款的 Taylor 的資料的匯出檔並按「Replace」
- **THEN** 本機資料沒有還款，Brisbane 的畫面上你的淨額是「You owe: $33.34」

### Requirement: BACKUP-31.1 還款違反規則的匯出檔不寫入

IF 匯出檔裡有一筆還款違反規則，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。還款的規則是：資料庫自己的限制都成立，也就是存還款的表的 CHECK、NOT NULL、UNIQUE、主鍵和 foreign key；還款所屬的空間是匯出檔裡的一個群組，不是個人空間；還的人和收的人是兩個不同的 ID；不是共同帳本的群組的還款，還的人和收的人都是那個群組的成員，前成員也算；金額是整數個最小單位，大於 0，不超過 999,999,999,999（LEDGER-4.1）；幣別是支援的幣別（LEDGER-1.1）；日期是有效的支出日期（LEDGER-9.1）。匯出檔裡的共同帳本的還款，還的人和收的人記在誰下面都不算違反規則，其他規則照舊，兩個 ID 仍要不同（ADR-0025、ADR-0058），也都要是 ID（BACKUP-45.2）。每一筆還款自己的 ID 照 BACKUP-46.2。封存的群組的還款照樣可以匯入。

#### Scenario: 金額不是正數或太大

- **WHEN** 匯出檔是 Taylor 的資料加上還款，還款的金額被改成 0；或改成 −2000；或改成 1000000000000；或改成不是整數的 12.5
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 還的人和收的人相同

- **WHEN** 匯出檔裡還款的收的人被改成 Taylor 的成員 ID，和還的人一樣
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 不是那個群組的成員

- **WHEN** 匯出檔裡沒有共同帳本，還款的收的人被改成一個不是 Brisbane 成員的 ID；或改成個人 participant 的 ID；或被改的是還的人
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 別的群組的成員

- **WHEN** 匯出檔裡沒有共同帳本，Brisbane 的還款的收的人被改成 Taylor 在 Tokyo 的成員 ID
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 前成員

- **WHEN** 匯出檔裡還款的收的人被改成已經被移出的 Blake 的成員 ID
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 空間不是群組

- **WHEN** 匯出檔裡還款所屬的空間被改成個人空間的 ID；或改成一個不是任何群組的 ID
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 幣別不支援

- **WHEN** 匯出檔裡還款的幣別被改成 `XYZ`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 日期無效

- **WHEN** 匯出檔裡還款的日期被改成 `2025-02-30`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 封存的群組

- **WHEN** 手機上是 Taylor 的資料加上還款，封存 Brisbane 之後才匯出，再選這個匯出檔
- **THEN** 不算違反規則，跳出的是「Replace All Data?」；按「Replace」之後這筆還款還在

#### Scenario: 共同帳本的還款記在這支手機沒有的成員下

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，它的還款的收的人被改成一個不是 Brisbane 成員的 ID
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 共同帳本的還款仍要守其他規則

- **WHEN** 那個匯出檔裡，還款的收的人被改成和還的人一樣；或金額被改成 0
- **THEN** 都跳出「Unable to Import Data」，本機資料不變


### Requirement: BACKUP-45.2 共同帳本的還款的還的人或收的人不合 ID 的規定的匯出檔不寫入

IF 匯出檔裡一筆共同帳本的還款，還的人或收的人不是 sync 的 SYNC-451.1 規定的 ID，也就是一個以上的 ASCII 可見字元（U+0021 到 U+007E）存成的文字（空的文字、一段 bytes 這種不是文字的值，和帶著空白、NUL 這類控制字元或 ASCII 以外的字元的文字都不是），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。BACKUP-31.1 讓共同帳本的還款記在任何 ID 下，是因為套用事件之後它們可以記在這支手機上不是成員的 ID 下；但付款的人或收款的人不是這樣的 ID 的還款事件，每支手機都不套用（sync 的 SYNC-380.1、SYNC-451.1、ADR-0058、ADR-0061），所以帶著這樣的還款的匯出檔是被改過的，或是 SYNC-451.1 之前的版本存下了它：寫入之後，同步替它寫的事件每支手機都不套用（SYNC-427.2），它就從這支手機上消失（SYNC-426.1）。ID 很長的還款不擋：別支手機的事件可以帶來很長的 ID，這樣的手機匯出的檔案也要匯得回去（ADR-0025）；本機資料沒有它的紀錄、替它寫的事件又太大時照 sync 的 SYNC-439.1。不是共同帳本的群組的還款照 BACKUP-31.1，還的人和收的人本來就要是那個群組的成員。

#### Scenario: 空的 ID

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，它的還款的收的人被改成空的文字；或被改的是還的人
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 不是文字

- **WHEN** 那個匯出檔裡，還款的收的人被改成不是文字的值（一段 bytes）
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: ASCII 可見字元以外的字元

- **WHEN** 那個匯出檔裡，還款的收的人被改成 Casey 的成員 ID 接 NUL 再接 `x`，或接 DEL（U+007F）；或還的人被改成 Taylor 的成員 ID 接一個空白；或收的人被改成 `cäsey`；或收的人被改成 Casey 的成員 ID 這段文字的 bytes，每個 byte 都是 ASCII 可見字元
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 很長的 ID

- **WHEN** 那個匯出檔裡，還款的收的人被改成 70,000 個「a」；或被改成 `!~`
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-46.2 支出或還款自己的 ID 不合 ID 的規定的匯出檔不寫入

IF 匯出檔裡一筆支出或一筆還款自己的 ID 不是 sync 的 SYNC-451.1 規定的 ID，也就是一個以上的 ASCII 可見字元（U+0021 到 U+007E）存成的文字（空的文字、一段 bytes 這種不是文字的值，和帶著空白、NUL 這類控制字元或 ASCII 以外的字元的文字都不是），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示：個人支出、不是共同帳本的群組的和共同帳本的都一樣，垃圾桶裡的也一樣，檔案其他地方都合規則、它的付款和分攤也都指著這個 ID 時也一樣。這個 app 給支出和還款的 ID 都是它自己產生的 UUID，別支手機的事件帶來的紀錄的 ID 也都是這樣的 ID（sync 的 SYNC-4.5、SYNC-451.1），所以帶著這樣的一筆的匯出檔是被改過的，或是 SYNC-451.1 之前的版本從別的手機的事件存下了它。寫入之後，手機 app 替它寫不出事件，事件裡紀錄的 ID 要是這樣的 ID（SYNC-4.5、SYNC-451.1）：共同帳本存著這樣的還款，或這樣的、有店家的支出時，同步在上傳之前替它寫事件的那一步（SYNC-427.2、SYNC-411.1）存不進去，那次同步到此結束，不上傳，之後每一次同步都一樣，這個共同帳本待上傳的事件就一直留在這支手機上。個人的和不是共同帳本的群組的也會卡住：群組變成共同帳本時它成為紀錄（SYNC-20.1、SYNC-420.1），這支手機的快照帶著它（SYNC-114.3），而紀錄的 ID 不合 SYNC-451.1 的快照不能匯入（SYNC-98.7），之後的修改也寫不出事件；把個人支出改成共同帳本的支出時，事件也要用這個 ID 寫（ledger 的 LEDGER-57.2）。很長的 ID 不擋，理由和 BACKUP-45.2 的一樣；替它寫的事件太大時照 sync 的 SYNC-439.1 和 SYNC-411.1。

#### Scenario: 還款的 ID 是空的

- **WHEN** 匯出檔是 Taylor 的資料加上還款，還款自己的 ID 被改成空的文字；或匯出檔裡 Brisbane 是共同帳本，它的還款自己的 ID 被改成空的文字
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 支出的 ID 是空的

- **WHEN** 匯出檔是 Taylor 的資料，個人支出 Coffee run 自己的 ID 被改成空的文字，它的付款和分攤也跟著指著空的 ID；或被改的是 Brisbane 的 Dinner；或匯出檔裡 Brisbane 是共同帳本，被改的是它的 Dinner
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 不是文字

- **WHEN** 那些匯出檔裡，還款自己的 ID 被改成不是文字的值（一段 bytes）；或被改的是 Coffee run 或共同帳本的 Dinner 自己的 ID，它的付款和分攤也跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 垃圾桶裡的

- **WHEN** 匯出檔是 Taylor 的資料加上還款，那筆還款在垃圾桶裡，它自己的 ID 被改成空的文字；或被改的是垃圾桶裡的個人支出 Lunch，它的付款和分攤也跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: ASCII 可見字元以外的字元

- **WHEN** 那些匯出檔裡，Coffee run 自己的 ID 被改成 `coffee` 接 NUL 再接 `x`，它的付款和分攤也跟著改；或被改的是不是共同帳本的 Brisbane 的 Dinner，改成 `din ner`；或共同帳本的 Dinner，改成 `dînner`；或不是共同帳本的群組的還款，改成 `payback` 接 DEL（U+007F）；或共同帳本的還款，改成 `payback` 接 NUL 再接 `x`；或垃圾桶裡的還款，改成 `pay back`；或 Coffee run 自己的 ID 被改成 `coffee` 這段文字的 bytes，每個 byte 都是 ASCII 可見字元，它的付款和分攤也跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 很長的 ID

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，它的還款自己的 ID 被改成 70,000 個「a」；或被改的是它的 Dinner 自己的 ID，它的付款和分攤也跟著改；或 Coffee run 自己的 ID 被改成 `!~`，它的付款和分攤也跟著改
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-49.2 一個分類的 ID 不合 ID 的規定的匯出檔不寫入

IF 匯出檔裡任何一個分類的 ID 不是 sync 的 SYNC-451.1 規定的 ID，也就是一個以上的 ASCII 可見字元（U+0021 到 U+007E）存成的文字（空的文字、一段 bytes 這種不是文字的值——每個 byte 都是 ASCII 可見字元時也一樣——和帶著空白、NUL 這類控制字元或 ASCII 以外的字元的文字都不是），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示：分類看檔案裡的每一個，個人的、不是共同帳本的群組的、共同帳本的和唯讀副本的都算，Uncategorized 和封存的分類也算；沒有任何支出指著它時也一樣。這個 app 給分類的 ID 都是它自己產生的 UUID，共同帳本的分類來自 SYNC-451.1 看過的紀錄，所以帶著這樣的 ID 的匯出檔是被改過的，或是 SYNC-451.1 之前的版本存下了它。寫入之後，它的群組變成共同帳本時，分類成為紀錄，這個 ID 就是紀錄的 ID，也是支出的分類寫的 ID（sync 的 SYNC-20.1、SYNC-420.1）：這支手機替它寫的事件存不下，它做不出這個共同帳本的快照（SYNC-451.1、SYNC-98.7），也就沒有手機能從它加入這個共同帳本。分類看每一個，不只看群組自己的：沒有規則要一筆支出的分類在它自己的空間裡，一個群組的支出可以指著個人的分類，這個群組變成共同帳本時，那筆支出的紀錄寫的就是那個分類的 ID；這支手機做共同帳本的快照時，它的 Uncategorized 也是從本機存的分類讀的，不是從紀錄讀的。分類的 ID 不必是 UUID，和群組、成員的不同（BACKUP-50.1）：共同帳本的分類可以來自別的手機的事件，那些事件的紀錄 ID 只要合 SYNC-451.1，這樣的手機匯出的檔案也要匯得回去（ADR-0025）。

#### Scenario: 分類的 ID

- **WHEN** 匯出檔是 Taylor 的資料，Brisbane 多了一個分類 Fuel，它的 ID 是 `cat-fuel` 接 NUL 再接 `x`；或多的是封存的分類 Fuel；或封存的 Tokyo 的 Uncategorized 的 ID 被改成 `cat-nöne`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 存成 bytes 的分類 ID

- **WHEN** 那個匯出檔裡，Brisbane 多了一個分類 Fuel，它的 ID 是 `cat-fuel` 這段文字的 bytes，每個 byte 都是 ASCII 可見字元
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 別的空間的分類

- **WHEN** 那個匯出檔裡多了一個個人的分類 Fuel，它的 ID 是 `cat-fuel` 接 NUL 再接 `x`，Brisbane 的 Dinner 的分類是它；或 Brisbane 是共同帳本，它多了一個分類 Fuel，ID 是 `cat-fuel` 接 NUL 再接 `x`；或 Brisbane 是唯讀副本，多了同樣的分類
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的 ID

- **WHEN** 同樣的修改，只是 ID 是 `!~` 或一個 UUID；或 Brisbane 是共同帳本或唯讀副本，它多的分類 Fuel 的 ID 是 `!~`
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-50.1 群組或成員的 ID 不是 UUID 的匯出檔不寫入

IF 匯出檔裡一個群組自己的 ID，或一位成員的 ID，不是一個小寫的第 4 版 UUID 存成的文字，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。每一個群組都算：不是共同帳本的、共同帳本的和唯讀副本的都一樣，封存的也一樣；成員是每個群組的每一位，你和前成員都算；沒有任何支出或還款指著他時也一樣。小寫的第 4 版 UUID 是像 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` 這樣的 36 個字元：以連字號隔成 8、4、4、4 和 12 個小寫的十六進位字元，第三段的第一個字元是 `4`，第四段的第一個字元是 `8`、`9`、`a` 或 `b`。大寫的、別的版本或變體的、沒有連字號的、前後多了字元的都不是，sync 的 SYNC-451.1 允許的其他 ID（像 `!~`）也不是；一段 bytes 不是文字，那些 bytes 是一個這樣的 UUID 的文字時也一樣。這個 app 給群組和成員的 ID 都是它自己產生的這種 UUID（groups 的 GROUPS-9.1、GROUPS-32.1，sharing 的 SHARING-196.2），別支手機的事件和快照帶來的成員，也是別支手機上的這個 app 產生的；API 只收這樣的群組 ID（sync 的 SYNC-48.1），申請加入的手機只收每位成員的 ID 都是這樣的名片（sharing 的 SHARING-95.2），核准的手機不理成員 ID 不是這樣的申請（SHARING-191.3），每支手機都不套用群組或成員的 ID 不是這樣的事件和快照（sync 的 SYNC-467.1）。所以帶著這樣的 ID 的匯出檔是被改過的，或是 SYNC-467.1 之前的版本的共同帳本套用了不是這個 app 寫的事件或快照：那些事件和快照只要合 SYNC-451.1 就能帶任何成員 ID，這樣的手機自己的匯出檔也照這一條不寫入。寫入的話，這樣的群組變成共同帳本時 API 不收它的群組 ID；有這樣的成員的共同帳本，這支手機建立的邀請沒有手機能用。共同帳本存著的紀錄裡的 ID 照 BACKUP-48.3 和 BACKUP-55.1 看，不照這一條。

#### Scenario: 成員的 ID

- **WHEN** 匯出檔是 Taylor 的資料，Brisbane 多了一位成員 Dana，她的 ID 是 `dana` 接 NUL 再接 `x`；或是空的文字；或是 `dana`；或是 `!~`；或是大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`；或是第 1 版的 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8`；或是變體不對的 `9b2f6c1e-8d47-4f3a-c1c5-2e7d90a4f6b8`；或是沒有連字號的 `9b2f6c1e8d474f3ab1c52e7d90a4f6b8`；或是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` 後面接一個換行；或是前面多一個 `x` 的 `x9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`；或多的是前成員 Dana，ID 是 `da na`，或是 `!~`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 存成 bytes 的 UUID

- **WHEN** 那個匯出檔裡，Dana 的 ID 是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` 這段文字的 bytes；或封存的 Tokyo 的 ID 是這段文字的 bytes，它的成員和分類也跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 群組的 ID

- **WHEN** 那個匯出檔裡，封存的 Tokyo 的 ID 被改成 `tokyo` 接 DEL（U+007F），或 `!~`，它的成員和分類也跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 共同帳本和唯讀副本

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，它多了一位成員 Dana，ID 是 `!~`，Dana 沒有成員紀錄；或 Brisbane 是唯讀副本，多了同樣的 Dana；或共同帳本 Brisbane 的 ID 被改成 `!~`，每一個指著它的群組 ID 都跟著改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的 ID

- **WHEN** 匯出檔是 Taylor 的資料，Dana 或前成員 Dana 的 ID 是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`；或封存的 Tokyo 的 ID 被改成這個 UUID，它的成員和分類也跟著改；或 Brisbane 是共同帳本，多了 ID 是這個 UUID 的 Dana
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-51.1 本機身分的使用者 ID 不是 UUID 的匯出檔不寫入

IF 匯出檔裡本機身分的使用者 ID 不是一個小寫的第 4 版 UUID 存成的文字（BACKUP-50.1 說的那種），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。這個 app 建立本機身分時給的使用者 ID 就是這樣的 UUID（shell 的 SHELL-2.1），換機和匯入只把它原樣帶過去，所以帶著別的使用者 ID 的匯出檔是被改過的。寫入之後，這個 ID 會進到這支手機送出的東西裡：它同意第一個申請時，和完成換機時，寫進它在名冊裡的紀錄（sharing 的 SHARING-196.2、SHARING-353.1），名冊紀錄代表的使用者 ID 不是這樣的 UUID 時，每支手機都不套用那個事件（sync 的 SYNC-467.1），同意和換機就做不成；它申請加入共同帳本時，申請帶著這個 ID（SHARING-135.2），核准的手機不理使用者 ID 不是這樣的 UUID 的申請（SHARING-191.3）。個人空間和個人 participant 的 ID 不照這一條看：它們不會進到事件和申請裡。

#### Scenario: 使用者 ID

- **WHEN** 匯出檔是 Taylor 的資料，本機身分的使用者 ID 被改成 `!~`；或 `user-taylor`；或空的文字；或大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`；或前面多一個 `x` 的 `x9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`；或 Taylor 原本的使用者 ID 這段文字的 bytes。每一個記著原本的使用者 ID 的地方都跟著改：每個群組裡代表 Taylor 的成員，和 Taylor 建立的分類
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的使用者 ID

- **WHEN** 同樣的修改，只是使用者 ID 是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-52.2 群組的支出和共同帳本的事件從本機資料拿的 ID 不合 ID 的規定的匯出檔不寫入

IF 匯出檔裡下面這些 ID 有一個不是 sync 的 SYNC-451.1 規定的 ID，也就是一個以上的 ASCII 可見字元（U+0021 到 U+007E）存成的文字（空的文字、一段 bytes 這種不是文字的值——每個 byte 都是 ASCII 可見字元時也一樣——和帶著空白、NUL 這類控制字元或 ASCII 以外的字元的文字都不是），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。這些 ID 是：每個群組的每一筆支出存著的分法（ledger 的 LEDGER-287.4）記在下面的每一個 ID，也就是存分法的每一行裡的人：By percentage 的百分比、By amount 的金額、分 Left over 的人和他們的百分比，和 By item 的品項給的人；不是共同帳本的、共同帳本的和唯讀副本的群組都算，封存的群組的和垃圾桶裡的支出也算，用不到的行也算：Left over 的分法用不到的（BACKUP-35.2），和存著的分法用不到、之前的分法留下的；共同帳本和唯讀副本的每一筆支出，垃圾桶裡的也算，它的付款和分攤記在下面的 ID；這支手機記著的自己的金額修改（sync 的 SYNC-129.1、SYNC-424.1），也就是它對一筆支出或一筆還款最後寫的那一組金額裡的 ID：付款和分攤的 participant、分法裡的人（分攤的人、每一行的人和分剩下的那一部分的人），還款的付款的人和收款的人；以及這支手機在每個共同帳本和唯讀副本裡用的裝置 ID（sync 的 SYNC-4.5 對裝置 ID 的規定和 SYNC-451.1 的一樣）。自己的金額修改讀不出的地方——不是 JSON，或少了一部分——不影響其他地方，和 BACKUP-48.3 一樣只看找得到的 ID。這些 ID 不必是 UUID：共同帳本的支出可以記在別支手機的事件帶來的任何合 SYNC-451.1 的 ID 下（BACKUP-16.7、ADR-0021），這樣的手機匯出的檔案也要匯得回去（ADR-0025）。它們都會進到這支手機寫的事件裡：每個事件的時間戳記帶著它在那個共同帳本裡用的裝置 ID（SYNC-4.5）；還沒送出的分法寫成事件時，帶著存著的分法裡的人和分攤的人（SYNC-437.1）；Use Mine 寫的事件帶著的就是自己的金額修改（SYNC-132.1、SYNC-425.1）。帶著這樣的 ID 的事件，手機 app 寫不出來（SYNC-451.1）：寫在同步裡的，那次同步到此結束，不上傳，之後每一次同步都一樣，和 BACKUP-46.2 說的一樣；使用者的變更存不下。不是共同帳本的群組的分法也照這一條看：它變成共同帳本時存著的分法照樣留著，之後就是共同帳本的分法，這支手機的匯出檔也就照這一條匯不回去。所以帶著這樣的 ID 的匯出檔是被改過的，或是 SYNC-451.1 之前的版本存下了它。不是共同帳本的群組的支出和個人支出照 BACKUP-16.7，付款和分攤本來就要記在那個群組的成員（BACKUP-50.1）或個人 participant 下；個人支出的分法不照這一條看：個人支出不同步；共同帳本的還款的還的人和收的人照 BACKUP-45.2。

#### Scenario: 付款和分攤

- **WHEN** 匯出檔是 Taylor 的手機的資料，Brisbane 是共同帳本，有變成共同帳本之前記的 Dinner：Casey 付款、Taylor、Casey 和 Blake 分攤；Dinner 的付款和分攤裡 Casey 的 ID 都被改成 Casey 的成員 ID 接 NUL 再接 `x`；或只有付款的人被改成空的文字；或只有 Casey 的分攤被改成 `cäsey`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 垃圾桶裡的和唯讀副本的

- **WHEN** 同樣的修改，只是 Dinner 在垃圾桶裡；或 Brisbane 是唯讀副本
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 存著的分法裡的人

- **WHEN** 那個匯出檔裡，Dinner 存著的分法被改成 By percentage，Taylor 34、Casey 33、Blake 33，付款、分攤和百分比裡 Casey 的 ID 都被改成 `casey` 接一個空白；或 Dinner 存著的分法被改成 By amount，Left over 是 In proportion，另外存著一個分 Left over 的人，ID 是 `da na`，不是 Dinner 的分攤的人
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 自己的金額修改

- **WHEN** 那個匯出檔裡還有 Taylor 在 New Repayment 記下、還給 Casey 20.00 USD 的還款；這支手機記著的自己對這筆還款的金額修改裡，收款的人被改成 Casey 的成員 ID 接 NUL 再接 `x`；或另外記著一個自己對 Dinner 的金額修改，內容是 Dinner 的紀錄的金額那一組，只是 Casey 的 ID 接 NUL 再接 `x`；或內容是 Dinner 的紀錄的金額那一組，付款和分攤都合乎規定，另外帶著一個 Equally 的分法，分攤的人是 `da na`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 裝置 ID

- **WHEN** 那個匯出檔裡，這支手機在 Brisbane 裡用的裝置 ID 被改成 `phone a`；或空的文字
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 不是共同帳本的群組的分法

- **WHEN** 匯出檔是 Taylor 的資料，Brisbane 不是共同帳本；Dinner 存著的分法被改成 By amount，Left over 是 In proportion，另外存著一個分 Left over 的人，ID 是 `da na`，不是 Dinner 的分攤的人；或 Dinner 存著的分法是 Equally，另外存著一個之前的 By percentage 留下的、記在 `da na` 下的百分比
- **THEN** 都跳出「Unable to Import Data」，本機資料不變；同樣的修改，只是 ID 是 `!~` 時，跳出的是「Replace All Data?」

#### Scenario: 合乎規定的 ID

- **WHEN** 那個匯出檔裡，Dinner 的付款和分攤裡 Casey 的 ID 都被改成 `!~`，Brisbane 沒有這個 ID 的成員；或自己對 Dinner 的金額修改的內容不是 JSON；或這支手機在 Brisbane 裡用的裝置 ID 是 `phone-a`
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-53.2 欄位存著不是它宣告的型別的值的匯出檔不寫入

IF 匯出檔裡任何一張表的一個欄位存著不是它宣告的型別的值，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示：宣告成文字（TEXT）的欄位存著文字，宣告成整數（INTEGER）的存著整數，宣告成實數（REAL）的存著實數；可以空著的欄位空著（NULL）不算。每張表的每個這樣的欄位都看，像支出的標題、金額和在垃圾桶裡的順序，群組、成員和分類的名稱和顏色，和同步資料存的紀錄、時鐘、cursor 和鑰匙世代。值照 SQLite 存下時照欄位的型別轉換之後的樣子看：存進文字欄位的數字成了文字，存進整數欄位的文字「12」和實數 12.0 成了整數，存進實數欄位的整數成了實數，這些都合規定；bytes、轉不成數字的文字和有小數的實數照原樣存著，不合規定。資料庫自己的限制不一定擋這樣的值（BACKUP-16.7）：例如 `CHECK (trashOrder > 0)` 讓文字和 bytes 通過，因為 SQLite 把它們排在每個數字後面。這個 app 存進每個欄位的都是它宣告的型別，所以這樣的匯出檔是被改過的。寫入的話，畫面、表單和同步讀到的不是它們要的型別：例如標題是一段 bytes 的支出，卡片上顯示的不是那段文字，它的 Edit Expense 也不能照常存下；同步的時鐘的毫秒是文字時，這支手機之後的時間戳記一直留著那段文字（sync 的 SYNC-4.5），每個共同帳本的變更都存不下；共同帳本的 cursor 和鑰匙世代是文字時，同步的請求和找鑰匙都帶著它。

#### Scenario: 支出的標題

- **WHEN** 匯出檔是 Taylor 的資料，Coffee run 的標題被改成「Coffee run」這段文字的 bytes
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 其他文字欄位

- **WHEN** 那個匯出檔裡，Coffee run 的備註被改成「Oat milk」這段文字的 bytes；或 Brisbane 的名稱、Casey 的名稱，或分類 Gym 的名稱，被改成同一段文字的 bytes；或匯出檔是 Taylor 的手機的資料，Brisbane 是共同帳本，Dinner 的紀錄被改成同一段 JSON 的 bytes；或任何一張有資料的表的任何一個文字欄位，每一列都被改成它的值的 bytes
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 數字欄位

- **WHEN** 那個匯出檔裡，同步的時鐘的毫秒被改成文字 `soon`；或 Brisbane 的鑰匙世代被改成 1.5；或垃圾桶裡的 Lunch 的順序被改成一段 bytes；或任何一張有資料的表的任何一個整數或實數欄位，每一列都被改成它的值接一個空白再接 `soon` 的文字
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: SQLite 轉換之後合規定的值

- **WHEN** 那個匯出檔裡，Coffee run 的標題被改成數字 123，SQLite 把它存成文字「123」；或 Coffee run 的備註是文字「Oat milk」；或同步的時鐘的計數器被改成它的值的文字，SQLite 把它存成整數
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-54.1 名稱、標題或備註帶著控制字元的匯出檔不寫入

IF 匯出檔裡這些文字有一段帶著控制字元（U+0000 到 U+001F、U+007F 到 U+009F），THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示，只有支出的備註可以帶換行（U+000A）和 tab（U+0009）：每筆支出的標題、備註、存檔時的分類名稱、店名和地址，By item 每個品項的名稱（ledger 的 LEDGER-287.4）；每個分類、每個群組和每位成員的名稱；本機身分的名字；這支手機的加入申請存著的名字（sharing）：還沒送到的申請之後照它再送，要再選一次時加入表單帶著它（sharing 的 SHARING-225.1），都不經過 shell 的 SHELL-76.1，而名字帶著這些字元的申請，每支手機都讀不懂（SHARING-191.3）。每個空間的都看：個人的、不是共同帳本的群組的、共同帳本的和唯讀副本的都一樣，垃圾桶裡的支出、封存的群組和分類、前成員也算。它們是 sync 的 SYNC-468.1 不收的字元。那一條也不收的不成對的 surrogate，在這些欄位裡只能存成不合法的 UTF-8，這一條不看：它不看欄位裡的 bytes 是不是合法的 UTF-8。別的字元都可以，像行分隔字元（U+2028）和 emoji。這個 app 在輸入時就把這些字元去掉（shell 的 SHELL-76.1），每支手機也不套用帶著它們的事件和快照（SYNC-468.1），所以帶著這樣的文字的匯出檔是被改過的。寫入的話，這支手機替這段文字寫的事件它自己就不套用，那次變更存不下（sync 的 SYNC-21.1）：群組變成共同帳本時（SYNC-20.1），或個人支出改成共同帳本的支出時（ledger 的 LEDGER-57.2）；iOS 上帶著 NUL 的文字只存到 NUL 為止（ADR-0061）。這一條只看這些欄位：別的文字欄位，像收到的邀請的名片上的群組名稱和不套用的事件的內容，存的是別支手機給的文字，不照這一條。

#### Scenario: 支出的標題

- **WHEN** 匯出檔是 Taylor 的資料，個人支出 Coffee run 的標題被改成 `Coffee` 接 NUL（U+0000）再接 ` run`；或 `Coffee run` 接換行；或接 tab；或接歸位字元（U+000D）；或接 DEL（U+007F）；或接 U+0085
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 備註

- **WHEN** 那個匯出檔裡，Coffee run 的備註被改成 `Oat milk` 接歸位字元和換行再接 `No sugar`；或帶著 NUL；或帶著 U+001B
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 支出的其他文字

- **WHEN** 那個匯出檔裡，Coffee run 存檔時的分類名稱被改成 `Food` 接 NUL；或它的店名被改成 `Star` 接 tab 再接 `bucks`；或它的店名是「Starbucks」、地址被改成兩行，中間是換行；或 By item 的 Dinner 的第一個品項的名稱被改成 `Wine` 接 NUL
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 分類、群組、成員和你的名字

- **WHEN** 那個匯出檔裡，分類 Gym 的名稱被改成 `Gy` 接換行再接 `m`；或 Brisbane 的名稱被改成 `Bris` 接 NUL 再接 `bane`；或封存的 Tokyo 的名稱帶著 tab；或 Casey 的名稱被改成 `Casey` 接 DEL；或前成員 Blake 的名稱帶著 NUL；或本機身分的名字被改成 `Taylor` 接 U+0085
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 加入申請的名字

- **WHEN** 那個匯出檔裡多了一個要再選一次的加入申請，存著的名字是 `Taylor` 接 NUL；或是 `Taylor` 接換行
- **THEN** 都跳出「Unable to Import Data」，本機資料不變；名字是「Taylor」時跳出的是「Replace All Data?」

#### Scenario: 垃圾桶、共同帳本和唯讀副本

- **WHEN** 那個匯出檔裡，垃圾桶裡的支出的標題帶著 NUL；或匯出檔裡 Brisbane 是共同帳本，Dinner 存著的標題帶著 NUL，它的紀錄沒有改；或 Brisbane 是唯讀副本，Casey 存著的名稱帶著換行，他的紀錄沒有改
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 備註的換行和 tab

- **WHEN** 那個匯出檔裡，Coffee run 的備註是 `Oat milk` 接換行再接 `No sugar` 接 tab 再接 `please`
- **THEN** 不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 別的字元

- **WHEN** 那個匯出檔裡，Coffee run 的標題是「晚餐 🍜」；或 `Coffee` 接行分隔字元（U+2028）再接 `run`；或 Casey 的名稱是「Zoë」接不換行空白（U+00A0）再接「K.」
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

### Requirement: BACKUP-55.1 共同帳本存著的紀錄裡，群組或成員的 ID、名冊代表的成員 ID 或使用者 ID 不是 UUID，或文字帶著控制字元的匯出檔不寫入

IF 匯出檔裡一個共同帳本存著的紀錄（sync，ADR-0025），有一筆群組或成員的紀錄的 ID，或一筆名冊紀錄代表的成員 ID 或使用者 ID，不合 sync 的 SYNC-467.1 的規定，或有一筆的單位的值裡的文字不合 SYNC-468.1 的規定，THEN the mobile app SHALL 照 BACKUP-15.1 不寫入並提示。看的紀錄和看的方式都和 BACKUP-48.3 一樣：紀錄旁邊存著的收到的結果、唯讀副本存著的紀錄、沒有對應的支出、分類或成員的紀錄都看；群組和成員的紀錄的 ID 欄，和它的內容寫的 ID，各自看；紀錄的種類照 ID 欄旁邊存的看，也照內容寫的看，兩個都看；內容不是那種紀錄該有的樣子時，只看找得到的 ID 和文字，不是文字的值不照這一條看。單位的值裡的文字照 SYNC-468.1 全都看：值本身是文字的，和值裡面的文字，像支出存檔時的分類名稱、店名和地址、分法每一行的名稱，都算；紀錄的 JSON 寫得出不成對的 surrogate，所以它也不收。這支手機記著的自己對一筆支出的金額修改（sync 的 SYNC-14.2），裡面分法每一行的名稱也照 SYNC-468.1 看：使用者選 Use Mine 時它成為事件（SYNC-132.1）。每支手機都不套用這樣的事件和快照（SYNC-467.1、SYNC-468.1），所以帶著這樣的紀錄的匯出檔是被改過的。寫入的話，這支手機做不出這個共同帳本的快照，沒有新加入的手機能從它拿到快照（SYNC-98.7）；它改那筆紀錄時，帶著這樣的 ID 或文字的變更也存不下（SYNC-21.1）。

#### Scenario: 成員的紀錄的 ID

- **WHEN** 匯出檔裡 Brisbane 是共同帳本；檔案裡另外多了一筆成員的紀錄，內容和 Casey 的紀錄一樣，只是 ID 欄和內容寫的 ID 都是 `dana`；或都是 `!~`；或都是大寫的 `D4A1B2C3-0E5F-4A6B-9C7D-8E9F0A1B2C3D`；或都是第 1 版的 `d4a1b2c3-0e5f-1a6b-9c7d-8e9f0a1b2c3d`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 只有 ID 欄，或只有內容寫的 ID

- **WHEN** 那筆多出來的成員的紀錄，ID 欄是 `dana`，內容寫的 ID 是 `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`；或反過來
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 群組的紀錄的 ID

- **WHEN** 檔案裡多了一筆種類是群組的紀錄，名稱「Tokyo」，ID 是 `tokyo`
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 兩種紀錄種類

- **WHEN** 那筆多出來的紀錄的 ID 是 `dana`，ID 欄旁邊存的種類是分類，內容寫的種類是成員；或反過來，旁邊存的種類是成員，內容是一筆 ID 寫成 `dana` 的分類
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 紀錄裡的文字

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，有別的手機新增的 Lunch；Lunch 的紀錄裡，標題被改成 `Lun` 接 NUL 再接 `ch`，存著的支出沒有改；或標題被改成 `Lunch` 接一個不成對的 U+D800；或它的備註被改成帶著歸位字元；或它存檔時的分類名稱被改成 `Food` 接 NUL；或它的店家被改成只有店名 `Star` 接 tab 再接 `bucks`；或店名是「Starbucks」、地址被改成 `No. 7` 接換行再接 `Xinyi Road`；或它的金額那一組被改成帶著 By item 的分法，第一行的名稱是 `Wine` 接 NUL；或 Casey 的紀錄裡的名稱被改成 `Casey` 接換行；或群組的紀錄裡的名稱帶著 U+0085；或分類 Fuel 的紀錄裡的名稱帶著 tab
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 名冊紀錄

- **WHEN** 檔案裡 Brisbane 多了一筆名冊紀錄 `phone-b`，代表 Casey 的成員 ID 和使用者 ID `user-b`；或代表成員 ID `casey` 和一個 UUID 的使用者 ID；或名冊紀錄合乎規定，它旁邊存著的收到的結果裡，使用者 ID 是 `user-b`
- **THEN** 都跳出「Unable to Import Data」，本機資料不變；代表 Casey 的成員 ID 和一個 UUID 的使用者 ID 時，跳出的是「Replace All Data?」

#### Scenario: 收到的結果和唯讀副本

- **WHEN** Lunch 的紀錄合乎規定，它旁邊存著的收到的結果裡，標題帶著 NUL；或 Brisbane 是唯讀副本，Lunch 的紀錄裡的標題帶著 NUL；或 Brisbane 是唯讀副本，多了那筆 ID 是 `dana` 的成員的紀錄
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

#### Scenario: 自己的金額修改

- **WHEN** 匯出檔裡 Brisbane 是共同帳本，這支手機記著自己對 Dinner 的金額修改，分法是 By item；那次修改的分法第一行的名稱被改成 `Wine` 接 NUL
- **THEN** 跳出「Unable to Import Data」，本機資料不變

#### Scenario: 合乎規定的紀錄

- **WHEN** 那筆多出來的成員的紀錄，ID 欄和內容寫的 ID 都是 `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`；或 Lunch 的紀錄裡的備註是兩行，中間是換行；或它的標題是「晚餐 🍜」；或多了一筆 ID 是 `!~` 的支出的紀錄，其他和 Lunch 的紀錄一樣
- **THEN** 都不算違反規則，跳出的是「Replace All Data?」

#### Scenario: 形狀不對的紀錄

- **WHEN** 多了一筆 ID 是 `b0000000-0000-4000-8000-0000000000aa` 的支出的紀錄，其他和 Lunch 的紀錄一樣，只是標題那個單位的值是數字 7
- **THEN** 不算違反這一條，跳出的是「Replace All Data?」

### Requirement: BACKUP-32.1 匯出檔帶著還款在不在垃圾桶裡和它的最後修改時間

The mobile app SHALL 讓匯出檔帶著每筆還款在不在垃圾桶裡、它的最後修改時間（ledger 的 LEDGER-350.3），以及垃圾桶裡的還款在 Deleted Expenses 的位置（ledger 的 LEDGER-379.1），匯入之後都和匯出時一樣（BACKUP-13.3、BACKUP-30.1）：垃圾桶裡的還款仍在它的群組的 Deleted Expenses，不算進淨額，可以還原；改過的還款是改過之後的樣子。垃圾桶裡的還款也是還款：它違反 BACKUP-31.1 的規則時，匯出檔一樣不寫入。

#### Scenario: 刪掉的還款

- **WHEN** 手機上是 Taylor 的資料加上還款，刪除這筆還款（ledger 的 LEDGER-377.1）之後點「Export Data」；在一支第一次打開 app 的手機上選這個匯出檔並按「Replace」
- **THEN** 新手機的本機資料和匯出時完全一樣；Brisbane 的畫面沒有「You paid Casey」那一列，你的淨額是「You owe: $33.34」；Brisbane 的 Deleted Expenses 有「You paid Casey」那一列

#### Scenario: 匯入之後還原

- **WHEN** 接著在新手機上 Brisbane 的 Deleted Expenses 打開那一列，按「Restore」
- **THEN** Brisbane 的畫面有「You paid Casey」那一列，你的淨額是「You owe: $13.34」

#### Scenario: Deleted Expenses 的位置

- **WHEN** 手機上是 Taylor 的資料加上還款，依序刪除這筆還款、把 Brisbane 的 Dinner 移到垃圾桶之後匯出；在新手機上匯入
- **THEN** 新手機上 Brisbane 的 Deleted Expenses 由上而下是 Dinner 的卡片和「You paid Casey」那一列

#### Scenario: 改過的還款

- **WHEN** 手機上是 Taylor 的資料加上還款，把這筆還款的金額改成 10.00（ledger 的 LEDGER-374.2）之後匯出；在新手機上匯入
- **THEN** Brisbane 的畫面上那一列是「You paid Casey」「$10.00」，你的淨額是「You owe: $23.34」

#### Scenario: 垃圾桶裡的還款違反規則

- **WHEN** 匯出檔裡那筆還款在垃圾桶裡，Brisbane 不是共同帳本；它的金額被改成 0，或它的還的人被改成不是 Brisbane 的成員的 ID，或它的幣別被改成「XYZ」
- **THEN** 都跳出「Unable to Import Data」，本機資料不變

### Requirement: BACKUP-19.1 沒有網路時照常匯入

WHILE 手機沒有網路，the mobile app SHALL 照常匯入，過程中不發出任何網路請求。

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，在新手機上選了 Taylor 的資料的匯出檔並按「Replace」
- **THEN** 本機資料和 Taylor 的手機匯出時完全一樣；app 沒有發出任何網路請求

### Requirement: BACKUP-20.1 寫入失敗時本機資料不變

IF 按「Replace」之後寫入失敗，THEN the mobile app SHALL 讓本機資料維持匯入前的樣子，一點都不留下匯出檔的內容，畫面也不變，並跳出標題「Unable to Import Data」、內容「Your data could not be imported. Your data was not changed.」的提示框。

#### Scenario: 寫到一半失敗

- **WHEN** 手機上有名字「Sam」和個人支出 Bus，選了 Taylor 的資料的匯出檔並按「Replace」，寫入在開頭、中途或最後一步失敗
- **THEN** 跳出這個提示框；本機資料和匯入之前完全一樣，仍停在 Settings 根畫面，名字欄位仍是「Sam」

#### Scenario: 再試一次

- **WHEN** 寫入失敗之後手機恢復正常，再選同一個匯出檔並按「Replace」
- **THEN** 本機資料和 Taylor 的手機匯出時完全一樣

### Requirement: BACKUP-21.1 匯入結束後刪掉暫存檔

WHEN 匯入不再進行，不論是使用者取消、檔案不能匯入、匯入完成還是寫入失敗，the mobile app SHALL 刪掉這次匯入的暫存檔。

#### Scenario: 匯入完成

- **WHEN** 選了 Taylor 的資料的匯出檔並按「Replace」，匯入完成
- **THEN** 手機上沒有留下暫存檔

#### Scenario: 沒有匯入

- **WHEN** 在確認框按「Cancel」；或選了不能用的檔案；或選了比 app 新的匯出檔；或寫入失敗
- **THEN** 手機上沒有留下暫存檔

### Requirement: BACKUP-22.1 匯入中鎖住 DATA 區塊

WHILE 匯入正在進行，the mobile app SHALL 讓「Export Data」和「Import Data」兩列停用，所以點兩次只打開一次檔案選擇畫面。

#### Scenario: 檔案選擇畫面還開著

- **WHEN** 點「Import Data」，檔案選擇畫面還開著
- **THEN** 「Export Data」和「Import Data」都是停用的

#### Scenario: 連點兩次

- **WHEN** 連點兩次「Import Data」
- **THEN** 只打開一次檔案選擇畫面

#### Scenario: 確認框還開著

- **WHEN** 選了可以匯入的匯出檔，確認框還開著
- **THEN** 兩列都是停用的；按「Cancel」之後，兩列恢復可以點

#### Scenario: 不能匯入之後

- **WHEN** 在檔案選擇畫面取消，或跳出「Unable to Import Data」
- **THEN** 兩列恢復可以點

### Requirement: BACKUP-23.1 (manual) 在手機上匯出，再匯入另一支手機

WHERE iPhone 或 Android 手機，the mobile app SHALL 讓使用者從分享畫面把匯出檔存到手機上的檔案、雲端硬碟，或交給別的 app，並在另一支手機上、或清除 app 的資料之後，從檔案選擇畫面選這個檔案匯入；匯入之後每個畫面都和匯出時一樣。

#### Scenario: iPhone

- **WHEN** 在 iPhone 上記了個人和群組的支出、封存了一個群組、把一筆支出移到垃圾桶、改了名字和外觀，點「Export Data」，在分享畫面選「Save to Files」；刪掉 app 再重新安裝，點「Import Data」，選剛才的檔案並按「Replace」
- **THEN** 支出清單、群組、Archived Groups、Trash、分類、名字和外觀都和匯出時一樣

#### Scenario: Android

- **WHEN** 在 Android 手機上做同樣的事，從分享畫面把匯出檔存到雲端硬碟或手機上的檔案；清除 app 的資料，點「Import Data」，選剛才的檔案並按「Replace」
- **THEN** 每個畫面都和匯出時一樣

#### Scenario: 換平台

- **WHEN** 把 iPhone 匯出的檔案拿到 Android 手機上匯入；再把 Android 手機匯出的檔案拿到 iPhone 上匯入
- **THEN** 兩次都跳出「Replace All Data?」，按「Replace」之後每個畫面都和匯出時一樣

#### Scenario: 交給別的 app

- **WHEN** 從分享畫面用 AirDrop、郵件或訊息把匯出檔傳到另一支手機，在那支手機上把它存成檔案，再點「Import Data」選它
- **THEN** 跳出「Replace All Data?」，按「Replace」之後每個畫面都和匯出時一樣

#### Scenario: 飛航模式

- **WHEN** 手機開著飛航模式，匯出到手機上的檔案，再匯入
- **THEN** 兩者都照常完成
