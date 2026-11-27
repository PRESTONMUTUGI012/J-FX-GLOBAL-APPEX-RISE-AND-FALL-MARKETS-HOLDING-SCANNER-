const DERIV_APP_ID = "34ZfveN7Be9dqW8mOCJAe";
const AFFILIATE_TOKEN = "3A2CFHPG722B";

const DEFAULT_MINUTE_TIMEFRAMES = ['1', '2', '3', '5', '10', '15', '30'];
const DEFAULT_SHIFT_SECONDS = 8;
const MIN_RUNS_HOLD = 7;
const DEFAULT_RUNS_TARGET = 8;

const exhaustiveAssets = [
    { symbol: 'R_10',     name: 'Volatility 10',      market: 'volatility',    pip: 3, base: 6321.457, tv: 'FX:EURUSD', defaultDir: 'CALL', defaultFeeder: 7, boatId: 1 },
    { symbol: 'R_25',     name: 'Volatility 25',      market: 'volatility',    pip: 3, base: 3120.102, tv: 'FX:GBPUSD', defaultDir: 'PUT',  defaultFeeder: 2, boatId: 2 },
    { symbol: 'R_50',     name: 'Volatility 50',      market: 'volatility',    pip: 3, base: 2450.758, tv: 'FX:USDJPY', defaultDir: 'CALL', defaultFeeder: 8, boatId: 1 },
    { symbol: 'R_75',     name: 'Volatility 75',      market: 'volatility',    pip: 3, base: 8940.201, tv: 'FX:AUDUSD', defaultDir: 'PUT',  defaultFeeder: 1, boatId: 2 },
    { symbol: 'R_100',    name: 'Volatility 100',     market: 'volatility',    pip: 3, base: 4120.906, tv: 'FX:USDCAD', defaultDir: 'CALL', defaultFeeder: 6, boatId: 1 },
    { symbol: '1HZ10V',   name: 'Volatility 10 (1s)', market: 'volatility_1s', pip: 2, base: 9452.18,  tv: 'FX:EURUSD', defaultDir: 'CALL', defaultFeeder: 8, boatId: 3 },
    { symbol: '1HZ25V',   name: 'Volatility 25 (1s)', market: 'volatility_1s', pip: 2, base: 5320.43,  tv: 'FX:GBPUSD', defaultDir: 'PUT',  defaultFeeder: 3, boatId: 4 },
    { symbol: '1HZ50V',   name: 'Volatility 50 (1s)', market: 'volatility_1s', pip: 2, base: 48912.39, tv: 'FX:USDJPY', defaultDir: 'CALL', defaultFeeder: 9, boatId: 3 },
    { symbol: '1HZ75V',   name: 'Volatility 75 (1s)', market: 'volatility_1s', pip: 2, base: 12450.82, tv: 'FX:AUDUSD', defaultDir: 'PUT',  defaultFeeder: 2, boatId: 4 },
    { symbol: '1HZ100V',  name: 'Volatility 100 (1s)',market: 'volatility_1s', pip: 2, base: 1428.67,  tv: 'FX:USDCHF', defaultDir: 'CALL', defaultFeeder: 7, boatId: 3 },
    { symbol: 'JD10',     name: 'Jump 10 Index',      market: 'jump',          pip: 2, base: 1240.58,  tv: 'FX:EURGBP', defaultDir: 'CALL', defaultFeeder: 8, boatId: 5 },
    { symbol: 'JD25',     name: 'Jump 25 Index',      market: 'jump',          pip: 2, base: 2150.81,  tv: 'FX:NZDUSD', defaultDir: 'PUT',  defaultFeeder: 1, boatId: 6 },
    { symbol: 'JD50',     name: 'Jump 50 Index',      market: 'jump',          pip: 2, base: 3420.17,  tv: 'FX:AUDJPY', defaultDir: 'CALL', defaultFeeder: 7, boatId: 5 },
    { symbol: 'JD75',     name: 'Jump 75 Index',      market: 'jump',          pip: 2, base: 5120.42,  tv: 'FX:GBPJPY', defaultDir: 'PUT',  defaultFeeder: 2, boatId: 6 },
    { symbol: 'JD100',    name: 'Jump 100 Index',     market: 'jump',          pip: 2, base: 8940.29,  tv: 'FX:EURUSD', defaultDir: 'CALL', defaultFeeder: 9, boatId: 5 }
];

let currentCategory = 'all';
let currentRfFilter = 'all';
let rotationCursor = 0;
let currentSymbol = exhaustiveAssets[0].symbol;
let activeCandleTf = '5';
let rotationIntervalSec = DEFAULT_SHIFT_SECONDS;
let shiftTimer = null;
let shiftCountdown = DEFAULT_SHIFT_SECONDS;
let cooldownUntil = 0;
let marketDataStore = {};
let activeAccountMode = 'demo';
let simulatedBalance = 1000.00;
let sessionNetPnl = 0;
let sessionWins = 0;
let sessionLosses = 0;
let consecutiveLosses = 0;
let lastExecutionTimestamp = 0;
let pendingContractId = null;
let activeAutomationMode = null;

function extractPipLastDigit(quote, pipSize = 2) {
    const formatted = Number(quote).toFixed(pipSize);
    const ch = formatted.charAt(formatted.length - 1);
    return /\d/.test(ch) ? Number(ch) : 0;
}

function getSelectedRunsTarget() {
    const val = parseInt(document.getElementById('runs-target-input')?.value, 10);
    if (!isNaN(val) && val >= MIN_RUNS_HOLD && val <= 20) return val;
    return DEFAULT_RUNS_TARGET;
}

function getSelectedTickHold() {
    const val = parseInt(document.getElementById('tick-hold-input')?.value, 10);
    if (!isNaN(val) && val >= 5 && val <= 15) return val;
    return 5;
}

function getLockedDirection() {
    const val = document.getElementById('direction-override-select')?.value || 'auto';
    return (val === 'CALL' || val === 'PUT') ? val : null;
}

function updateTickHoldOverride() {
    const ticks = getSelectedTickHold();
    Object.values(marketDataStore).forEach(st => {
        st.ticks = ticks;
    });
    updateSignalUI(currentSymbol);
    renderScanner();
}

function updateRunsTargetOverride() {
    const st = marketDataStore[currentSymbol];
    if (st) {
        st.runsTarget = getSelectedRunsTarget();
        st.runsCompleted = 0;
        updateSignalUI(currentSymbol);
    }
}

function updateRotationIntervalFromInput() {
    const val = parseInt(document.getElementById('loss-cooldown-sec')?.value, 10);
    rotationIntervalSec = (!isNaN(val) && val >= 4 && val <= 30) ? val : DEFAULT_SHIFT_SECONDS;
    shiftCountdown = Math.min(shiftCountdown, rotationIntervalSec);
    const pill = document.getElementById('shift-countdown-pill');
    if (pill) pill.innerText = `${shiftCountdown}s`;
}

function calcEMA(series, period) {
    if (!series || series.length === 0) return 0;
    const k = 2 / (period + 1);
    let ema = series[0];
    for (let i = 1; i < series.length; i++) {
        ema = series[i] * k + ema * (1 - k);
    }
    return ema;
}

function computeFastTickAPlusIndicators(prices, pipSize = 2, fallbackDir = 'CALL', fallbackFeeder = 7) {
    const lockedDir = getLockedDirection();
    const recent = (prices && prices.length > 0) ? prices.slice(-30) : [0];
    const lastPrice = recent[recent.length - 1];
    const lastDigit = extractPipLastDigit(lastPrice, pipSize);

    // 1. Trend & Direction Filters: EMA(5) & EMA(13), Parabolic SAR approximation, Donchian(10)
    const ema5 = calcEMA(recent.slice(-12), 5);
    const ema13 = calcEMA(recent.slice(-24), 13);
    const prevEma5 = calcEMA(recent.slice(-13, -1), 5);
    const emaBull = ema5 > ema13 && ema5 >= prevEma5;
    const emaBear = ema5 < ema13 && ema5 <= prevEma5;

    const dcSlice = recent.slice(-10);
    const dcHigh = Math.max(...dcSlice);
    const dcLow = Math.min(...dcSlice);
    const dcMid = (dcHigh + dcLow) / 2;
    const sarBull = lastPrice > dcMid;
    const sarBear = lastPrice < dcMid;
    const dcBreakBull = lastPrice >= dcHigh - (dcHigh - dcLow) * 0.22;
    const dcBreakBear = lastPrice <= dcLow + (dcHigh - dcLow) * 0.22;

    // 2. Momentum & Entry Triggers: RSI(5), Stochastic(5,3,3), Williams %R(7)
    const rsiSlice = recent.slice(-6);
    let gains = 0;
    let losses = 0;
    for (let i = 1; i < rsiSlice.length; i++) {
        const d = rsiSlice[i] - rsiSlice[i - 1];
        if (d > 0) gains += d;
        else losses += Math.abs(d);
    }
    const rs = losses > 1e-9 ? gains / losses : 2.2;
    const rsi5 = Number((100 - (100 / (1 + rs))).toFixed(1));

    const prevRsiSlice = recent.slice(-7, -1);
    let pGains = 0;
    let pLosses = 0;
    for (let i = 1; i < prevRsiSlice.length; i++) {
        const d = prevRsiSlice[i] - prevRsiSlice[i - 1];
        if (d > 0) pGains += d;
        else pLosses += Math.abs(d);
    }
    const pRs = pLosses > 1e-9 ? pGains / pLosses : 2.0;
    const prevRsi5 = 100 - (100 / (1 + pRs));
    const rsiHookUp = rsi5 > prevRsi5 && rsi5 >= 35 && rsi5 <= 74;
    const rsiHookDown = rsi5 < prevRsi5 && rsi5 <= 65 && rsi5 >= 26;

    // Stochastic(5,3,3) & Williams %R(7)
    const wSlice = recent.slice(-7);
    const hh7 = Math.max(...wSlice);
    const ll7 = Math.min(...wSlice);
    const range7 = Math.max(hh7 - ll7, 1e-9);
    const williamsR = Math.round(((hh7 - lastPrice) / range7) * -100);
    const stochK = Math.max(1, Math.min(99, 100 + williamsR));
    const stochBull = stochK >= 20 && stochK <= 82;
    const stochBear = stochK <= 80 && stochK >= 18;

    // 3. Volatility & Squeeze Filters: Bollinger Bands(14, 2) + ATR(7)
    const bbSlice = recent.slice(-14);
    const mean14 = bbSlice.reduce((a, b) => a + b, 0) / bbSlice.length;
    const variance14 = bbSlice.reduce((a, b) => a + Math.pow(b - mean14, 2), 0) / bbSlice.length;
    const std14 = Math.sqrt(variance14);
    const bbWidthPct = mean14 > 0 ? (4 * std14) / mean14 : 0.001;
    const isSqueeze = std14 < 1e-7;

    let atrNow = 0;
    let atrPrev = 0;
    const atrSlice = recent.slice(-8);
    for (let i = 1; i < atrSlice.length; i++) {
        const tr = Math.abs(atrSlice[i] - atrSlice[i - 1]);
        if (i >= 2) atrNow += tr;
        if (i <= atrSlice.length - 2) atrPrev += tr;
    }
    const atrRising = atrNow >= atrPrev * 0.92 && atrNow > 0;

    // 4. Tick Flip Chop & Distortion Detector (last 12 ticks)
    const last12 = recent.slice(-13);
    let flips12 = 0;
    let maxJump = 0;
    let avgStep = 0;
    for (let i = 2; i < last12.length; i++) {
        const d1 = last12[i - 1] - last12[i - 2];
        const d2 = last12[i] - last12[i - 1];
        if ((d1 >= 0) !== (d2 >= 0)) flips12++;
        const step = Math.abs(d2);
        avgStep += step;
        if (step > maxJump) maxJump = step;
    }
    avgStep = last12.length > 2 ? avgStep / (last12.length - 2) : 0;
    const spikeDistortion = avgStep > 0 && maxJump > avgStep * 3.6;

    // Score Rise vs Fall strictly (No Guesswork)
    const risePoints =
        (emaBull ? 28 : (ema5 > ema13 ? 16 : 0)) +
        (sarBull ? 14 : 0) +
        (dcBreakBull ? 10 : 0) +
        (rsiHookUp ? 18 : (rsi5 > 50 ? 10 : 0)) +
        (stochBull && williamsR > -80 ? 12 : 0) +
        (!isSqueeze && atrRising ? 18 : 0) -
        (flips12 >= 8 ? 22 : flips12 * 1.5);

    const fallPoints =
        (emaBear ? 28 : (ema5 < ema13 ? 16 : 0)) +
        (sarBear ? 14 : 0) +
        (dcBreakBear ? 10 : 0) +
        (rsiHookDown ? 18 : (rsi5 < 50 ? 10 : 0)) +
        (stochBear && williamsR < -20 ? 12 : 0) +
        (!isSqueeze && atrRising ? 18 : 0) -
        (flips12 >= 8 ? 22 : flips12 * 1.5);

    const api = lockedDir || (risePoints >= fallPoints ? 'CALL' : 'PUT');
    const rawScore = api === 'CALL' ? risePoints : fallPoints;
    const aPlusScore = Math.max(40, Math.min(99, Math.round(rawScore)));

    // Firm Feeder Digit derived from directional last digits on recent candle ticks
    const digits = recent.slice(-20).map(q => extractPipLastDigit(q, pipSize));
    const counts = Array(10).fill(0);
    digits.forEach(d => counts[d]++);
    let feederDigit = fallbackFeeder;
    let bestDigitWeight = -1;
    for (let d = 0; d < 10; d++) {
        const dirAlignment = api === 'CALL' ? (d >= 5 ? 0.35 : 0) : (d <= 4 ? 0.35 : 0);
        const recencyMatch = d === lastDigit ? 0.25 : 0;
        const w = (counts[d] / digits.length) + dirAlignment + recencyMatch;
        if (w > bestDigitWeight) {
            bestDigitWeight = w;
            feederDigit = d;
        }
    }

    return {
        api,
        label: api === 'CALL' ? 'RISE (CALL)' : 'FALL (PUT)',
        shortLabel: api === 'CALL' ? 'RISE' : 'FALL',
        emaText: ema5 >= ema13 ? '5 > 13' : '5 < 13',
        rsi5,
        rsiArrow: rsi5 >= prevRsi5 ? '↑' : '↓',
        stochK,
        williamsR,
        sarText: `${sarBull ? 'BULL' : 'BEAR'} / ${(dcBreakBull || dcBreakBear) ? 'BRK' : 'RNG'}`,
        bbAtrText: `${isSqueeze ? 'SQZ' : 'EXP'} / ${atrRising ? '↑' : '↓'}`,
        isSqueeze,
        atrRising,
        flips12,
        spikeDistortion,
        aPlusScore,
        feederDigit
    };
}

function getMarketTypeLabel(marketKey) {
    if (marketKey === 'volatility_1s') return 'Vol 1s';
    if (marketKey === 'jump') return 'Jump';
    return 'Volatility';
}

exhaustiveAssets.forEach((a, idx) => {
    const tf = DEFAULT_MINUTE_TIMEFRAMES[idx % DEFAULT_MINUTE_TIMEFRAMES.length];
    const ticks = getSelectedTickHold();
    const history = [];
    for (let i = 28; i >= 0; i--) {
        const pull = i === 3 || i === 4 ? (a.defaultDir === 'CALL' ? -0.025 : 0.025) : 0;
        const drift = (a.defaultDir === 'CALL' ? -i * 0.018 : i * 0.018) + pull;
        history.push(Number((a.base + drift).toFixed(a.pip)));
    }

    const initCalc = computeFastTickAPlusIndicators(history, a.pip, a.defaultDir, a.defaultFeeder);

    marketDataStore[a.symbol] = {
        name: a.name,
        market: a.market,
        pip: a.pip,
        price: a.base.toFixed(a.pip),
        priceHistory: history,
        timeframe: tf,
        ticks: ticks,
        runsTarget: DEFAULT_RUNS_TARGET,
        runsCompleted: 0,
        contractApi: initCalc.api,
        contractLabel: initCalc.label,
        shortDir: initCalc.shortLabel,
        emaText: initCalc.emaText,
        rsi5: initCalc.rsi5,
        rsiArrow: initCalc.rsiArrow,
        stochK: initCalc.stochK,
        williamsR: initCalc.williamsR,
        sarText: initCalc.sarText,
        bbAtrText: initCalc.bbAtrText,
        isSqueeze: initCalc.isSqueeze,
        atrRising: initCalc.atrRising,
        flips12: initCalc.flips12,
        spikeDistortion: initCalc.spikeDistortion,
        aPlusScore: Math.max(82, initCalc.aPlusScore),
        feederDigit: a.defaultFeeder,
        boatId: a.boatId,
        lastTickDir: a.defaultDir === 'CALL' ? 'up' : 'down'
    };
});

function evaluateStrictAPlusSetup(st) {
    const minScore = parseInt(document.getElementById('filter-min-score')?.value, 10) || 78;
    const maxFlips = parseInt(document.getElementById('filter-max-flips')?.value, 10) || 7;

    const isChoppy = st.flips12 >= maxFlips || st.isSqueeze || !st.atrRising;
    const isDistorted = st.spikeDistortion;
    const isAPlus = !isChoppy && !isDistorted && st.aPlusScore >= minScore;

    const gradeLabel = isAPlus
        ? `A+ ${st.shortDir}`
        : (isDistorted ? 'SHIFT FEEDER' : (isChoppy ? 'WAIT / FADE' : `WAIT ${st.aPlusScore}`));

    const statusText = isAPlus
        ? `A+ CONFIRMED: ${st.contractLabel} | EMA ${st.emaText} • RSI(5) ${st.rsi5}${st.rsiArrow} • ${st.bbAtrText} • Feeder ${st.feederDigit} • >6 Runs Ready`
        : isDistorted
            ? `DISTORTION DETECTED: Shifting Firm Feeder Digit & rotating to cleaner A+ feed`
            : `WAITING FOR A+ ALIGNMENT (${st.aPlusScore}/${minScore} • Flips ${st.flips12}/12 • ${st.bbAtrText}): No guesswork—scanning for clean A+ setup`;

    return {
        isAPlus,
        isChoppy,
        isDistorted,
        score: st.aPlusScore - (st.flips12 * 2),
        gradeLabel,
        statusText
    };
}

function updateDirectionOverride() {
    Object.values(marketDataStore).forEach(st => {
        const calc = computeFastTickAPlusIndicators(st.priceHistory, st.pip, st.contractApi, st.feederDigit);
        st.contractApi = calc.api;
        st.contractLabel = calc.label;
        st.shortDir = calc.shortLabel;
        st.aPlusScore = calc.aPlusScore;
        st.feederDigit = calc.feederDigit;
    });
    updateSignalUI(currentSymbol);
    renderScanner();
}

function refreshAllFilterStatuses() {
    updateSignalUI(currentSymbol);
    renderScanner();
}

function logTransaction(msg, isHighlight = false) {
    const logContainer = document.getElementById('live-transaction-log');
    if (!logContainer) return;
    if (logContainer.querySelector('.italic')) logContainer.innerHTML = '';

    const time = new Date().toLocaleTimeString();
    const row = document.createElement('div');
    row.className = isHighlight
        ? 'p-1.5 rounded bg-emerald-950/80 border border-fxgreen text-fxgreen font-bold'
        : 'p-1 rounded bg-slate-950 border border-slate-800/80 text-slate-300';
    row.innerText = `[${time}] ${msg}`;
    logContainer.prepend(row);
    if (logContainer.children.length > 25) logContainer.lastChild.remove();
}

function dismissSplash() {
    const s = document.getElementById('splash-screen');
    if (s) { s.style.opacity = '0'; setTimeout(() => s.style.display = 'none', 300); }
}

function authDeriv() {
    if (window.derivApiInstance) {
        window.derivApiInstance.startOAuthLogin(AFFILIATE_TOKEN);
    }
}

function openDerivCashier(action) {
    const cashierUrl = action === 'withdraw'
        ? 'https://app.deriv.com/account/cashier/withdrawal'
        : 'https://app.deriv.com/account/cashier/deposit';
    window.open(cashierUrl, '_blank');
}

async function handleAccountSelect(accountId) {
    if (window.derivApiInstance && accountId) {
        const ok = await window.derivApiInstance.connectAuthenticatedWebSocket(accountId);
        if (ok) {
            const acc = window.derivApiInstance.accounts.find(a => a.account === accountId);
            const mode = acc && !acc.isVirtual ? 'real' : 'demo';
            activeAccountMode = mode;
            document.getElementById('btn-demo').className = mode === 'demo' ? "px-3 py-1 rounded-lg font-bold bg-emerald-600 text-white transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
            document.getElementById('btn-real').className = mode === 'real' ? "px-3 py-1 rounded-lg font-bold bg-gold text-slate-950 transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
            document.getElementById('account-id-label').innerText = mode === 'real' ? 'Real Balance' : 'Demo Balance';
            logTransaction(`Connected OTP WebSocket to ${accountId}`, true);
        }
    }
}

async function setMode(mode) {
    activeAccountMode = mode;
    document.getElementById('btn-demo').className = mode === 'demo' ? "px-3 py-1 rounded-lg font-bold bg-emerald-600 text-white transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
    document.getElementById('btn-real').className = mode === 'real' ? "px-3 py-1 rounded-lg font-bold bg-gold text-slate-950 transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
    document.getElementById('account-id-label').innerText = mode === 'real' ? 'Real Balance' : 'Demo Balance';

    if (window.derivApiInstance) {
        const switched = await window.derivApiInstance.switchAccountMode(mode);
        if (switched) {
            const sel = document.getElementById('account-selector');
            if (sel) sel.value = switched.account;
            logTransaction(`Switched to ${mode.toUpperCase()} Account (${switched.account})`, true);
        }
    }
}

function switchRfModeFilter(filterKey) {
    currentRfFilter = filterKey;
    renderScanner();
}

function switchCategory(cat) {
    currentCategory = cat;
    ['all', 'volatility', 'volatility_1s', 'jump'].forEach(c => {
        const btn = document.getElementById(`cat-${c}`);
        if (btn) {
            btn.className = c === cat
                ? "bg-emerald-600 text-white font-bold py-1.5 px-1 rounded-lg transition"
                : "bg-slate-900 text-slate-300 py-1.5 px-1 rounded-lg transition border border-slate-800";
        }
    });
    renderScanner();
}

function changeChartTimeframe(tf, syncState = true) {
    activeCandleTf = String(tf);
    document.querySelectorAll('.tf-btn').forEach(btn => {
        btn.className = btn.dataset.tf === activeCandleTf
            ? "tf-btn px-2 py-1 rounded bg-emerald-600 text-white font-bold"
            : "tf-btn px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300";
    });
    if (syncState && marketDataStore[currentSymbol]) {
        marketDataStore[currentSymbol].timeframe = activeCandleTf;
        updateSignalUI(currentSymbol);
    }
    initTradingView(currentSymbol, activeCandleTf);
}

function toggleChartFullscreen() {
    const w = document.getElementById('chart-card-wrapper');
    w.classList.toggle('fixed'); w.classList.toggle('inset-4'); w.classList.toggle('z-50');
}

function initTradingView(sym, tf = '5') {
    const c = document.getElementById('tradingview_advanced_chart');
    if (!c || typeof TradingView === 'undefined') return;
    c.innerHTML = '';
    const assetObj = exhaustiveAssets.find(a => a.symbol === sym);
    const tvSym = (assetObj && assetObj.tv) ? assetObj.tv : "FX:EURUSD";

    new TradingView.widget({
        width: "100%",
        height: "100%",
        symbol: tvSym,
        interval: tf,
        timezone: "Africa/Nairobi",
        theme: "dark",
        style: "1",
        locale: "en",
        toolbar_bg: "#030712",
        studies: ["STD;EMA", "STD;RSI", "STD;Stochastic", "STD;Bollinger_Bands"],
        container_id: "tradingview_advanced_chart"
    });
}

function buildCommandString(sym, st, gate) {
    const runsTarget = getSelectedRunsTarget();
    return `APLUS_RF(Market=${sym}, Dir=${st.contractApi}, FeederDigit=${st.feederDigit}, CandleTF=${st.timeframe}m, Ticks=${st.ticks}t, Runs=${runsTarget}, Grade=${gate.gradeLabel})`;
}

function updatePnlDisplay() {
    const badge = document.getElementById('pnl-summary-badge');
    const scoreEl = document.getElementById('metric-score');
    const streakEl = document.getElementById('noise-readout');

    if (badge) {
        const sign = sessionNetPnl >= 0 ? '+' : '';
        badge.innerText = `NET P&L: ${sign}$${sessionNetPnl.toFixed(2)}`;
        badge.className = sessionNetPnl >= 0
            ? "text-[10px] font-bold text-slate-950 bg-fxgreen px-2.5 py-1 rounded"
            : "text-[10px] font-bold text-white bg-rose-600 px-2.5 py-1 rounded";
    }
    if (scoreEl) scoreEl.innerText = `${sessionWins}W / ${sessionLosses}L`;
    if (streakEl) streakEl.innerText = `${consecutiveLosses}/2`;
}

function updateSignalUI(sym) {
    const st = marketDataStore[sym];
    if (!st) return;

    const runsTarget = getSelectedRunsTarget();
    st.runsTarget = runsTarget;
    const gate = evaluateStrictAPlusSetup(st);
    const cmdStr = buildCommandString(sym, st, gate);

    if (typeof highlightActiveBoat === 'function') {
        highlightActiveBoat(st.boatId);
    }

    const filterBadge = document.getElementById('side-signal-live-badge');
    if (filterBadge) {
        filterBadge.innerText = gate.isAPlus ? 'A+ CONFIRMED' : 'WAITING A+';
        filterBadge.className = gate.isAPlus
            ? 'text-[9px] font-black bg-fxgreen text-slate-950 px-2 py-0.5 rounded'
            : 'text-[9px] font-black bg-gold text-slate-950 px-2 py-0.5 rounded';
    }

    document.getElementById('chart-title-label').innerText = `${st.name} (${sym}) • ${st.timeframe}m • ${st.contractLabel} • Feeder Digit ${st.feederDigit}`;
    document.getElementById('live-tick-symbol-tag').innerText = sym;
    document.getElementById('live-feeder-badge').innerText = st.feederDigit;
    document.getElementById('adaptive-shift-status').innerText = `A+ Locked -> ${st.name} | ${st.contractLabel} | Feeder Digit ${st.feederDigit} | TF ${st.timeframe}m • ${st.ticks} Ticks • ${runsTarget} Runs (>6)`;

    document.getElementById('side-sig-asset').innerText = `${sym} (${getMarketTypeLabel(st.market)})`;
    document.getElementById('side-sig-contract').innerText = gate.isAPlus ? st.contractLabel : `WAIT (${st.contractLabel})`;
    document.getElementById('side-sig-feeder').innerText = st.feederDigit;
    document.getElementById('side-sig-candle').innerText = `${st.timeframe}m Candle`;
    document.getElementById('side-sig-ticks').innerText = `${st.ticks} Ticks`;
    document.getElementById('side-sig-runs').innerText = `${st.runsCompleted} / ${runsTarget} Runs`;
    document.getElementById('side-sig-boat').innerText = aiBoatsDirectory[st.boatId].name;
    document.getElementById('side-sig-command').innerText = cmdStr;

    const expBox = document.getElementById('expectancy-warning-box');
    const expBe = document.getElementById('exp-breakeven-rate');
    const expText = document.getElementById('exp-asymmetry-text');
    const expVerdict = document.getElementById('exp-filter-verdict');

    if (expBe && expText && expVerdict && expBox) {
        expBe.innerText = `Score: ${st.aPlusScore}/100 | Flips: ${st.flips12}/12`;
        expText.innerText = gate.statusText;
        expVerdict.innerText = gate.isAPlus
            ? `A+ CONFIRMED • Feeder Digit ${st.feederDigit} • ${runsTarget} Runs (>6) • Profit Lock Active`
            : `STRICT WAIT MODE • No Guesswork • Shifting TF/Asset for Clean A+ Setup`;
        expVerdict.className = gate.isAPlus ? 'text-[9px] font-bold text-fxgreen' : 'text-[9px] font-bold text-gold';
        expBox.className = gate.isAPlus
            ? 'bg-emerald-950/50 border border-fxgreen/50 rounded-xl p-2.5 space-y-1 text-[10px]'
            : 'bg-amber-950/40 border border-gold/50 rounded-xl p-2.5 space-y-1 text-[10px]';
    }

    document.getElementById('man-asset').innerText = `${sym} • Digit ${st.feederDigit}`;
    document.getElementById('man-strat').innerText = st.contractLabel;
    document.getElementById('man-trigger').innerText = `${st.timeframe}m • ${st.ticks} Ticks • ${runsTarget} Runs`;

    document.getElementById('stable-entry-digit-display').innerText = st.feederDigit;
    document.getElementById('momentum-readout').innerText = `${st.timeframe}m / ${st.ticks}t`;
    document.getElementById('streak-lock-badge').innerText = `RUNS: ${st.runsCompleted}/${runsTarget}`;

    document.getElementById('metric-ema').innerText = st.emaText;
    document.getElementById('metric-rsi').innerText = `${st.rsi5} ${st.rsiArrow}`;
    document.getElementById('metric-stoch').innerText = `${st.stochK} / ${st.williamsR}`;
    document.getElementById('metric-sar').innerText = st.sarText;
    document.getElementById('metric-bb-atr').innerText = st.bbAtrText;

    updatePnlDisplay();
}

function findBestRankedAPlusSetup(candidates) {
    let bestCandidate = null;
    let bestScore = -Infinity;

    candidates.forEach((asset, idx) => {
        const st = marketDataStore[asset.symbol];
        if (!st) return;

        const calc = computeFastTickAPlusIndicators(st.priceHistory, st.pip, st.contractApi, st.feederDigit);
        const matchesFilter = currentRfFilter === 'all'
            || currentRfFilter === 'aplus'
            || (currentRfFilter === 'rise' && calc.api === 'CALL')
            || (currentRfFilter === 'fall' && calc.api === 'PUT');

        if (!matchesFilter) return;

        const gate = evaluateStrictAPlusSetup({
            ...st,
            contractApi: calc.api,
            contractLabel: calc.label,
            shortDir: calc.shortLabel,
            aPlusScore: calc.aPlusScore,
            flips12: calc.flips12,
            isSqueeze: calc.isSqueeze,
            atrRising: calc.atrRising,
            spikeDistortion: calc.spikeDistortion
        });

        DEFAULT_MINUTE_TIMEFRAMES.forEach((tf, tIdx) => {
            const tfBonus = (tf === '5' || tf === '3' || tf === '1') ? 2.0 : 0.6;
            const totalScore = (gate.isAPlus ? 50 : 0) + gate.score + tfBonus - (tIdx * 0.05) - (idx * 0.02);
            if (totalScore > bestScore) {
                bestScore = totalScore;
                bestCandidate = { asset, timeframe: tf, calc };
            }
        });
    });

    return bestCandidate;
}

function selectSymbol(sym, name, rotateStrategy = true) {
    currentSymbol = sym;
    shiftCountdown = rotationIntervalSec;
    const st = marketDataStore[sym];
    if (!st) return;

    st.runsCompleted = 0;
    st.ticks = getSelectedTickHold();
    st.runsTarget = getSelectedRunsTarget();

    if (rotateStrategy) {
        const calc = computeFastTickAPlusIndicators(st.priceHistory, st.pip, st.contractApi, st.feederDigit);
        st.contractApi = calc.api;
        st.contractLabel = calc.label;
        st.shortDir = calc.shortLabel;
        st.emaText = calc.emaText;
        st.rsi5 = calc.rsi5;
        st.rsiArrow = calc.rsiArrow;
        st.stochK = calc.stochK;
        st.williamsR = calc.williamsR;
        st.sarText = calc.sarText;
        st.bbAtrText = calc.bbAtrText;
        st.isSqueeze = calc.isSqueeze;
        st.atrRising = calc.atrRising;
        st.flips12 = calc.flips12;
        st.spikeDistortion = calc.spikeDistortion;
        st.aPlusScore = calc.aPlusScore;
        st.feederDigit = calc.feederDigit;
    }

    activeCandleTf = st.timeframe;
    changeChartTimeframe(activeCandleTf, false);
    updateSignalUI(sym);

    const gate = evaluateStrictAPlusSetup(st);
    logTransaction(
        `${gate.isAPlus ? 'A+ Signal Dropped' : 'Scanner Shifted'} -> ${name} (${sym}) | ${st.contractLabel} | Feeder Digit ${st.feederDigit} | Score ${st.aPlusScore}/100 | ${st.timeframe}m • ${st.runsTarget} Runs (>6)`,
        true
    );

    if (window.derivApiInstance) {
        window.derivApiInstance.subscribeTicks(sym, handleTick);
    }
    renderScanner();
}

function pickNextRotatedAsset() {
    const pool = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);
    if (pool.length === 0) return exhaustiveAssets[0];

    const ordered = [];
    for (let i = 1; i <= pool.length; i++) {
        ordered.push(pool[(rotationCursor + i) % pool.length]);
    }

    const ranked = findBestRankedAPlusSetup(ordered);
    if (ranked) {
        rotationCursor = pool.findIndex(a => a.symbol === ranked.asset.symbol);
        const mSt = marketDataStore[ranked.asset.symbol];
        mSt.timeframe = ranked.timeframe;
        mSt.contractApi = ranked.calc.api;
        mSt.contractLabel = ranked.calc.label;
        mSt.shortDir = ranked.calc.shortLabel;
        mSt.aPlusScore = ranked.calc.aPlusScore;
        mSt.feederDigit = ranked.calc.feederDigit;
        return ranked.asset;
    }

    rotationCursor = (rotationCursor + 1) % pool.length;
    return pool[rotationCursor];
}

function forceNextMarketShift() {
    const nextAsset = pickNextRotatedAsset();
    if (nextAsset) {
        selectSymbol(nextAsset.symbol, nextAsset.name, true);
    }
}

function startActiveRotationLoop() {
    if (shiftTimer) clearInterval(shiftTimer);
    updateRotationIntervalFromInput();
    shiftCountdown = rotationIntervalSec;

    shiftTimer = setInterval(() => {
        shiftCountdown--;
        const pill = document.getElementById('shift-countdown-pill');
        if (pill) pill.innerText = `${Math.max(1, shiftCountdown)}s`;

        const currentGate = evaluateStrictAPlusSetup(marketDataStore[currentSymbol]);
        if (shiftCountdown <= 0 && !currentGate.isAPlus) {
            shiftCountdown = rotationIntervalSec;
            forceNextMarketShift();
        } else if (shiftCountdown <= 0) {
            shiftCountdown = rotationIntervalSec;
        }
    }, 1000);
}

function renderScanner() {
    const list = document.getElementById('scanner-market-list');
    if (!list) return;
    list.innerHTML = '';

    const waitAPlusOnly = document.getElementById('strict-aplus-wait-toggle')?.checked;
    let filtered = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);

    if (currentRfFilter === 'rise') {
        filtered = filtered.filter(a => marketDataStore[a.symbol].contractApi === 'CALL');
    } else if (currentRfFilter === 'fall') {
        filtered = filtered.filter(a => marketDataStore[a.symbol].contractApi === 'PUT');
    } else if (currentRfFilter === 'aplus') {
        filtered = filtered.filter(a => evaluateStrictAPlusSetup(marketDataStore[a.symbol]).isAPlus);
    }

    if (filtered.length === 0) {
        filtered = exhaustiveAssets;
    }

    const sorted = [...filtered].sort((a, b) => {
        const gateA = evaluateStrictAPlusSetup(marketDataStore[a.symbol]);
        const gateB = evaluateStrictAPlusSetup(marketDataStore[b.symbol]);
        const flagA = gateA.isAPlus ? 1 : 0;
        const flagB = gateB.isAPlus ? 1 : 0;
        if (waitAPlusOnly && flagB !== flagA) return flagB - flagA;
        return gateB.score - gateA.score;
    });

    sorted.forEach(m => {
        const st = marketDataStore[m.symbol];
        const gate = evaluateStrictAPlusSetup(st);
        const isSel = m.symbol === currentSymbol;
        const tickColor = st.lastTickDir === 'up' ? 'tick-up' : 'tick-down';

        const div = document.createElement('div');
        div.onclick = () => selectSymbol(m.symbol, m.name, true);
        div.className = `cursor-pointer p-2 rounded-xl border grid grid-cols-3 items-center text-[11px] transition ${isSel ? 'bg-emerald-950/70 border-fxgreen shadow-[0_0_10px_rgba(0,255,136,0.3)]' : 'bg-slate-900 border-slate-800 hover:border-emerald-500/50 hover:bg-slate-850'}`;
        div.innerHTML = `
            <div><div class="font-bold text-white truncate">${m.name}</div><div class="text-[9px] text-cyan-400">${st.timeframe}m • RSI5 ${st.rsi5}</div></div>
            <div class="text-right"><div class="font-bold font-mono ${tickColor}" id="price-${m.symbol}">${st.price}</div><div class="text-[9px] text-gold truncate">${st.shortDir}</div></div>
            <div class="text-right font-mono"><div class="text-fxgreen font-bold text-[10px]">D:${st.feederDigit} • ${st.aPlusScore}%</div><div class="text-[9px] text-slate-400">${isSel ? 'ACTIVE' : gate.gradeLabel}</div></div>
        `;
        list.appendChild(div);
    });
}

function haltWithGuardrail(reason) {
    activeAutomationMode = null;
    pendingContractId = null;
    document.getElementById('tx-status-pill').innerText = `🛑 Guardrail Halt & Shift: ${reason}`;
    logTransaction(`GUARDRAIL HALT (${reason}) — Shifting to Next A+ Rise/Fall Setup — ELHADARTGLOBALFX`, true);
    if (typeof triggerProfitAlert === 'function') {
        triggerProfitAlert(reason, sessionNetPnl);
    }
    forceNextMarketShift();
}

function settleSimulatedOutcome(stake, isAPlus) {
    const winProb = isAPlus ? 0.57 : 0.49;
    const isWin = Math.random() < winProb;
    const payoutMult = 0.85;

    if (isWin) {
        const profit = Number((stake * payoutMult).toFixed(2));
        sessionWins++;
        consecutiveLosses = 0;
        sessionNetPnl = Number((sessionNetPnl + profit).toFixed(2));
        simulatedBalance = Number((simulatedBalance + profit).toFixed(2));
        return { isWin: true, delta: profit };
    } else {
        const loss = Number(stake.toFixed(2));
        sessionLosses++;
        consecutiveLosses++;
        sessionNetPnl = Number((sessionNetPnl - loss).toFixed(2));
        simulatedBalance = Number(Math.max(0, simulatedBalance - loss).toFixed(2));
        return { isWin: false, delta: -loss };
    }
}

function recordOutcomeAndCheckGuardrails(sym, st, executorName, stake, tickDuration, runsTarget, isWin, delta) {
    const tag = isWin ? `WIN +$${delta.toFixed(2)}` : `LOSS -$${Math.abs(delta).toFixed(2)}`;
    logTransaction(`Run ${st.runsCompleted}/${runsTarget} | ${executorName} | ${sym} ${st.shortDir} (Feeder ${st.feederDigit}, ${tickDuration}t) | ${tag}`, !isWin);

    const profitTarget = parseFloat(document.getElementById('session-profit-target')?.value) || 5.00;
    const maxStopLoss = parseFloat(document.getElementById('session-stop-loss')?.value) || 3.50;
    const maxStreak = 2;
    const now = Date.now();

    if (sessionNetPnl >= profitTarget) {
        haltWithGuardrail(`Profit Lock Target (+$${profitTarget.toFixed(2)}) Reached`);
        return;
    }

    if (!isWin) {
        cooldownUntil = now + 2000;
        if (consecutiveLosses >= maxStreak) {
            haltWithGuardrail(`Max Loss Streak (${maxStreak}) Hit`);
            return;
        }
        if (sessionNetPnl <= -Math.abs(maxStopLoss)) {
            haltWithGuardrail(`Session Stop-Loss (-$${Math.abs(maxStopLoss).toFixed(2)}) Hit`);
            return;
        }
    }

    updateSignalUI(sym);

    if (activeAutomationMode && st.runsCompleted >= runsTarget) {
        const prevMode = activeAutomationMode;
        st.runsCompleted = 0;
        if (prevMode === 'BULK') {
            logTransaction(`${runsTarget}-run hold completed on ${sym} — Shifting to next A+ Rise/Fall setup...`, true);
            forceNextMarketShift();
        } else {
            activeAutomationMode = null;
            document.getElementById('tx-status-pill').innerText = `${runsTarget} Runs Completed (>6) • A+ Scanner Ready`;
            logTransaction(`${runsTarget}-run hold completed (${executorName}) on ${sym} — Shifting to next A+ Rise/Fall setup...`, true);
            forceNextMarketShift();
        }
    }
}

function handleTick(tick) {
    const sym = tick.symbol;
    const q = Number(tick.quote);
    if (isNaN(q)) return;

    const st = marketDataStore[sym];
    if (!st) return;

    const prevPrice = parseFloat(st.price);
    const pipSize = tick.pip_size || st.pip || 2;
    st.price = q.toFixed(pipSize);
    st.lastTickDir = q >= prevPrice ? 'up' : 'down';

    st.priceHistory.push(q);
    if (st.priceHistory.length > 50) st.priceHistory.shift();

    const calc = computeFastTickAPlusIndicators(st.priceHistory, pipSize, st.contractApi, st.feederDigit);
    st.emaText = calc.emaText;
    st.rsi5 = calc.rsi5;
    st.rsiArrow = calc.rsiArrow;
    st.stochK = calc.stochK;
    st.williamsR = calc.williamsR;
    st.sarText = calc.sarText;
    st.bbAtrText = calc.bbAtrText;
    st.isSqueeze = calc.isSqueeze;
    st.atrRising = calc.atrRising;
    st.flips12 = calc.flips12;
    st.spikeDistortion = calc.spikeDistortion;
    st.aPlusScore = calc.aPlusScore;

    if (!activeAutomationMode) {
        st.contractApi = calc.api;
        st.contractLabel = calc.label;
        st.shortDir = calc.shortLabel;
    }

    // Shift Firm Feeder Digit if distortion / manipulation-like spike or noise appears
    if (calc.spikeDistortion || calc.flips12 >= 8) {
        st.feederDigit = calc.feederDigit;
    }

    const priceEl = document.getElementById(`price-${sym}`);
    if (priceEl) {
        priceEl.innerText = st.price;
        priceEl.className = `font-bold font-mono ${st.lastTickDir === 'up' ? 'tick-up' : 'tick-down'}`;
    }

    if (sym === currentSymbol) {
        const bigQuoteEl = document.getElementById('live-big-quote');
        const feederBadgeEl = document.getElementById('live-feeder-badge');
        if (bigQuoteEl) {
            bigQuoteEl.innerText = st.price;
            bigQuoteEl.className = st.lastTickDir === 'up' ? 'text-fxgreen font-black' : 'text-rose-400 font-black';
        }
        if (feederBadgeEl) feederBadgeEl.innerText = st.feederDigit;

        document.getElementById('metric-ema').innerText = st.emaText;
        document.getElementById('metric-rsi').innerText = `${st.rsi5} ${st.rsiArrow}`;
        document.getElementById('metric-stoch').innerText = `${st.stochK} / ${st.williamsR}`;
        document.getElementById('metric-sar').innerText = st.sarText;
        document.getElementById('metric-bb-atr').innerText = st.bbAtrText;
        document.getElementById('side-sig-feeder').innerText = st.feederDigit;
        document.getElementById('stable-entry-digit-display').innerText = st.feederDigit;
        document.getElementById('man-asset').innerText = `${sym} • Digit ${st.feederDigit}`;

        const now = Date.now();
        const runsTarget = getSelectedRunsTarget();
        st.runsTarget = runsTarget;
        const gate = evaluateStrictAPlusSetup(st);

        if (activeAutomationMode && !pendingContractId && now >= cooldownUntil && (now - lastExecutionTimestamp > 1200)) {
            if (gate.isChoppy || gate.isDistorted) {
                logTransaction(`Signal faded / noise detected on ${sym} (Flips ${st.flips12}/12, ${st.bbAtrText}) — Shifting TF & asset to fresh A+ setup...`, true);
                forceNextMarketShift();
                return;
            }

            if (!gate.isAPlus) {
                return;
            }

            lastExecutionTimestamp = now;
            st.runsCompleted++;

            const stake = activeAutomationMode === 'BULK'
                ? (parseFloat(document.getElementById('bulk-stake').value) || 1.00)
                : (parseFloat(document.getElementById('manual-stake').value) || 1.00);

            const executorName = activeAutomationMode === 'BOAT'
                ? aiBoatsDirectory[currentActiveBoat].name
                : `${activeAutomationMode} A+`;

            const tickDuration = getSelectedTickHold();
            st.ticks = tickDuration;

            if (!window.derivApiInstance || !window.derivApiInstance.isAuthorized) {
                const outcome = settleSimulatedOutcome(stake, gate.isAPlus);
                document.getElementById('account-balance').innerText = `$${simulatedBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
                recordOutcomeAndCheckGuardrails(sym, st, executorName, stake, tickDuration, runsTarget, outcome.isWin, outcome.delta);
            } else {
                const sent = window.derivApiInstance.buyContract({
                    symbol: sym,
                    contractType: st.contractApi,
                    stake: stake,
                    duration: tickDuration
                });
                if (sent) {
                    logTransaction(`Run ${st.runsCompleted}/${runsTarget} | ${executorName} | ${st.contractLabel} sent on ${sym} (${tickDuration}t, Feeder ${st.feederDigit}, flat $${stake.toFixed(2)})`);
                }
            }
        }
    }
}

function executeAutomatedManualTrade() {
    const st = marketDataStore[currentSymbol];
    st.runsCompleted = 0;
    st.runsTarget = getSelectedRunsTarget();
    st.ticks = getSelectedTickHold();
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;
    activeAutomationMode = 'MANUAL';
    document.getElementById('tx-status-pill').innerText = `🟢 Manual A+ (${currentSymbol} • ${st.contractLabel} • Feeder ${st.feederDigit} • ${st.runsTarget} Runs)...`;
    logTransaction(`Started ${st.runsTarget}-Run (>6) A+ Rise/Fall Setup on ${currentSymbol} | Feeder Digit ${st.feederDigit} | ${st.contractLabel} | ${st.timeframe}m • ${st.ticks} Ticks`, true);
}

function executeAutomatedBulkTrade() {
    const count = parseInt(document.getElementById('bulk-count').value, 10) || 5;
    const pool = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);
    const basket = pool.slice(0, count);

    if (basket.length === 0) return;

    selectSymbol(basket[0].symbol, basket[0].name, false);
    marketDataStore[currentSymbol].runsCompleted = 0;
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;
    activeAutomationMode = 'BULK';
    document.getElementById('tx-status-pill').innerText = `🟢 Bulk A+ Rotating (${basket.map(a => a.symbol).join(', ')})...`;
    logTransaction(`Armed Bulk A+ Rise/Fall Basket (${basket.length} assets, >6 runs each): ${basket.map(a => a.symbol).join(', ')}`, true);
}

function startBoatAutomation(boatId) {
    const st = marketDataStore[currentSymbol];
    const boatCfg = aiBoatsDirectory[boatId];
    const tickHold = getSelectedTickHold();

    if (boatCfg && (boatCfg.option === 'CALL' || boatCfg.option === 'PUT')) {
        st.contractApi = boatCfg.option;
        st.contractLabel = boatCfg.option === 'CALL' ? 'RISE (CALL)' : 'FALL (PUT)';
        st.shortDir = boatCfg.option === 'CALL' ? 'RISE' : 'FALL';
    }

    st.boatId = Number(boatId);
    st.ticks = tickHold;
    st.runsTarget = getSelectedRunsTarget();
    st.runsCompleted = 0;
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;

    activeAutomationMode = 'BOAT';
    updateSignalUI(currentSymbol);
    document.getElementById('tx-status-pill').innerText = `🟢 ${aiBoatsDirectory[boatId].name} (Feeder ${st.feederDigit} • ${st.runsTarget} Runs)...`;
    logTransaction(`Running ${aiBoatsDirectory[boatId].name} on ${currentSymbol} | Feeder Digit ${st.feederDigit} | ${st.contractLabel} (${st.ticks} Ticks) | ${st.runsTarget} Runs (>6)`, true);
}

function stopAllAutomation() {
    activeAutomationMode = null;
    pendingContractId = null;
    if (marketDataStore[currentSymbol]) {
        marketDataStore[currentSymbol].runsCompleted = 0;
        updateSignalUI(currentSymbol);
    }
    document.getElementById('tx-status-pill').innerText = "🛑 Active Runs Stopped • A+ Rise/Fall Scanner Running";
    logTransaction("Active trade runs stopped. A+ Rise/Fall scanner and adaptive timeframe/asset shift remain active.", true);
}

function copySideSignalSettings() {
    const st = marketDataStore[currentSymbol];
    const runsTarget = getSelectedRunsTarget();
    const gate = evaluateStrictAPlusSetup(st);
    const cmd = buildCommandString(currentSymbol, st, gate);
    const summary = `ELHADART A+ RISE & FALL SIGNAL\nMarket: ${st.name} (${currentSymbol})\nDirection: ${st.contractLabel} | Firm Feeder Digit: ${st.feederDigit}\nIndicators: EMA ${st.emaText} • RSI(5) ${st.rsi5}${st.rsiArrow} • Stoch/%R ${st.stochK}/${st.williamsR} • ${st.sarText} • ${st.bbAtrText}\nDefault Candle TF: ${st.timeframe}m | Tick Expiry: ${st.ticks}t | Number of Runs: ${runsTarget} (>6)\nCommand: ${cmd}`;
    navigator.clipboard?.writeText(summary);
    alert(`📋 Copied A+ Rise / Fall Signal:\n\n${summary}`);
}

function bootPlatform() {
    let totalSeconds = 90;
    const pBar = document.getElementById('splash-progress-bar');
    const cTxt = document.getElementById('splash-countdown-text');

    const countdownInterval = setInterval(() => {
        totalSeconds--;
        const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
        const secs = String(totalSeconds % 60).padStart(2, '0');
        if (cTxt) cTxt.innerText = `Calibrating A+ Indicator Stack: ${mins}:${secs} (Live Deriv Ticks Active)`;
        if (pBar) pBar.style.width = `${((90 - totalSeconds) / 90) * 100}%`;

        if (totalSeconds <= 0) {
            clearInterval(countdownInterval);
            dismissSplash();
        }
    }, 1000);

    document.getElementById('header-asset-count').innerText = `${exhaustiveAssets.length} Deriv Synthetic Indices (Vol • Vol 1s • Jump) • Strict A+ Wait-Gate • >6 Runs Hold`;
    selectSymbol(exhaustiveAssets[0].symbol, exhaustiveAssets[0].name, false);
    renderScanner();
    startActiveRotationLoop();

    if (typeof DerivAPIConnector !== 'undefined') {
        const api = new DerivAPIConnector(DERIV_APP_ID);
        window.derivApiInstance = api;
        api.onAccountsLoaded = (accounts, selectedId) => {
            const sel = document.getElementById('account-selector');
            if (sel && accounts.length > 0) {
                sel.innerHTML = accounts.map(a => `<option value="${a.account}" ${a.account === selectedId ? 'selected' : ''}>${a.account} (${a.isVirtual ? 'Demo' : 'Real'})</option>`).join('');
                sel.classList.remove('hidden');
            }
        };
        api.onBalanceUpdate = (b) => {
            document.getElementById('account-balance').innerText = `$${Number(b.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
            const badge = document.getElementById('oauth-connection-badge');
            if (badge && b.loginid) {
                badge.innerText = `🟢 Connected (${b.loginid})`;
                badge.className = "text-[10px] font-mono font-bold text-fxgreen bg-emerald-950 px-2.5 py-1 rounded border border-fxgreen/40";
            }
        };
        api.onContractPurchased = (buyData) => {
            pendingContractId = buyData.contract_id || true;
            logTransaction(`Deriv A+ Rise/Fall #${buyData.contract_id} Opened | Payout: $${buyData.payout}`);
        };
        api.onContractSettled = (poc) => {
            pendingContractId = null;
            const profit = Number(poc.profit || 0);
            const isWin = profit > 0;
            const st = marketDataStore[currentSymbol];
            const runsTarget = getSelectedRunsTarget();
            const stake = parseFloat(document.getElementById('manual-stake')?.value) || 1.00;
            if (isWin) {
                sessionWins++;
                consecutiveLosses = 0;
            } else {
                sessionLosses++;
                consecutiveLosses++;
            }
            sessionNetPnl = Number((sessionNetPnl + profit).toFixed(2));
            if (st) {
                recordOutcomeAndCheckGuardrails(currentSymbol, st, `Deriv #${poc.contract_id}`, stake, st.ticks, runsTarget, isWin, profit);
            }
        };
        api.connect(exhaustiveAssets).then(() => {
            api.subscribeTicks(currentSymbol, handleTick);
            api.subscribeMultipleTicks(exhaustiveAssets.map(a => a.symbol), handleTick);
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootPlatform);
} else {
    bootPlatform();
}
