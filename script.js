// ============================================
// 夢日記 JavaScript
// 一緒に、上から順番に書いていこう！
// ============================================

// STEP 0：Firebase の準備
// ① Firebase の道具をインターネットから読み込む
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
    getDatabase,
    ref,
    push,
    set,
    remove,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

// ② APIキーは別ファイルから読み込む
import { firebaseConfig } from "./firebase-config.js";
import { GEMINI_API_KEY } from "./gemini-config.js";

// ③ Firebase をスタートして、Realtime Database を使えるようにする
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ④ データの置き場所を決める
const dreamsRef = ref(db, "dreams");               // 夢の記録を入れる枝
const customOptionsRef = ref(db, "customOptions"); // 自分で追加した選択肢を入れる枝



// STEP 1：最初から用意しておく選択肢（場所・登場人物・出来事）
const defaultOptions = {
    places: ["家", "学校", "職場", "街", "海", "山", "知らん場所", "わからん"],
    people: ["自分", "家族", "友達", "恋人", "同僚", "有名人", "知らん人", "動物", "わからん"],
    events: ["追いかけられる", "空を飛ぶ", "落ちる", "迷う", "食べる", "わからん"]
};

// STEP 2：「dreams」と「customOptions」の入れ物を用意する
// 最初は空っぽ。Firebase からデータが届いたら中身が入る（STEP 11）
let dreams = [];
let customOptions = { places: [], people: [], events: [] };

// STEP 2.5：ニックネーム（みんなの夢日記）
// 「このブラウザを使っているのは誰か」だけは、そのブラウザの localStorage に覚えておく
// （夢の記録そのものは Firebase に保存する）
let nickname = localStorage.getItem("nickname") || "";

// 表示する人："me"（自分）、"all"（みんな）、"user:ゆめこ"（ほかの人）
let viewPerson = "me";

// ニックネームを持っていない古い記録用の名前
const NO_NAME = "ななし";

// その夢を書いた人の名前を返す
function getName(dream) {
    return dream.nickname || NO_NAME;
}

// 「表示する人」に合わせて、見せる夢だけを返す（カレンダー・ランキング・一覧で使う）
function getViewDreams() {
    if (viewPerson === "all") {
        return dreams;                                  // みんな
    }
    if (viewPerson === "me") {
        return dreams.filter(function (dream) {         // 自分だけ
            return getName(dream) === nickname;
        });
    }
    const name = viewPerson.slice(5);                   // "user:ゆめこ" → "ゆめこ"
    return dreams.filter(function (dream) {
        return getName(dream) === name;
    });
}

// ほかの人が入力した文字を innerHTML に入れても、HTMLとして動かないようにする
function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// STEP 3：日付の入力欄に、今日の日付を入れる
const today = new Date();
const year = today.getFullYear();
const month = today.getMonth() + 1;
const day = today.getDate();

const todayText = year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
document.getElementById("dream-date").value = todayText;

// カレンダーに表示する年と月（最初は今月。◀ ▶ で変わる）
let calYear = year;
let calMonth = month;

// ランキングの期間（"all" … 全期間、"month" … 月別）
let rankingPeriod = "all";
// 月別ランキングで選ぶ月の欄に、今月（"2026-11" の形）を入れておく
document.getElementById("ranking-month").value = todayText.slice(0, 7);

// STEP 4：気分・星・睡眠の質のボタンを押したら選ばれるようにする
let selectedMood = "";   // 選ばれた気分を覚えておく変数

const moodButtons = document.querySelectorAll(".mood-btn");

moodButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        // ① まず全部のボタンから selected を外す
        moodButtons.forEach(function (b) {
            b.classList.remove("selected");
        });

        // ② 押したボタンだけに selected をつける
        button.classList.add("selected");

        // ③ 選ばれた気分を覚えておく
        selectedMood = button.dataset.value;

        // ④ 「💤 忘れた」のときは、夢の内容の欄を使えなくする（それ以外は使えるように戻す）
        updateDreamDetail();
    });
});

// 「💤 忘れた」が選ばれているかどうかで、鮮明さ・場所・登場人物・出来事の欄を切りかえる
function updateDreamDetail() {
    const isNoDream = selectedMood === "💤";
    const detailRows = document.querySelectorAll(".dream-detail");

    detailRows.forEach(function (row) {
        if (isNoDream) {
            row.classList.add("disabled");   // うすくして押せなくする（CSS）
        } else {
            row.classList.remove("disabled");
        }
    });
}

let selectedSleep = "";   // 選ばれた睡眠の質を覚えておく変数

const sleepOptions = document.querySelectorAll(".sleep-btn");

sleepOptions.forEach(function (button) {
    button.addEventListener("click", function () {
        // ① まず全部のボタンから selected を外す
        sleepOptions.forEach(function (b) {
            b.classList.remove("selected");
        });

        // ② 押したボタンだけに selected をつける
        button.classList.add("selected");

        // ③ 選ばれた睡眠の質を覚えておく
        selectedSleep = button.dataset.value;
    });
});

let selectedClarity = 0;   // 選ばれた鮮明さ（1〜5）を覚えておく変数

const stars = document.querySelectorAll(".star");

stars.forEach(function (button) {
    button.addEventListener("click", function () {
        // 押した星の番号を覚えておく（文字なので Number で数字にする）
        selectedClarity = Number(button.dataset.value);

        // 1つ1つの星を見て、色をつけるか外すか決める
        stars.forEach(function (s) {
            if (Number(s.dataset.value) <= selectedClarity) {
                s.classList.add("active");
            } else {
                s.classList.remove("active");
            }
        });
    });
});

// STEP 5：場所・登場人物・出来事の選択肢ボタンをJSで作る
function renderOptions(category, boxId) {
    const box = document.getElementById(boxId);
    box.innerHTML = "";   // 作り直すときのために、いったん空にする

    // ボタンを1つ作る（isCustom が true なら緑のボタン）
    function makeButton(text, isCustom) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        button.dataset.value = text;   // 本当の言葉を覚えておく（×がついても読めるように）
        button.classList.add("option-btn");
        if (isCustom) {
            button.classList.add("custom");

            // ×ボタン（自分で追加した選択肢を削除する）
            const removeMark = document.createElement("span");
            removeMark.textContent = "×";
            removeMark.classList.add("remove-tag");

            removeMark.addEventListener("click", function (event) {
                event.stopPropagation();   // 外側のボタンに「押された」を伝えない
                showConfirm(`「${text}」を選択肢から削除しますか？`, async function () {
                    const position = customOptions[category].indexOf(text);
                    customOptions[category].splice(position, 1);
                    await set(customOptionsRef, customOptions);
                });
            });
            button.appendChild(removeMark);   // ×をボタンの中に入れる
        }
        button.addEventListener("click", function () {
            button.classList.toggle("selected");
        });
        box.appendChild(button);
    }

    // 最初から用意した選択肢
    defaultOptions[category].forEach(function (text) {
        makeButton(text, false);
    });

    // 自分で追加した選択肢（緑）
    customOptions[category].forEach(function (text) {
        makeButton(text, true);
    });
}

// 3つの箱にボタンを並べる
renderOptions("places", "place-options");
renderOptions("people", "people-options");
renderOptions("events", "event-options");

// STEP 6：「＋追加」で選択肢を増やして、customOptions に保存する
const addButtons = document.querySelectorAll(".add-btn");

addButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        const form = button.nextElementSibling;   // すぐ次の入力欄
        form.classList.toggle("hidden");             // 押すたびに出す／隠すを切りかえ
    });
});

// どのデータの束を、どの箱に並べるかの対応表
const boxIds = {
    places: "place-options",
    people: "people-options",
    events: "event-options"
};

const submitButtons = document.querySelectorAll(".add-submit");

submitButtons.forEach(function (button) {
    button.addEventListener("click", async function () {
        const form = button.parentElement;              // 入力欄の箱
        const input = form.querySelector(".add-input");  // 入力欄
        const category = form.dataset.category;         // "places" など
        const text = input.value.trim();                // 入力された文字

        // ② 空っぽなら何もしない
        if (text === "") {
            return;
        }

        // ③ customOptions に追加する
        customOptions[category].push(text);

        // ④ Firebase に保存する
        await set(customOptionsRef, customOptions);

        // ⑤ 入力欄を空にして隠す（ボタンの作り直しは見張り役がやってくれる）
        input.value = "";
        form.classList.add("hidden");
    });
});

// STEP 7：「記録する」で夢を1つのオブジェクトにまとめて dreams に保存する
// 箱の中で選ばれているボタンの文字を、配列にして返す
function getSelected(boxId) {
    const box = document.getElementById(boxId);
    const selectedButtons = box.querySelectorAll("button.selected");
    const result = [];

    selectedButtons.forEach(function (button) {
        result.push(button.dataset.value);   // ボタンが覚えている本当の言葉
    });

    return result;
}

document.getElementById("save-btn").addEventListener("click", async function () {

    // 気分が選ばれていなかったら、お知らせして止める
    if (selectedMood === "") {
        showAlert("夢の気分を選んでな");
        return;
    }

    // 「💤 忘れた」が選ばれているか
    const isNoDream = selectedMood === "💤";

    // 夢の日付の天気を取ってくる（取れなくても、夢の記録はできるようにする）
    const date = document.getElementById("dream-date").value;
    let weather = null;   // 取れなかったときは null（空っぽ）のまま
    try {
        weather = await getWeather(date);
    } catch (error) {
        console.error(error);   // 取れなかった理由はコンソールに出す
    }

    // ① 夢1件分を、1つのオブジェクトにまとめる
    const dream = {
        nickname: nickname,   // だれの夢か
        date: date,
        mood: selectedMood,
        noDream: isNoDream,   // 「夢を見なかった日」の目印（true / false）
        // 忘れた日は、夢の内容は空っぽで記録する（うっかり選んでいても入れない）
        clarity: isNoDream ? 0 : selectedClarity,
        places: isNoDream ? [] : getSelected("place-options"),
        people: isNoDream ? [] : getSelected("people-options"),
        events: isNoDream ? [] : getSelected("event-options"),
        sleep: selectedSleep,
        memo: document.getElementById("dream-memo").value.trim(),
        weather: weather
    };

    // ② Firebase の dreams 枝に1件追加する（一覧は STEP 11 の見張り役が作り直す）
    try {
        currentPage = 1;      // 記録したら、最新の1ページ目を表示する
        viewPerson = "me";    // 自分の記録が見えるように「自分」に切りかえる
        await push(dreamsRef, dream);
        resetForm();   // 記録できたら、入力欄を空に戻す
        showAlert(isNoDream ? "記録しました 💤" : "記録したで");
    } catch (error) {
        console.error(error);
        showAlert("保存できませんでした…（コンソールを見てね）");
    }
});

// 入力欄を、ページを開いたときの状態に戻す
function resetForm() {
    // ① 覚えておいた値を空に戻す
    selectedMood = "";
    selectedSleep = "";
    selectedClarity = 0;

    // ② 選ばれているボタン（気分・場所・人・出来事・睡眠）から selected を外す
    document.querySelectorAll(".mood-btn, .option-btn, .sleep-btn").forEach(function (button) {
        button.classList.remove("selected");
    });

    // ③ 星の色を消す
    stars.forEach(function (s) {
        s.classList.remove("active");
    });

    // ④ メモを空に、日付を今日に戻す
    document.getElementById("dream-memo").value = "";
    document.getElementById("dream-date").value = todayText;

    // ⑤ 夢の内容の欄を、使える状態に戻す
    updateDreamDetail();
}

// STEP 8：夢の一覧を表示する（削除ボタンつき・1ページ10件）
const PAGE_SIZE = 10;   // 1ページに表示する数
let currentPage = 1;    // 今表示しているページ（1 が最新）

function renderList() {
    const list = document.getElementById("dream-list");
    list.innerHTML = "";   // いったん空にする

    // ① 絞り込み：選んだタグを持っている夢だけ集める
    const filterValue = document.getElementById("filter-select").value;
    const filtered = getViewDreams().filter(function (dream) {
        const allTags = dream.places.concat(dream.people, dream.events);
        return filterValue === "" || allTags.includes(filterValue);
    });

    // ② 新しい順に並べる（日付が新しい順。同じ日付なら、あとに記録したほうが上）
    //    slice() でコピーしてから並べるので、元の dreams の順番は変わらない
    const sorted = filtered.slice().sort(function (a, b) {
        if (a.date !== b.date) {
            return a.date < b.date ? 1 : -1;
        }
        return a.id < b.id ? 1 : -1;
    });

    // ③ 全部で何ページあるか（0件でも1ページとする）
    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));

    // 削除などでページ数が減ったときに、ないページを表示しないようにする
    if (currentPage > totalPages) {
        currentPage = totalPages;
    }

    // ④ 今のページの分だけ取り出す（1ページ目 … 0〜9番目、2ページ目 … 10〜19番目）
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageDreams = sorted.slice(start, start + PAGE_SIZE);

    pageDreams.forEach(function (dream) {
        // 場所・人・出来事をまとめる
        const allTags = dream.places.concat(dream.people, dream.events);

        // タグのHTMLを作る
        let tagsHtml = "";
        allTags.forEach(function (tag) {
            tagsHtml += `<span class="tag">${escapeHtml(tag)}</span>`;
        });

        // 星の数だけ ★、残りは ☆
        const stars = "★".repeat(dream.clarity) + "☆".repeat(5 - dream.clarity);

        // 天気の表示（天気がない古い記録は、空っぽのまま）
        let weatherText = "";
        if (dream.weather) {
            weatherText = `${weatherIcon(dream.weather.code)} ${dream.weather.max}℃／${dream.weather.min}℃`;
        }

        // カードを作る
        const li = document.createElement("li");
        li.classList.add("dream-card");

        if (dream.noDream) {
            // 夢を見なかった日は、シンプルなカードにする
            li.classList.add("no-dream");
            li.innerHTML = `
      <div class="dream-header">
        <span class="dream-name">👤 ${escapeHtml(getName(dream))}</span>
        <span class="dream-date">${dream.date}</span>
        <span class="dream-weather">${weatherText}</span>
        <span class="dream-mood">💤</span>
        <span>夢を見なかった・覚えていない</span>
        <span>${dream.sleep}</span>
      </div>
      <p class="dream-memo">${escapeHtml(dream.memo)}</p>
      <button type="button" class="delete-btn">削除</button>
    `;
        } else {
            li.innerHTML = `
      <div class="dream-header">
        <span class="dream-name">👤 ${escapeHtml(getName(dream))}</span>
        <span class="dream-date">${dream.date}</span>
        <span class="dream-weather">${weatherText}</span>
        <span class="dream-mood">${dream.mood}</span>
        <span class="dream-stars">${stars}</span>
        <span>${dream.sleep}</span>
      </div>
      <div class="dream-tags">${tagsHtml}</div>
      <p class="dream-memo">${escapeHtml(dream.memo) || "（メモなし）"}</p>
      <button type="button" class="fortune-btn">🔮 ${dream.fortune ? "もう一度占う" : "占う"}</button>
      <p class="fortune-text">${escapeHtml(dream.fortune || "")}</p>
      <button type="button" class="delete-btn">削除</button>
    `;
        }

        // 削除ボタンを押したとき：Firebase の id を使って、その1件だけ消す
        const deleteBtn = li.querySelector(".delete-btn");

        // 自分の記録じゃなければ、削除ボタンを消す（ほかの人の夢は消せない）
        if (getName(dream) !== nickname) {
            deleteBtn.remove();
        }

        deleteBtn.addEventListener("click", function () {
            showConfirm("この夢の記録、ほんまに削除してええの？", async function () {
                await remove(ref(db, "dreams/" + dream.id));
            });
        });
         // 占うボタン（夢を見なかった日のカードにはボタンがないので、普通の日だけ）
        if (!dream.noDream) {
            const fortuneBtn = li.querySelector(".fortune-btn");
            const fortuneText = li.querySelector(".fortune-text");

            fortuneBtn.addEventListener("click", async function () {
                fortuneBtn.disabled = true;               // 連打できないようにする
                fortuneText.textContent = "🔮 占い中…";   // 待っている間の表示
                try {
                    const prompt = makeFortunePrompt(dream);
                    const result = await askGemini(prompt);
                    fortuneText.textContent = result;

                    // 占いの結果を、その夢の記録の中に「fortune」として保存する
                    // （保存すると onValue が動いて一覧が作り直され、ボタンが「もう一度占う」になる）
                    await set(ref(db, "dreams/" + dream.id + "/fortune"), result);
                } catch (error) {
                    console.error(error);
                    if (error.status === 429) {
                        // 無料で使える回数をこえたとき
                        fortuneText.textContent = "おばちゃん、ちょっと占いすぎて休憩中や…。しばらくしてから、また来てな！";
                    } else {
                        fortuneText.textContent = "占いに失敗しました。もう一度押してみてください。";
                    }
                }
                fortuneBtn.disabled = false;
            });
        }       

        // カードを箱に入れる
        list.appendChild(li);
    });

    // 件数を表示（絞り込んだ全部の数）
    document.getElementById("dream-count").textContent = sorted.length;

    // ⑤ ページ切りかえの表示
    document.getElementById("page-info").textContent = `${currentPage} / ${totalPages} ページ`;
    document.getElementById("prev-page").disabled = currentPage === 1;            // 最初のページでは押せない
    document.getElementById("next-page").disabled = currentPage === totalPages;   // 最後のページでは押せない
    // 1ページしかないときは、ページ切りかえ自体を隠す
    if (totalPages === 1) {
        document.getElementById("pager").classList.add("hidden");
    } else {
        document.getElementById("pager").classList.remove("hidden");
    }

    renderAllRankings();
    renderCalendar();
}

// 「◀ 新しい記録」：1ページ前（新しいほう）へ
document.getElementById("prev-page").addEventListener("click", function () {
    currentPage--;
    renderList();
    document.getElementById("dream-list").scrollIntoView({ behavior: "smooth" });   // 一覧の先頭へ戻る
});

// 「古い記録 ▶」：1ページ後ろ（古いほう）へ
document.getElementById("next-page").addEventListener("click", function () {
    currentPage++;
    renderList();
    document.getElementById("dream-list").scrollIntoView({ behavior: "smooth" });
});

renderList();   // ページを開いたときに表示

// STEP 9：絞り込み
function renderFilter() {
    const select = document.getElementById("filter-select");
    select.innerHTML = '<option value="">すべて</option>';   // 「すべて」だけに戻す

    ["places", "people", "events"].forEach(function (category) {
        // 最初から用意した選択肢 ＋ 自分で追加した選択肢
        const all = defaultOptions[category].concat(customOptions[category]);

        all.forEach(function (text) {
            const option = document.createElement("option");
            option.value = text;
            option.textContent = text;
            select.appendChild(option);
        });
    });
}

renderFilter();

document.getElementById("filter-select").addEventListener("change", function () {
    currentPage = 1;   // 絞り込みを変えたら、1ページ目（最新）に戻る
    renderList();
});

// STEP 10：カレンダーとランキング
// 数えて、多い順に <ol> に「横棒グラフ」で表示する関数
function renderRanking(items, olId) {
    // ① 数える
    const counts = {};
    items.forEach(function (item) {
        counts[item] = (counts[item] || 0) + 1;
    });

    // ② 多い順に並べる（上位5つまで）
    const sorted = Object.entries(counts)
        .sort(function (a, b) { return b[1] - a[1]; })
        .slice(0, 5);

    // ③ 表示する
    const ol = document.getElementById(olId);
    ol.innerHTML = "";

    if (sorted.length === 0) {
        ol.innerHTML = '<li class="no-data">まだ記録がありません</li>';
        return;
    }

    // 1位の回数を 100% として、ほかの棒の長さを決める
    const maxCount = sorted[0][1];

    sorted.forEach(function (pair) {
        const name = pair[0];
        const count = pair[1];
        const percent = (count / maxCount) * 100;   // 棒の長さ（%）

        const li = document.createElement("li");
        li.classList.add("bar-row");
        li.innerHTML = `
      <span class="bar-label">${name}</span>
      <span class="bar-track">
        <span class="bar-fill" style="width: ${percent}%"></span>
      </span>
      <span class="bar-count">${count}回</span>
    `;
        ol.appendChild(li);
    });
}

function renderAllRankings() {
    // ① ランキングに使う夢を選ぶ
    const selectedMonth = document.getElementById("ranking-month").value;   // "2026-11" の形

    const targetDreams = getViewDreams().filter(function (dream) {
        // 夢を見なかった日は、ランキングには数えない
        if (dream.noDream) {
            return false;
        }
        // 月別のときは、選んだ月の夢だけ（日付 "2026-11-05" が "2026-11" で始まるか）
        if (rankingPeriod === "month") {
            return dream.date.startsWith(selectedMonth);
        }
        return true;   // 全期間のときは全部
    });

    // ② 気分を全部集める
    const moods = [];
    targetDreams.forEach(function (dream) {
        moods.push(dream.mood);
    });
    renderRanking(moods, "mood-ranking");

    // ③ 登場人物を全部集める（1つの夢に複数いるので concat でつなげる）
    let people = [];
    targetDreams.forEach(function (dream) {
        people = people.concat(dream.people);
    });
    renderRanking(people, "people-ranking");

    // ④ 選んだ天気の日の、気分を集める
    const selectedWeather = document.getElementById("weather-select").value;
    const weatherMoods = [];
    targetDreams.forEach(function (dream) {
        // 天気があって、その天気が選んだ天気と同じなら
        if (dream.weather && weatherIcon(dream.weather.code) === selectedWeather) {
            weatherMoods.push(dream.mood);
        }
    });
    renderRanking(weatherMoods, "weather-mood-ranking");
}

renderAllRankings();

// 「全期間」「月別」ボタンを押したとき
const tabButtons = document.querySelectorAll(".tab-btn");

tabButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        // 気分ボタンと同じように、押したボタンだけ selected にする
        tabButtons.forEach(function (b) {
            b.classList.remove("selected");
        });
        button.classList.add("selected");

        rankingPeriod = button.dataset.period;   // "all" か "month"

        // 月別のときだけ、月を選ぶ欄を出す
        const monthInput = document.getElementById("ranking-month");
        if (rankingPeriod === "month") {
            monthInput.classList.remove("hidden");
        } else {
            monthInput.classList.add("hidden");
        }

        renderAllRankings();
    });
});

// 月を選びなおしたら、ランキングを作り直す
document.getElementById("ranking-month").addEventListener("change", function () {
    renderAllRankings();
});
document.getElementById("weather-select").addEventListener("change", function () {
    renderAllRankings();
});

// カレンダーを作る（上：表示している月 ／ 下：その1か月前）
function renderCalendar() {
    // 上のカレンダー：◀ ▶ で選んでいる月
    drawCalendar(calYear, calMonth, "dream-calendar", "calendar-title");

    // 下のカレンダー：その1か月前（1月の前は、前の年の12月）
    let prevYear = calYear;
    let prevMonth = calMonth - 1;
    if (prevMonth === 0) {
        prevMonth = 12;
        prevYear--;
    }
    drawCalendar(prevYear, prevMonth, "prev-calendar", "prev-calendar-title");
}

// 1か月分のカレンダーを、指定した場所に作る
// year・month：作る年と月 ／ calendarId・titleId：カレンダーとタイトルを入れる場所の id
function drawCalendar(year, month, calendarId, titleId) {
    const calendar = document.getElementById(calendarId);
    calendar.innerHTML = "";

    // タイトル（今の年じゃないときもわかるように、年も表示する）
    document.getElementById(titleId).textContent = `${year}年${month}月の夢カレンダー`;

    const firstDay = new Date(year, month - 1, 1).getDay();   // 1日の曜日
    const lastDate = new Date(year, month, 0).getDate();      // 月の最後の日

    // ① 1日の曜日の数だけ、空きマスを入れる
    for (let i = 0; i < firstDay; i++) {
        const empty = document.createElement("div");
        empty.classList.add("calendar-cell", "empty");
        calendar.appendChild(empty);
    }

    // ② 1日〜最後の日までのマスを入れる
    for (let d = 1; d <= lastDate; d++) {
        // その日の日付を "2026-11-05" の形にする（STEP 3 と同じ）
        const dateText = year + "-" + String(month).padStart(2, "0") + "-" + String(d).padStart(2, "0");

        // ③ その日の夢を探す（「みんな」のときは、同じ日に何人もいることがある）
        const dayDreams = getViewDreams().filter(function (x) {
            return x.date === dateText;
        });
        const dream = dayDreams[0];   // 1人目の夢の絵文字を表示する

        const cell = document.createElement("div");
        cell.classList.add("calendar-cell");
        if (dream) {
            cell.classList.add("has-dream");
            if (dream.noDream) {
                cell.classList.add("no-dream");   // 夢を見なかった日は色を変える
            }
            cell.innerHTML = `${d}<span class="cell-emoji">${dream.mood}</span>`;
            // 2件以上あるときは「×3」のように件数も出す
            if (dayDreams.length > 1) {
                cell.innerHTML += `<span class="cell-count">×${dayDreams.length}</span>`;
            }
        } else {
            cell.textContent = d;
        }
        calendar.appendChild(cell);
    }
}

// ◀ を押したとき：1か月前にする
document.getElementById("prev-month").addEventListener("click", function () {
    calMonth--;
    if (calMonth === 0) {   // 1月の前は、前の年の12月
        calMonth = 12;
        calYear--;
    }
    renderCalendar();
});

// ▶ を押したとき：1か月後にする
document.getElementById("next-month").addEventListener("click", function () {
    calMonth++;
    if (calMonth === 13) {   // 12月の次は、次の年の1月
        calMonth = 1;
        calYear++;
    }
    renderCalendar();
});

// STEP 12：表示する人の選択肢を作る
function renderPersonSelect() {
    const select = document.getElementById("person-select");
    select.innerHTML = "";

    // ① 自分・みんな
    select.innerHTML += `<option value="me">自分（${escapeHtml(nickname)}）</option>`;
    select.innerHTML += `<option value="all">みんな</option>`;

    // ② 記録に出てくる、ほかの人の名前（同じ名前は1回だけ）
    const names = [];
    dreams.forEach(function (dream) {
        const name = getName(dream);
        if (name !== nickname && !names.includes(name)) {
            names.push(name);
        }
    });
    names.forEach(function (name) {
        select.innerHTML += `<option value="user:${escapeHtml(name)}">${escapeHtml(name)}</option>`;
    });

    // ③ 今選んでいる人を選んだ状態にする（いなくなっていたら「自分」に戻す）
    select.value = viewPerson;
    if (select.value !== viewPerson) {
        viewPerson = "me";
        select.value = "me";
    }
}

// 表示する人を選びなおしたとき
document.getElementById("person-select").addEventListener("change", function (event) {
    viewPerson = event.target.value;
    currentPage = 1;
    renderList();   // 一覧・ランキング・カレンダーがまとめて作り直される
});

// STEP 13：ニックネームの登録・変更
// 前に記録したことがある名前を、押せるボタンにして並べる
function renderNicknameChoices() {
    const box = document.getElementById("nickname-choices");
    box.innerHTML = "";

    // ① 記録に出てくる名前を集める（同じ名前は1回だけ。「ななし」はのぞく）
    const names = [];
    dreams.forEach(function (dream) {
        const name = getName(dream);
        if (name !== NO_NAME && !names.includes(name)) {
            names.push(name);
        }
    });

    // ② 1つもなければ、エリアごと隠す
    if (names.length === 0) {
        document.getElementById("nickname-choices-area").classList.add("hidden");
        return;
    }
    document.getElementById("nickname-choices-area").classList.remove("hidden");

    // ③ 名前ごとにボタンを作る（押したらその名前で登録）
    names.forEach(function (name) {
        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("nickname-choice");
        button.textContent = "👤 " + name;   // textContent なので、HTMLとして動かない
        button.addEventListener("click", function () {
            document.getElementById("nickname-input").value = name;
            saveNickname();
        });
        box.appendChild(button);
    });
}

function showNicknameModal() {
    const input = document.getElementById("nickname-input");
    input.value = nickname;
    renderNicknameChoices();

    // すでにニックネームがある（＝変更）ときだけ「やめる」を出す
    if (nickname === "") {
        document.getElementById("nickname-cancel").classList.add("hidden");
        document.getElementById("nickname-ok").textContent = "はじめる";
    } else {
        document.getElementById("nickname-cancel").classList.remove("hidden");
        document.getElementById("nickname-ok").textContent = "変更する";
    }

    document.getElementById("nickname-modal").classList.remove("hidden");
    input.focus();
}

function saveNickname() {
    const text = document.getElementById("nickname-input").value.trim();
    if (text === "") {
        return;   // 空っぽなら何もしない（閉じない）
    }

    nickname = text;
    localStorage.setItem("nickname", nickname);   // このブラウザに覚えておく
    document.getElementById("user-name").textContent = nickname;
    document.getElementById("nickname-modal").classList.add("hidden");

    viewPerson = "me";
    currentPage = 1;
    renderPersonSelect();
    renderList();
}

document.getElementById("nickname-ok").addEventListener("click", saveNickname);

// Enter キーでも登録できるようにする
document.getElementById("nickname-input").addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        saveNickname();
    }
});

document.getElementById("nickname-cancel").addEventListener("click", function () {
    document.getElementById("nickname-modal").classList.add("hidden");
});

document.getElementById("change-name").addEventListener("click", showNicknameModal);

// ページを開いたとき：ニックネームがあれば表示、なければ登録画面を出す
document.getElementById("user-name").textContent = nickname;
renderPersonSelect();
if (nickname === "") {
    showNicknameModal();
}

// STEP 14：天気を取ってくる（Open-Meteo）
async function getWeather(date) {
    // ① 天気を聞きに行く住所（URL）を作る
    const url = `https://api.open-meteo.com/v1/forecast?latitude=35.6895&longitude=139.6917&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia%2FTokyo&start_date=${date}&end_date=${date}`;

    // ② その住所に天気を取りに行く
    const response = await fetch(url);

    // ③ 届いたデータを、JavaScriptで使える形にする
    const data = await response.json();

    // ④ 必要なものだけ取り出して、1つのオブジェクトにまとめて返す
    return {
        code: data.daily.weather_code[0],   // 天気の番号
        max: data.daily.temperature_2m_max[0],    // 最高気温
        min: data.daily.temperature_2m_min[0]     // 最低気温
    };
}

function weatherIcon(code) {
    if (code <= 1) { return "☀️ 晴れ" }
    if (code <= 3) { return "⛅ 曇り" }
    if (code <= 49) { return "🌫️ 霧" }
    if (code <= 68) { return "🌧️ 雨" }
    if (code >= 79 && code <= 83) { return "🌧️ 雨" }
    if (code <= 78) { return "⛄ 雪" }
    if (code <= 87) { return "⛄ 雪" }
    if (code <= 100) { return "⚡ 雷" }
    else { return "❓ 不明" }
}




//STEP 15：Geminiで夢占い
async function askGemini(text){
    const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
    const response = await fetch(url,{
        method: "POST",
        headers:{
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_API_KEY
        },
        body: JSON.stringify({
            contents: [{ parts: [{ text: text }] }],
            generationConfig: {
                thinkingConfig: {
                    thinkingLevel: "low"
                }
            }
        })
    });
    // うまくいかなかったとき（429：回数オーバー など）は、エラーとして知らせる
    if (!response.ok) {
        const error = new Error("Gemini のエラー：" + response.status);
        error.status = response.status;   // あとで「429 かどうか」を見分けるために番号を持たせる
        throw error;
    }

    const data = await response.json();
    return data.candidates[0].content.parts[0].text;
}

// 夢の記録から、Gemini へのお願いの文を作る
function makeFortunePrompt(dream) {
    // 場所・人・出来事を「、」でつなげて1つの文にする
    const tags = dream.places.concat(dream.people, dream.events).join("、");

    return `あなたは関西弁のやさしい夢占い師です。次の夢を占ってください。
・夢に出てきたもの：${tags}
・目覚めたときの気分：${dream.mood}
・メモ：${dream.memo}
100文字以内で、最後に今日のラッキーアイテムと今日の過ごし方へのアドバイスを教えてください。`;
}



// ===== ポップアップ（alert / confirm のかわり） =====
let modalOkAction = null;   // OK が押されたらやること（なければ null）

// お知らせを出す（alert のかわり）
function showAlert(message) {
    document.getElementById("modal-message").textContent = message;
    document.getElementById("modal-cancel").classList.add("hidden");   // 「やめる」は隠す
    modalOkAction = null;
    document.getElementById("modal").classList.remove("hidden");
}

// 確認を出す（confirm のかわり）
function showConfirm(message, onOk) {
    document.getElementById("modal-message").textContent = message;
    document.getElementById("modal-cancel").classList.remove("hidden"); // ① 「やめる」を出す
    modalOkAction = onOk;                                               // ② やることを覚えておく
    document.getElementById("modal").classList.remove("hidden");
}

// OK を押したとき
document.getElementById("modal-ok").addEventListener("click", function () {
    document.getElementById("modal").classList.add("hidden");
    if (modalOkAction) {
        modalOkAction();   // 覚えておいたことを実行する
    }
    modalOkAction = null;
});

// やめるを押したとき：何もしないで閉じる
document.getElementById("modal-cancel").addEventListener("click", function () {   // ③
    document.getElementById("modal").classList.add("hidden");
    modalOkAction = null;
});

// STEP 11：Firebase のデータを見張って、変わったら画面を作り直す

// ① 夢の記録
onValue(dreamsRef, function (snapshot) {
    dreams = [];
    snapshot.forEach(function (child) {
        const data = child.val();   // 中身
        dreams.push({
            id: child.key,                 // Firebase がつけた番号（削除に使う）
            ...data,
            places: data.places || [],     // 空の配列は保存されないので、なければ [] にする
            people: data.people || [],
            events: data.events || []
        });
    });
    renderPersonSelect();   // 新しい人が記録したら、選択肢に追加する
    renderList();

    // ニックネーム登録の画面が開いていたら、名前のボタンも作り直す
    // （ページを開いた直後は、Firebase からデータが届く前に登録画面が出るため）
    if (!document.getElementById("nickname-modal").classList.contains("hidden")) {
        renderNicknameChoices();
    }
});

// ② 自分で追加した選択肢
onValue(customOptionsRef, function (snapshot) {
    const data = snapshot.val() || {};   // まだ1つもなければ空っぽ
    customOptions = {
        places: data.places || [],
        people: data.people || [],
        events: data.events || []
    };
    renderOptions("places", "place-options");
    renderOptions("people", "people-options");
    renderOptions("events", "event-options");
    renderFilter();
});