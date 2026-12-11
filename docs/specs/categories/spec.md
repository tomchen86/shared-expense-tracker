# Categories

## Purpose

支出的分類：色盤、預設分類、分類名稱和顏色的規則、分類的範圍，以及在 Manage Categories 和 Group Categories 上新增、改名和改色。色盤、預設分類，以及名稱和顏色的規則放在 `packages/domain`，每個客戶端都照同一套套用（ADR-0002）；domain 只和交給它的其他分類比對。手機 app 把分類存在本機資料裡（ADR-0006）。每個分類有一個名稱和色盤上的一個顏色，並且只屬於一個範圍。範圍就是空間：個人範圍是你的個人空間，群組範圍是一個群組（ADR-0011）。每個範圍一開始都有自己的一份預設分類（CATEGORIES-6.2、30.1），之後在這個範圍新增的分類也屬於它；個人分類是屬於個人範圍的分類，群組分類是屬於一個群組範圍的分類。管理分類的畫面以個人範圍開啟時是 Manage Categories，以群組範圍開啟時是 Group Categories（CATEGORIES-22.2、23.4），兩者只差在管理哪個範圍的分類。封存群組的 Group Categories 是以封存的群組（groups）的範圍開啟的 Group Categories，在上面不能新增、編輯、移除、還原或刪除分類（CATEGORIES-38.2、43.1、44.1、45.1）。分類表單是在這個畫面新增或編輯分類時開啟的表單。這個範圍的其他分類是指本機資料裡和它屬於同一個範圍的分類，包括封存的分類，編輯時不含正在編輯的那一個。分類可以封存：封存的分類列在「ARCHIVED」下，不再供新支出選用，但仍屬於它的範圍，用過它的支出照舊（CATEGORIES-36.1），點了就還原（CATEGORIES-38.2）。使用一個分類的支出是本機資料裡存著這個分類 ID 的支出（LEDGER-27.2）。移除分類是在「CATEGORIES」下的分類那一列往左滑按「Remove」，或做螢幕閱讀器的「Remove」動作（CATEGORIES-32.3、33.3）。字元數是 UTF-16 code unit 的個數，也就是 JavaScript 字串的長度，所以 😀 這類 emoji 算兩個字元。

## Requirements

### Requirement: CATEGORIES-1.2 27 色的色盤

The domain package SHALL 以固定的 27 色色盤作為分類的顏色，依序是 `#D81B60`、`#1E88E5`、`#FBC02D`、`#00897B`、`#8E24AA`、`#F4511E`、`#3949AB`、`#6D4C41`、`#757575`、`#43A047`、`#00ACC1`、`#C62828`、`#9E9D24`、`#A66F5B`、`#D99E77`、`#A66A11`、`#6C733F`、`#8BD916`、`#0B733C`、`#36D9B8`、`#1D6273`、`#85BFF2`、`#8861F2`、`#DC85F2`、`#F218B8`、`#8C4D6F`、`#F2858D`；任兩色的 CIEDE2000 色差（sRGB 色碼、D65 白點）都至少 15.5，每個顏色和 `#FFFFFF` 的對比值（WCAG 2）至少 1.65，和 `#1C1C1E` 的至少 2.19。

#### Scenario: 色盤

- **WHEN** 讀取色盤
- **THEN** 依序是這 27 個色碼

#### Scenario: 每兩色都分得清楚

- **WHEN** 比較色盤上任兩個顏色
- **THEN** CIEDE2000 色差都至少 15.5；最接近的是 `#D81B60` 和 `#C62828`

#### Scenario: 淺色和深色背景上都看得到

- **WHEN** 把每個顏色放在 `#FFFFFF` 和 `#1C1C1E` 上
- **THEN** 對比值分別至少 1.65 和 2.19

### Requirement: CATEGORIES-2.1 九個預設分類

The domain package SHALL 提供九個預設分類，依序是 Food & Dining、Transportation、Shopping、Entertainment、Bills & Utilities、Health、Travel、Other、Uncategorized，顏色依序是色盤的前九色。

#### Scenario: 預設分類

- **WHEN** 讀取預設分類
- **THEN** 依序是 Food & Dining `#D81B60`、Transportation `#1E88E5`、Shopping `#FBC02D`、Entertainment `#00897B`、Bills & Utilities `#8E24AA`、Health `#F4511E`、Travel `#3949AB`、Other `#6D4C41`、Uncategorized `#757575`

### Requirement: CATEGORIES-3.1 名稱要有 1 到 50 個字元

IF 分類名稱去掉頭尾空白後是空的，或超過 50 個字元，THEN the domain package SHALL 判定這個名稱不能用，原因分別是名稱是空的、名稱太長。

#### Scenario: 空的名稱

- **WHEN** 名稱是空字串或「   」
- **THEN** 不能用，因為名稱是空的

#### Scenario: 剛好 50 個字元

- **WHEN** 名稱是 50 個「a」，或前後再各加一個空白
- **THEN** 可以用

#### Scenario: 超過 50 個字元

- **WHEN** 名稱是 51 個「a」
- **THEN** 不能用，因為名稱太長

#### Scenario: emoji

- **WHEN** 名稱是 25 個 😀，或 26 個 😀
- **THEN** 25 個可以用；26 個是 52 個字元，因為名稱太長而不能用

### Requirement: CATEGORIES-4.1 名稱不能和其他分類重複

IF 分類名稱和其他分類的名稱，兩邊都去掉頭尾空白並轉成小寫後相同，THEN the domain package SHALL 判定這個名稱重複，不能用。轉小寫不依裝置的語言設定（JavaScript 的 `toLowerCase()`），英文以外的字母也轉，例如 `É` 轉成 `é`。

#### Scenario: 只差大小寫或空白

- **WHEN** 其他分類是九個預設分類，名稱是「food & dining」或「 FOOD & DINING 」
- **THEN** 重複

#### Scenario: 英文以外的字母

- **WHEN** 其他分類有「Café」，名稱是「CAFÉ」
- **THEN** 重複

#### Scenario: 其他分類的名稱有空白

- **WHEN** 其他分類有「 Gym 」，名稱是「gym」
- **THEN** 重複

#### Scenario: 不同的名稱

- **WHEN** 其他分類是九個預設分類，名稱是「Food」；或沒有其他分類，名稱是「Food & Dining」
- **THEN** 可以用

### Requirement: CATEGORIES-5.2 可用的顏色

The domain package SHALL 把色盤上沒有被任何其他分類使用的顏色當作可用的顏色，依色盤的順序排列；比較色碼時不分大小寫。

#### Scenario: 沒有其他分類

- **WHEN** 沒有其他分類
- **THEN** 27 色都可用

#### Scenario: 預設分類用掉前九色

- **WHEN** 其他分類是九個預設分類
- **THEN** 可用的是色盤的後 18 色，依序從 `#43A047`、`#00ACC1`、`#C62828`、`#9E9D24` 到 `#F2858D`

#### Scenario: 用掉中間的顏色

- **WHEN** 其他分類是九個預設分類，加上一個用 `#00ACC1` 的分類
- **THEN** 可用的是後 18 色裡 `#00ACC1` 以外的 17 色，依色盤的順序，從 `#43A047`、`#C62828` 開始

#### Scenario: 小寫的色碼

- **WHEN** 其他分類只有一個用 `#43a047` 的分類
- **THEN** 除了 `#43A047`，其他 26 色都可用

#### Scenario: 27 色都用掉了

- **WHEN** 其他分類用了全部 27 色
- **THEN** 沒有可用的顏色

### Requirement: CATEGORIES-6.2 個人範圍還沒有分類時建立預設分類

WHEN app 開啟本機資料時個人範圍還沒有任何分類，the mobile app SHALL 替個人範圍依序建立九個預設分類（CATEGORIES-2.1）。

#### Scenario: 第一次啟動

- **WHEN** app 第一次啟動，打開 Manage Categories
- **THEN** 依序列出九個預設分類，名稱和顏色都和 CATEGORIES-2.1 一樣；它們的空間都是你的個人空間 ID

#### Scenario: 重新啟動

- **WHEN** 第一次啟動後重新啟動 app
- **THEN** 仍是這九個分類，沒有再建立一次

### Requirement: CATEGORIES-7.5 依儲存的順序列出這個範圍的分類

The mobile app SHALL 在 Manage Categories 和 Group Categories 的「CATEGORIES」下依儲存的順序列出這個範圍未封存的分類（CATEGORIES-22.2、23.4），每一列有分類顏色的色點和分類名稱，並在導覽列放一個無障礙名稱是「Add category」的「+」按鈕，iOS 上它是 plain 樣式，不另外指定顏色，和系統 app 的工具列圖示一樣；封存群組的 Group Categories 沒有這個按鈕（CATEGORIES-43.1）。儲存的順序是建立的先後：這個範圍的預設分類在前，之後在這個範圍新增的分類依建立的先後排在後面，改名、改色、封存或還原都不改變位置。

#### Scenario: 打開 Manage Categories

- **WHEN** 在 Settings 點「Manage Categories」
- **THEN** 「CATEGORIES」下是九個預設分類，每一列有色點和名稱；導覽列有「Add category」按鈕

#### Scenario: 新增的分類

- **WHEN** 新增「Gym」
- **THEN** 「Gym」排在 Uncategorized 後面

#### Scenario: 改名的分類

- **WHEN** 把 Shopping 改名為「Groceries」
- **THEN** 「Groceries」仍是第三列

#### Scenario: 不同範圍的分類

- **WHEN** 依序在 Manage Categories 新增「Gym」、在 Brisbane 的 Group Categories 新增「Flights」、在 Manage Categories 新增「Pets」
- **THEN** Manage Categories 在 Uncategorized 後面依序是 Gym、Pets；Brisbane 的 Group Categories 在 Uncategorized 後面只有 Flights

#### Scenario: 封存的分類

- **WHEN** 封存有支出使用的 Health
- **THEN** 「CATEGORIES」下沒有 Health，其他分類的順序不變

### Requirement: CATEGORIES-8.3 開啟分類表單

WHEN 使用者點「Add category」或 Uncategorized 以外的分類，the mobile app SHALL 開啟分類表單，封存群組的 Group Categories 除外（CATEGORIES-43.1）：點「Add category」時標題是「New Category」，名稱是空的，選取和這個範圍的其他分類比對後的第一個可用的顏色（CATEGORIES-5.2）；點分類時標題是「Edit Category」，帶入這個分類的名稱和顏色。

#### Scenario: 新增

- **WHEN** 第一次啟動後點「Add category」
- **THEN** 開啟「New Category」，名稱是空的，選取 `#43A047`

#### Scenario: 再新增一個

- **WHEN** 新增了用 `#43A047` 的「Gym」之後，再點「Add category」
- **THEN** 選取 `#00ACC1`

#### Scenario: 編輯

- **WHEN** 點「Shopping」
- **THEN** 開啟「Edit Category」，名稱是「Shopping」，選取 `#FBC02D`

#### Scenario: 其他範圍用的顏色

- **WHEN** 在 Manage Categories 新增了用 `#43A047` 的「Gym」之後，在 Brisbane 的 Group Categories 點「Add category」
- **THEN** 選取 `#43A047`

#### Scenario: 封存的分類用的顏色

- **WHEN** 用 `#43A047` 的「Gym」有支出使用並且封存之後，點「Add category」
- **THEN** 選取 `#00ACC1`

### Requirement: CATEGORIES-9.3 分類表單的內容

The mobile app SHALL 讓分類表單有「Cancel」按鈕、新增時是「Add」而編輯時是「Save」的按鈕、「NAME」下無障礙名稱是「Category name」的名稱欄位，以及「COLOR」下依色盤順序排列的 27 個顏色按鈕：這個範圍的其他分類用的顏色停用，無障礙名稱是「Color <色碼> already in use」；其餘顏色的無障礙名稱是「Select color <色碼>」，點了就改選這個顏色；選取的顏色標示為已選取。

#### Scenario: New Category

- **WHEN** 第一次啟動後開啟「New Category」
- **THEN** 有「Cancel」和「Add」，「NAME」在「COLOR」之前；前九色停用，例如「Color #D81B60 already in use」；後 18 色是「Select color #43A047」到「Select color #F2858D」，只有 `#43A047` 標示為已選取

#### Scenario: Edit Category

- **WHEN** 開啟 Shopping 的「Edit Category」
- **THEN** 有「Save」；`#FBC02D` 沒有停用而且已選取，其他八個預設分類的顏色停用

#### Scenario: 改選顏色

- **WHEN** 在「New Category」點「Select color #C62828」，再點「Color #D81B60 already in use」
- **THEN** 選取的是 `#C62828`

#### Scenario: 其他範圍的分類用的顏色

- **WHEN** 在 Brisbane 的 Group Categories 新增了用 `#C62828` 的「Flights」之後，在 Manage Categories 開啟「New Category」
- **THEN** 只有前九色停用；`#C62828` 是「Select color #C62828」，可以選

#### Scenario: 編輯時其他範圍的分類用的顏色

- **WHEN** 在 Manage Categories 新增了用 `#43A047` 的「Gym」之後，在 Brisbane 的 Group Categories 開啟 Shopping 的「Edit Category」，點「Select color #43A047」
- **THEN** 選取的是 `#43A047`；停用的只有其他八個預設分類的顏色

#### Scenario: 封存的分類用的顏色停用

- **WHEN** 用 `#43A047` 的「Gym」封存之後，開啟「New Category」
- **THEN** 前九色和「Color #43A047 already in use」停用，選取 `#00ACC1`

#### Scenario: 編輯時封存的分類用的顏色停用

- **WHEN** 用 `#43A047` 的「Gym」封存之後，開啟 Shopping 的「Edit Category」
- **THEN** `#FBC02D` 沒有停用而且已選取；其他八個預設分類的顏色和「Color #43A047 already in use」停用

### Requirement: CATEGORIES-10.1 名稱欄位最多 50 個字元，空白時不能存

The mobile app SHALL 讓名稱欄位最多接受 50 個字元，並在名稱去掉頭尾空白後是空的時停用 Add 或 Save。

#### Scenario: 還沒輸入名稱

- **WHEN** 「New Category」的名稱是空的，或只有「   」
- **THEN** Add 停用；輸入「Gym」後 Add 可以按

#### Scenario: 清空名稱

- **WHEN** 在 Shopping 的「Edit Category」清空名稱
- **THEN** Save 停用

#### Scenario: 輸入 51 個字元

- **WHEN** 在名稱欄位一個一個輸入 51 個「a」
- **THEN** 欄位裡只有 50 個「a」

### Requirement: CATEGORIES-11.2 按 Add 或 Save 時存下分類

WHEN 使用者按 Add 或 Save，而名稱沒有和這個範圍的其他分類重複，the mobile app SHALL 把去掉頭尾空白的名稱和選取的顏色存進本機資料，關閉表單，並在列表上顯示存好的分類；儲存完成前再按 Add 或 Save 不會再存一次。

#### Scenario: 新增

- **WHEN** 在「New Category」輸入「 Gym 」，點「Select color #C62828」，按 Add
- **THEN** 表單關閉，列表最後一列是「Gym」，色點是 `#C62828`

#### Scenario: 改預設分類的名稱和顏色

- **WHEN** 把 Shopping 改名為「Groceries」，選 `#43A047`，按 Save
- **THEN** 表單關閉，第三列是「Groceries」，色點是 `#43A047`，沒有「Shopping」

#### Scenario: 只改大小寫

- **WHEN** 把 Shopping 改名為「SHOPPING」，按 Save
- **THEN** 存成「SHOPPING」，不算重複

#### Scenario: 連按兩次

- **WHEN** 輸入「Gym」後連按兩次 Add，第二次在儲存完成之前
- **THEN** 只多出一個「Gym」

#### Scenario: 其他範圍有同名的分類

- **WHEN** Brisbane 的 Group Categories 有「Flights」時，在 Tokyo 的 Group Categories 或 Manage Categories 新增「flights」
- **THEN** 表單關閉，這個範圍的最後一列是「flights」

#### Scenario: 改名成其他範圍的分類的名稱

- **WHEN** Manage Categories 有「Gym」時，在 Brisbane 的 Group Categories 把 Shopping 改名為「gym」，按 Save
- **THEN** 表單關閉，第三列是「gym」，不算重複

### Requirement: CATEGORIES-12.2 名稱重複時在名稱欄位下方提示

IF 按 Add 或 Save 時名稱和這個範圍的其他分類重複（CATEGORIES-4.1），THEN the mobile app SHALL 不儲存、不關閉表單、不跳出提示框，在名稱欄位下方顯示「A category with this name already exists.」並讓螢幕閱讀器念出來，直到名稱被修改。

#### Scenario: 新增同名的分類

- **WHEN** 在「New Category」輸入「food & dining」，按 Add
- **THEN** 表單仍開著，名稱欄位下方顯示這句話，螢幕閱讀器念出來，沒有提示框；按 Cancel 後只有一個 Food & Dining

#### Scenario: 改成其他分類的名稱

- **WHEN** 把 Shopping 改名為「 travel 」，按 Save
- **THEN** 表單仍開著，顯示這句話；按 Cancel 後 Shopping 沒有改變

#### Scenario: 修改名稱

- **WHEN** 出現這句話之後，把名稱改成「food」
- **THEN** 這句話消失

#### Scenario: 封存的分類的名稱

- **WHEN** 「Gym」封存之後，在「New Category」輸入「gym」，按 Add
- **THEN** 表單仍開著，顯示這句話；按 Cancel 後「CATEGORIES」下沒有 gym，「ARCHIVED」下仍是 Gym

#### Scenario: 改成封存的分類的名稱

- **WHEN** 「Gym」封存之後，把 Shopping 改名為「gym」，按 Save
- **THEN** 表單仍開著，顯示這句話；按 Cancel 後 Shopping 沒有改變，「ARCHIVED」下仍是 Gym

### Requirement: CATEGORIES-13.3 色盤的顏色都被用了就不能新增

IF 色盤的 27 色都被這個範圍的其他分類用了，THEN the mobile app SHALL 讓「New Category」不選取任何顏色、停用 Add，並顯示「All category colors are already in use.」。

#### Scenario: 用完 27 色

- **WHEN** 新增 18 個分類用掉最後 18 色，再開啟「New Category」
- **THEN** 27 個顏色都停用，沒有選取的顏色，顯示這句話；輸入「Garden」後 Add 仍停用

#### Scenario: 用完時編輯

- **WHEN** 27 色都被用了，開啟 Travel 的「Edit Category」
- **THEN** `#3949AB` 沒有停用而且已選取，Save 可以按，不顯示這句話

#### Scenario: 其他範圍用完 27 色

- **WHEN** 在 Manage Categories 新增 18 個分類用掉最後 18 色之後，在 Brisbane 的 Group Categories 開啟「New Category」
- **THEN** 選取 `#43A047`，不顯示這句話；輸入「Garden」後 Add 可以按

#### Scenario: 算進封存的分類

- **WHEN** 新增 18 個分類用掉最後 18 色，封存其中有支出使用的「Gym」，再開啟「New Category」
- **THEN** 27 個顏色都停用，沒有選取的顏色，顯示這句話

### Requirement: CATEGORIES-14.2 Uncategorized 不能編輯

IF 分類是預設分類 Uncategorized，THEN the mobile app SHALL 讓它那一列不是可以按的按鈕，點了也不開啟分類表單；其他預設分類都可以點開編輯，封存群組的 Group Categories 除外（CATEGORIES-43.1）。

#### Scenario: 點 Uncategorized

- **WHEN** 點「Uncategorized」那一列
- **THEN** 沒有開啟分類表單

#### Scenario: 其他預設分類

- **WHEN** 點 Food & Dining、Transportation、Shopping、Entertainment、Bills & Utilities、Health、Travel 或 Other
- **THEN** 開啟這個分類的「Edit Category」

#### Scenario: 在 Group Categories 點 Uncategorized

- **WHEN** 在 Brisbane 的 Group Categories 點「Uncategorized」那一列
- **THEN** 沒有開啟分類表單

### Requirement: CATEGORIES-15.1 按 Cancel 時不儲存

WHEN 使用者在分類表單按 Cancel，the mobile app SHALL 關閉表單，不儲存表單裡的任何變更。

#### Scenario: 取消新增

- **WHEN** 在「New Category」輸入「Gym」後按 Cancel
- **THEN** 表單關閉，沒有「Gym」；再開啟「New Category」時名稱是空的

#### Scenario: 取消編輯

- **WHEN** 把 Shopping 改名為「Groceries」並選 `#43A047`，然後按 Cancel
- **THEN** 第三列仍是「Shopping」，色點是 `#FBC02D`

### Requirement: CATEGORIES-16.1 存不進去時提示

IF 分類存不進本機資料，THEN the mobile app SHALL 跳出標題「Unable to Save Category」、內容「Your category could not be saved. Please try again.」的提示框，表單保持開啟並保留輸入，分類維持原本的樣子。

#### Scenario: 新增失敗

- **WHEN** 資料庫無法寫入時，在「New Category」輸入「Gym」按 Add
- **THEN** 跳出這個提示框，表單仍開著，名稱欄位是「Gym」，Add 可以再按；按 Cancel 後沒有「Gym」

#### Scenario: 再試一次

- **WHEN** 新增失敗後資料庫恢復，再按一次 Add
- **THEN** 表單關閉，新增了「Gym」

#### Scenario: 編輯失敗

- **WHEN** 資料庫無法寫入時，把 Shopping 改名為「Groceries」按 Save
- **THEN** 跳出這個提示框；按 Cancel 後仍是「Shopping」

### Requirement: CATEGORIES-17.2 重新啟動後保留分類的變更

WHEN app 重新啟動，the mobile app SHALL 保留新增的分類、分類的改名和改色，以及封存、還原和刪除。

#### Scenario: 重新啟動

- **WHEN** 新增用 `#C62828` 的「Gym」，把 Shopping 改名為「Groceries」並改用 `#43A047`，然後重新啟動 app
- **THEN** Manage Categories 依序是 Food & Dining、Transportation、Groceries、Entertainment、Bills & Utilities、Health、Travel、Other、Uncategorized、Gym，顏色都和重新啟動前一樣

#### Scenario: 封存、還原和刪除之後重新啟動

- **WHEN** 刪除 Other，封存有支出使用的 Gym 和 Health，還原 Health，然後重新啟動 app
- **THEN** 「CATEGORIES」依序是 Food & Dining、Transportation、Shopping、Entertainment、Bills & Utilities、Health、Travel、Uncategorized；「ARCHIVED」下只有 Gym

### Requirement: CATEGORIES-18.1 儲存中不能關閉表單

WHILE 分類正在儲存，the mobile app SHALL 停用 Cancel 和 Add 或 Save，直到存好或存不進去為止。

#### Scenario: 新增中

- **WHEN** 輸入「Gym」按 Add，儲存還沒完成
- **THEN** Cancel 和 Add 都停用，表單仍開著；存好後表單關閉，多了「Gym」

#### Scenario: 編輯中

- **WHEN** 把 Shopping 改名為「Groceries」按 Save，儲存還沒完成
- **THEN** Cancel 和 Save 都停用；存好後表單關閉，第三列是「Groceries」

#### Scenario: 存不進去之後

- **WHEN** 資料庫無法寫入時按 Add
- **THEN** 存不進去之後，Cancel 和 Add 都恢復可以按

### Requirement: CATEGORIES-19.1 建立預設分類失敗時當作本機資料打不開

IF 建立預設分類（CATEGORIES-6.2）失敗，THEN the mobile app SHALL 和本機資料打不開時一樣（SHELL-4.1），顯示「Unable to Load Local Data」和「Your data was not changed.」，不顯示 app 的畫面，並讓本機資料保持開啟前的樣子，不留下任何一個預設分類。

#### Scenario: 第一次啟動時寫不進分類

- **WHEN** 第一次啟動時，寫入最後一個預設分類 Uncategorized 失敗
- **THEN** 顯示這兩行訊息，本機資料的檔案內容和開啟前完全一樣

#### Scenario: 恢復後再啟動

- **WHEN** 寫入恢復後再啟動 app
- **THEN** 九個預設分類依序都在

### Requirement: CATEGORIES-20.1 (manual) 儲存中不能往下滑或按返回鍵關閉表單

WHILE 分類正在儲存，the mobile app SHALL 不讓分類表單因為往下滑或按 Android 的返回鍵而關閉。

#### Scenario: 往下滑或按返回鍵

- **WHEN** 儲存還沒完成時往下滑表單，或在 Android 上按返回鍵
- **THEN** 表單不關閉；存好後才關閉

### Requirement: CATEGORIES-21.1 儲存中鎖住名稱和顏色

WHILE 分類正在儲存，the mobile app SHALL 讓名稱欄位不能編輯，點顏色也不改選，直到存好或存不進去為止。

#### Scenario: 新增中

- **WHEN** 輸入「Gym」按 Add，儲存還沒完成
- **THEN** 名稱欄位不能編輯；點「Select color #C62828」之後選取的仍是 `#43A047`；存好後表單關閉，多了用 `#43A047` 的「Gym」

#### Scenario: 存不進去之後

- **WHEN** 資料庫無法寫入時按 Add
- **THEN** 存不進去之後，名稱欄位恢復可以編輯，點「Select color #C62828」就改選它

### Requirement: CATEGORIES-22.2 沒有指定群組時是個人範圍

WHEN Manage Categories 開啟時網址沒有 `scopeKind=group`，例如從 Settings 開啟，或以 `/manage-categories` 開啟，the mobile app SHALL 以個人範圍開啟，標題是「Manage Categories」，只列出個人分類；以 `/manage-categories` 開啟時它蓋在目前的畫面上，按「Close」回到原來的畫面。

#### Scenario: 從 Settings 開啟

- **WHEN** 在 Manage Categories 新增「Gym」、在 Brisbane 的 Group Categories 新增「Flights」之後，從 Settings 開啟 Manage Categories
- **THEN** 標題是「Manage Categories」，列出九個預設分類和 Gym，沒有 Flights

#### Scenario: 蓋在目前的畫面上

- **WHEN** 以 `/manage-categories` 開啟，再按「Close」
- **THEN** 標題是「Manage Categories」，列出九個預設分類和 Gym；按 Close 之後回到原來的畫面

#### Scenario: 網址只有群組 ID

- **WHEN** 以 `/settings/manage-categories?spaceId=<Brisbane 的群組 ID>` 開啟
- **THEN** 一樣是個人範圍：標題是「Manage Categories」，列出九個預設分類和 Gym，沒有 Flights

#### Scenario: 在只有群組 ID 的網址新增

- **WHEN** 以 `/settings/manage-categories?spaceId=<Brisbane 的群組 ID>` 開啟後新增「Pets」
- **THEN** Pets 是個人分類：從 Settings 開啟 Manage Categories 時列出 Pets

### Requirement: CATEGORIES-23.4 以群組的 ID 開啟時是群組範圍

WHEN 以 `/settings/manage-categories?scopeKind=group&spaceId=<群組 ID>`，或 Group actions 打開的 `/manage-categories?scopeKind=group&spaceId=<群組 ID>`（GROUPS-102.1）開啟，而這是本機資料裡一個群組的 ID，the mobile app SHALL 以這個群組的範圍開啟，標題是「Group Categories」，只列出這個群組的分類。

#### Scenario: 還沒有新增群組分類

- **WHEN** 在 Manage Categories 新增「Gym」之後，以 `scopeKind=group` 和 Brisbane 的群組 ID 開啟
- **THEN** 標題是「Group Categories」，只列出 Brisbane 的九個預設分類，沒有 Gym

#### Scenario: 其他群組的分類

- **WHEN** 在 Brisbane 的 Group Categories 新增「Flights」之後，開啟 Tokyo 的 Group Categories
- **THEN** 只列出九個預設分類，沒有 Flights

#### Scenario: Group actions 打開的網址

- **WHEN** 以 `/manage-categories?scopeKind=group&spaceId=` 加上 Brisbane 的群組 ID 開啟
- **THEN** 標題是「Group Categories」，只列出 Brisbane 的分類

### Requirement: CATEGORIES-24.1 沒有群組 ID 時退回個人範圍

IF 網址有 `scopeKind=group`，卻沒有 `spaceId` 或 `spaceId` 是空的，THEN the mobile app SHALL 以個人範圍開啟 Manage Categories（CATEGORIES-22.2）。

#### Scenario: 沒有 spaceId

- **WHEN** 有個人分類 Gym 和 Brisbane 的分類 Flights 時，以 `/settings/manage-categories?scopeKind=group` 或 `/settings/manage-categories?scopeKind=group&spaceId=` 開啟
- **THEN** 標題是「Manage Categories」，列出九個預設分類和 Gym，沒有 Flights

#### Scenario: 在這裡新增

- **WHEN** 以 `/settings/manage-categories?scopeKind=group` 或 `/settings/manage-categories?scopeKind=group&spaceId=` 開啟後新增「Pets」
- **THEN** Pets 是個人分類：從 Settings 開啟 Manage Categories 時列出 Pets

### Requirement: CATEGORIES-25.1 找不到群組時顯示 Group not found.

IF 網址有 `scopeKind=group`，`spaceId` 卻不是本機資料裡任何群組的 ID，THEN the mobile app SHALL 不開啟任何範圍：以「Group Categories」為標題，只顯示「Group not found.」，沒有「CATEGORIES」和任何分類，導覽列也沒有「Add category」按鈕。

#### Scenario: 不存在的群組

- **WHEN** 有 Brisbane 時，以 `scopeKind=group` 和一個不是任何群組 ID 的 UUID 開啟
- **THEN** 標題是「Group Categories」，顯示「Group not found.」，沒有「CATEGORIES」、分類或「Add category」

#### Scenario: 其他種類的 ID

- **WHEN** `spaceId` 是你的個人空間 ID，或 Shopping 的分類 ID
- **THEN** 一樣只顯示「Group not found.」

### Requirement: CATEGORIES-26.1 在 Group Categories 新增的分類屬於這個群組

WHEN 使用者在 Group Categories 新增分類，the mobile app SHALL 把它歸給這個群組：它只列在這個群組的 Group Categories，不列在 Manage Categories 或其他群組的 Group Categories，重新啟動後也一樣。

#### Scenario: 新增群組分類

- **WHEN** 在 Brisbane 的 Group Categories 新增「Flights」
- **THEN** 表單關閉，Brisbane 的 Group Categories 最後一列是 Flights

#### Scenario: 重新啟動

- **WHEN** 新增之後重新啟動 app
- **THEN** Brisbane 的 Group Categories 仍列出 Flights；Manage Categories 和 Tokyo 的 Group Categories 都沒有 Flights

### Requirement: CATEGORIES-27.1 新增的分類記下建立者和空間

WHEN 使用者新增分類，the mobile app SHALL 記下你的使用者 ID 作為它的建立者，並記下它的空間：個人分類是你的個人空間 ID，群組分類是這個群組的 ID。

#### Scenario: 個人分類

- **WHEN** 在 Manage Categories 新增「Gym」
- **THEN** Gym 的建立者是你的使用者 ID，空間是你的個人空間 ID

#### Scenario: 群組分類

- **WHEN** 在 Brisbane 的 Group Categories 新增「Flights」
- **THEN** Flights 的建立者是你的使用者 ID，空間是 Brisbane 的群組 ID

### Requirement: CATEGORIES-30.1 建立群組時替群組建立預設分類

WHEN 群組建立（GROUPS-8.1），the mobile app SHALL 在存下群組和成員的同一次寫入裡，替這個群組的範圍依序建立九個預設分類（CATEGORIES-2.1），所以其中任何一筆存不進去，就和群組存不進去一樣（GROUPS-12.1），不留下這次的群組、成員或分類。

#### Scenario: 建立群組

- **WHEN** 建立「Brisbane」
- **THEN** Brisbane 的 Group Categories 依序列出九個預設分類，名稱和顏色都和 CATEGORIES-2.1 一樣；它們的空間都是 Brisbane 的群組 ID，ID 都和個人分類的不同

#### Scenario: 分類存不進去

- **WHEN** 建立「Brisbane」時，寫入它的 Uncategorized 失敗
- **THEN** 跳出「Unable to Create Group」的提示框，New Group 仍開著；本機資料和按 Create 之前一樣，沒有群組，也沒有多出分類

### Requirement: CATEGORIES-31.1 改名和改色只改這個範圍的分類

WHEN 使用者在 Manage Categories 或 Group Categories 改分類的名稱或顏色，the mobile app SHALL 只改這個範圍的這個分類，其他範圍的分類都不變，包括同名的預設分類。

#### Scenario: 在 Group Categories 改

- **WHEN** 在 Brisbane 的 Group Categories 把 Shopping 改名為「Groceries」並改用 `#43A047`
- **THEN** Brisbane 的第三列是「Groceries」，色點是 `#43A047`；Manage Categories 和 Tokyo 的 Group Categories 的第三列仍是「Shopping」，色點是 `#FBC02D`

#### Scenario: 在 Manage Categories 改

- **WHEN** 在 Manage Categories 把 Health 改名為「Medical」並改用 `#00ACC1`
- **THEN** Brisbane 的 Group Categories 的第六列仍是「Health」，色點是 `#F4511E`

### Requirement: CATEGORIES-32.3 (e2e) 往左滑露出 Remove 或 Delete

WHEN 使用者在 Manage Categories 或 Group Categories 把「CATEGORIES」下 Uncategorized 以外的分類那一列往左滑，the mobile app SHALL 在那一列露出「Remove」按鈕，按了就移除這個分類（CATEGORIES-34.1、35.1）；把「ARCHIVED」下沒有支出使用的分類那一列往左滑時露出的是「Delete」，按了就刪除它（CATEGORIES-34.1）。按下露出的按鈕時，那一列就收回。Uncategorized、有支出使用的已封存分類，以及封存群組的 Group Categories 裡的分類（CATEGORIES-44.1、45.1），往左滑時都不露出按鈕。

#### Scenario: 往左滑移除

- **WHEN** 在 Manage Categories 把 Other 往左滑，按「Remove」
- **THEN** Other 那一列收回，跳出「Delete Category?」；按 Delete 之後沒有 Other

#### Scenario: Uncategorized

- **WHEN** 把 Uncategorized 往左滑
- **THEN** 沒有露出「Remove」

#### Scenario: 往左滑刪除封存的分類

- **WHEN** 把 Travel 唯一一筆支出搬到 Health 之後（CATEGORIES-40.1），把「ARCHIVED」下的 Travel 往左滑，按「Delete」，再按 Delete
- **THEN** 沒有 Travel，也沒有「ARCHIVED」

### Requirement: CATEGORIES-33.3 螢幕閱讀器的 Remove 和 Delete 動作

The mobile app SHALL 讓「CATEGORIES」下 Uncategorized 以外的每一列有螢幕閱讀器的「Remove」動作，「ARCHIVED」下沒有支出使用的每一列有「Delete」動作，做這個動作和按往左滑露出的按鈕一樣（CATEGORIES-32.3）；Uncategorized、有支出使用的已封存分類，以及封存群組的 Group Categories 裡的分類（CATEGORIES-43.1），都沒有這兩個動作。

#### Scenario: 第一次啟動

- **WHEN** 第一次啟動後打開 Manage Categories 或 Brisbane 的 Group Categories
- **THEN** Uncategorized 以外的八個預設分類有「Remove」，Uncategorized 沒有

#### Scenario: 有支出使用的封存分類

- **WHEN** 有支出使用的 Gym 封存之後
- **THEN** 「Restore Gym」沒有「Delete」，也沒有「Remove」

#### Scenario: 封存的分類不再有支出使用

- **WHEN** Gym 封存之後，Manage Categories 開著時，從 Expenses 分頁把它唯一一筆支出改成 Shopping
- **THEN** 「Restore Gym」有「Delete」

#### Scenario: 封存的群組

- **WHEN** Brisbane 的 Gym 封存、也不再有支出使用之後封存 Brisbane，打開它的 Group Categories
- **THEN** 「ARCHIVED」下的 Gym 沒有「Delete」；還原 Brisbane 之後，「Restore Gym」有「Delete」

### Requirement: CATEGORIES-34.1 刪除沒有支出使用的分類

WHEN 使用者移除沒有支出使用的分類，或刪除「ARCHIVED」下沒有支出使用的分類，the mobile app SHALL 跳出標題「Delete Category?」、內容「This permanently removes the category.」的提示框，選項是「Cancel」和破壞性的「Delete」：按 Delete 就從本機資料永久刪除這個分類，預設分類也一樣，它不再出現在任何畫面上；按 Cancel 什麼都不變。有沒有支出使用，以按下 Remove 或 Delete 那一刻本機資料裡的支出為準。

#### Scenario: 刪除新增的分類

- **WHEN** 新增用 `#43A047` 的「Gym」，移除 Gym，按 Delete
- **THEN** 列表沒有 Gym；再開啟「New Category」時選取 `#43A047`，可以再新增「Gym」

#### Scenario: 刪除預設分類

- **WHEN** 移除 Other，按 Delete
- **THEN** 「CATEGORIES」依序是 Food & Dining、Transportation、Shopping、Entertainment、Bills & Utilities、Health、Travel、Uncategorized；New Expense 的分類清單也沒有 Other

#### Scenario: 取消

- **WHEN** 移除 Other，按 Cancel
- **THEN** Other 仍是第八列

#### Scenario: 在 Group Categories 刪除

- **WHEN** 在 Brisbane 的 Group Categories 移除 Shopping，按 Delete
- **THEN** Brisbane 的 Group Categories 沒有 Shopping；Manage Categories 和 Tokyo 的 Group Categories 仍有 Shopping

#### Scenario: Manage Categories 開著時支出改了分類

- **WHEN** Manage Categories 開著時，從 Expenses 分頁把唯一一筆 Gym 的支出改成 Shopping，再移除 Gym
- **THEN** 跳出「Delete Category?」

#### Scenario: 刪除封存的分類

- **WHEN** 封存的 Gym 已經沒有支出使用，對「Restore Gym」做「Delete」，按 Delete
- **THEN** 沒有 Gym，也沒有「ARCHIVED」

### Requirement: CATEGORIES-35.1 移除有支出使用的分類時詢問封存

WHEN 使用者移除有支出使用的分類，the mobile app SHALL 跳出標題「Archive “<名稱>”?」、內容「This category is used by <筆數> expenses. Existing expenses will keep their category, but it will no longer appear for new expenses.」的提示框，筆數是 1 時是「1 expense」，選項是「Cancel」、「Move Expenses…」和「Archive」；筆數是按下 Remove 那一刻本機資料裡使用這個分類的支出的筆數。按 Cancel 什麼都不變。

#### Scenario: 一筆支出

- **WHEN** 有一筆 Gym 的支出時移除 Gym
- **THEN** 跳出「Archive “Gym”?」，內容是「This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses.」，選項是 Cancel、Move Expenses… 和 Archive

#### Scenario: 兩筆支出

- **WHEN** 有兩筆 Gym 的支出時移除 Gym
- **THEN** 內容是「This category is used by 2 expenses. Existing expenses will keep their category, but it will no longer appear for new expenses.」

#### Scenario: Manage Categories 開著時新增的支出

- **WHEN** Manage Categories 開著時，從 Expenses 分頁新增一筆 Gym 的支出，再移除 Gym
- **THEN** 跳出「Archive “Gym”?」，內容是「This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses.」

#### Scenario: 分類改了名

- **WHEN** 有一筆 Gym 的支出時把 Gym 改名為「Fitness」，再移除 Fitness
- **THEN** 跳出「Archive “Fitness”?」，內容是「This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses.」

#### Scenario: 取消

- **WHEN** 按 Cancel
- **THEN** Gym 仍在「CATEGORIES」下，支出都沒有改變

### Requirement: CATEGORIES-36.1 選 Archive 時封存

WHEN 使用者在「Archive “<名稱>”?」選 Archive，the mobile app SHALL 封存這個分類：它從「CATEGORIES」移到「ARCHIVED」下（CATEGORIES-37.2），不再供新支出選用（LEDGER-14.3、17.5），使用它的支出都不變。

#### Scenario: 封存

- **WHEN** 有兩筆 Gym 的支出時移除 Gym，選 Archive
- **THEN** 「CATEGORIES」下沒有 Gym，「ARCHIVED」下有「Restore Gym」；兩筆支出存的分類仍是 Gym 的 ID、名稱和顏色

### Requirement: CATEGORIES-37.2 ARCHIVED 列出這個範圍封存的分類

WHILE 這個範圍有封存的分類，the mobile app SHALL 在「CATEGORIES」的分類下面顯示「ARCHIVED」，依儲存的順序列出這個範圍封存的分類，每一列有分類顏色的色點、分類名稱和「Restore」，無障礙名稱是「Restore <名稱>」，封存群組的 Group Categories 裡這幾列只有色點和分類名稱，不是按鈕，無障礙名稱是分類名稱；最後一列下面顯示「Archived categories remain on historical expenses and in Insights.」。這個範圍沒有封存的分類時，不顯示「ARCHIVED」和這句話。

#### Scenario: 沒有封存的分類

- **WHEN** 第一次啟動後打開 Manage Categories
- **THEN** 沒有「ARCHIVED」，也沒有這句話

#### Scenario: 封存兩個分類

- **WHEN** 依序封存有支出使用的 Gym 和 Health
- **THEN** 「CATEGORIES」的分類後面是「ARCHIVED」，依序是「Restore Health」和「Restore Gym」，每一列有色點、名稱和「Restore」；最後是這句話

#### Scenario: 其他範圍

- **WHEN** 封存個人分類 Gym 之後，打開 Brisbane 的 Group Categories
- **THEN** 沒有「ARCHIVED」

#### Scenario: 封存的群組

- **WHEN** Brisbane 的 Gym 封存之後封存 Brisbane，打開它的 Group Categories
- **THEN** 「ARCHIVED」下是有色點的「Gym」，沒有「Restore」，也不是按鈕；最後一列下面仍是這句話

### Requirement: CATEGORIES-38.2 點封存的分類就還原

WHEN 使用者點「ARCHIVED」下的分類，the mobile app SHALL 還原它，不開啟分類表單：它回到「CATEGORIES」下儲存的順序裡的位置（CATEGORIES-7.5），再供新支出選用，使用它的支出都不變；在封存群組的 Group Categories 裡點了，什麼都不變。

#### Scenario: 還原

- **WHEN** 封存有支出使用的 Health 之後，點「Restore Health」
- **THEN** 沒有開啟分類表單；Health 回到第六列，沒有「ARCHIVED」；New Expense 的分類清單又有 Health；支出都沒有改變

#### Scenario: 封存的群組

- **WHEN** Brisbane 的 Gym 封存之後封存 Brisbane，在它的 Group Categories 點「ARCHIVED」下的 Gym
- **THEN** Gym 仍在「ARCHIVED」下，沒有開啟分類表單；還原 Brisbane 之後點「Restore Gym」，Gym 就還原

### Requirement: CATEGORIES-39.1 選 Move Expenses… 時列出可以搬去的分類

WHEN 使用者在「Archive “<名稱>”?」選 Move Expenses…，the mobile app SHALL 打開標題是「Move <名稱> Expenses」的清單，依儲存的順序列出這個範圍其他未封存的分類，包括 Uncategorized，沒有標示為已選取的分類，並有「Cancel」按鈕；按 Cancel 就關閉清單，什麼都不變。

#### Scenario: 打開清單

- **WHEN** 有 Gym 的支出時移除 Gym，選 Move Expenses…
- **THEN** 打開「Move Gym Expenses」，依序是九個預設分類，沒有 Gym，沒有標示為已選取的

#### Scenario: 其他範圍的分類

- **WHEN** 建立「Brisbane」之後，有 Gym 的支出時移除 Gym，選 Move Expenses…
- **THEN** 清單依序只有個人範圍的九個預設分類，沒有 Brisbane 的分類

#### Scenario: 不列封存的分類

- **WHEN** Health 封存之後，對 Gym 選 Move Expenses…
- **THEN** 清單沒有 Health

#### Scenario: 取消

- **WHEN** 打開清單後按 Cancel
- **THEN** 清單關閉，Gym 仍在「CATEGORIES」下，支出都沒有改變

### Requirement: CATEGORIES-40.1 選一個分類時把支出搬過去再封存

WHEN 使用者在「Move <名稱> Expenses」按一個分類，the mobile app SHALL 在同一次寫入裡，把使用這個分類的每一筆支出改成使用按的那個分類（存它的 ID 和現在的名稱、顏色），並封存這個分類（CATEGORIES-36.1），然後關閉清單；支出的其他欄位和其他支出都不變，儲存完成前再按一次也只搬一次。

#### Scenario: 搬到 Shopping

- **WHEN** 有兩筆 Gym 和一筆 Health 的支出時，把 Gym 的支出搬到 Shopping
- **THEN** 清單關閉；兩筆 Gym 的支出存的分類是 Shopping 的 ID、「Shopping」和 `#FBC02D`，其他欄位不變；Health 的支出不變；「Restore Gym」有「Delete」

#### Scenario: 搬到改了名的分類

- **WHEN** 把 Shopping 改名為「Groceries」並改用 `#00ACC1` 之後，把 Gym 的支出搬到 Groceries
- **THEN** 支出存的分類名稱和顏色是「Groceries」和 `#00ACC1`

#### Scenario: 連按兩次

- **WHEN** 在儲存完成前連按兩次 Shopping
- **THEN** 沒有跳出提示框；支出都改成 Shopping，Gym 封存

### Requirement: CATEGORIES-41.1 封存、還原、刪除或搬移存不進去時提示

IF 封存、還原、刪除或搬移支出存不進本機資料，THEN the mobile app SHALL 跳出標題「Unable to Update Category」、內容「Your change could not be saved. Please try again.」的提示框，分類和支出都和之前一樣；搬移時不論哪一筆存不進去，都一筆支出也不改、也不封存，「Move <名稱> Expenses」仍開著。

#### Scenario: 刪除失敗

- **WHEN** 資料庫無法寫入時移除 Other，按 Delete
- **THEN** 跳出這個提示框，Other 仍是第八列

#### Scenario: 封存失敗

- **WHEN** 資料庫無法寫入時移除有支出使用的 Gym，選 Archive
- **THEN** 跳出這個提示框，Gym 仍在「CATEGORIES」下，沒有「ARCHIVED」

#### Scenario: 還原失敗

- **WHEN** 資料庫無法寫入時點「Restore Gym」
- **THEN** 跳出這個提示框，Gym 仍在「ARCHIVED」下

#### Scenario: 搬移失敗

- **WHEN** 把兩筆 Gym 的支出搬到 Shopping 時，不論哪一筆寫入失敗
- **THEN** 跳出這個提示框，「Move Gym Expenses」仍開著；本機資料和按 Shopping 之前一樣

#### Scenario: 再試一次

- **WHEN** 搬移失敗後資料庫恢復，再按一次 Shopping
- **THEN** 清單關閉，支出都改成 Shopping，Gym 封存

### Requirement: CATEGORIES-42.2 About categories 說明

The mobile app SHALL 在 Manage Categories 和 Group Categories 的「CATEGORIES」旁放一個無障礙名稱是「About categories」的按鈕，按了跳出標題「About Categories」、內容「Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed.」的提示框；封存群組的 Group Categories 沒有這個按鈕（CATEGORIES-43.1）。

#### Scenario: Manage Categories

- **WHEN** 在 Manage Categories 按「About categories」
- **THEN** 跳出這個提示框；這個按鈕在「CATEGORIES」之後、第一個分類之前

#### Scenario: Group Categories

- **WHEN** 在 Brisbane 的 Group Categories 按「About categories」
- **THEN** 跳出同一個提示框

#### Scenario: 找不到群組

- **WHEN** 以不是任何群組 ID 的 UUID 開啟 Group Categories
- **THEN** 沒有「About categories」

### Requirement: CATEGORIES-43.1 封存群組的 Group Categories 不能新增、編輯或移除分類

WHILE 群組已封存，the mobile app SHALL 在它的 Group Categories 照常列出這個群組的分類（CATEGORIES-7.5），在最上面、「CATEGORIES」之前顯示「Archived group. Categories are read-only.」，導覽列沒有「Add category」，畫面上也沒有「About categories」；「CATEGORIES」下的分類那一列都不是按鈕，點了不開啟分類表單，也沒有螢幕閱讀器的「Remove」動作（往左滑見 CATEGORIES-44.1）。畫面每次出現時，例如切回 Settings 分頁時，都照本機資料裡這個群組那時有沒有封存來顯示。

#### Scenario: 封存的 Brisbane

- **WHEN** 在 Brisbane 的 Group Categories 新增「Flights」，封存 Brisbane 之後，以網址開啟它的 Group Categories
- **THEN** 標題是「Group Categories」，由上而下是「Archived group. Categories are read-only.」、「CATEGORIES」、九個預設分類和 Flights；導覽列沒有「Add category」，畫面上也沒有「About categories」

#### Scenario: 點分類

- **WHEN** 在這個畫面點 Shopping、Flights 或 Uncategorized
- **THEN** 沒有開啟分類表單；這幾列都不是按鈕，停用的按鈕也不是

#### Scenario: 螢幕閱讀器

- **WHEN** 用螢幕閱讀器看這個畫面的分類
- **THEN** 沒有任何一列有「Remove」動作

#### Scenario: 開著畫面時封存

- **WHEN** Brisbane 的 Group Categories 開在 Settings 分頁時，在 Groups 分頁封存 Brisbane，再切回 Settings 分頁
- **THEN** Group Categories 顯示這句話，導覽列沒有「Add category」，畫面上沒有「About categories」，沒有任何一列有「Remove」動作，點 Shopping 沒有開啟分類表單

#### Scenario: 還原之後

- **WHEN** 在 Archived Groups 還原 Brisbane，再以網址開啟它的 Group Categories
- **THEN** 沒有這句話；導覽列有「Add category」，畫面上有「About categories」，Uncategorized 以外的分類都有「Remove」，點 Shopping 開啟「Edit Category」

#### Scenario: 開著畫面時還原

- **WHEN** 封存的 Brisbane 的 Group Categories 開在 Settings 分頁時，以網址在 Groups 分頁打開 Brisbane 的畫面，按「Restore Group」，再切回 Settings 分頁
- **THEN** Group Categories 不再顯示這句話，導覽列有「Add category」，畫面上有「About categories」，Uncategorized 以外的分類都有「Remove」，點 Shopping 開啟「Edit Category」

#### Scenario: 其他畫面

- **WHEN** Brisbane 封存時，打開 Manage Categories 或未封存的 Tokyo 的 Group Categories
- **THEN** 沒有這句話，導覽列有「Add category」

### Requirement: CATEGORIES-44.1 (manual) 封存群組的分類往左滑不露出按鈕

WHILE 群組已封存，the mobile app SHALL 讓它的 Group Categories 裡「CATEGORIES」下的分類那一列往左滑時不露出任何按鈕；群組封存之前已經往左滑開的那一列，回到這個畫面時也收回，不再露出「Remove」。

#### Scenario: 往左滑

- **WHEN** 封存 Brisbane 之後，以網址開啟它的 Group Categories，把 Shopping 那一列往左滑
- **THEN** 沒有露出「Remove」或其他按鈕

#### Scenario: 封存前已經滑開

- **WHEN** Brisbane 的 Group Categories 開在 Settings 分頁時，把 Shopping 那一列往左滑露出「Remove」，再到 Groups 分頁封存 Brisbane，然後切回 Settings 分頁
- **THEN** Shopping 那一列已經收回，沒有「Remove」

### Requirement: CATEGORIES-45.1 (manual) 封存群組「ARCHIVED」下的分類往左滑不露出按鈕

WHILE 群組已封存，the mobile app SHALL 讓它的 Group Categories 裡「ARCHIVED」下的分類那一列往左滑時不露出任何按鈕，沒有支出使用的分類也一樣；群組封存之前已經往左滑開的那一列，回到這個畫面時也收回，不再露出「Delete」。群組還原之後，照 CATEGORIES-32.3 露出按鈕。

#### Scenario: 往左滑

- **WHEN** Brisbane 的 Gym 封存、也不再有支出使用之後封存 Brisbane，以網址開啟它的 Group Categories，把「ARCHIVED」下的 Gym 往左滑
- **THEN** 沒有露出「Delete」或其他按鈕

#### Scenario: 封存前已經滑開

- **WHEN** Brisbane 的 Gym 封存、也不再有支出使用之後，Brisbane 的 Group Categories 開在 Settings 分頁時，把「ARCHIVED」下的 Gym 往左滑露出「Delete」，再到 Groups 分頁封存 Brisbane，然後切回 Settings 分頁
- **THEN** Gym 那一列已經收回，沒有「Delete」

#### Scenario: 還原之後

- **WHEN** 還原 Brisbane 之後，在它的 Group Categories 把 Gym 往左滑
- **THEN** 露出「Delete」

### Requirement: CATEGORIES-46.1 (manual) About categories 圖示與標題對齊

The mobile app SHALL 讓 Manage Categories 與未封存群組的 Group Categories 上，About categories 的資訊圖示緊鄰 CATEGORIES 標題右邊，圖示的可見中心與標題文字的可見中心垂直對齊，並保留至少 44 pt（iOS）或 48 dp（Android）的可點擊範圍、About categories 無障礙名稱及 CATEGORIES-42.2 的說明。

#### Scenario: 預設字級

- **WHEN** 在 iPhone 與 Android 手機上分別打開 Manage Categories 與 Brisbane 的 Group Categories
- **THEN** 圖示與 CATEGORIES 在同一行且上下置中，沒有因標題的底部間距而向下偏移；點圖示開啟 About Categories

#### Scenario: 放大的文字

- **WHEN** 把字級放到系統最大的輔助使用字級，再打開上述畫面
- **THEN** 標題與圖示仍在同一個標題區且垂直置中，不重疊、不裁切，圖示可點範圍不因圖示本身較小而縮小

### Requirement: CATEGORIES-47.1 (e2e) 上下捲動分類不觸發列的操作

WHEN 使用者從 Manage Categories 或 Group Categories 的分類列開始上下拖曳，the mobile app SHALL 捲動分類清單，不露出 Remove 或 Delete、不開啟 Edit Category、不還原封存分類；對已露出動作的列向右滑時只收起動作，不執行該列的點擊或移除，也不返回上一個畫面。

#### Scenario: 從分類列往上捲動

- **WHEN** 在 Manage Categories 新增 Scroll 1 到 Scroll 12，清單頂端的 Shopping 可見、下方的 Scroll 6 不可見時，從 Shopping 那一列向上拖曳
- **THEN** 清單往下捲，原本不可見的 Scroll 6 變成可見，沒有 Remove、Delete 或 Edit Category；不再捲動就能點 Scroll 6，這時才開啟它的 Edit Category

#### Scenario: 收起 Remove

- **WHEN** 把 Shopping 向左滑露出 Remove，再向右滑
- **THEN** 留在同一個分類管理畫面，Remove 消失，Shopping 仍在，沒有 Edit Category 或 Delete Category?，之後點 Shopping 才開啟 Edit Category

#### Scenario: 封存分類

- **WHEN** 這個長清單的 Travel 已封存、其支出已搬到 Health，捲到底部從 Restore Travel 那一列向下拖曳
- **THEN** 清單往上捲，原本被上緣遮住的分類重新露出；捲回底部時仍有 ARCHIVED 與 Restore Travel，未封存清單裡沒有 Travel，沒有開啟表單或露出 Delete

#### Scenario: 群組分類

- **WHEN** 在 Brisbane 的 Group Categories 建立相同的長清單與封存分類，重複上述向上與向下拖曳
- **THEN** 清單確實捲動，沒有編輯、移除或還原分類，Travel 仍封存於 Brisbane

### Requirement: CATEGORIES-48.1 (manual) 分類左滑容許自然的縱向偏移

WHEN 使用者從分類列往左拖曳，且開始拖曳時橫向位移大於縱向位移，the mobile app SHALL 容許手指的縱向偏移並依 CATEGORIES-32.3 露出該列的動作，橫向拖曳成立後直到放手都不被清單的上下捲動搶走；開始拖曳時縱向位移大於或等於橫向則只捲動清單，方向確定後直到放手不再切換，沒有動作的列仍不露出按鈕，也不把拖曳當成點擊。

#### Scenario: 稍微向上的左滑

- **WHEN** 在 Manage Categories 從 Shopping 列中央以一次連續手勢往左約 80 pt、往上約 60 pt，再放手
- **THEN** Shopping 的 Remove 露出，清單沒有改成上下捲動，沒有開啟 Edit Category；往下偏移 60 pt 時也一樣

#### Scenario: 主要是上下滑

- **WHEN** 從 Shopping 往上約 80 pt、往左約 60 pt，或兩方向各約 80 pt
- **THEN** 只捲動清單，不露出 Remove，不開啟 Edit Category

#### Scenario: 其他分類狀態

- **WHEN** 對沒有支出使用的已封存 Travel 作相同的斜向左滑
- **THEN** 露出 Delete；對 Uncategorized、有支出使用的已封存分類，或封存群組裡的分類作相同動作時，不露出按鈕、不開啟表單、也不還原分類

#### Scenario: 群組分類與 Android

- **WHEN** 在未封存群組的 Group Categories，或在 Android 的 Manage Categories，重複上述斜向與垂直拖曳
- **THEN** 動作選擇與不誤觸的結果相同，pt 在 Android 以 dp 計

### Requirement: CATEGORIES-49.1 (e2e) 鍵盤開著時色盤捲得到也點得到

WHILE 分類表單開著鍵盤，the mobile app SHALL 讓色盤的每個顏色都捲得到，這個範圍的其他分類沒有用的顏色點一次就選取，鍵盤保持開著；鍵盤收起後，表單不留下鍵盤佔用的空白。

#### Scenario: 最後一個顏色

- **WHEN** 在 360×640 dp 的 Android 手機或 iPhone 17 打開 New Category，在「Category name」輸入 Cafe，鍵盤開著時往上捲動表單
- **THEN** 「Select color #F2858D」捲到鍵盤上方；點一次就標示為已選取，鍵盤還開著，接著輸入的 Bar 接在名稱後面，名稱是 Cafe Bar

#### Scenario: 捲回最前面

- **WHEN** 接著往下捲動表單
- **THEN** 「Category name」和「Color #D81B60 already in use」都捲得回來；點一次「Select color #43A047」就標示為已選取

#### Scenario: 收起鍵盤

- **WHEN** 在 360×640 dp 的 Android 手機收起鍵盤
- **THEN** 不用捲動就看得到「Category name」和「Select color #F2858D」

### Requirement: CATEGORIES-50.1 (e2e) 捲動清單或按分類列時收起露出的動作

WHILE 分類列露出「Remove」或「Delete」，WHEN 使用者捲動 Manage Categories 或 Group Categories 的分類清單，或按分類列開啟 Edit Category 或還原封存的分類，the mobile app SHALL 收起所有露出的動作，不移除任何分類。

#### Scenario: 從別列捲動清單

- **WHEN** 在 Manage Categories 新增 Scroll 1 到 Scroll 8，把 Shopping 往左滑露出「Remove」，從 Health 那一列往上拖曳
- **THEN** 清單捲動，「Remove」收起，沒有 Edit Category 或 Delete Category?

#### Scenario: 從這一列捲動清單

- **WHEN** 同一個清單捲回頂端，把 Shopping 往左滑露出「Remove」，從 Shopping 那一列往上拖曳
- **THEN** 清單捲動，「Remove」收起，沒有 Edit Category 或 Delete Category?

#### Scenario: 按別列

- **WHEN** 同一個清單捲回頂端，把 Shopping 往左滑露出「Remove」，按 Health 那一列
- **THEN** 開啟 Health 的 Edit Category；按 Cancel 之後沒有「Remove」，Shopping 還在

#### Scenario: 按這一列

- **WHEN** 把 Shopping 往左滑露出「Remove」，按 Shopping 那一列
- **THEN** 開啟 Shopping 的 Edit Category；按 Cancel 之後沒有「Remove」，Shopping 還在

### Requirement: CATEGORIES-60.1 唯讀副本的 Group Categories 只能看

WHILE 群組是唯讀副本（sync 的 SYNC-302.1），the mobile app SHALL 不管它有沒有封存，都照封存群組的 Group Categories 顯示它的分類（CATEGORIES-43.1 到 CATEGORIES-45.1），只有最上面那句話不同：是「Read-only copy. Categories are read-only.」。

#### Scenario: 唯讀副本的 Brisbane

- **WHEN** 在 Brisbane 的 Group Categories 新增「Flights」，Brisbane 成為唯讀副本之後，從它的 Group actions 打開「Categories」
- **THEN** 由上而下是「Read-only copy. Categories are read-only.」、「CATEGORIES」、九個預設分類和 Flights；導覽列沒有「Add category」，畫面上也沒有「About categories」；點 Flights 沒有開啟分類表單，分類那幾列都不是按鈕，也沒有螢幕閱讀器的「Remove」動作

#### Scenario: 封存的唯讀副本

- **WHEN** 封存唯讀副本 Brisbane 之後，打開它的 Group Categories
- **THEN** 最上面仍是「Read-only copy. Categories are read-only.」，不是「Archived group. Categories are read-only.」

### Requirement: CATEGORIES-61.1 常見商家和它們的預設分類

The domain package SHALL 提供一份常見商家的清單，每個商家有一個以上的別名和一個預設分類（CATEGORIES-2.1）的名稱：Food & Dining 是 McDonald's（別名「McDonald's」、「McDonalds」、「麥當勞」）、Starbucks（「Starbucks」、「星巴克」）、KFC（「KFC」、「肯德基」）、Burger King（「Burger King」、「漢堡王」）、Domino's（「Domino's」、「Dominos」、「達美樂」）、Pizza Hut（「Pizza Hut」、「必勝客」）、Dunkin'（「Dunkin」）、Uber Eats（「Uber Eats」、「UberEats」）、7-Eleven（「7-Eleven」、「7 Eleven」、「7-11」）；Transportation 是 Uber（「Uber」）、Lyft（「Lyft」）、DiDi（「DiDi」、「滴滴」）；Shopping 是 Amazon（「Amazon」、「亞馬遜」）、IKEA（「IKEA」、「宜家」）、Uniqlo（「Uniqlo」、「優衣庫」）、Zara（「Zara」）、H&M（「H&M」）、Nike（「Nike」）、Costco（「Costco」、「好市多」）、Walmart（「Walmart」、「沃爾瑪」）；Entertainment 是 Netflix（「Netflix」）、Spotify（「Spotify」）、YouTube（「YouTube」）、Disney+（「Disney+」、「Disney Plus」）、Steam（「Steam」）、PlayStation（「PlayStation」）、Nintendo（「Nintendo」、「任天堂」）；Travel 是 Airbnb（「Airbnb」）、Booking.com（「Booking.com」）、Expedia（「Expedia」）；清單隨 domain 提供，查它不連任何服務。

#### Scenario: 每個別名

- **WHEN** 拿清單上每個別名當標題來查
- **THEN** 回答的都是它的商家的預設分類：「麥當勞」是 Food & Dining，「滴滴」是 Transportation，「好市多」是 Shopping，「Disney Plus」是 Entertainment，「Booking.com」是 Travel

#### Scenario: 30 個商家

- **WHEN** 數清單上的商家
- **THEN** 有 30 個：Food & Dining 9 個、Transportation 3 個、Shopping 8 個、Entertainment 7 個、Travel 3 個

### Requirement: CATEGORIES-62.3 標題對到商家

WHEN 拿一個支出的標題來查商家，the domain package SHALL 先把標題和別名都做 Unicode 的 NFKC 正規化、轉成小寫、把彎的撇號「’」換成「'」，再找出現在標題裡的別名（CATEGORIES-61.1）：別名的第一個字元是 ASCII 的英文字母或數字時，標題裡緊接在它前面的字元不能是 ASCII 的英文字母或數字，別名的最後一個字元是 ASCII 的英文字母或數字時，緊接在它後面的字元也不能是；別名的第一個字元是 ASCII 的數字時，緊接在它前面的也不能是前面接著 ASCII 數字的連字號「-」，別名的最後一個字元是 ASCII 的數字時，緊接在它後面的也不能是後面接著 ASCII 數字的連字號；標題裡的一個「滴滴」是「點點滴滴」、「点点滴滴」或「滴滴答答」的一部分時，那一個不算，一個「亞馬遜」是「亞馬遜雨林」或「亞馬遜河」的一部分時，那一個不算，標題裡別的「滴滴」或「亞馬遜」仍照這些規則各自看；其他情況出現在標題的任何位置都算；有幾個別名對到時取最長的，長度是別名的字元數，但一個漢字（Unicode 的 Han 文字）算兩個，一樣長時取在標題裡最前面的，位置看這個別名算數的出現裡最前面的那一次，不算的出現不看，回答這個別名的商家的預設分類的名稱，沒有別名對到時回答沒有。

#### Scenario: 大小寫和前後的字

- **WHEN** 標題是「netflix」、「NETFLIX」、「Netflix subscription」、「Monthly Netflix」、「Netflix, Oct」
- **THEN** 都回答 Entertainment

#### Scenario: 全形

- **WHEN** 標題是「ＩＫＥＡ」、「Ｈ＆Ｍ」、「７－１１」
- **THEN** 分別回答 Shopping、Shopping、Food & Dining

#### Scenario: 撇號

- **WHEN** 標題是「McDonald's」、「McDonald’s」、「mcdonalds」、「Dominos pizza」、「Dunkin」、「Dunkin' Donuts」
- **THEN** 都回答 Food & Dining

#### Scenario: 所有格

- **WHEN** 標題是「Uber's ride」、「Amazon’s order」、「Nike's」
- **THEN** 分別回答 Transportation、Shopping、Shopping

#### Scenario: 別名只是另一個字的一部分

- **WHEN** 標題是「Parents」、「Uberx」、「Superuber」、「Steamed buns」、「Unikea」、「17-11」、「7-110」、「Lyft2」
- **THEN** 都回答沒有

#### Scenario: 英文別名緊接著中文

- **WHEN** 標題是「Uber叫車」、「去IKEA買櫃子」
- **THEN** 分別回答 Transportation、Shopping

#### Scenario: 中文別名在任何位置

- **WHEN** 標題是「星巴克」、「早上的星巴克咖啡」、「在好市多買牛奶」
- **THEN** 分別回答 Food & Dining、Food & Dining、Shopping

#### Scenario: 不是商家的滴滴和亞馬遜

- **WHEN** 標題是「滴滴」、「滴滴 去機場」、「滴滴打車」、「叫滴滴」、「搭滴滴」、「滴滴回家」、「亞馬遜」、「亞馬遜Prime」、「亞馬遜訂單」、「日本亞馬遜」、「在亞馬遜買書」、「點點滴滴」、「滴滴答答」、「亞馬遜雨林」、「亞馬遜河」、「點點滴滴紀念冊」、「亞馬遜河遊船」
- **THEN** 前六個都回答 Transportation，接著五個都回答 Shopping，後六個都回答沒有

#### Scenario: 同一個標題裡另一個滴滴或亞馬遜

- **WHEN** 標題是「點點滴滴 滴滴」、「滴滴答答 叫滴滴」、「滴滴 點點滴滴」、「亞馬遜雨林 亞馬遜」、「亞馬遜河 亞馬遜」、「亞馬遜 亞馬遜河」
- **THEN** 前三個都回答 Transportation，後三個都回答 Shopping

#### Scenario: 簡體字

- **WHEN** 標題是「点点滴滴」、「亚马逊」、「亚马逊雨林」、「亚马逊河」、「点点滴滴纪念册」、「点点滴滴 滴滴」
- **THEN** 前五個都回答沒有，「点点滴滴 滴滴」回答 Transportation

#### Scenario: 日期裡的 7-11

- **WHEN** 標題是「7-11-2026」、「2026-7-11」、「2026-07-11」、「７－１１－２０２６」、「7-11 2026」、「7-11-ATM」、「ATM-7-11」、「2026-7-11 7-11」、「7-11 2026-7-11」
- **THEN** 前四個都回答沒有，後五個都回答 Food & Dining

#### Scenario: 日期裡的 7-Eleven

- **WHEN** 標題是「2026-7-Eleven」、「2026-7 Eleven」、「7-Eleven-2026」、「ATM-7-Eleven」
- **THEN** 前兩個都回答沒有，後兩個都回答 Food & Dining

#### Scenario: 日期後面以字母開頭的別名

- **WHEN** 標題是「2026-12-Uber」
- **THEN** 回答 Transportation

#### Scenario: 別名尾端不是字母或數字

- **WHEN** 標題是「Disney+」、「Disney+annual」、「Disney」
- **THEN** 前兩個回答 Entertainment，「Disney」回答沒有

#### Scenario: 取最長的

- **WHEN** 標題是「Uber Eats」、「UberEats order」、「Uber to Starbucks」
- **THEN** 分別回答 Food & Dining、Food & Dining、Food & Dining

#### Scenario: 一個漢字算兩個

- **WHEN** 標題是「麥當勞 Uber」、「Uber 麥當勞」、「宜家 Uber」、「Uber 宜家」、「麥當勞 Spotify」
- **THEN** 分別回答 Food & Dining、Food & Dining、Shopping、Transportation、Entertainment

#### Scenario: 一樣長時取最前面的

- **WHEN** 標題是「Uber Zara」、「Zara Uber」、「IKEA 7-11」
- **THEN** 分別回答 Transportation、Shopping、Shopping

#### Scenario: 一樣長時看算數的那一次出現

- **WHEN** 標題是「2026-7-11 Uber 7-11」、「點點滴滴 Zara 滴滴」、「Uber Zara Uber」
- **THEN** 分別回答 Transportation、Shopping、Transportation：日期裡的「7-11」和「點點滴滴」裡的「滴滴」不算，算數的「7-11」和「滴滴」都在 Uber 和 Zara 後面；「Uber Zara Uber」的兩個「Uber」都算數，看前面那一個，它在 Zara 前面

#### Scenario: 沒有對到

- **WHEN** 標題是空的、只有空白、「Coffee run」、「Booking」、「Burger」
- **THEN** 都回答沒有

### Requirement: CATEGORIES-63.3 分類的 emoji

The mobile app SHALL 依分類現在的名稱決定它的 emoji，不存起來也不同步，iOS 和 Android 一樣：不分大小寫，由上而下取下面第一列有關鍵字對到的，但只有一個漢字的中文關鍵字只在沒有對到英文關鍵字或兩個漢字以上的中文關鍵字時才算，這時也由上而下取第一列對到的，都對不到時是 🏷️；英文關鍵字要出現在名稱裡一個字的開頭，也就是緊接在它前面的字元不是英文字母，標了「整個字」的英文關鍵字後面緊接的字元也不能是英文字母；中文關鍵字出現在名稱的任何位置都算，只有「家」緊接在前面的字元不能是漢字（Unicode 的 Han 文字）；emoji 照下面寫的字元顯示，包括寫在裡面的 U+FE0F，依序是：☕️：coffee、cafe、café、咖啡；🛒：grocer、supermarket、買菜、超市、菜市；🍽️：food、dining、restaurant、meal、lunch、dinner、breakfast、餐、食、飯；⛽️：fuel、petrol、parking、加油、停車；🚗：transport、taxi、uber、commute、整個字的 car 和 cars、交通、捷運、計程車、公車、高鐵；✈️：travel、trip、flight、hotel、vacation、holiday、旅、機票、住宿、飯店；🏠：rent、整個字的 home 和 homes、house、房、家；⚡️：整個字的 bill 和 bills、utilit、electric、internet、帳單、水電、電費、網路；🛍️：shop、cloth、購物、衣；🎟️：entertain、movie、cinema、game、music、娛樂、電影、遊戲；💊：health、medic、doctor、pharmac、醫、藥、健康；🏃：sport、gym、fitness、運動、健身；🎁：gift、present、禮；🐾：整個字的 pet、pets、dog、dogs、cat、cats，和寵物；📚：educat、school、book、course、tuition、學、書。

#### Scenario: 預設分類

- **WHEN** 各新增一筆九個預設分類的支出
- **THEN** 卡片上的 emoji（LEDGER-33.5）依序是 Food & Dining 🍽️、Transportation 🚗、Shopping 🛍️、Entertainment 🎟️、Bills & Utilities ⚡️、Health 💊、Travel ✈️、Other 🏷️、Uncategorized 🏷️

#### Scenario: Android

- **WHEN** 在 Android 上各新增一筆九個預設分類的支出
- **THEN** emoji 和 iOS 上的一樣

#### Scenario: 自己新增的分類

- **WHEN** 分類的名稱是「Gym」、「My Pets」、「買菜」、「房租」、「COFFEE」、「Kids school」、「Car」、「Gifts」、「每週買菜」
- **THEN** emoji 分別是 🏃、🐾、🛒、🏠、☕️、📚、🚗、🎁、🛒

#### Scenario: 關鍵字只是另一個字的一部分

- **WHEN** 分類的名稱是「Parents」、「Seafood」、「Catering」、「Cards」、「Petrol」
- **THEN** emoji 分別是 🏷️、🏷️、🏷️、🏷️、⛽️

#### Scenario: 第一列對到的

- **WHEN** 分類的名稱是「Coffee shop」、「Pet food」、「Car rental」、「School lunch」
- **THEN** emoji 分別是 ☕️、🍽️、🚗、🍽️

#### Scenario: 一個漢字的中文關鍵字

- **WHEN** 分類的名稱是「健身房」、「飯店」、「School 餐費」、「午飯」、「書房」
- **THEN** emoji 分別是 🏃、✈️、📚、🍽️、🏠

#### Scenario: 接在漢字後面的「家」

- **WHEN** 分類的名稱是「大家」、「國家公園」、「搬家」、「全家」、「回老家」、「大家 家用」、「家」、「家用」、「My 家」、「「家」用品」
- **THEN** emoji 分別是 🏷️、🏷️、🏷️、🏷️、🏷️、🏠、🏠、🏠、🏠、🏠：「「」是標點，不是漢字

#### Scenario: 接在基本多文種平面以外的漢字後面的「家」

- **WHEN** 分類的名稱是「𠮷家」、「𪜶家」、「去𪜶家」、「😀家」、「𠮷 家」、「大😀家」
- **THEN** emoji 分別是 🏷️、🏷️、🏷️、🏠、🏠、🏠：只看緊接在「家」前面的那一個字元，更前面的漢字不算

#### Scenario: 整個字的 home 和 bill

- **WHEN** 分類的名稱是「Homework」、「Billiards」、「Homeware」、「Home」、「Homes」、「Bills」、「Phone bill」
- **THEN** emoji 分別是 🏷️、🏷️、🏷️、🏠、🏠、⚡️、⚡️

#### Scenario: 對不到

- **WHEN** 分類的名稱是「Misc」
- **THEN** emoji 是 🏷️

#### Scenario: 改了名

- **WHEN** 新增 Shopping 的支出之後，把 Shopping 改名為「Groceries」
- **THEN** 卡片上的 emoji 從 🛍️ 變成 🛒
