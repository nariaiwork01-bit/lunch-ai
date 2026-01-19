// 昼飯提案AI - Core Logic (app.js)

// --- State Management ---
let currentState = {
    location: null,
    shops: [],
    history: JSON.parse(localStorage.getItem('lunch_history') || '[]'),
    browsingHistory: JSON.parse(localStorage.getItem('browsing_history') || '[]'),
    currentSuggestion: null,
    ratingInProgress: null // 評価中のお店情報保存用
};

// --- DOM Elements ---
const elements = {
    suggestBtn: document.getElementById('suggest-btn'),
    locationStatus: document.getElementById('location-status'),
    heroSection: document.getElementById('hero'),
    resultArea: document.getElementById('result-area'),
    suggestionContent: document.getElementById('suggestion-content'),
    loader: document.getElementById('loader'),
    shopContainer: document.getElementById('shop-container'),
    nearbyList: document.getElementById('nearby-list'),
    settingsArea: document.getElementById('settings-area'),
    browsingHistoryArea: document.getElementById('browsing-history-area'),
    browsingHistoryList: document.getElementById('browsing-history-list'),
    moodSelect: document.getElementById('mood-select'),
    genreSelect: document.getElementById('genre-select'),
    rangeSelect: document.getElementById('range-select'),
    ratingFilter: document.getElementById('rating-filter'),
    historyFilter: document.getElementById('history-filter'),
    historyBtn: document.getElementById('history-btn'),
    historyModal: document.getElementById('history-modal'),
    closeBtn: document.querySelector('.close-btn'),
    historyList: document.getElementById('history-list'),
    // Rating Modal
    ratingModal: document.getElementById('rating-modal'),
    ratingShopName: document.getElementById('rating-shop-name'),
    submitRatingBtn: document.getElementById('submit-rating-btn'),
    cancelRatingBtn: document.getElementById('cancel-rating-btn'),
    stars: document.querySelectorAll('.star')
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initLocation();
    setupEventListeners();
    renderHistory();
    registerServiceWorker();
});

function setupEventListeners() {
    elements.suggestBtn.addEventListener('click', handleSuggest);
    elements.historyBtn.addEventListener('click', () => {
        renderHistory();
        elements.historyModal.classList.remove('hidden');
    });
    elements.closeBtn.addEventListener('click', () => elements.historyModal.classList.add('hidden'));

    // Filter changes
    elements.rangeSelect.addEventListener('change', () => fetchNearbyShops());
    elements.moodSelect.addEventListener('change', () => { /* AI提案用なので検索は走らせない */ });
    elements.genreSelect.addEventListener('change', () => fetchNearbyShops());
    elements.ratingFilter.addEventListener('change', () => fetchNearbyShops());

    // History filter buttons
    elements.historyFilter.querySelectorAll('.toggle-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            elements.historyFilter.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
        });
    });

    // Rating Modal Events
    elements.stars.forEach(star => {
        star.addEventListener('click', (e) => {
            const val = parseInt(e.currentTarget.dataset.value);
            elements.stars.forEach(s => {
                s.classList.toggle('active', parseInt(s.dataset.value) <= val);
            });
            currentState.ratingInProgress.rating = val;
        });
    });

    elements.submitRatingBtn.addEventListener('click', submitRating);
    elements.cancelRatingBtn.addEventListener('click', () => {
        elements.ratingModal.classList.add('hidden');
        currentState.ratingInProgress = null;
    });

    // Bottom Nav
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            const view = e.currentTarget.dataset.view;
            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
            e.currentTarget.classList.add('active');
            showView(view);
        });
    });
}

function showView(view) {
    elements.heroSection.classList.add('hidden');
    elements.nearbyList.classList.add('hidden');
    elements.settingsArea.classList.add('hidden');
    elements.resultArea.classList.add('hidden');
    elements.browsingHistoryArea.classList.add('hidden');
    elements.historyModal.classList.add('hidden'); // Ensure history modal is hidden when switching views

    if (view === 'home') {
        elements.heroSection.classList.remove('hidden');
        elements.nearbyList.classList.remove('hidden');
    } else if (view === 'browsing') {
        renderBrowsingHistory();
        elements.browsingHistoryArea.classList.remove('hidden');
    } else if (view === 'history') {
        renderHistory();
        elements.historyModal.classList.remove('hidden');
        elements.heroSection.classList.remove('hidden');
        elements.nearbyList.classList.remove('hidden');
    } else if (view === 'settings') {
        elements.settingsArea.classList.remove('hidden');
    }
}

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js')
            .then(() => console.log('Service Worker Registered'));
    }
}

// --- Geolocation ---
function initLocation() {
    if (!navigator.geolocation) {
        updateLocationStatus('❌ 位置情報非対応', 'error');
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            currentState.location = {
                lat: position.coords.latitude,
                lng: position.coords.longitude
            };
            updateLocationStatus('✅ 現在地取得完了');
            fetchNearbyShops();
        },
        (error) => {
            console.error(error);
            updateLocationStatus('❌ 位置情報の許可が必要です', 'error');
            elements.shopContainer.innerHTML = '<div class="empty-state">位置情報を許可して、再読み込みしてください。</div>';
        }
    );
}

function updateLocationStatus(text, type = 'success') {
    elements.locationStatus.textContent = text;
    elements.locationStatus.style.background = type === 'error' ? 'rgba(255, 0, 0, 0.1)' : 'rgba(0, 255, 0, 0.1)';
    elements.locationStatus.style.color = type === 'error' ? '#ff4d4d' : '#00ff88';

    const dot = elements.locationStatus.querySelector('.dot');
    if (dot) dot.classList.remove('pulse');
}

// --- API Calls ---
async function fetchNearbyShops(isRetry = false) {
    if (!currentState.location) {
        console.warn('Location not available yet.');
        return;
    }

    const { lat, lng } = currentState.location;
    let range = elements.rangeSelect.value;
    const genre = elements.genreSelect.value;

    if (isRetry) {
        if (range === '300') range = '500';
        else if (range === '500') range = '1000';
        else if (range === '1000') range = '2000';
    }

    try {
        elements.shopContainer.innerHTML = `<div class="empty-state">${isRetry ? '範囲を広げて再検索中...' : 'お店を探しています...'}</div>`;

        // lunch=1 を追加してランチ営業店のみに絞り込む
        const response = await fetch(`/api/search.js?lat=${lat}&lng=${lng}&range=${range}&genre=${genre}&lunch=1`);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Server error');
        }

        let allShops = data.results.shop || [];

        // ランチ営業の二重チェック（APIフィルタが不十分な場合に備える）
        allShops = allShops.filter(shop => {
            if (shop.lunch) {
                const lunchStr = shop.lunch.toLowerCase();
                if (lunchStr.includes('なし')) return false;
            }
            return true;
        });

        // 検索画面での評価フィルタ適用
        const minRating = parseInt(elements.ratingFilter.value);
        currentState.shops = allShops.filter(shop => {
            // 自分の過去評価がある場合、設定された最低評価を下回る店は除外する
            const pastVisit = currentState.history.find(h => h.id === shop.id);
            if (pastVisit && pastVisit.rating < minRating) {
                return false;
            }
            return true;
        });

        if (currentState.shops.length === 0 && !isRetry && range !== '2000') {
            fetchNearbyShops(true);
            return;
        }

        renderShopList();
    } catch (error) {
        console.error('Failed to fetch shops:', error);
        elements.shopContainer.innerHTML = `<div class="empty-state">
            ⚠️ 検索エラーが発生しました<br>
            <small style="font-size: 0.7rem; color: #ff6666;">${error.message}</small><br>
            <button onclick="location.reload()" class="secondary-btn" style="margin-top:10px; padding:5px 10px; font-size:0.8rem;">再読み込み</button>
        </div>`;
    }
}

window.handleSuggest = async () => {
    if (!currentState.shops || currentState.shops.length === 0) {
        alert('周辺にお店が見つかりません。範囲を広げてみてください。');
        return;
    }

    // UI表示切替
    elements.resultArea.classList.remove('hidden');
    elements.loader.classList.remove('hidden');
    elements.suggestionContent.innerHTML = '';

    // スムーズスクロール
    elements.resultArea.scrollIntoView({ behavior: 'smooth' });

    const mood = elements.moodSelect.value;
    const historyMode = elements.historyFilter.querySelector('.active').dataset.mode;

    // 履歴フィルタリング
    let filteredShops = [...currentState.shops];
    const now = new Date();
    const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());

    if (historyMode === 'recent') {
        // 【厳密フィルタ】訪問履歴にある店だけに絞り込み
        filteredShops = filteredShops.filter(shop => currentState.history.some(h => h.id === shop.id));
        // 新しい順にソート
        filteredShops.sort((a, b) => {
            const aVisit = currentState.history.find(h => h.id === a.id);
            const bVisit = currentState.history.find(h => h.id === b.id);
            return new Date(bVisit.date) - new Date(aVisit.date);
        });
    } else if (historyMode === 'unused') {
        // 【厳密フィルタ】訪問履歴にある かつ 3ヶ月以上前の店だけに絞り込み
        filteredShops = filteredShops.filter(shop => {
            const lastVisit = currentState.history.find(h => h.id === shop.id);
            return lastVisit && new Date(lastVisit.date) < threeMonthsAgo;
        });
    }

    if (filteredShops.length === 0) {
        let msg = '条件に合う店が現在の検索範囲に見つかりませんでした。';
        if (historyMode === 'recent') msg = '現在の範囲内に、最近行った店がありません。';
        if (historyMode === 'unused') msg = '現在の範囲内に、3ヶ月以上行っていない店がありません。';

        alert(msg + '\n「おまかせ」モードで提案します。');
        filteredShops = [...currentState.shops];
    }

    const recentVisits = currentState.history.slice(0, 5).map(h => h.name).join(', ');

    try {
        const response = await fetch('/api/suggest.js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                shops: filteredShops.slice(0, 10),
                mood: mood,
                recentVisits: recentVisits
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'AI提案に失敗しました');
        }

        currentState.currentSuggestion = data;
        renderSuggestion(data);
    } catch (error) {
        console.error('Suggestion failed:', error);
        elements.loader.classList.add('hidden');
        elements.suggestionContent.innerHTML = `
            <div style="text-align:center; padding:10px;">
                <p style="color:#ff6666; margin-bottom:10px;">⚠️ AIの提案に失敗しました</p>
                <small style="font-size: 0.8rem; color:#a0a0a0; display:block; margin-bottom:15px;">理由: ${error.message}</small>
                <button onclick="handleSuggest()" class="secondary-btn" style="padding:10px 20px; font-size:0.9rem;">再試行する</button>
            </div>
        `;
    }
}

// --- Rendering ---
function renderShopList() {
    if (currentState.shops.length === 0) {
        elements.shopContainer.innerHTML = '<div class="empty-state">周辺に飲食店が見つかりませんでした。別の場所で試すか、距離の設定を広げてください。</div>';
        return;
    }

    elements.shopContainer.innerHTML = currentState.shops.map(shop => `
        <div class="shop-card-sm clickable" onclick="openShopDetail('${shop.id}', '${shop.urls.pc}')">
            <img src="${shop.logo_image}" alt="${shop.name}" class="shop-img">
            <div class="shop-details-sm">
                <div class="shop-title-sm">${shop.name} 🔗</div>
                <div class="shop-meta-sm">${shop.genre.name} • ${shop.mobile_access}</div>
                <button onclick="event.stopPropagation(); startRating('${shop.id}', '${shop.name}')" class="secondary-btn inline-btn">行った！</button>
            </div>
        </div>
    `).join('');
}

function renderSuggestion(data) {
    elements.loader.classList.add('hidden');

    if (!data.suggestions || data.suggestions.length === 0) {
        elements.suggestionContent.innerHTML = '<p>提案が見つかりませんでした。</p>';
        return;
    }

    elements.suggestionContent.innerHTML = `
        <div style="margin-bottom: 15px; font-weight: bold; color: var(--accent-color); text-align: center;">✨ AIが選んだ3つの候補 ✨</div>
        ${data.suggestions.map(sug => {
        const shop = sug.shop;
        return `
                <div class="glass-card suggestion-item" style="margin-bottom: 20px; border: 1px solid var(--glass-border); padding: 15px;">
                    <div class="shop-name clickable" onclick="openShopDetail('${shop.id}', '${shop.urls.pc}')">${shop.name} 🔗</div>
                    <div class="shop-info">⭐ ${shop.genre.name} | 📍 ${shop.mobile_access || ''}</div>
                    <div class="ai-comment" style="margin-top: 10px; font-size: 0.85rem;">
                        ${sug.comment}
                    </div>
                    <div class="action-btns" style="margin-top: 15px;">
                        <button onclick="startRating('${shop.id}', '${shop.name}')" class="primary-btn" style="padding: 10px; font-size: 0.9rem;">ここ行った！</button>
                        <button onclick="openShopDetail('${shop.id}', '${shop.urls.pc}')" class="secondary-btn" style="padding: 10px; font-size: 0.9rem;">詳細を見る</button>
                    </div>
                </div>
            `;
    }).join('')}
        <div style="text-align: center; margin-top: 10px;">
            <button onclick="handleSuggest()" class="secondary-btn" style="width: 100%; border: 1px dashed var(--accent-color);">他の候補も見てみる 🔄</button>
        </div>
    `;
}

// 以前の定義を削除（履歴レンダリング後に再定義しているため）

function addBrowsingHistory(shop) {
    const freshShop = {
        id: shop.id,
        name: shop.name,
        logo_image: shop.logo_image,
        genre: shop.genre,
        mobile_access: shop.mobile_access,
        urls: shop.urls,
        timestamp: new Date().getTime()
    };

    // 重複削除
    currentState.browsingHistory = currentState.browsingHistory.filter(s => s.id !== shop.id);
    currentState.browsingHistory.unshift(freshShop);

    // 1週間分(7日間)に制限
    const oneWeekAgo = new Date().getTime() - (7 * 24 * 60 * 60 * 1000);
    currentState.browsingHistory = currentState.browsingHistory.filter(s => s.timestamp > oneWeekAgo);

    localStorage.setItem('browsing_history', JSON.stringify(currentState.browsingHistory));
}

function renderBrowsingHistory() {
    if (currentState.browsingHistory.length === 0) {
        elements.browsingHistoryList.innerHTML = '<div class="empty-state">まだ閲覧履歴がありません。</div>';
        return;
    }

    elements.browsingHistoryList.innerHTML = currentState.browsingHistory.map(shop => `
        <div class="shop-card-sm clickable" onclick="window.open('${shop.urls.pc}', '_blank')">
            <img src="${shop.logo_image}" alt="${shop.name}" class="shop-img">
            <div class="shop-details-sm">
                <div class="shop-title-sm">${shop.name} 🔗</div>
                <div class="shop-meta-sm">${shop.genre.name}</div>
                <button onclick="event.stopPropagation(); startRating('${shop.id}', '${shop.name}')" class="secondary-btn inline-btn">行った！</button>
            </div>
        </div>
    `).join('');
}

// --- History Tracking & Rating ---
window.startRating = (id, name) => {
    currentState.ratingInProgress = { id, name, rating: 0 };
    elements.ratingShopName.textContent = name;
    elements.stars.forEach(s => s.classList.remove('active'));
    elements.ratingModal.classList.remove('hidden');
};

function submitRating() {
    if (!currentState.ratingInProgress.rating) {
        alert('評価（星）を選択してください。');
        return;
    }

    const { id, name, rating } = currentState.ratingInProgress;

    // 詳細情報を補完（URLなど）
    const shopDetail = currentState.shops.find(s => s.id === id) ||
        currentState.browsingHistory.find(s => s.id === id) ||
        (currentState.currentSuggestion && currentState.currentSuggestion.suggestions ? currentState.currentSuggestion.suggestions.find(sug => sug.shop.id === id)?.shop : null);

    const visit = {
        id,
        name,
        rating,
        date: new Date().toISOString(),
        url: shopDetail ? shopDetail.urls.pc : null
    };

    currentState.history.unshift(visit);
    localStorage.setItem('lunch_history', JSON.stringify(currentState.history));

    elements.ratingModal.classList.add('hidden');
    alert(`${name} に星${rating}で記録しました！`);

    currentState.ratingInProgress = null;
    renderHistory();
    // 閲覧履歴にいた場合は更新
    if (!elements.browsingHistoryArea.classList.contains('hidden')) {
        renderBrowsingHistory();
    }
}

function renderHistory() {
    if (currentState.history.length === 0) {
        elements.historyList.innerHTML = '<p>まだ履歴はありません。</p>';
        return;
    }
    elements.historyList.innerHTML = currentState.history.map(h => `
        <div class="shop-card-sm clickable" style="margin-bottom: 10px;" onclick="openShopDetail('${h.id}', '${h.url}')">
            <div class="shop-details-sm">
                <div class="shop-title-sm">${h.name} ${h.rating ? `<span class="rating-display">${'★'.repeat(h.rating)}</span>` : ''} 🔗</div>
                <div class="shop-meta-sm">${new Date(h.date).toLocaleDateString()} に訪問</div>
            </div>
        </div>
    `).join('');
}

window.openShopDetail = (id, url) => {
    if (!url || url === 'null' || url === 'undefined') {
        alert('店舗詳細URLが見つかりません。');
        return;
    }
    // 閲覧履歴に追加
    const shop = currentState.shops.find(s => s.id === id) ||
        currentState.browsingHistory.find(s => s.id === id) ||
        (currentState.currentSuggestion && currentState.currentSuggestion.suggestions ? currentState.currentSuggestion.suggestions.find(sug => sug.shop.id === id)?.shop : null);

    if (shop) {
        addBrowsingHistory(shop);
    }
    window.open(url, '_blank');
};

window.clearAllData = () => {
    if (confirm('すべての履歴（訪問・閲覧）を削除しますか？')) {
        localStorage.removeItem('lunch_history');
        localStorage.removeItem('browsing_history');
        currentState.history = [];
        currentState.browsingHistory = [];
        renderHistory();
        renderBrowsingHistory();
        alert('データを初期化しました。');
    }
};
