# Cast Frost 字幕(補助exe)

Cast Frost Web の字幕を、**自分の画面に「枠なし・背景透明・最前面」**で重ねて表示する Windows 用の補助アプリです。
あわせて、Cast Frost Web で設定した**エフェクトの全体ホットキー**を受け付けます(ゲーム中などブラウザが手前にない時でも、キーでエフェクトを出せます)。
また、**YouTube Live のチャットの読み取り**も受け持ちます(ブラウザのアプリは YouTube のチャットを直接読めないため、補助exeがこのPCから読んでアプリに渡します。APIキー・1日の上限なし)。

Yomi Frost 字幕(Yomi Frost Web 用)とは別のアプリです。ポートも起動用リンクも別なので、同時に使えます。

## 使い方
1. `CastFrostSubtitle_v<版>.exe` をダブルクリックで起動(インストール不要)
   - 起動するとタスクトレイ(画面右下)に Cast Frost のアイコンが出ます
2. Cast Frost Web の「🪟 字幕」タブ →「🧩 補助exe」で **🔌 接続する** を押す(一度つながれば、次からはアプリを開くだけで自動で接続します)
3. 字幕の「出し先」で 🧩 補助exe にチェックした字幕が、画面に重なって表示されます

## アプリから起動する
- 補助exeは起動するたびに、自分の保存場所を Windows に「`castfrost://`」というリンクとして登録します
- 一度ダブルクリックで起動しておけば、Cast Frost Web の字幕タブの「▶ 補助exeを起動」で起動できます
- 初回は Chrome が「Cast Frost 字幕 を開きますか?」と聞くので、「常に許可」にチェックして「開く」

## 位置とサイズ
- トレイのアイコン →「位置とサイズを調整する」、または **Ctrl+Alt+C**
- 表示するモニターも、トレイのメニューから選べます

## エフェクトの全体ホットキー
- Cast Frost Web でエフェクトにキー(例:Ctrl+Alt+1)を割り当てると、補助exeが Windows に登録します
- アプリとつながっている間だけ有効です(アプリを閉じると自動で外れます)
- ほかのアプリが使っているキーは登録できません。その時はアプリ側に「使えないキー」と表示されます
- 修飾キー(Ctrl / Alt / Shift / Win)なしの単独キーは、ふだんの入力のじゃまになるので登録しません
- トレイの「エフェクトのホットキーを使う」で、まとめてオフにできます

## OBS 用の動画プレーヤー(v0.4.0〜)
Cast Frost Web のフリップの部品「📺 Twitch 動画」で、配信者自身のクリップ・動画を OBS に流すためのページです。

- OBS で「ブラウザ」ソースを追加し、URL に `http://localhost:50230/player` を入れます。
  - 幅 1920・高さ 1080 にします。
  - 「ローカルファイル」ではありません。
  - トレイのメニューからも、URL をコピーできます。
- エフェクトファイルのソースより下に置くと、ボードなどが動画の上に重なります。
- 音量は、アプリがこのソースの OBS の音量を合わせます(「OBSで音声を制御する」も自動でオン)。
- Twitch の埋め込みは、パソコンに保存したファイル(file://)では動きません。そのため、補助exe がこのPCの中だけで見られるページとして出しています。

## YouTube Live のチャット
- Cast Frost Web の 📺画面タブで YouTube(チャンネルの @ハンドル か配信URL)を選んでスタートすると、補助exeが YouTube のチャットを読みます
- 字幕を使わない時も、補助exeを起動しておくだけでOK(トレイに常駐)
- YouTube の公開された仕組みではなく、チャット欄と同じものを読んでいます。YouTube 側の変更で読めなくなった時は、補助exeの更新で直します
- 通信はこのPCから YouTube へ直接行います(Cloudflare などの中継は使いません)
- フリップの「▶ YouTube:最新のアーカイブ」では、チャンネルのライブのタブを読んで、終わった配信を新しい順に探します(v0.4.7〜。メンバー限定・配信中・予定は除く)

## DeepL の翻訳
- Cast Frost Web の翻訳で DeepL を選んでいる時、補助exe とつながっていれば、補助exe が DeepL を呼びます(v0.4.6〜)
- 通信はこのPCから DeepL へ直接行います(Cloudflare などの中継は使いません)。キーは保存しません

## 🎛 Deck(v0.5.0〜)
- Stream Deck のようなボタンの窓です。トレイ →「🎛 Deck を開く」か **Ctrl+Alt+D** で出します
- 窓は押しても手前にならない(ゲームから操作が外れない)。左・右・下の端と角(◢)で大きさを変える。✏ で編集(下の「✓ 保存して編集を終わる」で戻る)、ページ・フォルダー・どのページにも出す部品。最初から見本(2 ページと ⚡ リアクションのフォルダー)が入っている
- 部品:ボタン(短く押す・長押し・2回押す)、トグルスイッチ、スライドバー、表示(時計・経過時間・CPU・カウンター・タイマー)
- マクロ:順番に・同時に・ランダム・待つ。やることは OBS(シーン・配信・録画・ミュート・音量・ソースの表示・フィルター・リプレイバッファ・仮想カメラ・スタジオモード・スクリーンショット)、Cast Frost Web(⚡ 発動・⏹)、Deck(ページ・カウンター・タイマー)
- 部品の状態は、つないだ相手(OBS・Cast Frost Web)の今の状態に合わせる
- OBS には補助exe から直接つなぐ(OBS の WebSocket。接続先はふだんは Cast Frost Web から受け取る)
- 設定は `%APPDATA%\Cast Frost 字幕\deck.json`。窓の中の「💾 書き出す / 📂 読み込む」でファイルにできる(OBS のパスワードは入れない)
- 仕様は Cast Frost Web のプロジェクトの `cast-frost/deck-spec_v1.md`

## 安全のための仕組み
- 待ち受けるのはこのPCの中(127.0.0.1)だけです。ほかのPCからはつながりません
- 接続してよいページを限定しています(初期値:`https://cast.rider.tokyo`、`https://*.pages.dev`、`http://localhost:*`、`http://127.0.0.1:*`)
- ポート番号(初期値 **50230**)と許可するページは、トレイ →「設定ファイルを開く」の `config.json` で変えられます(変えたら補助exeを起動し直してね。ポートを変えたらアプリ側のポートも同じに)

## ビルドと公開(GitHub Actions)
- `main` に変更を置くと、Actions の `build-exe` が Windows 用の exe をビルドします
- `package.json` の `version` がまだ Releases に無い版なら、ビルドした exe を Releases に自動で公開します(タグ `v<版>`、説明は `RELEASE_NOTES.md`)
- Cast Frost Web の `config.js` の `exeRepo` が `compact-git/cast-frost-subtitle` なので、字幕タブの「⬇ 補助exeをダウンロード」ボタンが最新リリースの exe を直接ダウンロードします
- `subrender.js` は Cast Frost Web と同じファイルです。アプリ側で字幕の描き方を変えた時は、これも差し替えてビルドし直してください

## ファイル
- `main.js` 本体(透明・最前面の窓、トレイ、127.0.0.1 の WebSocket サーバー、Ctrl+Alt+C、全体ホットキー)
- `deck/` 🎛 Deck(`main.js` 窓とやりとり、`core.js` 保存・状態・マクロ、`obs.js` OBS WebSocket、`deck.html`・`deck-ui.js`・`deck.css` 画面、`preload.js`)
- `youtube.js` YouTube Live のチャットを読む(配信さがし・チャットの開始・続きの取得)
- `overlay.html` / `overlay.js` 字幕を表示する窓
- `preload.js` 窓と本体のやりとり
- `subrender.js` 字幕の描画(Cast Frost Web と共通)
- `build/` アイコン

## アプリとのやりとり(開発用メモ)
- アプリ → exe:字幕 `{ app:'castfrost', v, rv, pipW, pipH, boxes }`、ホットキー一覧 `{ app:'castfrost', type:'hotkeys', keys:[{ id, accel, label }] }`
- アプリ → exe:YouTube `{ app:'castfrost', type:'yt', reqId, op:'resolve'|'init'|'next', q | v | body }`
- アプリ → exe:YouTube の最新アーカイブ `{ type:'yt', op:'latest', q, n }` → data `{ channel, items:[{ id, title, dur }] }`
- アプリ → exe:YouTube の動画の情報 `{ type:'yt', op:'vinfo', v }` → data `{ videoId, start, end, live, channelId, title }`(start・end はミリ秒。アーカイブの時間へのリンク用)
- アプリ → exe:DeepL `{ app:'castfrost', type:'deepl', reqId, path:'/v2/translate'|'/v2/usage', key, body }`(返事の data は `{ status, json }`)
- アプリ → exe:Deck へ `{ type:'deck-info', buttons:[{ id, name, icon, mode, enabled }], on:[id], obs:{ host, port, pw } }`(変わった時)
- exe → アプリ:Deck から `{ type:'deck', op:'press'|'set'|'stop'|'info', id, on }`
- exe → アプリ:YouTube の返事 `{ type:'res', reqId, ok, data | error:{ code, status, message } }`
- exe → アプリ:接続時 `{ app:'castfrost-exe', version, path, features:['subtitle','hotkeys','youtube'], hotkeysOn }`、登録結果 `{ type:'hotkeys-result', results:[{ id, accel, ok, reason }] }`(reason: invalid / duplicate / taken / off)、押された時 `{ type:'hotkey', id }`、再送のお願い `{ type:'hotkeys-request' }`

## アンインストール
1. トレイ →「Windows の起動時に起動する」のチェックを外す
2. exe を削除
3. 設定フォルダ `%APPDATA%\Cast Frost 字幕` を削除
4. 起動用リンクの登録を消す(コマンドプロンプトで)
   reg delete "HKCU\Software\Classes\castfrost" /f

## About (English)
Cast Frost Subtitle is a small Windows helper for Cast Frost Web. It shows subtitles in a frameless, transparent, always-on-top, click-through window, and registers global hotkeys for on-stream effects on behalf of the web app.
It also reads YouTube Live chat on behalf of the web app (browsers cannot read it directly), connecting from this PC straight to YouTube.
It talks to Cast Frost Web on the same PC through a local WebSocket / HTTP server (127.0.0.1 / localhost only), and only accepts connections from allowed origins.
Outbound connections are made directly from this PC, only when the web app asks for them:
- YouTube (www.youtube.com): reading live chat and listing the channel's latest stream archives (no API key)
- DeepL (api.deepl.com / api-free.deepl.com): translation, only when the user has chosen DeepL and entered their own API key (the key is not stored)
- Twitch / YouTube embedded players: shown in the subtitle window and the OBS player page
- OBS WebSocket (usually on this PC): only for the Deck window, to the address the user set in Cast Frost Web
It does not send any data to the developer.
- On every launch, it registers the `castfrost://` URL scheme for the current user (`HKCU\Software\Classes\castfrost`) so that Cast Frost Web can start it.
- Settings are stored in `%APPDATA%\Cast Frost 字幕\config.json` (Deck: `deck.json`).

## License
このアプリ自体も MIT ライセンスです(`LICENSE`、Copyright (c) 2026 compact)。
