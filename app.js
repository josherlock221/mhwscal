(() => {
    const getElement = (id) => document.getElementById(id);
    const cloneData = (value) => JSON.parse(JSON.stringify(value));

    const THEME_STORAGE_KEY = 'MHWs_Theme';
    const CUSTOM_WEAPONS_KEY = 'MHWs_CustomWeapons_v1';
    const AUTO_SAVE_KEY = 'MHWs_AutoSaveState_v1';
    const PRESETS_KEY = 'MHWs_SettingPresets_v1';
    const SHARPNESS_COLORS = {
    red:    'bg-red-50 border-red-300 text-red-700',
    orange: 'bg-orange-50 border-orange-300 text-orange-700',
    yellow: 'bg-yellow-50 border-yellow-300 text-yellow-700',
    green:  'bg-emerald-50 border-emerald-300 text-emerald-700',
    blue:   'bg-blue-50 border-blue-300 text-blue-700',
    white:  'bg-slate-100 border-slate-300 text-slate-900',
    purple: 'bg-purple-50 border-purple-300 text-purple-700'
};

function updateSharpnessSelectStyle() {
    const el = getElement('sharpness');
    if (!el) return;
    const colorClass = SHARPNESS_COLORS[el.value] || SHARPNESS_COLORS.white;
    el.className = `w-full rounded px-1 py-1 text-center font-bold outline-none cursor-pointer transition border ${colorClass}`;
}
    function syncThemeToggleUI() {
        const isDark = document.documentElement.classList.contains('dark');
        const iconEl = getElement('themeToggleIcon');
        const labelEl = getElement('themeToggleLabel');
        if (labelEl) labelEl.textContent = isDark ? '라이트' : '다크';
        if (iconEl) {
            iconEl.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
    }

    function toggleTheme() {
        const htmlEl = document.documentElement;
        const willBeDark = !htmlEl.classList.contains('dark');
        htmlEl.classList.toggle('dark', willBeDark);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, willBeDark ? 'dark' : 'light');
        } catch (e) {}
        populateSharpnessSelect(STATE.sharpness.key || getElement('sharpness')?.value || 'white');
        calculateDamage();
        syncThemeToggleUI();
        showToast(willBeDark ? '다크 모드로 전환되었습니다.' : '라이트 모드로 전환되었습니다.');
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);
    }

    function inlineStringArg(value) {
        return escapeHtml(JSON.stringify(String(value)));
    }

    function sanitizeNumber(value, fallback = 0, min = -Infinity, max = Infinity) {
        if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
            return fallback;
        }
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.min(max, Math.max(min, num));
    }

    const DB = {
        sharpness: {
            base: {
                red: { name: '빨강', phy_dam_mult: 0.5, elem_dam_mult: 0.25, color: '#b91c1c', darkColor: '#f87171' },
                orange: { name: '주황', phy_dam_mult: 0.75, elem_dam_mult: 0.5, color: '#c2410c', darkColor: '#fb923c' },
                yellow: { name: '노랑', phy_dam_mult: 1, elem_dam_mult: 0.75, color: '#92400e', darkColor: '#facc15' },
                green: { name: '초록', phy_dam_mult: 1.05, elem_dam_mult: 1, color: '#047857', darkColor: '#34d399' },
                blue: { name: '파랑', phy_dam_mult: 1.2, elem_dam_mult: 1.0625, color: '#1d4ed8', darkColor: '#60a5fa' },
                white: { name: '하양', phy_dam_mult: 1.32, elem_dam_mult: 1.15, color: '#0f172a', darkColor: '#f8fafc' },
                purple: { name: '보라', phy_dam_mult: 1.39, elem_dam_mult: 1.25, color: '#7e22ce', darkColor: '#c084fc' }
            },
            special: {
                bladescale_honing: { name: '칼날비늘 연마', phy_dam_mult: 1.4, elem_dam_mult: 1, color: '#92400e', darkColor: '#fbbf24' }
            }
        },
        weaponBuffs: {
            weapons: {},
            bowCoating: {
                none: { label: '장전 해제', phy_dam_mult: 1.00 },
                power: { label: '강격병', phy_dam_mult: 1.35 },
                close: { label: '접격병', phy_dam_mult: 1.40 },
                pierce: { label: '관통병', phy_dam_mult: 1.00 }
            }
        },
        weapons: [],
        motions: [],
        skills: []
    };

    const SHARPNESS_DATA = Object.assign({}, DB.sharpness.base, DB.sharpness.special);

    const ELEMENT_STYLE_DATA = {
        '': { name: '', selectCls: 'bg-white border-mh-border text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300' },
        fire: { name: '불', selectCls: 'bg-red-50 border-red-300 text-red-700 dark:bg-red-900/30 dark:border-red-500/50 dark:text-red-300' },
        water: { name: '물', selectCls: 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-500/50 dark:text-blue-300' },
        thunder: { name: '번개', selectCls: 'bg-yellow-50 border-yellow-300 text-amber-800 dark:bg-yellow-900/30 dark:border-yellow-500/50 dark:text-amber-300' },
        ice: { name: '얼음', selectCls: 'bg-sky-50 border-sky-300 text-sky-700 dark:bg-sky-900/30 dark:border-sky-500/50 dark:text-sky-300' },
        dragon: { name: '용', selectCls: 'bg-purple-50 border-purple-300 text-purple-700 dark:bg-purple-900/30 dark:border-purple-500/50 dark:text-purple-300' }
    };

    function applyElementSelectStyle(el, elemKey, extraCls = '') {
        if (!el) return;
        const style = ELEMENT_STYLE_DATA[elemKey] || ELEMENT_STYLE_DATA.fire;
        el.className = `${style.selectCls} ${extraCls}`.trim();
    }

    const WEAPON_TYPE_NAMES = {
        GS: '대검', LS: '태도', SNS: '한손검', DB: '쌍검', HAM: '해머', HH: '수렵피리',
        LAN: '랜스', GL: '건랜스', SA: '슬래시액스', CB: '차지액스', IG: '조충곤',
        LBG: '라이트보우건', HBG: '헤비보우건', BOW: '활'
    };

    const WEAPON_NAME_TO_CODE = Object.fromEntries(
        Object.entries(WEAPON_TYPE_NAMES).map(([code, name]) => [name.replace(/\s+/g, ''), code])
    );

    function normalizeWeaponCode(token) {
        const raw = String(token || '').trim();
        if (!raw) return null;
        const upper = raw.toUpperCase();
        if (WEAPON_TYPE_NAMES[upper]) return upper;
        return WEAPON_NAME_TO_CODE[raw.replace(/\s+/g, '')] || null;
    }

    const SHARPNESS_WEAPONS = ['GS', 'LS', 'SNS', 'DB', 'HAM', 'HH', 'LAN', 'GL', 'SA', 'CB', 'IG'];

    function getWeaponPhysicalDamageType(wType) {
        if (wType === 'HAM' || wType === 'HH') return 'blunt';
        if (wType === 'LBG' || wType === 'HBG' || wType === 'BOW') return 'shot';
        return 'slash';
    }

    // 관통 감소: 1타부터 순서대로의 물리 배율. 마지막 값은 이후 타수에 계속 적용. 속성에는 감소 없음.
    const PIERCE_RULES = {
        pierce: { phy: [1, 1, 0.9, 0.8, 0.7] },
        element: { phy: [1, 1, 0.9, 0.8, 0.5], maxHits: 6 }
    };

    // 활: pierce = 관통병, dragon = 용화살·용화살 찰나
    const BOW_PIERCE_RULES = {
        pierce: {
            phy:  [1.2, 1.2, 0.9, 0.5, 0.3, 0.15, 0.1, 0.05],
            elem: [1,   1,   0.8, 0.4, 0.2, 0.1,  0.1, 0.1],
            maxHits: 8
        },
        dragon: { phy: [1.1, 1.1, ...Array(8).fill(0.75), 0.35, 0.35, 0.1, 0.1, 0.05] }
    };

    function getPierceInfo(pierceType, inputHits, rules = PIERCE_RULES) {
        const rule = rules[pierceType];
        if (!rule) return { count: 1, phySum: 1, elemSum: 1, maxHits: null, segments: null, active: false };
        const count = Math.min(rule.maxHits ?? 30, Math.max(1, Math.round(inputHits) || 1));
        let phySum = 0;
        let elemSum = 0;
        const segments = [];
        for (let i = 0; i < count; i++) {
            const mult = rule.phy[Math.min(i, rule.phy.length - 1)];
            // elem 배율이 없는 규칙은 속성 감소 없음
            const elemMult = rule.elem ? rule.elem[Math.min(i, rule.elem.length - 1)] : 1;
            phySum += mult;
            elemSum += elemMult;
            const last = segments[segments.length - 1];
            if (last && last.mult === mult && last.elemMult === elemMult) last.to = i + 1;
            else segments.push({ from: i + 1, to: i + 1, mult, elemMult });
        }
        return { count, phySum, elemSum, maxHits: rule.maxHits ?? null, segments, active: true };
    }

    let BOWGUN_AMMO_TABLES = {};
    const BOWGUN_AMMO_LABELS = {};

    function getBowgunActiveTable() {
        const wType = getElement('weaponType') ? getElement('weaponType').value : 'LBG';
        if (wType === 'HBG') return BOWGUN_AMMO_TABLES.hbg || {};
        const rapidOn = getElement('bgRapidFire') && getElement('bgRapidFire').value === '1';
        const chaseOn = getElement('bgChaseShot') && getElement('bgChaseShot').value === '1';
        const baseTable = (rapidOn && chaseOn)
            ? (BOWGUN_AMMO_TABLES.lbg_rapid_chase || {})
            : (rapidOn
                ? (BOWGUN_AMMO_TABLES.lbg_rapid || {})
                : (chaseOn ? (BOWGUN_AMMO_TABLES.lbg_chase || {}) : (BOWGUN_AMMO_TABLES.lbg_normal || {})));
        return Object.assign({}, baseTable, BOWGUN_AMMO_TABLES.lbg_special || {});
    }

    function syncBowgunAmmoSelectors() {
        const table = getBowgunActiveTable();
        const typeEl = getElement('bgAmmoType');
        const lvEl = getElement('bgAmmoLevel');
        if (!typeEl || !lvEl) return { phy_mv: 0, elemVal: 0, elem_mv: 0, hits: 1 };

        const validTypes = Object.keys(table);
        if (validTypes.length === 0) {
            typeEl.innerHTML = `<option value="">데이터 없음</option>`;
            lvEl.innerHTML = `<option value="">-</option>`;
            return { phy_mv: 0, elemVal: 0, elem_mv: 0, hits: 1 };
        }

        const prevType = typeEl.value;
        typeEl.innerHTML = validTypes.map(key => `<option value="${escapeHtml(key)}">${escapeHtml(BOWGUN_AMMO_LABELS[key] || key)}</option>`).join('');
        typeEl.value = validTypes.includes(prevType) ? prevType : validTypes[0];

        const levelsObj = table[typeEl.value] || {};
        const validLvs = Object.keys(levelsObj);
        const prevLv = lvEl.value;
        lvEl.innerHTML = validLvs.map(lv => `<option value="${escapeHtml(lv)}">${lv === '0' ? '단일' : `Lv.${escapeHtml(lv)}`}</option>`).join('');
        lvEl.value = validLvs.includes(prevLv) ? prevLv : validLvs[validLvs.length - 1];

        const entry = levelsObj[lvEl.value] || { phy_mv: 0, elemVal: 0 };
        return { phy_mv: entry.phy_mv, elemVal: entry.elemVal, elem_mv: entry.elemVal > 0 ? 1.00 : 0, hits: entry.hits ?? 1 };
    }

    function getSelectedBowgunAmmoData() {
        const table = getBowgunActiveTable();
        const typeEl = getElement('bgAmmoType');
        const lvEl = getElement('bgAmmoLevel');
        if (!typeEl || !lvEl) return { phy_mv: 0, elemVal: 0, elem_mv: 0, elemMult: 1, hits: 1, parts: null, ignorePhyHz: false, ignoreCrit: false, forceElemType: null, dmgType: 'shot' };

        const levelsObj = table[typeEl.value] || {};
        const entry = levelsObj[lvEl.value] || { phy_mv: 0, elemVal: 0 };
        const elemVal = entry.elemVal || 0;
        const elemMult = entry.elemMult ?? 1;
        const isIgnorePhyHz = Boolean(entry.ignorePhyHz);
        return {
            phy_mv: entry.phy_mv || 0,
            elemVal,
            elem_mv: elemVal > 0 ? 1.00 : 0,
            elemMult,
            hits: entry.hits ?? 1,
            parts: entry.parts || null,
            ignorePhyHz: isIgnorePhyHz,
            ignoreCrit: Boolean(entry.ignoreCrit),
            dmgType: entry.dmgType || 'shot',
            pierceType: entry.pierceType || '',
            forceElemType: entry.elemType || null
        };
    }

    const BOW_ARROW_LABELS = {};
    let BOW_ARROW_TABLE = {};

    function syncBowArrowSelectors() {
        const typeEl = getElement('bowArrowType');
        const chEl = getElement('bowChargeLevel');
        if (!typeEl || !chEl) return { phy_mv: 0, elem_mv: 0, hits: 1 };

        const validTypes = Object.keys(BOW_ARROW_TABLE);
        if (validTypes.length === 0) {
            typeEl.innerHTML = `<option value="">데이터 없음</option>`;
            chEl.innerHTML = `<option value="">-</option>`;
            return { phy_mv: 0, elem_mv: 0, hits: 1, parts: null, label: '', charge: '0', dmgType: 'shot' };
        }

        const prevType = typeEl.value;
        typeEl.innerHTML = validTypes.map(key => `<option value="${escapeHtml(key)}">${escapeHtml(BOW_ARROW_LABELS[key] || key)}</option>`).join('');
        typeEl.value = validTypes.includes(prevType) ? prevType : validTypes[0];

        const chargesObj = BOW_ARROW_TABLE[typeEl.value] || {};
        const validCharges = Object.keys(chargesObj);
        const prevCh = chEl.value;
        chEl.innerHTML = validCharges.map(lv => `<option value="${escapeHtml(lv)}">${lv === '0' ? '기본' : `${escapeHtml(lv)}차지`}</option>`).join('');
        chEl.value = validCharges.includes(prevCh) ? prevCh : validCharges[validCharges.length - 1];

        return getSelectedBowArrowData();
    }

    function getSelectedBowArrowData() {
        const typeEl = getElement('bowArrowType');
        const chEl = getElement('bowChargeLevel');
        if (!typeEl || !chEl) return { phy_mv: 0, elem_mv: 0, hits: 1, parts: null, label: '', charge: '0', dmgType: 'shot' };

        const arrowType = typeEl.value || '';
        const charge = chEl.value || '0';
        const chargesObj = BOW_ARROW_TABLE[arrowType] || {};
        const entry = chargesObj[charge] || chargesObj[Object.keys(chargesObj)[0]] || { phy_mv: 0, elem_mv: 0, hits: 1, dmgType: 'shot' };
        const isPierce = getElement('bowCoating')?.value === 'pierce';
        let shot = entry;
        if (isPierce && entry.pierceParts) {
            shot = { ...entry.pierceParts[0], parts: entry.pierceParts };
        } else if (isPierce && entry.piercePhyMv !== undefined) {
            shot = {
                phy_mv: entry.piercePhyMv, elem_mv: entry.pierceElemMv,
                hits: entry.pierceHits, dmgType: entry.pierceDmgType, parts: null,
                pierceType: entry.pierceShotType
            };
        }
        return {
            phy_mv: shot.phy_mv,
            elem_mv: shot.elem_mv,
            hits: shot.hits ?? 1,
            parts: shot.parts || null,
            label: BOW_ARROW_LABELS[arrowType] || arrowType,
            charge,
            dmgType: shot.dmgType || 'shot',
            pierceType: shot.pierceType || ''
        };
    }

    const GL_SHELL_TYPE_LABELS = { normal: '일반형', wide: '확산형', long: '방사형' };
    const GL_SHELL_POWER_LABELS = { slightly_weak: '조금 약함', normal: '보통', slightly_strong: '조금 강함', strong: '강함' };

    let GL_SHELL_MOTION_TABLE = {};

    function getGunlanceShellMotions(shellType = 'normal', shellPower = 'normal') {
        const powersObj = GL_SHELL_MOTION_TABLE[shellType] || GL_SHELL_MOTION_TABLE.normal || {};
        const validPowers = Object.keys(powersObj);
        if (validPowers.length === 0) return [];
        const resolvedPower = validPowers.includes(shellPower)
            ? shellPower
            : (validPowers.includes('normal') ? 'normal' : validPowers[0]);
        return (powersObj[resolvedPower] || []).map(m => ({
            id: m.id,
            type: 'GL',
            name: m.name,
            phy_mv: m.phy_mv,
            elem_mv: 1.0,
            elemVal: m.elemVal,
            elemType: m.elemType || 'fire',
            hits: m.hits || 1,
            hitsMax: m.hitsMax ?? null,
            ignorePhyHz: m.ignorePhyHz ?? true
        }));
    }

    function syncGunlanceShellSelectors() {
        const typeEl = getElement('glShellType');
        const powerEl = getElement('glShellPower');
        if (!typeEl || !powerEl) return [];
        const validTypes = Object.keys(GL_SHELL_MOTION_TABLE);
        if (validTypes.length === 0) {
            powerEl.innerHTML = `<option value="">데이터 없음</option>`;
            const val1El = getElement('glShellVal1');
            if (val1El) val1El.textContent = 'CSV 미로드';
            return [];
        }
        const prevType = typeEl.value;
        typeEl.innerHTML = validTypes.map(key => `<option value="${escapeHtml(key)}">${escapeHtml(GL_SHELL_TYPE_LABELS[key] || key)}</option>`).join('');
        typeEl.value = validTypes.includes(prevType) ? prevType : validTypes[0];

        const shellType = typeEl.value;
        const powersObj = GL_SHELL_MOTION_TABLE[shellType] || {};
        const validPowers = Object.keys(powersObj);
        const prevPower = powerEl.value;
        powerEl.innerHTML = validPowers.map(key => `<option value="${escapeHtml(key)}">${escapeHtml(GL_SHELL_POWER_LABELS[key] || key)}</option>`).join('');
        powerEl.value = validPowers.includes(prevPower) ? prevPower : (validPowers.includes('normal') ? 'normal' : validPowers[0]);
        const val1El = getElement('glShellVal1');
        if (val1El) val1El.textContent = `${GL_SHELL_TYPE_LABELS[shellType] || shellType} · ${GL_SHELL_POWER_LABELS[powerEl.value] || powerEl.value}`;
        return getGunlanceShellMotions(shellType, powerEl.value);
    }

    function onGunlanceShellChange(recalc = true) {
        if (getElement('weaponType')?.value !== 'GL') return;
        const glMotions = syncGunlanceShellSelectors();
        rebuildMotionSelect();
        applyMotionPreset(recalc);
    }

    function isSkillAvailableForWeapon(item, wType) {
        if (!item) return true;
        if (item.sector === 'weapon') {
            const allowedSet = WEAPON_SKILL_MAP?.[wType];
            if (externalDataMeta?.weaponSkills?.source === 'csv' && allowedSet && allowedSet.size > 0) {
                const candidates = [item.name, item.id, item.csvId].filter(Boolean);
                const matched = candidates.some(key => allowedSet.has(key));
                if (matched) return true;
                if (Array.isArray(item.weapons)) {
                    return item.weapons.includes(wType);
                }
                return false;
            }
        }
        if (!item.weapons) return true;
        return item.weapons.includes(wType);
    }

    const NON_META_SKILL_IDS = new Set([
        '구운 포수수', '내성 변환', '둔기 사용', '발도술[힘]', '불꽃 요리사',
        '심안', '차지마스터', '파워스톤', '특수 사격 강화', '공세',
        '속성 변환', '속성 흡수', '앙심', '연찬', '완전 충전',
        '물에 젖은 명검', '연계 프로그램', '공명: 근거리', '식사 변덕술',
        '식사 수영술', '식사 억지술', '식사 휴식술', '타마미츠네 붉은 거품',
        '격려', '공명: 원거리', '만용의 식탁', '전투의 함성'
    ]);

    const ALWAYS_ON_SKILL_IDS = new Set([
        '공격', '내성 변환', '둔기 사용', '속사 강화', '속성 공격 강화', '심안', '포술', '탄/화살 강화', '탄도 강화', '특수 사격 강화', '슈퍼회심', '회심격[속성]', '간파', '귀인약', '식사', '힘의 부적', '불굴'
    ]);

    const DEFAULT_GAME_DB = {
        weapons: Object.keys(WEAPON_TYPE_NAMES).map(type => ({
            id: `w_${type.toLowerCase()}_1`,
            type,
            name: `기본 ${WEAPON_TYPE_NAMES[type]}`,
            weapon_atk: 220,
            weapon_aff: 5,
            sharp: 'white',
            elemType: 'fire',
            weapon_elem: (type === 'LBG' || type === 'HBG') ? 0 : 300
        })),
        motions: [],
        skills: []
    };

    DB.weapons = DEFAULT_GAME_DB.weapons;
    DB.motions = DEFAULT_GAME_DB.motions;
    DB.skills = DEFAULT_GAME_DB.skills;

    const STATE = {
        weapon: {
            type: 'GS',
            presetId: '',
            weapon_atk: 0,
            weapon_elem: 0,
            elementType: 'fire',
            weapon_aff: 0
        },
        sharpness: {
            key: 'white',
        
        },
        weaponBuff: {
            value: '0',
            uptime: 100,
            value2: '0',
            uptime2: 100,
            bgRapidFire: 0,
            bgChaseShot: 0,
            bowCoating: 'power',
            bowCoatingUptime: 100
        },
        skills: Object.create(null),
        context: {
            enrageMultiplier: 1.00,
            phy_hz: 45,
            elem_hz: 0,
            motionPreset: 'manual',
            phy_mv: 0,
            elem_mv: 0,
            glShellType: 'normal',
            glShellPower: 'normal',
            glShellHits: 1,
            motionHits: {},
            motionHitsKey: '',
            bgAmmoType: '',
            bgAmmoLevel: '',
            bgPierceHits: 1,
            bowPierceHits: 1,
            bowArrowType: '',
            bowChargeLevel: '',
            monsterName: '',
            partName: '',
            monsterState: '',
            hitzoneManualOverride: false
        }
    };

    const appState = {
        gameDB: null,
        itemStates: STATE.skills,
        snapshots: { A: null, B: null },
        settingPresets: [],
        hideAllNonMeta: false,
        lastCalculatedResult: null,
        autoSaveTimer: null,
        toastTimer: null
    };

    const MONSTER_PRESETS = [];
    const monsterDataMeta = { initialized: false, source: 'empty', count: 0, error: '' };
    const externalDataMeta = {
        loading: false,
        skills: { initialized: false, source: 'empty', count: 0, error: '' },
        monsters: monsterDataMeta,
        weaponSkills: { initialized: false, source: 'empty', count: 0, error: '' },
        weaponMechanics: { initialized: false, source: 'empty', count: 0, error: '' },
        glShell: { initialized: false, source: 'empty', count: 0, error: '' },
        ammo: { initialized: false, source: 'empty', count: 0, error: '' },
        arrow: { initialized: false, source: 'empty', count: 0, error: '' },
        artian: { initialized: false, source: 'empty', count: 0, error: '' },
        hhEcho: { initialized: false, source: 'empty', count: 0, error: '' },
        motion: { initialized: false, source: 'empty', count: 0, error: '' },
        cbPhial: { initialized: false, source: 'empty', count: 0, error: '' }
    };
    

    function getActiveSkillLabels(wType, itemStates, opts = {}) {
        const { includeUptime = false, detail = false } = opts;
        const labels = [];
        (appState.gameDB?.skills || DB.skills || []).forEach(item => {
            if (!isSkillAvailableForWeapon(item, wType)) return;
            const st = itemStates?.[item.id];
            if (!st || (parseFloat(st.val) || 0) <= 0) return;

            let label = '';
            if (item.type === 'number') {
                label = `${item.name} ${st.val}`;
            } else if (item.type === 'toggle') {
                label = item.name;
            } else {
                const lvIdx = Math.min(item.levels.length - 1, Math.max(0, Math.round(st.val)));
                const lvLabel = item.levels[lvIdx]?.label ?? st.val;
                if (detail && item.type === 'dual') {
                    const subLabel = item.subOptions?.[Math.round(st.subVal || 0)] ?? '';
                    label = subLabel ? `${item.name} ${lvLabel}/${subLabel}` : `${item.name} ${lvLabel}`;
                } else if (detail && item.type === 'select') {
                    label = `${item.name}(${lvLabel})`;
                } else {
                    label = `${item.name} ${lvLabel}`;
                }
            }

            if (includeUptime) {
                const up = item.defaultUptime === null ? 100 : sanitizeNumber(st.uptime, 100, 0, 100);
                if (up < 100) label += `(${Math.round(up)}%)`;
            }
            labels.push(label);
        });
        return labels;
    }

    function initDefaultItemStates() {
        Object.keys(STATE.skills).forEach(k => delete STATE.skills[k]);
        (appState.gameDB?.skills || DB.skills || []).forEach(item => {
            STATE.skills[item.id] = {
                val: item.defaultVal ?? 0,
                subVal: item.defaultSubVal ?? 0,
                uptime: item.defaultUptime === null ? 100 : (item.defaultUptime ?? 100)
            };
        });
    }

    function ensureItemStatesForAllSkills() {
        (appState.gameDB?.skills || DB.skills || []).forEach(item => {
            if (!STATE.skills[item.id]) {
                STATE.skills[item.id] = {
                    val: item.defaultVal ?? 0,
                    subVal: item.defaultSubVal ?? 0,
                    uptime: item.defaultUptime === null ? 100 : (item.defaultUptime ?? 100)
                };
            }
        });
    }

    function loadCustomWeapons() {
        try {
            const raw = localStorage.getItem(CUSTOM_WEAPONS_KEY);
            const list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) return;
            list.forEach(w => {
                if (w && w.id && !appState.gameDB.weapons.some(existing => existing.id === w.id)) {
                    appState.gameDB.weapons.push({
                        ...w,
                        weapon_atk: w.weapon_atk ?? 0,
                        weapon_elem: w.weapon_elem ?? 0
                    });
                }
            });
        } catch (e) {}
    }

    function persistCustomWeapons() {
        try {
            const customs = (appState.gameDB?.weapons || []).filter(w => w && String(w.id).startsWith('art_'));
            localStorage.setItem(CUSTOM_WEAPONS_KEY, JSON.stringify(customs));
        } catch (e) {}
    }

    function saveAutoStateNow() {
        try {
            const payload = {
                snapshot: captureCurrentStateSnapshot(),
                snapshots: appState.snapshots,
                hideAllNonMeta: appState.hideAllNonMeta
            };
            localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(payload));
        } catch (e) {}
    }

    function scheduleAutoSaveState() {
        if (appState.autoSaveTimer) clearTimeout(appState.autoSaveTimer);
        appState.autoSaveTimer = setTimeout(() => {
            appState.autoSaveTimer = null;
            saveAutoStateNow();
        }, 250);
    }

    function loadAutoSavedState() {
        try {
            const raw = localStorage.getItem(AUTO_SAVE_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return false;

            if (typeof parsed.hideAllNonMeta === 'boolean') {
                appState.hideAllNonMeta = parsed.hideAllNonMeta;
                updateGlobalNonMetaToggleButtonLabel();
            }
            if (parsed.snapshots && typeof parsed.snapshots === 'object') {
                appState.snapshots = {
                    A: parsed.snapshots.A || null,
                    B: parsed.snapshots.B || null
                };
                renderSnapshots();
            }
            if (parsed.snapshot && typeof parsed.snapshot === 'object') {
                const snapToRestore = { ...parsed.snapshot };
                if (parsed.context && typeof parsed.context === 'object') {
                    if (snapToRestore.monsterName === undefined && parsed.context.monsterName !== undefined) {
                        snapToRestore.monsterName = parsed.context.monsterName;
                    }
                    if (snapToRestore.partName === undefined && parsed.context.partName !== undefined) {
                        snapToRestore.partName = parsed.context.partName;
                    }
                    if (snapToRestore.monsterState === undefined && parsed.context.monsterState !== undefined) {
                        snapToRestore.monsterState = parsed.context.monsterState;
                    }
                }
                applyStateSnapshot(snapToRestore);
                return true;
            }
            if (parsed.weaponType) {
                applyStateSnapshot(parsed);
                return true;
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    function tryLoadFromShareHash() {
        const hash = location.hash || '';
        if (!hash.startsWith('#build=')) return false;
        try {
            const encoded = hash.slice('#build='.length);
            if (!encoded) return false;
            const jsonStr = typeof LZString !== 'undefined'
                ? LZString.decompressFromEncodedURIComponent(encoded)
                : decodeURIComponent(escape(atob(encoded)));
            if (!jsonStr) return false;
            const parsed = JSON.parse(jsonStr);
            if (!parsed || typeof parsed !== 'object') return false;
            applyStateSnapshot(parsed);
            showToast('공유 링크의 세팅을 불러왔습니다.');
            return true;
        } catch (e) {
            return false;
        }
    }

    const MONSTER_DOM = {
        monsterSelect: 'monsterSelect',
        partSelect: 'monsterPartSelect',
        stateSelect: 'monsterSubPartSelect',
        physInput: 'phy_hz',
        elemInput: 'elem_hz',
        statusText: 'monsterDataStatus'
    };

    const DATA_DIR = './data';
    const DATA_CSV_URLS = {
        monsters: `${DATA_DIR}/monsters.csv`,
        skills: `${DATA_DIR}/skills.csv`,
        weaponMechanics: `${DATA_DIR}/weapon_mechanics.csv`,
        weaponSkills: `${DATA_DIR}/weapon_skills.csv`,
        glShell: `${DATA_DIR}/gl_shell.csv`,
        ammo: `${DATA_DIR}/ammo.csv`,
        arrow: `${DATA_DIR}/arrow.csv`,
        artian: `${DATA_DIR}/artian.csv`,
        hhEcho: `${DATA_DIR}/hh_echo_wave.csv`,
        motion: `${DATA_DIR}/motion.csv`,
        cbPhial: `${DATA_DIR}/cb_phial_burst.csv`
    };
    const MONSTER_CSV_URL = DATA_CSV_URLS.monsters;

    const CSV_REGISTRY = [
        { key: 'skills', label: '스킬', url: DATA_CSV_URLS.skills, unit: '개', load: (f) => loadSkillsData(f) },
        { key: 'monsters', label: '육질', url: DATA_CSV_URLS.monsters, unit: '종', load: (f) => loadMonsterData(f) },
        { key: 'weaponSkills', label: '무기스킬', url: DATA_CSV_URLS.weaponSkills, unit: '건', load: (f) => loadWeaponSkillsCsv(f) },
        { key: 'weaponMechanics', label: '무기강화', url: DATA_CSV_URLS.weaponMechanics, unit: '종', load: (f) => loadWeaponMechanicsCsv(f) },
        { key: 'glShell', label: '건랜스포격', url: DATA_CSV_URLS.glShell, unit: '건', load: (f) => loadGlShellCsv(f) },
        { key: 'ammo', label: '탄종', url: DATA_CSV_URLS.ammo, unit: '건', load: (f) => loadAmmoCsv(f) },
        { key: 'arrow', label: '화살', url: DATA_CSV_URLS.arrow, unit: '건', load: (f) => loadArrowCsv(f) },
        { key: 'artian', label: '아티어', url: DATA_CSV_URLS.artian, unit: '건', load: (f) => loadArtianCsv(f) },
        { key: 'hhEcho', label: '향주파', url: DATA_CSV_URLS.hhEcho, unit: '건', load: (f) => loadHhEchoCsv(f) },
        { key: 'motion', label: '모션', url: DATA_CSV_URLS.motion, unit: '개', load: (f) => loadMotionCsv(f) },
        { key: 'cbPhial', label: '병폭발', url: DATA_CSV_URLS.cbPhial, unit: '종', load: (f) => loadCbPhialCsv(f) }
    ];
    function updateDataSourceStatusUI() {
        const btn = getElement('dataSourceStatusBtn');
        if (!btn) return;
        const loadedCount = CSV_REGISTRY.filter(t => externalDataMeta[t.key]?.source === 'csv' || externalDataMeta[t.key]?.source === 'loader').length;
        const summaryLines = CSV_REGISTRY.map(t => {
            const m = externalDataMeta[t.key] || { source: 'empty', count: 0, error: '' };
            const srcName = m.source === 'csv' ? 'CSV' : (m.source === 'loader' ? '로더' : (m.source === 'empty' ? '미로드' : '내장'));
            const errNote = m.error ? ` (${m.error})` : '';
            return `${t.label}: ${srcName} ${m.count}${t.unit}${errNote}`;
        });
        btn.title = `${summaryLines.join('\n')}\n클릭하여 data/ CSV 다시 불러오기`;

        if (externalDataMeta.loading) {
            btn.textContent = 'CSV 로딩 중...';
            btn.className = 'px-2.5 py-1.5 text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-300 rounded-lg transition whitespace-nowrap';
        } else if (loadedCount === CSV_REGISTRY.length) {
            btn.textContent = `CSV ${loadedCount}/${CSV_REGISTRY.length}`;
            btn.className = 'px-2.5 py-1.5 text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg transition whitespace-nowrap';
        } else if (loadedCount > 0) {
            btn.textContent = `CSV ${loadedCount}/${CSV_REGISTRY.length}`;
            btn.className = 'px-2.5 py-1.5 text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg transition whitespace-nowrap';
        } else {
            const firstErr = CSV_REGISTRY.map(t => externalDataMeta[t.key]?.error).find(Boolean);
            btn.textContent = location.protocol === 'file:' ? '로컬(file://)' : '내장 데이터';
            if (firstErr) btn.title = `${btn.title}\n최근 오류: ${firstErr}`;
            btn.className = 'px-2.5 py-1.5 text-[11px] font-bold bg-mh-bg hover:bg-mh-cardHover text-mh-muted border border-mh-border rounded-lg transition whitespace-nowrap';
        }
    }

    function decodeCsvBuffer(buffer) {
        const utf8Text = new TextDecoder('utf-8').decode(buffer);
        if (utf8Text.includes('\uFFFD')) {
            try {
                return new TextDecoder('euc-kr').decode(buffer);
            } catch (e) {
                return utf8Text;
            }
        }
        return utf8Text;
    }

    async function fetchCsvText(url) {
        if (location.protocol === 'file:') {
            return { ok: false, reason: 'file:// 프로토콜', url };
        }
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) {
                return { ok: false, reason: `HTTP ${res.status}`, url: res.url || url };
            }
            const buffer = await res.arrayBuffer();
            return { ok: true, text: decodeCsvBuffer(buffer), url: res.url || url };
        } catch (err) {
            return { ok: false, reason: err?.message || '네트워크 오류', url };
        }
    }

    function parseCsvLine(line) {
        const result = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inQuotes) {
                if (ch === '"' && line[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else if (ch === '"') {
                    inQuotes = false;
                } else {
                    cur += ch;
                }
            } else if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                result.push(cur.trim());
                cur = '';
            } else {
                cur += ch;
            }
        }
        result.push(cur.trim());
        return result;
    }

    function normalizeCsvHeader(s) {
        return String(s || '').trim().toLowerCase().replace(/[\s_\-()\[\]·/]+/g, '');
    }

    function readCsv(csvText) {
        const lines = splitCsvLines(csvText);
        if (lines.length === 0) return { keys: [], rows: [] };
        const keys = parseCsvLine(lines[0]).map(normalizeCsvHeader);
        const rows = lines.slice(1).map(line => {
            const cols = parseCsvLine(line);
            const obj = {};
            for (let i = 0; i < keys.length; i++) {
                obj[keys[i]] = cols[i] ?? '';
            }
            return obj;
        });
        return { keys, rows };
    }

    function parseCsvNumber(raw, fallback = undefined) {
        if (raw === null || raw === undefined) return fallback;
        const cleaned = String(raw).trim().replace(/^[×xX*+]\s*/, '').replace(/%$/, '').replace(/,/g, '');
        if (cleaned === '') return fallback;
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : fallback;
    }

    function splitCsvLines(csvText) {
        const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
        return cleaned.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    }

    const SKILL_SECTOR_ALIAS = {
        weapon: 'weapon', weaponskill: 'weapon', '무기': 'weapon', '무기스킬': 'weapon',
        armor: 'armor', armorskill: 'armor', '방어구': 'armor', '방어구스킬': 'armor',
        crit: 'crit', critical: 'crit', affinity: 'crit', '회심': 'crit', '회심스킬': 'crit',
        misc: 'misc', etc: 'misc', other: 'misc', '기타': 'misc', '기타스킬': 'misc',
        group: 'group', groupskill: 'group', '그룹': 'group', '그룹스킬': 'group',
        series: 'series', seriesskill: 'series', '시리즈': 'series', '시리즈스킬': 'series'
    };

    function parseCsvWeaponList(raw) {
        const text = String(raw || '').trim();
        if (!text) return undefined;
        const norm = normalizeCsvHeader(text);
        if (['all', '전체', '공통', '모든무기', '*'].includes(norm)) return null;
        const tokens = text.split(/[|;/,]+/).map(t => normalizeWeaponCode(t)).filter(Boolean);
        return tokens.length > 0 ? Array.from(new Set(tokens)) : [];
    }

    function parseCsvTokenList(raw, normalizeFn = (t) => String(t || '').trim().toLowerCase()) {
        const text = String(raw || '').trim();
        if (!text) return null;
        const tokens = text.split(/[|;/,]+/).map(normalizeFn).filter(Boolean);
        return tokens.length > 0 ? Array.from(new Set(tokens)) : null;
    }

    function resolveSharpnessKey(raw) {
        const text = String(raw || '').trim();
        if (!text) return '';
        const lower = text.toLowerCase();
        if (SHARPNESS_DATA[text]) return text;
        if (SHARPNESS_DATA[lower]) return lower;

        const aliasMap = {
            red: 'red', '빨강': 'red', '적': 'red',
            orange: 'orange', '주황': 'orange', '등': 'orange',
            yellow: 'yellow', '노랑': 'yellow', '황': 'yellow',
            green: 'green', '초록': 'green', '녹': 'green',
            blue: 'blue', '파랑': 'blue', '청': 'blue',
            white: 'white', '하양': 'white', '백': 'white',
            purple: 'purple', '보라': 'purple', '자': 'purple',
            bladescale_honing: 'bladescale_honing',
            bladescalehoning: 'bladescale_honing',
            '칼날비늘연마': 'bladescale_honing',
            '칼날비늘': 'bladescale_honing'
        };
        const compact = normalizeCsvHeader(text);
        return aliasMap[lower] || aliasMap[compact] || text;
    }

    function parseCsvArrayOrNumber(raw) {
        if (raw === null || raw === undefined) return null;
        const text = String(raw).trim();
        if (!text) return null;
        if (text.startsWith('[')) {
            try {
                const arr = JSON.parse(text);
                if (Array.isArray(arr)) return arr.map(v => parseCsvNumber(v, undefined));
            } catch (e) {}
        }
        if (/[|;]/.test(text)) {
            return text.split(/[|;]+/).map(v => parseCsvNumber(v, undefined));
        }
        const single = parseCsvNumber(text, undefined);
        return single === undefined ? null : [single];
    }

    function parseCsvBoolean(raw) {
        const norm = normalizeCsvHeader(raw);
        if (!norm) return undefined;
        if (['1', 'true', 'y', 'yes', '예', '비주류'].includes(norm)) return true;
        if (['0', 'false', 'n', 'no', '아니오', '주류'].includes(norm)) return false;
        return undefined;
    }

    function parseInputRule(raw) {
        const text = String(raw || '').trim();
        if (!text) return null;
        const statKeyMap = {
            atk_add: 'atk_add', atkadd: 'atk_add',
            atk_mult: 'atk_mult', atkmult: 'atk_mult',
            elem_add: 'elem_add', elemadd: 'elem_add',
            elem_mult: 'elem_mult', elemmult: 'elem_mult',
            affinity_pct: 'affinity_pct', aff: 'affinity_pct',
            phy_dam_mult: 'phy_dam_mult', phydammult: 'phy_dam_mult',
            phy_dam: 'phy_dam_mult', phys_dmg_mult: 'phy_dam_mult',
            elem_dam_mult: 'elem_dam_mult', elemdammult: 'elem_dam_mult',
            elem_dam: 'elem_dam_mult', elem_dmg_mult: 'elem_dam_mult'
        };
        const parsed = { min: 0, max: 100, step: 1, formulas: [] };
        text.split(';').forEach(part => {
            const eqIdx = part.indexOf('=');
            if (eqIdx === -1) return;
            const key = part.slice(0, eqIdx).trim().toLowerCase();
            const rhs = part.slice(eqIdx + 1).trim();
            if (!rhs) return;
            if (key === 'min') parsed.min = sanitizeNumber(rhs, 0);
            else if (key === 'max') parsed.max = sanitizeNumber(rhs, 100);
            else if (key === 'step') parsed.step = Math.max(0.01, sanitizeNumber(rhs, 1));
            else if (statKeyMap[key]) {
                const stat = statKeyMap[key];
                const cleanRhs = rhs.replace(/\s+/g, '').toLowerCase();
                let m = cleanRhs.match(/^val\*(-?\d+(?:\.\d+)?)$/) || cleanRhs.match(/^(-?\d+(?:\.\d+)?)\*val$/);
                if (m) {
                    parsed.formulas.push({ stat, base: 0, factor: Number(m[1]) });
                    return;
                }
                m = cleanRhs.match(/^val\/(-?\d+(?:\.\d+)?)$/);
                if (m && Number(m[1]) !== 0) {
                    parsed.formulas.push({ stat, base: 0, factor: 1 / Number(m[1]) });
                    return;
                }
                m = cleanRhs.match(/^(-?\d+(?:\.\d+)?)\+val\*(-?\d+(?:\.\d+)?)$/);
                if (m) {
                    parsed.formulas.push({ stat, base: Number(m[1]), factor: Number(m[2]) });
                    return;
                }
                if (cleanRhs === 'val') {
                    parsed.formulas.push({ stat, base: 0, factor: 1 });
                }
            }
        });
        return parsed;
    }

    function parseSkillsCsvText(csvText) {
        const { keys, rows: rawRows } = readCsv(csvText);
        if (rawRows.length === 0 || (!keys.includes('id') && !keys.includes('name'))) {
            if (keys.length > 0) console.warn('[MHWs Calc] data/skills.csv 헤더에서 스킬 id 또는 name 컬럼을 찾지 못했습니다.');
            return null;
        }

        const isRuleSchema = ['cond', 'elemaddreq', 'sharpreq', 'excludeid', 'inputrule'].some(k => keys.includes(k));
        const rows = [];

        for (const r of rawRows) {
            const id = String(r.id || '').trim();
            const name = String(r.name || '').trim();
            if (!id && !name) continue;

            const condRaw = String(r.cond || '').trim();
            if (isRuleSchema && !condRaw) continue;

            const condNameRaw = String(r.condname || '').trim();
            const sectorRaw = normalizeCsvHeader(r.sector);

            rows.push({
                isRuleSchema,
                id,
                name,
                sector: SKILL_SECTOR_ALIAS[sectorRaw] || undefined,
                condRaw,
                condName: condNameRaw || condRaw,
                subCondRaw: String(r.subcond || '').trim(),
                subCondName: String(r.subcondname || '').trim(),
                weaponsRaw: String(r.weapons || '').trim(),
                atk_add: parseCsvArrayOrNumber(r.atkadd),
                atk_mult: parseCsvArrayOrNumber(r.atkmult),
                affinity_pct: parseCsvArrayOrNumber(r.affinitypct),
                elem_add: parseCsvArrayOrNumber(r.elemadd),
                elem_mult: parseCsvArrayOrNumber(r.elemmult),
                crit_mult: parseCsvArrayOrNumber(r.critmult),
                elem_crit_mult: parseCsvArrayOrNumber(r.elemcritmult),
                phy_dam_mult: parseCsvArrayOrNumber(r.phydammult),
                elem_dam_mult: parseCsvArrayOrNumber(r.elemdammult),
                elemAddReq: parseCsvTokenList(r.elemaddreq),
                sharpnessReq: parseCsvTokenList(r.sharpreq, resolveSharpnessKey),
                ammoReq: parseCsvTokenList(r.ammoreq),
                excludeIds: parseCsvTokenList(r.excludeid, (t) => String(t || '').trim()),
                inputRule: parseInputRule(r.inputrule),
                note: String(r.note || '').trim()
            });
        }

        return rows.length > 0 ? rows : null;
    }

    function findSkillInCollection(list, idToken) {
        if (!idToken) return null;
        const lower = String(idToken).trim().toLowerCase();
        return list.find(s =>
            s.id.toLowerCase() === lower ||
            (s.csvId && s.csvId.toLowerCase() === lower)
        ) || null;
    }

    function mergeSkillsFromCsv(rows) {
        const merged = cloneData(DEFAULT_GAME_DB.skills);
        const byId = new Map();
        const byCsvId = new Map();
        const byName = new Map();
        const registerSkillMaps = (s) => {
            byId.set(s.id.toLowerCase(), s);
            if (s.csvId) byCsvId.set(s.csvId.toLowerCase(), s);
            byName.set(normalizeCsvHeader(s.name), s);
        };
        merged.forEach(registerSkillMaps);

        const matchSkill = (row) => {
            const rawLower = row.id ? row.id.toLowerCase() : '';
            return (rawLower && byId.get(rawLower))
                || (rawLower && byCsvId.get(rawLower))
                || (row.name && byName.get(normalizeCsvHeader(row.name)))
                || null;
        };

        let patchedCount = 0;

        const grouped = new Map();
        rows.filter(r => r.isRuleSchema).forEach(row => {
            const key = row.id ? row.id.toLowerCase() : `name:${normalizeCsvHeader(row.name)}`;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(row);
        });

        grouped.forEach(skillRows => {
            const first = skillRows[0];
            let skill = matchSkill(first);
            const isNewSkill = !skill;

            if (!skill) {
                const mappedId = first.id || `csv_${normalizeCsvHeader(first.name)}`;
                skill = {
                    id: mappedId,
                    csvId: first.id || mappedId,
                    sector: first.sector || 'misc',
                    name: first.name || first.id,
                    type: 'select',
                    max: 0,
                    defaultVal: 0,
                    defaultUptime: 100,
                    levels: []
                };
                merged.push(skill);
                registerSkillMaps(skill);
            } else {
                if (first.id && !skill.csvId) {
                    skill.csvId = first.id;
                    byCsvId.set(first.id.toLowerCase(), skill);
                }
                if (first.name && !skill.name) skill.name = first.name;
            }

            const normalizedRules = skillRows.map(r => {
                const weapons = parseCsvWeaponList(r.weaponsRaw);
                return {
                    cond: r.condRaw,
                    condName: r.condName || r.condRaw,
                    subCond: r.subCondRaw || '',
                    subCondName: r.subCondName || r.subCondRaw || '',
                    weapons: (weapons === undefined || weapons === null) ? null : weapons,
                    atk_mult: r.atk_mult?.[0] ?? 1,
                    atk_add: r.atk_add?.[0] ?? 0,
                    elem_mult: r.elem_mult?.[0] ?? 1,
                    elem_add: r.elem_add?.[0] ?? 0,
                    affinity_pct: r.affinity_pct?.[0] ?? 0,
                    phy_dam_mult: r.phy_dam_mult?.[0] ?? 1,
                    elem_dam_mult: r.elem_dam_mult?.[0] ?? 1,
                    crit_mult: r.crit_mult?.[0] ?? 1,
                    elem_crit_mult: r.elem_crit_mult?.[0] ?? 1,
                    elemAddReq: r.elemAddReq || null,
                    sharpnessReq: r.sharpnessReq || null,
                    ammoReq: r.ammoReq || null,
                    excludeIds: r.excludeIds || null,
                    inputRule: r.inputRule || null,
                    note: r.note || ''
                };
            });

            skill.csvRules = normalizedRules;
            if (isNewSkill && first.sector) skill.sector = first.sector;

            const hasAllWeapons = normalizedRules.some(r => r.weapons === null);
            if (hasAllWeapons) {
                skill.weapons = null;
            } else {
                const union = new Set();
                normalizedRules.forEach(r => (r.weapons || []).forEach(w => union.add(w)));
                if (union.size > 0) skill.weapons = Array.from(union);
            }

            const hasInputRule = normalizedRules.some(r => r.cond.toLowerCase() === 'input' || r.inputRule);
            if (hasInputRule) {
                const ir = normalizedRules.find(r => r.inputRule)?.inputRule || { min: 0, max: 100, step: 1, formulas: [] };
                skill.type = 'number';
                skill.min = ir.min;
                skill.max = ir.max;
                skill.step = ir.step;
                skill.defaultVal = first.defaultVal ?? ir.min ?? 0;
                skill.levels = [];
                patchedCount++;
                return;
            }

            const condMap = new Map();
            normalizedRules.forEach(r => {
                if (!condMap.has(r.cond)) {
                    condMap.set(r.cond, { cond: r.cond, label: r.condName || r.cond });
                }
            });
            const condKeys = Array.from(condMap.keys());
            const isOffCond = (k) => ['0', 'off', 'none', '미발동'].includes(String(k).toLowerCase());
            const hasOff = condKeys.some(isOffCond);

            const orderedConds = [];
            if (hasOff) {
                condKeys.filter(isOffCond).forEach(k => orderedConds.push(condMap.get(k)));
                condKeys.filter(k => !isOffCond(k)).forEach(k => orderedConds.push(condMap.get(k)));
            } else {
                orderedConds.push({ cond: 'off', label: '미발동' });
                condKeys.forEach(k => orderedConds.push(condMap.get(k)));
            }

            const subCondMap = new Map();
            normalizedRules.forEach(r => {
                if (r.subCond && !subCondMap.has(r.subCond)) {
                    subCondMap.set(r.subCond, r.subCondName || r.subCond);
                }
            });

            if (subCondMap.size > 0) {
                skill.type = 'dual';
                skill.subOptionKeys = Array.from(subCondMap.keys());
                skill.subOptions = Array.from(subCondMap.values());
                if (skill.defaultSubVal === undefined || skill.defaultSubVal >= skill.subOptions.length) {
                    skill.defaultSubVal = 0;
                }
                if (skill.id === 'burst') {
                    const hit5Idx = skill.subOptionKeys.findIndex(k => k === 'hit5');
                    if (hit5Idx !== -1) skill.defaultSubVal = hit5Idx;
                }
            } else if (orderedConds.length === 2 && isOffCond(orderedConds[0].cond) && ['on', '1', 'active', '발동'].includes(String(orderedConds[1].cond).toLowerCase())) {
                skill.type = 'toggle';
            } else if (orderedConds.every((c, i) => String(c.cond) === String(i))) {
                skill.type = 'level';
            } else {
                skill.type = 'select';
            }

            skill.levels = orderedConds.map(c => {
                const baseRule = normalizedRules.find(r => r.cond === c.cond && (!r.subCond || r.subCond === skill.subOptionKeys?.[0]));
                return {
                    cond: c.cond,
                    label: c.label,
                    atk_add: baseRule?.atk_add ?? 0,
                    atk_mult: baseRule?.atk_mult ?? 1,
                    affinity_pct: baseRule?.affinity_pct ?? 0,
                    elem_add: baseRule?.elem_add ?? 0,
                    elem_mult: baseRule?.elem_mult ?? 1,
                    phy_dam_mult: baseRule?.phy_dam_mult ?? 1,
                    elem_dam_mult: baseRule?.elem_dam_mult ?? 1,
                    crit_mult: baseRule?.crit_mult ?? 1,
                    elem_crit_mult: baseRule?.elem_crit_mult ?? 1
                };
            });
            skill.max = Math.max(0, skill.levels.length - 1);
            if (skill.defaultVal > skill.max) skill.defaultVal = 0;

            const noteSample = normalizedRules.find(r => r.note)?.note;
            if (noteSample) skill.note = noteSample;
            if (ALWAYS_ON_SKILL_IDS.has(skill.name)) {
                skill.defaultUptime = null;
            }
            patchedCount++;
        });

        if (patchedCount === 0) return null;
        return { skills: merged, patchedCount };
    }

    function resolveCsvRuleForSkill(skill, wType, condKey, subCondKey = '') {
        if (!skill || !Array.isArray(skill.csvRules) || skill.csvRules.length === 0) return null;
        const cStr = String(condKey ?? '');
        const sStr = String(subCondKey ?? '');
        const exact = skill.csvRules.find(r =>
            r.cond === cStr &&
            (!sStr || r.subCond === sStr || !r.subCond) &&
            Array.isArray(r.weapons) && r.weapons.includes(wType)
        );
        if (exact) return exact;
        const general = skill.csvRules.find(r =>
            r.cond === cStr &&
            (!sStr || r.subCond === sStr || !r.subCond) &&
            r.weapons === null
        );
        if (general) return general;
        return null;
    }

    function evaluateSkillRuleRestrictions(skill, rule, opts = {}) {
        const elemType = opts.elemType || 'fire';
        const sharpKey = opts.sharpKey || 'white';
        const wType = opts.wType || 'GS';
        const ammoType = opts.ammoType || '';
        const isActive = opts.isActive ?? false;

        let blockAll = false;
        let blockElemFlat = false;
        let noteMsg = '';

    

        const excludeIds = rule?.excludeIds || skill?.excludeIds || null;
        if (!blockAll && Array.isArray(excludeIds) && excludeIds.length > 0) {
            for (const exId of excludeIds) {
                const exSkill = findSkillInCollection(appState.gameDB?.skills || DB.skills || [], exId);
                if (exSkill && (parseFloat(appState.itemStates?.[exSkill.id]?.val) || 0) > 0) {
                    blockAll = true;
                    noteMsg = `${exSkill.name} 발동 중`;
                    break;
                }
            }
        }

        const sharpReq = rule?.sharpnessReq || null;
        if (!blockAll && Array.isArray(sharpReq) && sharpReq.length > 0 && SHARPNESS_WEAPONS.includes(wType)) {
            if (!sharpReq.includes(sharpKey)) {
                blockAll = true;
                noteMsg = '예리도 미충족';
            }
        }

        const ammoReq = rule?.ammoReq || null;
        if (!blockAll && Array.isArray(ammoReq) && ammoReq.length > 0 && (wType === 'LBG' || wType === 'HBG')) {
            if (!ammoReq.includes(String(ammoType).toLowerCase())) {
                blockAll = true;
                noteMsg = '탄종 미충족';
            }
        }

        const elemAddReq = rule?.elemAddReq || skill?.elemAddReq || null;
        if (!blockAll && Array.isArray(elemAddReq) && elemAddReq.length > 0) {
            if (!elemAddReq.includes(String(elemType).toLowerCase())) {
                blockElemFlat = true;
                noteMsg = `${elemAddReq.map(e => ELEMENT_STYLE_DATA[e]?.name || e).join('/')} 속성 전용`;
            }
        }

        return { blockAll, blockElemFlat, noteMsg };
    }

    async function loadSkillsData(forceReload = false) {
        if (!forceReload && externalDataMeta.skills.initialized) return false;
        const res = await fetchCsvText(DATA_CSV_URLS.skills);
        if (!res.ok) {
            externalDataMeta.skills.source = 'empty';
            externalDataMeta.skills.count = 0;
            externalDataMeta.skills.error = res.reason;
            externalDataMeta.skills.initialized = true;
            updateDataSourceStatusUI();
            return false;
        }
        const rows = parseSkillsCsvText(res.text);
        const merged = rows ? mergeSkillsFromCsv(rows) : null;
        if (!merged) {
            externalDataMeta.skills.source = 'empty';
            externalDataMeta.skills.count = 0;
            externalDataMeta.skills.error = '파싱 실패 또는 빈 파일';
            externalDataMeta.skills.initialized = true;
            updateDataSourceStatusUI();
            return false;
        }
        DB.skills = merged.skills;
        appState.gameDB.skills = merged.skills;
        ensureItemStatesForAllSkills();
        externalDataMeta.skills.source = 'csv';
        externalDataMeta.skills.count = merged.patchedCount;
        externalDataMeta.skills.error = '';
        externalDataMeta.skills.initialized = true;
        updateDataSourceStatusUI();
        return true;
    }

    function populateWeaponTypeSelects() {
        const html = Object.entries(WEAPON_TYPE_NAMES)
            .map(([code, name]) => `<option value="${escapeHtml(code)}">${escapeHtml(name)}</option>`)
            .join('');
        ['weaponType', 'artianWeaponType'].forEach(id => {
            const el = getElement(id);
            if (!el) return;
            const prev = el.value;
            el.innerHTML = html;
            el.value = WEAPON_TYPE_NAMES[prev] ? prev : 'GS';
        });
    }

    function populateSharpnessSelect(preferredKey = 'white') {
        const sel = getElement('sharpness');
        if (!sel) return;

        const isDark = document.documentElement.classList.contains('dark');
        const buildOptionHtml = ([key, info], fallbackColor, fallbackDarkColor) => {
            const color = isDark
                ? (info.darkColor || fallbackDarkColor)
                : (info.color || fallbackColor);
            const bgColor = isDark ? '#0f172a' : '#ffffff';
            return `<option value="${escapeHtml(key)}" style="color:${color};background-color:${bgColor};font-weight:700;">${escapeHtml(info.name || key)}</option>`;
        };

        const baseEntries = Object.entries(DB.sharpness?.base || {});
        const specialEntries = Object.entries(DB.sharpness?.special || {});
        const optionsHtml = [
            ...baseEntries.map(entry => buildOptionHtml(entry, '#0f172a', '#f8fafc')),
            ...specialEntries.map(entry => buildOptionHtml(entry, '#92400e', '#fbbf24'))
        ].join('');

        if (optionsHtml) {
            sel.innerHTML = optionsHtml;
        }

        const nextKey = SHARPNESS_DATA[preferredKey] ? preferredKey : 'white';
        sel.value = nextKey;
        STATE.sharpness.key = nextKey;
        updateSharpnessSelectStyle();
    }

    let WEAPON_SKILL_MAP = {};

    function parseWeaponSkillsCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('weapon') || !keys.includes('skill')) return {};

        const map = {};
        for (const r of rows) {
            const wCode = normalizeWeaponCode(r.weapon);
            const skillName = String(r.skill || '').trim();
            if (!wCode || !skillName) continue;
            if (keys.includes('enabled') && parseCsvBoolean(r.enabled) === false) continue;
            if (!map[wCode]) map[wCode] = new Set();
            map[wCode].add(skillName);
        }
        return map;
    }

    async function loadSimpleCsv(metaKey, url, parseFn, onSuccess, forceReload = false) {
        const meta = externalDataMeta[metaKey];
        if (!meta || (!forceReload && meta.initialized)) return false;

        const res = await fetchCsvText(url);
        if (!res.ok) {
            meta.source = 'empty';
            meta.count = 0;
            meta.error = res.reason || '로드 실패';
            meta.initialized = true;
            updateDataSourceStatusUI();
            return false;
        }

        const parsed = parseFn(res.text);
        const count = onSuccess(parsed);
        if (count === null) {
            meta.source = 'empty';
            meta.count = 0;
            meta.error = '파싱 결과 없음';
            meta.initialized = true;
            updateDataSourceStatusUI();
            return false;
        }

        meta.source = 'csv';
        meta.count = count;
        meta.error = '';
        meta.initialized = true;
        updateDataSourceStatusUI();
        return true;
    }

    async function loadWeaponSkillsCsv(forceReload = false) {
        return loadSimpleCsv('weaponSkills', DATA_CSV_URLS.weaponSkills, parseWeaponSkillsCsvText, (parsed) => {
            WEAPON_SKILL_MAP = parsed;
            return Object.values(parsed).reduce((sum, set) => sum + set.size, 0);
        }, forceReload);
    }

    function parseWeaponMechanicsCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('weapons') || !keys.includes('cond')) return {};

        const result = {};
        const groupMaps = {};
        for (const r of rows) {
            const wCode = normalizeWeaponCode(r.weapons);
            const value = String(r.cond || '').trim();
            if (!wCode || !value) continue;

            const groupId = String(r.id || '').trim() || 'default';
            const groupLabel = String(r.name || '').trim() || '무기 강화';
            const optLabel = String(r.condname || '').trim() || value;

            if (!groupMaps[wCode]) groupMaps[wCode] = {};
            if (!groupMaps[wCode][groupId]) {
                const group = { id: groupId, label: groupLabel, defaultVal: value, options: [] };
                groupMaps[wCode][groupId] = group;
                if (!result[wCode]) {
                    result[wCode] = group;
                    result[wCode].extraGroups = [];
                } else {
                    result[wCode].extraGroups.push(group);
                }
            }
            groupMaps[wCode][groupId].options.push({
                value,
                label: optLabel,
                atk_mult: parseCsvNumber(r.atkmult, 1) ?? 1,
                atk_add: parseCsvNumber(r.atkadd, 0) ?? 0,
                elem_mult: parseCsvNumber(r.elemmult, 1) ?? 1,
                elem_dam_mult: parseCsvNumber(r.elemdammult, 1) ?? 1,
                phy_dam_mult: parseCsvNumber(r.phydammult, 1) ?? 1,
                ammoReq: parseCsvTokenList(r.ammoreq),
                impactMult: parseCsvNumber(r.impactmult, 1) ?? 1,
                elemPhialMult: parseCsvNumber(r.elemphialmult, 1) ?? 1
            });
        }
        return result;
    }

    async function loadWeaponMechanicsCsv(forceReload = false) {
        return loadSimpleCsv('weaponMechanics', DATA_CSV_URLS.weaponMechanics, parseWeaponMechanicsCsvText, (parsed) => {
            DB.weaponBuffs.weapons = parsed;
            return Object.keys(parsed).length;
        }, forceReload);
    }

    function parseGlShellCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('shelltype') || !keys.includes('shellpower')) {
            return { table: {}, typeLabels: {}, powerLabels: {}, count: 0 };
        }

        const table = {};
        const typeLabels = {};
        const powerLabels = {};
        let count = 0;

        for (const r of rows) {
            const sType = String(r.shelltype || '').trim();
            const sPower = String(r.shellpower || '').trim();
            if (!sType || !sPower) continue;

            if (r.shelltypename) typeLabels[sType] = String(r.shelltypename).trim();
            if (r.shellpowername) powerLabels[sPower] = String(r.shellpowername).trim();

            if (!table[sType]) table[sType] = {};
            if (!table[sType][sPower]) table[sType][sPower] = [];

            table[sType][sPower].push({
                id: String(r.id || '').trim() || `GL_sh_${count + 1}`,
                name: String(r.motionname || '').trim(),
                phy_mv: parseCsvNumber(r.phymv, 0) ?? 0,
                elemType: String(r.elemtype || '').trim() || 'fire',
                elemVal: parseCsvNumber(r.elemval, 0) ?? 0,
                hits: parseCsvNumber(r.hits, 1) ?? 1,
                hitsMax: parseCsvNumber(r.hitsmax, null) ?? null,
                ignorePhyHz: r.ignorephyhz !== '' ? Boolean(parseCsvNumber(r.ignorephyhz, 1)) : true
            });
            count++;
        }
        return { table, typeLabels, powerLabels, count };
    }

    async function loadGlShellCsv(forceReload = false) {
        return loadSimpleCsv('glShell', DATA_CSV_URLS.glShell, parseGlShellCsvText, (parsed) => {
            if (parsed.count === 0) return null;
            GL_SHELL_MOTION_TABLE = parsed.table;
            Object.assign(GL_SHELL_TYPE_LABELS, parsed.typeLabels);
            Object.assign(GL_SHELL_POWER_LABELS, parsed.powerLabels);
            return parsed.count;
        }, forceReload);
    }

    function parseAmmoCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('table') || !keys.includes('ammotype')) {
            return { tables: {}, labels: {}, count: 0 };
        }

        const tables = {};
        const labels = {};
        let count = 0;

        for (const r of rows) {
            const tableKey = String(r.table || '').trim();
            const ammoType = String(r.ammotype || '').trim();
            if (!tableKey || !ammoType) continue;

            const ammoName = String(r.ammoname || '').trim() || ammoType;
            labels[ammoType] = ammoName;

            const levelKey = String(r.level || '').trim() || '0';
            const partOrder = parseCsvNumber(r.partorder, 0) ?? 0;
            const partLabel = String(r.partlabel || '').trim();
            const dmgType = String(r.dmgtype || '').trim() || 'shot';
            const phy_mv = parseCsvNumber(r.phymv, 0) ?? 0;
            const elemType = String(r.elemtype || '').trim() || null;
            const elemVal = parseCsvNumber(r.elemval, 0) ?? 0;
            const hits = parseCsvNumber(r.hits, 1) ?? 1;
            const ignorePhyHz = Boolean(parseCsvNumber(r.ignorephyhz, 0));
            const ignoreCrit = Boolean(parseCsvNumber(r.ignorecrit, 0));
            const pierceType = String(r.piercetype || '').trim().toLowerCase();

            if (!tables[tableKey]) tables[tableKey] = {};
            if (!tables[tableKey][ammoType]) tables[tableKey][ammoType] = {};

            if (!tables[tableKey][ammoType][levelKey]) {
                tables[tableKey][ammoType][levelKey] = {
                    phy_mv, elemVal, elemType, dmgType, hits, ignorePhyHz, ignoreCrit, pierceType, parts: null
                };
            }
            const entry = tables[tableKey][ammoType][levelKey];
            if (partOrder > 0) {
                if (!entry.parts) entry.parts = [];
                entry.parts.push({
                    order: partOrder,
                    label: partLabel || `${partOrder}타`,
                    phy_mv, elemVal, elemType, dmgType, hits, ignorePhyHz, ignoreCrit, pierceType
                });
                entry.parts.sort((a, b) => a.order - b.order);
            }
            count++;
        }

        return { tables, labels, count };
    }

    async function loadAmmoCsv(forceReload = false) {
        return loadSimpleCsv('ammo', DATA_CSV_URLS.ammo, parseAmmoCsvText, (parsed) => {
            if (parsed.count === 0) return null;
            BOWGUN_AMMO_TABLES = parsed.tables;
            Object.keys(BOWGUN_AMMO_LABELS).forEach(k => delete BOWGUN_AMMO_LABELS[k]);
            Object.assign(BOWGUN_AMMO_LABELS, parsed.labels);
            return parsed.count;
        }, forceReload);
    }

    function parseArrowCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('arrowtype')) {
            return { table: {}, labels: {}, count: 0 };
        }

        const table = {};
        const labels = {};
        let count = 0;

        for (const r of rows) {
            const arrowType = String(r.arrowtype || '').trim();
            if (!arrowType) continue;

            const arrowName = String(r.arrowname || '').trim() || arrowType;
            labels[arrowType] = arrowName;

            const coating = String(r.coating || '').trim().toLowerCase();
            const chargeKey = String(r.charge || '').trim() || '0';
            const partOrder = parseCsvNumber(r.partorder, 0) ?? 0;
            const partLabel = String(r.partlabel || '').trim();
            const dmgType = String(r.dmgtype || '').trim() || 'shot';
            const phy_mv = parseCsvNumber(r.phymv, 0) ?? 0;
            const elem_mv = parseCsvNumber(r.elemmv, 0) ?? 0;
            const hits = parseCsvNumber(r.hits, 1) ?? 1;
            const pierceType = String(r.piercetype || '').trim().toLowerCase();

            if (!table[arrowType]) table[arrowType] = {};
            if (!table[arrowType][chargeKey]) {
                table[arrowType][chargeKey] = { phy_mv: 0, elem_mv: 0, hits: 1, dmgType, parts: null };
            }

            const entry = table[arrowType][chargeKey];
            if (coating === 'pierce') {
                if (partOrder > 0) {
                    if (!entry.pierceParts) entry.pierceParts = [];
                    entry.pierceParts.push({
                        order: partOrder,
                        label: partLabel || `${partOrder}타`,
                        phy_mv, elem_mv, hits, dmgType, pierceType
                    });
                    entry.pierceParts.sort((a, b) => a.order - b.order);
                } else {
                    entry.piercePhyMv = phy_mv;
                    entry.pierceElemMv = elem_mv;
                    entry.pierceHits = hits;
                    entry.pierceDmgType = dmgType;
                    entry.pierceShotType = pierceType;
                }
            } else if (partOrder > 0) {
                if (!entry.parts) entry.parts = [];
                entry.parts.push({
                    order: partOrder,
                    label: partLabel || `${partOrder}타`,
                    phy_mv, elem_mv, hits, dmgType, pierceType
                });
                entry.parts.sort((a, b) => a.order - b.order);
                if (partOrder === 1 || entry.phy_mv === 0) {
                    entry.phy_mv = phy_mv;
                    entry.elem_mv = elem_mv;
                    entry.hits = hits;
                    entry.dmgType = dmgType;
                }
            } else {
                entry.pierceType = pierceType;
                entry.phy_mv = phy_mv;
                entry.elem_mv = elem_mv;
                entry.hits = hits;
                entry.dmgType = dmgType;
            }
            count++;
        }

        return { table, labels, count };
    }

    async function loadArrowCsv(forceReload = false) {
        return loadSimpleCsv('arrow', DATA_CSV_URLS.arrow, parseArrowCsvText, (parsed) => {
            if (parsed.count === 0) return null;
            BOW_ARROW_TABLE = parsed.table;
            Object.keys(BOW_ARROW_LABELS).forEach(k => delete BOW_ARROW_LABELS[k]);
            Object.assign(BOW_ARROW_LABELS, parsed.labels);
            return parsed.count;
        }, forceReload);
    }

    let HH_ECHO_MOTIONS = [];

    function parseHhEchoCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (!keys.includes('id') || !keys.includes('phymv')) return [];
        return rows.filter(r => String(r.id || '').trim()).map(r => ({
            id: String(r.id).trim(),
            type: 'HH',
            name: String(r.name || '').trim() || String(r.id).trim(),
            phy_mv: parseCsvNumber(r.phymv, 0) ?? 0,
            elem_mv: 1,
            elemVal: parseCsvNumber(r.elemval, 0) ?? 0,
            dmgType: String(r.dmgtype || '').trim().toLowerCase() || 'blunt',
            ignoreCrit: Boolean(parseCsvNumber(r.ignorecrit, 0)),
            ignoreSharp: Boolean(parseCsvNumber(r.ignoresharp, 0)),
            isEcho: true
        }));
    }

    async function loadHhEchoCsv(forceReload = false) {
        return loadSimpleCsv('hhEcho', DATA_CSV_URLS.hhEcho, parseHhEchoCsvText, (parsed) => {
            if (parsed.length === 0) return null;
            HH_ECHO_MOTIONS = parsed;
            return parsed.length;
        }, forceReload);
    }

    function getEchoMotion(wType, motionId) {
        return wType === 'HH' ? (HH_ECHO_MOTIONS.find(m => m.id === motionId) || null) : null;
    }

    let MOTION_TABLE = {};   // 무기 코드 → [{ id, type, name, rows }]
    let CB_PHIAL_TABLE = {}; // 폭발 id → { impact: mv, element: mv }

    function parseMotionCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        const table = {};
        if (!keys.includes('weapon') || !keys.includes('id')) return table;
        const flag = (v) => Boolean(parseCsvNumber(v, 0));
        const byKey = new Map();
        for (const r of rows) {
            const type = normalizeWeaponCode(r.weapon);
            const id = String(r.id || '').trim();
            if (!type || !id) continue;
            let motion = byKey.get(`${type}|${id}`);
            if (!motion) {
                motion = { id, type, name: String(r.name || '').trim() || id, rows: [] };
                byKey.set(`${type}|${id}`, motion);
                (table[type] = table[type] || []).push(motion);
            }
            motion.rows.push({
                index: motion.rows.length,
                order: parseCsvNumber(r.partorder, 0) ?? 0,
                label: String(r.partlabel || '').trim(),
                dmgType: String(r.dmgtype || '').trim().toLowerCase(),
                phy_mv: parseCsvNumber(r.phymv, 0) ?? 0,
                elem_mv: parseCsvNumber(r.elemmv, 0) ?? 0,
                hits: parseCsvNumber(r.hits, null) ?? null,
                hitsMax: parseCsvNumber(r.hitsmax, null) ?? null,
                hitMults: String(r.hitmults || '').split('|').map(v => parseCsvNumber(v, null)).filter(v => v !== null && v !== undefined),
                cond: String(r.cond || '').split('|').map(v => v.trim()).filter(Boolean),
                ignoreCrit: flag(r.ignorecrit),
                ignoreSharp: flag(r.ignoresharp),
                ignorePhyHz: flag(r.ignorephyhz),
                atkMult: parseCsvNumber(r.atkmult, 1) ?? 1,
                shellId: String(r.shellid || '').trim(),
                phialId: String(r.phialid || '').trim()
            });
        }
        return table;
    }

    async function loadMotionCsv(forceReload = false) {
        return loadSimpleCsv('motion', DATA_CSV_URLS.motion, parseMotionCsvText, (parsed) => {
            const count = Object.values(parsed).reduce((sum, list) => sum + list.length, 0);
            if (count === 0) return null;
            MOTION_TABLE = parsed;
            return count;
        }, forceReload);
    }

    function parseCbPhialCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        const table = {};
        if (!keys.includes('id') || !keys.includes('phialtype')) return table;
        for (const r of rows) {
            const id = String(r.id || '').trim();
            const type = String(r.phialtype || '').trim().toLowerCase();
            if (!id || !type) continue;
            (table[id] = table[id] || {})[type] = parseCsvNumber(r.phymv, 0) ?? 0;
        }
        return table;
    }

    async function loadCbPhialCsv(forceReload = false) {
        return loadSimpleCsv('cbPhial', DATA_CSV_URLS.cbPhial, parseCbPhialCsvText, (parsed) => {
            if (Object.keys(parsed).length === 0) return null;
            CB_PHIAL_TABLE = parsed;
            return Object.keys(parsed).length;
        }, forceReload);
    }

    // ---------- 모션 목록 ----------
    function getSelectedBuffValues(wType) {
        const cfg = DB.weaponBuffs.weapons[wType];
        if (!cfg) return [];
        const values = [getElement('weaponBuffActive')?.value];
        if (cfg.extraGroups?.length) values.push(getElement('weaponBuffActive2')?.value);
        return values.filter(Boolean);
    }

    function getActiveMotionRows(motion, wType) {
        const values = getSelectedBuffValues(wType);
        return motion.rows.filter(r => r.cond.length === 0 || r.cond.some(c => values.includes(c)));
    }

    function getCsvMotion(wType, motionId) {
        return (MOTION_TABLE[wType] || []).find(m => m.id === motionId) || null;
    }

    // 단순 모션(타격 1개, 조절 없음)은 표 없이 모션 배율 칸으로 보여준다.
    function isSimpleMotion(rows) {
        const r = rows[0];
        return rows.length === 1 && !r.shellId && !r.phialId && r.hitMults.length === 0 && !r.hitsMax;
    }

    // 강화 상태(cond)나 포격 타입이 바뀌면 모션 목록을 다시 만든다.
    function rebuildMotionSelect() {
        const select = getElement('motionPresetSelect');
        const wType = getElement('weaponType')?.value;
        if (!select || !wType || wType === 'LBG' || wType === 'HBG' || wType === 'BOW') return;
        const option = (id, text) => `<option value="${escapeHtml(id)}">${escapeHtml(text)}</option>`;
        const group = (label, list) => list.length ? `<optgroup label="${label}">${list.join('')}</optgroup>` : '';

        const general = (MOTION_TABLE[wType] || []).filter(m => getActiveMotionRows(m, wType).length > 0)
            .map(m => option(m.id, m.name));
        const shells = wType === 'GL'
            ? getGunlanceShellMotions(getElement('glShellType')?.value, getElement('glShellPower')?.value)
                .map(m => option(m.id, `${m.name} (물리 ${m.phy_mv} / 불 ${m.elemVal}${m.hits > 1 ? ` / ${m.hits}히트` : ''})`))
            : [];
        const echoes = wType === 'HH'
            ? HH_ECHO_MOTIONS.map(m => option(m.id, `${m.name} (물리 ${m.phy_mv}% / 속성치 ${m.elemVal})`))
            : [];
        const html = option('manual', '직접 입력') + group('일반 모션', general) + group('포격', shells) + group('향주파', echoes);
        if (select.dataset.signature === html) return;

        const prev = select.value;
        select.innerHTML = html;
        select.dataset.signature = html;
        const ids = [...select.options].map(o => o.value);
        const first = (MOTION_TABLE[wType] || []).find(m => ids.includes(m.id))?.id || 'manual';
        select.value = ids.includes(prev) ? prev : first;
        if (select.value !== prev) applyMotionPreset(false);
    }

    function onMotionHitsInput(index, value) {
        const hits = Number(value);
        if (value === '' || !Number.isFinite(hits)) delete STATE.context.motionHits[index];
        else STATE.context.motionHits[index] = Math.max(0, Math.round(hits));
        calculateDamage();
    }

    let ARTIAN_DB = { focus: {}, reinforcements: [] };

    function parseArtianCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('category') || !keys.includes('id')) {
            return { focus: {}, reinforcements: [], count: 0 };
        }

        const focus = {};
        const reinforcements = [];
        let count = 0;

        for (const r of rows) {
            const category = String(r.category || '').trim().toLowerCase();
            const id = String(r.id || '').trim();
            if (!category || !id) continue;

            const name = String(r.name || '').trim() || id;
            const level = String(r.level || '').trim();
            const weaponRaw = String(r.weapon || '').trim() || 'all';
            const weapons = parseCsvWeaponList(weaponRaw);
            const atk_add = parseCsvNumber(r.atkadd, 0) ?? 0;
            const elem_add = parseCsvNumber(r.elemadd, 0) ?? 0;
            const affinity_pct = parseCsvNumber(r.affinitypct, 0) ?? 0;
            const sharp_cap = parseCsvNumber(r.sharpcap, 0) ?? 0;
            const ammo_cap = parseCsvNumber(r.ammocap, 0) ?? 0;

            if (category === 'focus') {
                const wCode = normalizeWeaponCode(weaponRaw);
                if (!wCode) continue;
                if (!focus[wCode]) focus[wCode] = {};
                focus[wCode][id] = { id, name, weapon_atk: atk_add, weapon_elem: elem_add, weapon_aff: affinity_pct };
                count++;
            } else if (category === 'reinforcement') {
                reinforcements.push({ id, name, level, weapons, atk_add, elem_add, affinity_pct, sharp_cap, ammo_cap });
                count++;
            }
        }
        return { focus, reinforcements, count };
    }

    async function loadArtianCsv(forceReload = false) {
        const ok = await loadSimpleCsv('artian', DATA_CSV_URLS.artian, parseArtianCsvText, (parsed) => {
            if (parsed.count === 0) return null;
            ARTIAN_DB = { focus: parsed.focus, reinforcements: parsed.reinforcements };
            return parsed.count;
        }, forceReload);
        if (ok) initArtianSelectors();
        return ok;
    }

    async function reloadAllExternalData(isManual = false) {
        externalDataMeta.loading = true;
        updateDataSourceStatusUI();
        try {
            const results = await Promise.all(CSV_REGISTRY.map(entry => entry.load(true)));
            const updatedMap = Object.fromEntries(CSV_REGISTRY.map((entry, idx) => [entry.key, results[idx]]));
            const uiRefreshKeys = ['skills', 'weaponSkills', 'weaponMechanics', 'glShell', 'ammo', 'arrow', 'hhEcho', 'motion', 'cbPhial'];
            const needUiRefresh = uiRefreshKeys.some(k => updatedMap[k]);
            if (needUiRefresh) {
                renderAllSectors();
                refreshWeaponSpecificUI();
            }
            if (needUiRefresh || updatedMap.monsters) {
                calculateDamage();
            }
            if (isManual) {
                const loaded = CSV_REGISTRY
                    .filter(entry => externalDataMeta[entry.key]?.source === 'csv' || externalDataMeta[entry.key]?.source === 'loader')
                    .map(entry => entry.label);
                showToast(loaded.length > 0 ? `외부 CSV 동기화 완료 (${loaded.join(', ')})` : '로컬 환경이거나 CSV를 찾지 못해 내장 데이터를 유지합니다.');
            }
        } finally {
            externalDataMeta.loading = false;
            updateDataSourceStatusUI();
        }
    }

    function setMonsterPresetList(list) {
        MONSTER_PRESETS.length = 0;
        list.forEach(item => MONSTER_PRESETS.push(item));
        monsterDataMeta.count = MONSTER_PRESETS.length;
    }

    function parseMonsterCsvText(csvText) {
        const { keys, rows } = readCsv(csvText);
        if (rows.length === 0 || !keys.includes('name') || !keys.includes('part')) {
            console.warn('[MHWs Calc] monsters.csv 헤더에서 name 또는 part 컬럼을 찾지 못했습니다.');
            return [];
        }

        const monsterMap = new Map();
        const readNum = (r, key) => sanitizeNumber(parseCsvNumber(r[key], 0), 0, 0, 200);

        for (const r of rows) {
            const monsterName = String(r.name || '').trim();
            const partName = String(r.part || '').trim();
            const stateName = String(r.state || '').trim() || '기본';
            if (!monsterName || !partName) continue;

            if (!monsterMap.has(monsterName)) {
                monsterMap.set(monsterName, {
                    id: String(r.id || '').trim(),
                    name: monsterName,
                    enrageMult: 1.00,
                    parts: {}
                });
            }
            const entry = monsterMap.get(monsterName);
            if (!entry.parts[partName]) entry.parts[partName] = {};
            entry.parts[partName][stateName] = {
                slash: readNum(r, 'slash'),
                blunt: readNum(r, 'blunt'),
                shot: readNum(r, 'shot'),
                fire: readNum(r, 'fire'),
                water: readNum(r, 'water'),
                thunder: readNum(r, 'thunder'),
                ice: readNum(r, 'ice'),
                dragon: readNum(r, 'dragon')
            };
        }

        return Array.from(monsterMap.values());
    }

    async function loadMonsterData(forceReload = false) {
        if (!forceReload && monsterDataMeta.initialized) return false;
        const prevMonster = STATE.context.monsterName;
        const prevPart = STATE.context.partName;
        const prevState = STATE.context.monsterState;
        const prevManual = STATE.context.hitzoneManualOverride;
        try {
            const csvRes = await fetchCsvText(MONSTER_CSV_URL);
            if (csvRes.ok) {
                const parsed = parseMonsterCsvText(csvRes.text);
                if (parsed.length > 0) {
                    setMonsterPresetList(parsed);
                    monsterDataMeta.source = 'csv';
                    monsterDataMeta.error = '';
                    monsterDataMeta.initialized = true;
                    populateMonsterSelect(prevMonster, prevPart, prevState, prevManual);
                    updateMonsterStatusBadge();
                    updateDataSourceStatusUI();
                    return true;
                }
                const preview = String(csvRes.text || '').slice(0, 160).replace(/\s+/g, ' ');
                monsterDataMeta.error = 'CSV 파싱 결과 없음';
                console.warn(`[MHWs Calc] ${MONSTER_CSV_URL} 파싱 결과가 비어 있습니다.`, {
                    loadedUrl: csvRes.url,
                    length: String(csvRes.text || '').length,
                    preview
                });
            } else {
                monsterDataMeta.error = csvRes.reason;
            }
        } catch (err) {
            monsterDataMeta.error = err?.message || '로드 오류';
            console.warn(`[MHWs Calc] ${MONSTER_CSV_URL} 로드 실패.`, err);
        }

        monsterDataMeta.source = 'empty';
        monsterDataMeta.count = MONSTER_PRESETS.length;
        monsterDataMeta.initialized = true;
        populateMonsterSelect(prevMonster, prevPart, prevState, prevManual);
        updateMonsterStatusBadge();
        updateDataSourceStatusUI();
        return false;
    }

    function getSelectedMonsterEntry() {
        const name = getElement(MONSTER_DOM.monsterSelect)?.value || '';
        if (!name) return null;
        return MONSTER_PRESETS.find(m => m.name === name) || null;
    }

    function populateMonsterSelect(selectedMonster = '', selectedPart = '', selectedState = '', preserveManual = false) {
        const mSelect = getElement(MONSTER_DOM.monsterSelect);
        if (!mSelect) return;
        mSelect.innerHTML = `<option value="">직접 입력</option>` +
            MONSTER_PRESETS.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`).join('');
        const validMonster = MONSTER_PRESETS.some(m => m.name === selectedMonster) ? selectedMonster : '';
        mSelect.value = validMonster;
        STATE.context.monsterName = validMonster;
        syncHitzoneInputLock();
        populateMonsterPartSelect(selectedPart, selectedState, preserveManual);
    }

    function syncInputLock(ids, isManual) {
        const cls = isManual ? 'ctrl' : 'ctrl-locked';
        ids.forEach(id => {
            const el = getElement(id);
            if (!el) return;
            el.disabled = !isManual;
            el.className = cls;
        });
    }

    function syncHitzoneInputLock() {
        syncInputLock([MONSTER_DOM.physInput, MONSTER_DOM.elemInput], !getElement(MONSTER_DOM.monsterSelect)?.value);
    }

    function syncMotionInputLock() {
        syncInputLock(['phy_mv', 'elem_mv'], (getElement('motionPresetSelect')?.value || 'manual') === 'manual');
    }

    function updateMonsterStatusBadge() {
        const el = getElement(MONSTER_DOM.statusText);
        if (!el) return;
        const monster = getSelectedMonsterEntry();
        if (monsterDataMeta.source === 'empty') {
            el.textContent = monsterDataMeta.error ? `미로드 (${monsterDataMeta.error})` : 'CSV 미로드';
            return;
        }
        if (monster) {
            el.textContent = STATE.context.hitzoneManualOverride ? '수동 보정됨' : `${monsterDataMeta.count}종 로드`;
        } else {
            el.textContent = `직접 입력 (${monsterDataMeta.count}종)`;
        }
    }

    function populateMonsterPartSelect(selectedPart = '', selectedState = '', preserveManual = false) {
        const pSelect = getElement(MONSTER_DOM.partSelect);
        if (!pSelect) return;
        const monster = getSelectedMonsterEntry();
        if (!monster || !monster.parts) {
            pSelect.innerHTML = `<option value="">부위 선택</option>`;
            pSelect.value = '';
            STATE.context.partName = '';
            const sSelect = getElement(MONSTER_DOM.stateSelect);
            if (sSelect) {
                sSelect.innerHTML = `<option value="">상태 선택</option>`;
                sSelect.value = '';
            }
            STATE.context.monsterState = '';
            updateMonsterStatusBadge();
            return;
        }
        const parts = Object.keys(monster.parts);
        pSelect.innerHTML = parts.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
        const validPart = parts.includes(selectedPart) ? selectedPart : (parts[0] || '');
        pSelect.value = validPart;
        STATE.context.partName = validPart;
        onMonsterPartSelectChange(false, selectedState, preserveManual);
    }

    function onMonsterPartSelectChange(recalc = true, selectedState = '', preserveManual = false) {
        const pSelect = getElement(MONSTER_DOM.partSelect);
        const sSelect = getElement(MONSTER_DOM.stateSelect);
        const monster = getSelectedMonsterEntry();
        if (!pSelect || !sSelect || !monster) return;
        STATE.context.partName = pSelect.value || '';
        const statesObj = monster.parts?.[STATE.context.partName] || {};
        const states = Object.keys(statesObj);
        sSelect.innerHTML = states.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        const validState = states.includes(selectedState) ? selectedState : (states[0] || '');
        sSelect.value = validState;
        STATE.context.monsterState = validState;
        if (!preserveManual) {
            applyMonsterPartHitzone(false);
        }
        updateMonsterStatusBadge();
        if (recalc) calculateDamage();
    }

    function applyMonsterPartHitzone(recalc = true) {
        const monster = getSelectedMonsterEntry();
        const partName = getElement(MONSTER_DOM.partSelect)?.value || '';
        const stateName = getElement(MONSTER_DOM.stateSelect)?.value || '';
        STATE.context.partName = partName;
        STATE.context.monsterState = stateName;
        if (!monster || !partName || !stateName) {
            updateMonsterStatusBadge();
            return;
        }
        const hz = monster.parts?.[partName]?.[stateName];
        if (!hz) return;

        const wType = getElement('weaponType')?.value || 'GS';
        let dmgType = getWeaponPhysicalDamageType(wType);
        let elemKey = getElement('elementType')?.value || 'fire';

        if (wType === 'LBG' || wType === 'HBG') {
            const bgData = getSelectedBowgunAmmoData();
            if (bgData.dmgType) dmgType = bgData.dmgType;
            if (bgData.forceElemType) elemKey = bgData.forceElemType;
        } else if (wType === 'GL' && (getElement('motionPresetSelect')?.value || 'manual') !== 'manual') {
            const glMotions = getGunlanceShellMotions(getElement('glShellType')?.value, getElement('glShellPower')?.value);
            const m = glMotions.find(x => x.id === getElement('motionPresetSelect')?.value);
            if (m?.elemType) elemKey = m.elemType;
        }

        const echo = getEchoMotion(wType, getElement('motionPresetSelect')?.value);
        if (echo) dmgType = echo.dmgType;
        const csvMotion = getCsvMotion(wType, getElement('motionPresetSelect')?.value);
        if (csvMotion) dmgType = getActiveMotionRows(csvMotion, wType)[0]?.dmgType || dmgType;

        const phyInput = getElement(MONSTER_DOM.physInput);
        const elemInput = getElement(MONSTER_DOM.elemInput);
        if (phyInput) phyInput.value = sanitizeNumber(hz[dmgType], 0, 0, 200);
        if (elemInput) elemInput.value = sanitizeNumber(hz[elemKey], 0, 0, 200);
        STATE.context.hitzoneManualOverride = false;
        updateMonsterStatusBadge();
        if (recalc) calculateDamage();
    }

    // 몬스터를 선택한 상태면 타격의 대미지 타입에 맞는 육질을, 직접 입력·수동 보정이면 입력값을 쓴다.
    function getPartPhysicalHitzone(part) {
        if (part.ignorePhyHz) return 100;
        const monster = getSelectedMonsterEntry();
        const hz = monster?.parts?.[STATE.context.partName]?.[STATE.context.monsterState];
        if (hz && !STATE.context.hitzoneManualOverride) {
            return sanitizeNumber(hz[part.dmgType || 'shot'], 0, 0, 200);
        }
        return STATE.context.phy_hz;
    }

    function syncMonsterHitzoneIfSelected() {
        if (getSelectedMonsterEntry() && !STATE.context.hitzoneManualOverride) {
            applyMonsterPartHitzone(false);
        }
    }

    function onManualHitzoneInput() {
        if (getSelectedMonsterEntry()) {
            STATE.context.hitzoneManualOverride = true;
            updateMonsterStatusBadge();
        }
        calculateDamage();
    }

    function normalizeEnrageMultiplier() {
        const el = getElement('enrageMultiplier');
        if (!el) return;
        const val = sanitizeNumber(el.value, 1.00, 0.80, 1.20);
        el.value = val.toFixed(2);
        STATE.context.enrageMultiplier = val;
        calculateDamage();
    }

    function getInputActiveClass(isActive, theme = 'sky') {
        if (!isActive) return 'ctrl-idle';
        if (theme === 'amber') return 'ctrl-active-amber';
        return 'ctrl-active-sky';
    }

    function renderAllSectors() {
        const wType = getElement('weaponType')?.value || 'GS';
        const sectors = ['weapon', 'armor', 'crit', 'misc', 'group', 'series'];
        sectors.forEach(sectorKey => {
            const container = getElement(`sectorList_${sectorKey}`);
            if (!container) return;
            const items = (appState.gameDB?.skills || DB.skills || []).filter(item => {
                if (item.sector !== sectorKey) return false;
                if (!isSkillAvailableForWeapon(item, wType)) return false;
                if (appState.hideAllNonMeta && (NON_META_SKILL_IDS.has(item.id) || NON_META_SKILL_IDS.has(item.name))) {
                    const st = appState.itemStates[item.id];
                    if (!st || (parseFloat(st.val) || 0) <= 0) return false;
                }
                return true;
            });

            container.innerHTML = items.map(item => {
                const st = appState.itemStates[item.id] || { val: 0, subVal: 0, uptime: 100 };
                const isActive = (parseFloat(st.val) || 0) > 0;
                const activeCls = getInputActiveClass(isActive, 'sky');
                let ctrlHtml = '';

                if (item.type === 'number') {
                    ctrlHtml = `<input type="number" id="ctrl_${escapeHtml(item.id)}" value="${escapeHtml(st.val)}" min="${item.min ?? 0}" max="${item.max ?? 100}" step="${item.step ?? 1}" oninput="onItemInput(${inlineStringArg(item.id)})" class="w-full rounded px-1 py-0.5 text-center font-bold outline-none border text-[10px] transition ${activeCls}">`;
                } else if (item.type === 'dual') {
                    const opts = (item.levels || []).map((lv, idx) => `<option value="${idx}" ${Math.round(st.val) === idx ? 'selected' : ''}>${escapeHtml(lv.label)}</option>`).join('');
                    const subOpts = (item.subOptions || []).map((lbl, idx) => `<option value="${idx}" ${Math.round(st.subVal || 0) === idx ? 'selected' : ''}>${escapeHtml(lbl)}</option>`).join('');
                    ctrlHtml = `<div class="flex flex-col gap-0.5">
                        <select id="ctrl_${escapeHtml(item.id)}" onchange="onItemInput(${inlineStringArg(item.id)})" class="w-full rounded px-1 py-0.5 text-center font-bold outline-none border cursor-pointer text-[10px] transition ${activeCls}">${opts}</select>
                        <select id="subCtrl_${escapeHtml(item.id)}" onchange="onItemInput(${inlineStringArg(item.id)})" class="w-full rounded px-1 py-0.5 text-center font-bold outline-none border cursor-pointer text-[10px] transition ${activeCls}">${subOpts}</select>
                    </div>`;
                } else {
                    const opts = (item.levels || []).map((lv, idx) => `<option value="${idx}" ${Math.round(st.val) === idx ? 'selected' : ''}>${escapeHtml(lv.label)}</option>`).join('');
                    ctrlHtml = `<select id="ctrl_${escapeHtml(item.id)}" onchange="onItemInput(${inlineStringArg(item.id)})" class="w-full rounded px-1 py-0.5 text-center font-bold outline-none border cursor-pointer text-[10px] transition ${activeCls}">${opts}</select>`;
                }

                const uptimeHtml = item.defaultUptime === null
                    ? `<div class="text-right text-mh-muted text-[10px]">상시</div>`
                    : `<div class="flex items-center justify-end gap-0.5">
                        <input type="number" id="uptime_${escapeHtml(item.id)}" value="${escapeHtml(st.uptime ?? 100)}" min="0" max="100" oninput="onItemInput(${inlineStringArg(item.id)})" class="uptime-input w-12 bg-white border border-mh-border text-slate-700 rounded px-1 py-0.5 text-center font-bold outline-none text-[10px]">
                        <span class="text-[9px] text-mh-muted">%</span>
                       </div>`;

                return `
                    <div class="sector-grid-row px-2.5 py-1.5">
                        <div class="font-semibold text-slate-900 truncate" title="${escapeHtml(item.note || item.name)}">${escapeHtml(item.name)}</div>
                        <div class="px-0.5">${ctrlHtml}</div>
                        <div id="valDisplay_${escapeHtml(item.id)}" class="flex flex-col items-center justify-center leading-tight text-[11px]"><span class="text-mh-muted">-</span></div>
                        ${uptimeHtml}
                    </div>
                `;
            }).join('');
        });
    }

    function onWeaponChange(recalc = true) {
        const wType = getElement('weaponType')?.value || 'GS';
        STATE.weapon.type = wType;
        const titleEl = getElement('basicSectorTitle');
        if (titleEl) titleEl.textContent = WEAPON_TYPE_NAMES[wType] || wType;
        refreshWeaponSpecificUI();
        renderAllSectors();
        syncMonsterHitzoneIfSelected();
        if (recalc) calculateDamage();
    }

    function updateGlobalNonMetaToggleButtonLabel() {
        const btn = getElement('globalNonMetaToggleBtn');
        if (!btn) return;
        if (appState.hideAllNonMeta) {
            btn.textContent = '비주류 설정 보기';
            btn.className = 'px-3 py-1.5 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg transition';
        } else {
            btn.textContent = '비주류 설정 숨기기';
            btn.className = 'px-3 py-1.5 text-xs font-bold bg-mh-bg hover:bg-mh-cardHover text-slate-700 border border-mh-border rounded-lg transition';
        }
    }

    function toggleAllSectorsNonMeta() {
        appState.hideAllNonMeta = !appState.hideAllNonMeta;
        updateGlobalNonMetaToggleButtonLabel();
        renderAllSectors();
        calculateDamage();
    }

    function onItemInput(id) {
        const item = appState.gameDB.skills.find(x => x.id === id);
        if (!item) return;

        const ctrlEl = getElement(`ctrl_${id}`);
        const subCtrlEl = getElement(`subCtrl_${id}`);
        const upEl = getElement(`uptime_${id}`);
        let val = 0;
        let subVal = appState.itemStates[id]?.subVal ?? item.defaultSubVal ?? 0;

        if (item.type === 'number') {
            val = sanitizeNumber(ctrlEl?.value, 0, item.min ?? 0, item.max ?? 100);
            if (ctrlEl && ctrlEl.value !== '') ctrlEl.value = val;
        } else {
            val = Math.min(item.levels.length - 1, Math.max(0, Math.round(sanitizeNumber(ctrlEl?.value, 0, 0, item.levels.length - 1))));
        }
        if (subCtrlEl) {
            subVal = Math.min((item.subOptions?.length ?? 1) - 1, Math.max(0, Math.round(sanitizeNumber(subCtrlEl.value, 0, 0, 10))));
        }

        const uptime = upEl ? sanitizeNumber(upEl.value, 100, 0, 100) : 100;
        appState.itemStates[id] = { val, subVal, uptime };

        if (ctrlEl) {
            const isActive = val > 0;
            ctrlEl.className = `w-full rounded px-1 py-0.5 text-center font-bold outline-none border text-[10px] transition ${item.type === 'number' ? '' : 'cursor-pointer '}${getInputActiveClass(isActive, 'sky')}`;
        }
        if (subCtrlEl) {
            const isActive = val > 0;
            subCtrlEl.className = `w-full rounded px-1 py-0.5 text-center font-bold outline-none border cursor-pointer text-[10px] transition ${getInputActiveClass(isActive, 'sky')}`;
        }
        calculateDamage();
    }

    function onMonsterSelectChange(recalc = true) {
        const mSelect = getElement(MONSTER_DOM.monsterSelect);
        STATE.context.monsterName = mSelect ? mSelect.value : '';
        STATE.context.hitzoneManualOverride = false;
        syncHitzoneInputLock();
        const enrageEl = getElement('enrageMultiplier');
        const monster = getSelectedMonsterEntry();
        if (enrageEl) {
            const nextEnrage = monster ? sanitizeNumber(monster.enrageMult, 1.00, 0.80, 1.20) : 1.00;
            enrageEl.value = nextEnrage.toFixed(2);
            STATE.context.enrageMultiplier = nextEnrage;
        }
        populateMonsterPartSelect('', '', false);
        if (recalc) calculateDamage();
    }

    function refreshWeaponSpecificUI() {
        const wType = getElement('weaponType').value;
        const isSharp = SHARPNESS_WEAPONS.includes(wType);
        const isGL = wType === 'GL';
        const isLBG = wType === 'LBG';
        const isHBG = wType === 'HBG';
        const isBG = isLBG || isHBG;
        const isBow = wType === 'BOW';

        getElement('basicRow_baseElement')?.classList.toggle('hidden', isBG);
        getElement('basicRow_meleeSharp')?.classList.toggle('hidden', !isSharp);
        getElement('basicRow_glShelling')?.classList.toggle('hidden', !isGL);
        getElement('basicRow_bgAmmo')?.classList.toggle('hidden', !isBG);
        getElement('basicRow_bgRapid')?.classList.toggle('hidden', !isLBG);
        getElement('basicRow_bgChase')?.classList.toggle('hidden', !isLBG);
        getElement('basicRow_bowArrow')?.classList.toggle('hidden', !isBow);
        getElement('basicRow_bowCoating')?.classList.toggle('hidden', !isBow);

        getElement('section_motion')?.classList.toggle('hidden', isBG || isBow);
        getElement('section_bowgunAmmo')?.classList.toggle('hidden', !isBG);
        getElement('section_bowArrow')?.classList.toggle('hidden', !isBow);

        const buffRow = getElement('basicRow_meleeBuff');
        const buffRow2 = getElement('basicRow_meleeBuff2');
        const buffCfg = DB.weaponBuffs.weapons[wType];
        if (buffRow && buffCfg) {
            buffRow.classList.remove('hidden');
            const labelEl = getElement('weaponBuffLabel');
            if (labelEl) labelEl.textContent = buffCfg.label;
            const selEl = getElement('weaponBuffActive');
            if (selEl) {
                const prev = selEl.value;
                selEl.innerHTML = buffCfg.options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
                selEl.value = buffCfg.options.some(o => o.value === prev) ? prev : buffCfg.defaultVal;
            }
        } else if (buffRow) {
            buffRow.classList.add('hidden');
        }

        const buffCfg2 = buffCfg?.extraGroups?.[0] || null;
        if (buffRow2 && buffCfg2) {
            buffRow2.classList.remove('hidden');
            const labelEl2 = getElement('weaponBuffLabel2');
            if (labelEl2) labelEl2.textContent = buffCfg2.label;
            const selEl2 = getElement('weaponBuffActive2');
            if (selEl2) {
                const prev2 = selEl2.value;
                selEl2.innerHTML = buffCfg2.options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
                selEl2.value = buffCfg2.options.some(o => o.value === prev2) ? prev2 : buffCfg2.defaultVal;
            }
        } else if (buffRow2) {
            buffRow2.classList.add('hidden');
        }

        const wPresetEl = getElement('weaponPresetSelect');
        if (wPresetEl) {
            const list = appState.gameDB.weapons.filter(w => w.type === wType);
            const prev = wPresetEl.value;
            wPresetEl.innerHTML = `<option value="manual">직접 입력</option>` +
                list.map(w => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`).join('');
            const keep = prev === 'manual' || list.some(w => w.id === prev);
wPresetEl.value = keep ? prev : (list[0]?.id || 'manual');
if (!keep) applyWeaponPreset(false);
        }

        if (isGL) {
            onGunlanceShellChange(false);
        } else if (isBG) {
            syncBowgunAmmoSelectors();
        } else if (isBow) {
            syncBowArrowSelectors();
        } else {
            rebuildMotionSelect();
            applyMotionPreset(false);
        }
    }

    function applyWeaponPreset(recalc = true) {
        const wId = getElement('weaponPresetSelect')?.value;
        const w = appState.gameDB.weapons.find(x => x.id === wId);
        if (w) {
            if (getElement('weapon_atk')) getElement('weapon_atk').value = w.weapon_atk ?? 0;
            if (getElement('weapon_aff')) getElement('weapon_aff').value = w.weapon_aff ?? 0;
            if (getElement('weapon_elem')) getElement('weapon_elem').value = w.weapon_elem ?? 0;
            if (getElement('elementType') && w.elemType) {
                getElement('elementType').value = w.elemType;
                onElementTypeChange(false);
            }
            if (getElement('sharpness') && w.sharp && SHARPNESS_DATA[w.sharp]) {
                getElement('sharpness').value = w.sharp;
            }
        }
        if (recalc) calculateDamage();
    }

    function applyMotionPreset(recalc = true) {
        const wType = getElement('weaponType')?.value;
        const mId = getElement('motionPresetSelect')?.value;
        let m = null;
        if (wType === 'GL') {
            const glMotions = getGunlanceShellMotions(getElement('glShellType')?.value, getElement('glShellPower')?.value);
            m = glMotions.find(x => x.id === mId);
        } else {
            const csvMotion = getCsvMotion(wType, mId);
            const firstRow = csvMotion ? getActiveMotionRows(csvMotion, wType)[0] : null;
            m = getEchoMotion(wType, mId) || firstRow;
        }
        if (m) {
            if (getElement('phy_mv')) getElement('phy_mv').value = m.phy_mv;
            if (getElement('elem_mv')) getElement('elem_mv').value = m.elem_mv ?? 1.0;
        }
        syncMotionInputLock();
        syncMonsterHitzoneIfSelected();
        if (recalc) calculateDamage();
    }

    function onElementTypeChange(recalc = true) {
        const el = getElement('elementType');
        if (el) {
            const elemKey = el.value || 'fire';
            applyElementSelectStyle(el, elemKey, 'rounded px-1 py-0.5 text-center text-[10px] font-bold outline-none cursor-pointer transition');
            STATE.weapon.elementType = elemKey;
        }
        syncMonsterHitzoneIfSelected();
        if (recalc) calculateDamage();
    }

    function onSharpnessChange() {
    updateSharpnessSelectStyle();
    calculateDamage();
}

    function onBowgunModeChange() {
        syncBowgunAmmoSelectors();
        syncMonsterHitzoneIfSelected();
        calculateDamage();
    }

    function onBowgunAmmoChange(recalc = true) {
        syncBowgunAmmoSelectors();
        syncMonsterHitzoneIfSelected();
        if (recalc) calculateDamage();
    }

    function onBowArrowChange(recalc = true) {
        syncBowArrowSelectors();
        if (recalc) calculateDamage();
    }

    function onBowCoatingChange() {
        calculateDamage();
    }

    function updateDetailBadges() {
        const bgBadge = getElement('bgDetailModeBadge');
        const rapidOn = getElement('bgRapidFire')?.value === '1';
        const chaseOn = getElement('bgChaseShot')?.value === '1';
        if (bgBadge) {
            bgBadge.textContent = (rapidOn && chaseOn) ? '속사+체이스' : (rapidOn ? '속사' : (chaseOn ? '체이스샷' : '일반'));
        }
        const bowBadge = getElement('bowDetailBadge');
        if (bowBadge) {
            const charge = getSelectedBowArrowData().charge;
            bowBadge.textContent = charge === '0' ? '기본' : `${charge}차지`;
        }
    }

    // 발 = 발사 수, 히트 = 명중 횟수 (관통 탄은 1발이 여러 번 명중)
    function formatHitSummary(hitResults) {
        const shots = hitResults.reduce((sum, h) => sum + h.hits, 0);
        if (!hitResults.some(h => h.pierceCount)) return `${shots}발`;
        const total = hitResults.reduce((sum, h) => sum + h.hits * (h.pierceCount || 1), 0);
        return `${shots}발 · ${total}히트`;
    }

    // prefix: 'bg'(보우건) 또는 'bow'(활)
    function renderHitRows(prefix, hitResults) {
        const container = getElement(`${prefix}DetailRows`);
        if (!container) return;
        // 관통 탄은 1발 안의 히트를 배율 구간별로 보여준다
        const segmentRows = (h) => h.segments.map(seg => `
            <div class="sector-grid-row px-2.5 py-1.5" title="1히트 비회심 ${seg.nonCrit.toFixed(1)} / 회심 ${seg.crit.toFixed(1)}">
                <div class="font-semibold text-slate-900">${seg.from === seg.to ? seg.from : `${seg.from}~${seg.to}`}타</div>
                <div class="text-center font-mono leading-tight">
                    <div class="text-slate-800 font-bold">×${seg.mult.toFixed(2)}</div>
                    ${seg.elemMult !== 1 ? `<div class="text-[10px] text-sky-700 whitespace-nowrap">속성 ×${seg.elemMult.toFixed(2)}</div>` : ''}
                </div>
                <div class="text-center font-mono leading-tight">
                    <div class="text-slate-800 font-bold">${(seg.phy + seg.elem).toFixed(1)}</div>
                    ${seg.elem > 0 ? `<div class="text-[10px] text-mh-muted whitespace-nowrap">${seg.phy.toFixed(1)} + <span class="text-sky-700">${seg.elem.toFixed(1)}</span></div>` : ''}
                </div>
                <div class="text-right font-mono text-slate-900 font-bold">${((seg.phy + seg.elem) * seg.count).toFixed(1)}</div>
            </div>
        `).join('');
        container.innerHTML = hitResults.map(h => h.segments ? segmentRows(h) : `
            <div class="sector-grid-row px-2.5 py-1.5" title="1발 비회심 ${h.nonCrit.toFixed(1)} / 회심 ${h.crit.toFixed(1)}">
                <div class="font-semibold text-slate-900 leading-tight">
                    <div>${escapeHtml(h.label)}</div>
                </div>
                <div class="text-center font-mono leading-tight">
                    <div class="text-slate-800 font-bold">${escapeHtml(h.motionText)}</div>
                    ${h.elemText ? `<div class="text-[10px] text-sky-700">${escapeHtml(h.elemText)}</div>` : ''}
                </div>
                <div class="text-center font-mono text-slate-800 font-bold">${h.expected.toFixed(1)}</div>
                <div class="text-right font-mono leading-tight">
                    <div class="text-slate-900 font-bold">${(h.expected * h.hits).toFixed(1)}</div>
                    ${h.input
                        ? `${h.input.isTotal ? `<span class="text-[10px] text-mh-muted">×${h.hits} · 총 </span>` : ''}<input type="number" min="0" max="${h.input.max}" value="${h.input.value}" onchange="onMotionHitsInput(${h.input.index}, this.value)" aria-label="${escapeHtml(h.label)} 횟수" class="w-16 bg-white border border-mh-border text-slate-700 rounded px-1 py-1 text-center text-sm font-bold">`
                        : `<div class="text-[10px] text-mh-muted">×${h.hits}${prefix === 'motion' ? '히트' : '발'}</div>`}
                </div>
            </div>
        `).join('');
        const totalEl = getElement(`${prefix}DetailTotal`);
        if (totalEl) totalEl.textContent = hitResults.reduce((sum, h) => sum + h.expected * h.hits, 0).toFixed(1);
        const countEl = getElement(`${prefix}DetailHitCount`);
        if (countEl) countEl.textContent = prefix === 'motion'
            ? `${hitResults.reduce((sum, h) => sum + h.hits, 0)}히트`
            : formatHitSummary(hitResults);
        if (prefix !== 'motion') {
            const isPierce = hitResults.some(h => h.segments);
            const titles = isPierce ? ['히트', '배율', '1히트', '소계'] : ['타격', '모션 / 속성', '1발 기대값', '소계'];
            titles.forEach((title, i) => {
                const head = getElement(`${prefix}Head${i + 1}`);
                if (head) head.textContent = title;
            });
        }
    }

    function resetAllConditions() {
        initDefaultItemStates();
        if (getElement('weaponBuffActive')) getElement('weaponBuffActive').value = DB.weaponBuffs.weapons[getElement('weaponType')?.value]?.defaultVal ?? '0';
        if (getElement('weaponBuffActive2')) getElement('weaponBuffActive2').value = DB.weaponBuffs.weapons[getElement('weaponType')?.value]?.extraGroups?.[0]?.defaultVal ?? '0';
        if (getElement('bgRapidFire')) getElement('bgRapidFire').value = '0';
        if (getElement('bgChaseShot')) getElement('bgChaseShot').value = '0';
        if (getElement('bowCoating')) getElement('bowCoating').value = 'power';
        renderAllSectors();
        calculateDamage();
        showToast('모든 조건이 초기화되었습니다.');
    }

    function resetAllUptimes() {
        Object.values(STATE.skills).forEach(st => { st.uptime = 100; });
        if (getElement('weaponBuffUptime')) getElement('weaponBuffUptime').value = 100;
        if (getElement('weaponBuffUptime2')) getElement('weaponBuffUptime2').value = 100;
        if (getElement('bowCoatingUptime')) getElement('bowCoatingUptime').value = 100;
        renderAllSectors();
        calculateDamage();
        showToast('모든 업타임이 100%로 초기화되었습니다.');
    }

    function syncStateFromDOM() {
        STATE_FIELDS.forEach(f => {
            if (!f.dom) return;
            const raw = getElement(f.dom)?.value;
            let val;
            if (f.type === 'num') val = sanitizeNumber(raw, f.def, f.min, f.max);
            else if (f.type === 'int') val = Number(raw || f.def);
            else val = raw || f.def;
            STATE[f.sec][f.prop] = val;
        });

        const sharpKey = STATE.sharpness.key;
        STATE.sharpness.key = SHARPNESS_DATA[sharpKey] ? sharpKey : 'white';
        
    }

    function resolveSkillEffect(item, st, wType, ctx = {}) {
        const val = parseFloat(st?.val) || 0;
        const subVal = Math.round(parseFloat(st?.subVal) || 0);
        const uptime = (item.defaultUptime === null ? 100 : sanitizeNumber(st?.uptime, 100, 0, 100)) / 100;
        const eff = {
            atk_add: 0, atk_mult: 1, affinity_pct: 0, raw_affinity_pct: 0, uptime, elem_add: 0, elem_mult: 1,
            phy_dam_mult: 1, elem_dam_mult: 1, crit_mult: 0, elem_crit_mult: 0,
            displayLines: [], noteMsg: ''
        };

        if (val <= 0) return eff;

        let atk_add = 0, atk_mult = 1, affinity_pct = 0, elem_add = 0, elem_mult = 1;
        let phy_dam_mult = 1, elem_dam_mult = 1, crit_mult = 0, elem_crit_mult = 0;
        let activeRule = null;

        if (item.type === 'number') {
            activeRule = resolveCsvRuleForSkill(item, wType, 'input', '');
            const ir = activeRule?.inputRule || { formulas: [] };
            ir.formulas.forEach(f => {
                const computed = f.base + val * f.factor;
                if (f.stat === 'atk_add') atk_add += computed;
                else if (f.stat === 'elem_add') elem_add += computed;
                else if (f.stat === 'affinity_pct') affinity_pct += computed;
                else if (f.stat === 'atk_mult') atk_mult *= computed;
                else if (f.stat === 'elem_mult') elem_mult *= computed;
                else if (f.stat === 'phy_dam_mult') phy_dam_mult *= computed;
                else if (f.stat === 'elem_dam_mult') elem_dam_mult *= computed;
            });
        } else {
            const lvIdx = Math.min(item.levels.length - 1, Math.max(0, Math.round(val)));
            const lvObj = item.levels[lvIdx] || {};
            const condKey = lvObj.cond !== undefined ? lvObj.cond : String(lvIdx);
            const subCondKey = item.subOptionKeys?.[subVal] || '';
            activeRule = resolveCsvRuleForSkill(item, wType, condKey, subCondKey);

            if (activeRule) {
                atk_add = activeRule.atk_add;
                atk_mult = activeRule.atk_mult;
                affinity_pct = activeRule.affinity_pct;
                elem_add = activeRule.elem_add;
                elem_mult = activeRule.elem_mult;
                phy_dam_mult = activeRule.phy_dam_mult;
                elem_dam_mult = activeRule.elem_dam_mult;
                crit_mult = activeRule.crit_mult;
                elem_crit_mult = activeRule.elem_crit_mult;
            } else {
                atk_add = lvObj.atk_add || 0;
                atk_mult = lvObj.atk_mult || 1;
                affinity_pct = lvObj.affinity_pct || 0;
                elem_add = lvObj.elem_add || 0;
                elem_mult = lvObj.elem_mult || 1;
                phy_dam_mult = lvObj.phy_dam_mult || 1;
                elem_dam_mult = lvObj.elem_dam_mult || 1;
                crit_mult = lvObj.crit_mult || 0;
                elem_crit_mult = lvObj.elem_crit_mult || 0;
            }
        }

        const restrict = evaluateSkillRuleRestrictions(item, activeRule, {
            elemType: ctx.elemType,
            sharpKey: ctx.sharpKey,
            wType,
            ammoType: ctx.ammoType,
            isActive: val > 0,
            lvIdx: Math.round(val)
        });
        eff.noteMsg = restrict.noteMsg;
        if (restrict.blockAll) return eff;
        if (restrict.blockElemFlat) elem_add = 0;

        eff.atk_mult = 1 + (atk_mult - 1) * uptime;
        eff.atk_add = atk_add * uptime;
        eff.elem_mult = 1 + (elem_mult - 1) * uptime;
        eff.elem_add = elem_add * uptime;
        eff.phy_dam_mult = 1 + (phy_dam_mult - 1) * uptime;
        eff.elem_dam_mult = 1 + (elem_dam_mult - 1) * uptime;
        eff.affinity_pct = affinity_pct * uptime;
        eff.raw_affinity_pct = affinity_pct;
        eff.crit_mult = crit_mult > 1 ? crit_mult : 0;
        eff.elem_crit_mult = elem_crit_mult > 1 ? elem_crit_mult : 0;

        if (atk_mult !== 1) eff.displayLines.push({ text: `공격력 ×${atk_mult.toFixed(2)}`, cls: 'text-slate-800' });
        if (atk_add !== 0) eff.displayLines.push({ text: `공격력 ${atk_add > 0 ? '+' : ''}${atk_add}`, cls: 'text-slate-800' });
        if (elem_mult !== 1) eff.displayLines.push({ text: `속성치 ×${elem_mult.toFixed(2)}`, cls: 'text-sky-700' });
        if (elem_add !== 0) eff.displayLines.push({ text: `속성치 ${elem_add > 0 ? '+' : ''}${elem_add}`, cls: 'text-sky-700' });
        if (phy_dam_mult !== 1) eff.displayLines.push({ text: `물리 보정 ×${phy_dam_mult.toFixed(2)}`, cls: 'text-slate-800' });
        if (elem_dam_mult !== 1) eff.displayLines.push({ text: `속성 보정 ×${elem_dam_mult.toFixed(2)}`, cls: 'text-sky-700' });
        if (crit_mult > 1) eff.displayLines.push({ text: `회심 배율 ×${crit_mult.toFixed(2)}`, cls: 'text-amber-800' });
        if (elem_crit_mult > 1) eff.displayLines.push({ text: `속성 회심 ×${elem_crit_mult.toFixed(2)}`, cls: 'text-sky-700' });
        if (affinity_pct !== 0) eff.displayLines.push({ text: `회심률 ${affinity_pct > 0 ? '+' : ''}${affinity_pct}%`, cls: 'text-amber-800' });

        return eff;
    }

    function calcExpectedAffinity(baseAff, conditionalItems) {
        const clamp = (v) => Math.max(-100, Math.min(100, v));
        let dist = new Map();
        dist.set(baseAff, 1);

        for (const item of conditionalItems) {
            if (!item.aff || item.prob <= 0) continue;
            const next = new Map();
            if (item.prob >= 1) {
                for (const [val, p] of dist.entries()) {
                    const k = clamp(val + item.aff);
                    next.set(k, (next.get(k) || 0) + p);
                }
            } else {
                const pOn = item.prob;
                const pOff = 1 - pOn;
                for (const [val, p] of dist.entries()) {
                    const kOff = clamp(val);
                    const kOn = clamp(val + item.aff);
                    next.set(kOff, (next.get(kOff) || 0) + p * pOff);
                    next.set(kOn, (next.get(kOn) || 0) + p * pOn);
                }
            }
            dist = next;
        }

        let expected = 0;
        for (const [val, p] of dist.entries()) {
            expected += clamp(val) * p;
        }
        return expected;
    }

    function getShellHitsKey(shellType, shellPower, motionId) {
        return `${shellType}|${shellPower}|${motionId}`;
    }

    // hits_max가 있는 포격만 조절 가능. 다른 모션을 고르면 CSV 기본값(hits)으로 되돌린다.
    function resolveShellHits(motion) {
        const base = motion.hits || 1;
        const input = getElement('glShellHits');
        if (!input || !motion.hitsMax) return base;
        const key = getShellHitsKey(STATE.context.glShellType, STATE.context.glShellPower, motion.id);
        if (input.dataset.key !== key) {
            input.dataset.key = key;
            input.value = base;
        }
        input.max = motion.hitsMax;
        const hits = Math.round(sanitizeNumber(input.value, base, 1, motion.hitsMax));
        if (input.value !== '') input.value = hits;
        STATE.context.glShellHits = hits;
        if (getElement('glHitsBase')) getElement('glHitsBase').textContent = `기본 ${base}`;
        if (getElement('glHitsMax')) getElement('glHitsMax').textContent = `최대 ${motion.hitsMax}`;
        return hits;
    }

    function calculateDamage() {
        rebuildMotionSelect();
        syncStateFromDOM();

        const wType = STATE.weapon.type;
        const isSharp = SHARPNESS_WEAPONS.includes(wType);
        const isBG = wType === 'LBG' || wType === 'HBG';
        const isGL = wType === 'GL';
        const isBow = wType === 'BOW';

        let glShellMotion = null;
        if (isGL && STATE.context.motionPreset !== 'manual') {
            const glMotions = getGunlanceShellMotions(STATE.context.glShellType, STATE.context.glShellPower);
            glShellMotion = glMotions.find(x => x.id === STATE.context.motionPreset) || null;
        }

        const echoMotion = getEchoMotion(wType, STATE.context.motionPreset);

        const weapon_atk = STATE.weapon.weapon_atk;
        const weapon_elem = isBG
            ? (getSelectedBowgunAmmoData().elemVal || 0)
            : ((glShellMotion || echoMotion) ? ((glShellMotion || echoMotion).elemVal || 0) : STATE.weapon.weapon_elem);
        const weapon_aff = STATE.weapon.weapon_aff;
        const elemType = isBG
            ? (getSelectedBowgunAmmoData().forceElemType || STATE.weapon.elementType)
            : (glShellMotion?.elemType || STATE.weapon.elementType);

        const sharpKey = STATE.sharpness.key;
        const sharpObj = SHARPNESS_DATA[sharpKey] || SHARPNESS_DATA.white;
        const phy_sharp_mult = isSharp ? sharpObj.phy_dam_mult : 1;
        const elem_sharp_mult = isSharp ? sharpObj.elem_dam_mult : 1;
        let phy_dam_mult = 1;
        let elem_dam_mult = 1;

        if (getElement('sharpRawVal')) getElement('sharpRawVal').textContent = `물리 보정 ×${phy_sharp_mult.toFixed(2)}`;
        if (getElement('sharpElemVal')) getElement('sharpElemVal').textContent = `속성 보정 ×${elem_sharp_mult.toFixed(2)}`;

        if (getElement('basicRawVal1')) getElement('basicRawVal1').textContent = `공격력 ${weapon_atk}`;
        if (getElement('basicElemVal1')) getElement('basicElemVal1').textContent = `속성치 ${weapon_elem}`;

        let atk_add = 0, atk_mult = 1, elem_add = 0, elem_mult = 1;

        const buffCfg = DB.weaponBuffs.weapons[wType];
        if (buffCfg) {
            const applyBuffCfg = (cfg, value, uptime, v1Id, v2Id) => {
                const picked = cfg.options.find(o => o.value === value) || cfg.options[0];
const ammo = String(STATE.context.bgAmmoType || '').replace(/_ammo$/, '');
const opt = picked.ammoReq && !picked.ammoReq.includes(ammo)
    ? { label: '탄종 미충족', atk_add: 0, atk_mult: 1, elem_mult: 1, phy_dam_mult: 1, elem_dam_mult: 1 }
    : picked;
                const up = uptime / 100;
                atk_add += (opt.atk_add || 0) * up;
                atk_mult *= 1 + ((opt.atk_mult || 1) - 1) * up;
                elem_mult *= 1 + ((opt.elem_mult || 1) - 1) * up;
                phy_dam_mult *= 1 + ((opt.phy_dam_mult || 1) - 1) * up;
                elem_dam_mult *= 1 + ((opt.elem_dam_mult || 1) - 1) * up;

                const v1El = getElement(v1Id);
                const v2El = getElement(v2Id);
                if (v1El) v1El.textContent = opt.atk_add ? `공격력 +${opt.atk_add}` : (opt.phy_dam_mult !== 1 ? `물리 보정 ×${opt.phy_dam_mult.toFixed(2)}` : (opt.atk_mult !== 1 ? `공격력 ×${opt.atk_mult.toFixed(2)}` : opt.label));
                if (v2El) {
                    const hasElem = (opt.elem_mult && opt.elem_mult !== 1) || (opt.elem_dam_mult && opt.elem_dam_mult !== 1);
                    v2El.classList.toggle('hidden', !hasElem);
                    if (hasElem) v2El.textContent = opt.elem_dam_mult !== 1 ? `속성 보정 ×${opt.elem_dam_mult.toFixed(2)}` : `속성치 ×${opt.elem_mult.toFixed(2)}`;
                }
            };
            applyBuffCfg(buffCfg, STATE.weaponBuff.value, STATE.weaponBuff.uptime, 'weaponBuffVal1', 'weaponBuffVal2');
            if (buffCfg.extraGroups?.[0]) {
                applyBuffCfg(buffCfg.extraGroups[0], STATE.weaponBuff.value2, STATE.weaponBuff.uptime2, 'weaponBuff2Val1', 'weaponBuff2Val2');
            }
        }

        if (isBow) {
            const coat = DB.weaponBuffs.bowCoating[STATE.weaponBuff.bowCoating] || DB.weaponBuffs.bowCoating.none;
            const up = STATE.weaponBuff.bowCoatingUptime / 100;
            phy_dam_mult *= (1 + (coat.phy_dam_mult - 1) * up);
            if (getElement('bowCoatingVal1')) getElement('bowCoatingVal1').textContent = `물리 보정 ×${coat.phy_dam_mult.toFixed(2)}`;
        }

        let skillAff = 0;
        let alwaysAff = weapon_aff;
        const conditionalAffList = [];
        let critBaseMult = 1.25;
        let critElemBaseMult = 1.00;

        const restrictCtx = {
            elemType,
            sharpKey,
            ammoType: STATE.context.bgAmmoType
        };

        appState.gameDB.skills.forEach(item => {
            if (!isSkillAvailableForWeapon(item, wType)) return;
            const st = appState.itemStates[item.id];
            const eff = resolveSkillEffect(item, st, wType, restrictCtx);

            atk_add += eff.atk_add;
            atk_mult *= eff.atk_mult;
            skillAff += eff.affinity_pct;
            if (eff.raw_affinity_pct !== 0) {
                if (eff.uptime >= 1) {
                    alwaysAff += eff.raw_affinity_pct;
                } else if (eff.uptime > 0) {
                    conditionalAffList.push({ aff: eff.raw_affinity_pct, prob: eff.uptime });
                }
            }
            elem_add += eff.elem_add;
            elem_mult *= eff.elem_mult;
            phy_dam_mult *= eff.phy_dam_mult;
            elem_dam_mult *= eff.elem_dam_mult;
            if (eff.crit_mult > 1) critBaseMult = Math.max(critBaseMult, eff.crit_mult);
            if (eff.elem_crit_mult > 1) critElemBaseMult = Math.max(critElemBaseMult, eff.elem_crit_mult);

            const valEl = getElement(`valDisplay_${item.id}`);
            if (valEl) {
                if (eff.noteMsg && eff.displayLines.length === 0) {
                    valEl.innerHTML = `<span class="text-[10px] text-amber-700 font-semibold">${escapeHtml(eff.noteMsg)}</span>`;
                } else if (eff.displayLines.length > 0) {
                    valEl.innerHTML = eff.displayLines.map(l => `<span class="${l.cls} font-semibold whitespace-nowrap">${escapeHtml(l.text)}</span>`).join('');
                } else {
                    valEl.innerHTML = `<span class="text-mh-muted">-</span>`;
                }
            }
        });

        const total_atk = weapon_atk * atk_mult + atk_add;
        const isBowgunElemAmmo = isBG && ['flaming_ammo', 'water_ammo', 'thunder_ammo', 'freeze_ammo', 'dragon_ammo'].includes(STATE.context.bgAmmoType);
        const total_elem = weapon_elem > 0
            ? (isBowgunElemAmmo
                ? ((total_atk / 100) * weapon_elem * elem_mult + elem_add)
                : (weapon_elem * elem_mult + elem_add))
            : 0;

        const rawTotalAff = weapon_aff + skillAff;
        const cappedAff = calcExpectedAffinity(alwaysAff, conditionalAffList);

        let phy_mv = STATE.context.phy_mv;
        let elem_mv = STATE.context.elem_mv;
        let ignorePhyHz = false;
        let ignoreCrit = Boolean(glShellMotion) || Boolean(echoMotion?.ignoreCrit);
        if (isBG) {
            const bgData = getSelectedBowgunAmmoData();
            phy_mv = bgData.phy_mv;
            elem_mv = bgData.elem_mv;
            ignorePhyHz = bgData.ignorePhyHz;
            ignoreCrit = Boolean(bgData.ignoreCrit);
        } else if (isBow) {
            const bowData = getSelectedBowArrowData();
            phy_mv = bowData.phy_mv;
            elem_mv = bowData.elem_mv;
        } else {
            if (echoMotion) {
                phy_mv = echoMotion.phy_mv;
                elem_mv = 1;
            }
            if (glShellMotion) {
                phy_mv = glShellMotion.phy_mv;
                elem_mv = glShellMotion.elem_mv ?? 1.0;
                ignorePhyHz = Boolean(glShellMotion.ignorePhyHz);
            }
            if (getElement('motionRawDisplay')) getElement('motionRawDisplay').textContent = `모션 ×${(phy_mv / 100).toFixed(2)}`;
            if (getElement('motionElemDisplay')) getElement('motionElemDisplay').textContent = `속성 ×${elem_mv.toFixed(1)}`;
        }

        const phy_hz = ignorePhyHz ? 100 : STATE.context.phy_hz;
        const elem_hz = STATE.context.elem_hz;
        const enrageMult = STATE.context.enrageMultiplier;
        if (getElement('enrageMultDisplay')) getElement('enrageMultDisplay').textContent = `대미지 ×${enrageMult.toFixed(2)}`;

        const isNegative = cappedAff < 0;
        const isZero = cappedAff === 0;
        const critRate = Math.abs(cappedAff) / 100;
        const effectiveCritMult = (ignoreCrit || isZero) ? 1 : (isNegative ? 0.75 : critBaseMult);
        const effectiveCritElemMult = (ignoreCrit || isZero || isNegative) ? 1 : critElemBaseMult;
        const expectedCritMult = 1 + (effectiveCritMult - 1) * critRate;
        const expectedElemCritMult = 1 + (effectiveCritElemMult - 1) * critRate;

        if (getElement('critBaseMultDisplay')) getElement('critBaseMultDisplay').textContent =
            `${isNegative ? '역회심' : '회심'} 보정 ×${effectiveCritMult.toFixed(2)}`;

        // [수렵피리 향주파] 식에 물리·속성 보정이 없고, ignore_sharp면 예리도도 적용하지 않는다.
        const physBaseMod = echoMotion ? (echoMotion.ignoreSharp ? 1 : phy_sharp_mult) : phy_sharp_mult * phy_dam_mult;
        const elemBaseMod = echoMotion ? (echoMotion.ignoreSharp ? 1 : elem_sharp_mult) : elem_sharp_mult * elem_dam_mult;
        const physExpectedMod = glShellMotion ? 1 : (physBaseMod * expectedCritMult);
        const elemExpectedMod = glShellMotion ? 1 : (elemBaseMod * expectedElemCritMult);

        const physValue = glShellMotion ? total_atk : (total_atk * physExpectedMod);
        const elemValue = glShellMotion ? (total_elem / 10) : ((total_elem / 10) * elemExpectedMod);

        let nonCritPhyDam = 0;
        let nonCritElemDam = 0;
        if (glShellMotion) {
            // [건랜스 포격]
            nonCritPhyDam = (total_atk / 100) * phy_mv * enrageMult;
            nonCritElemDam = (total_elem / 10) * (elem_hz / 100) * enrageMult;
        } else {
            // [기본 & 보우건 & 활]
            nonCritPhyDam = total_atk * physBaseMod * (phy_mv / 100) * (phy_hz / 100) * enrageMult;
            nonCritElemDam = (total_elem / 10) * elemBaseMod * elem_mv * (elem_hz / 100) * enrageMult;
        }
        let nonCritTotal = nonCritPhyDam + nonCritElemDam;

        const critPhyDam = ignoreCrit ? nonCritPhyDam : nonCritPhyDam * effectiveCritMult;
        const critElemDam = ignoreCrit ? nonCritElemDam : nonCritElemDam * effectiveCritElemMult;
        let critTotal = critPhyDam + critElemDam;

        let phy_dam = ignoreCrit ? nonCritPhyDam : nonCritPhyDam * expectedCritMult;
        let elem_dam = ignoreCrit ? nonCritElemDam : nonCritElemDam * expectedElemCritMult;
        let expectedTotal = phy_dam + elem_dam;

        // [보우건] 타격마다 모션·속성치·육질·회심 여부가 다르므로 따로 계산해 (1발 대미지 × 발수)를 합산한다.
        let hitSummary = '';
        updateDetailBadges();
        if (isBG || isBow) {
            const shotData = isBG ? getSelectedBowgunAmmoData() : getSelectedBowArrowData();
            const parts = shotData.parts || [{ ...shotData, label: isBG ? '명중' : shotData.label }];
            const hitResults = parts.map(p => {
                // 보우건은 탄의 속성치, 활은 무기 속성치 × 타격별 속성 배율
                const elemVal = p.elemVal || 0;
                const partElem = isBow ? total_elem : (elemVal > 0
                    ? (isBowgunElemAmmo ? (total_atk / 100) * elemVal * elem_mult + elem_add : elemVal * elem_mult + elem_add)
                    : 0);
                const partElemMv = isBow ? (p.elem_mv || 0) : (elemVal > 0 ? 1 : 0);
                const noCrit = Boolean(p.ignoreCrit);
                // 상시 값(critMult)은 첫 타격의 회심 무시 여부와 상관없이 다시 구한다.
                const critMult = noCrit || isZero ? 1 : (isNegative ? 0.75 : critBaseMult);
                const critElemMult = noCrit || isZero || isNegative ? 1 : critElemBaseMult;

                const phy = total_atk * physBaseMod * (p.phy_mv / 100) * (getPartPhysicalHitzone(p) / 100) * enrageMult;
                const elem = (partElem / 10) * elemBaseMod * partElemMv * (elem_hz / 100) * enrageMult;
                // 관통: 탄 1발이 여러 번 명중. 물리는 타수별 감소, 속성은 매 타 그대로
                const pierce = isBG
                    ? getPierceInfo(p.pierceType, STATE.context.bgPierceHits)
                    : getPierceInfo(p.pierceType, STATE.context.bowPierceHits, BOW_PIERCE_RULES);
                const shotPhy = phy * pierce.phySum;
                const shotElem = elem * pierce.elemSum;
                const expPhy = shotPhy * (1 + (critMult - 1) * critRate);
                const expElem = shotElem * (1 + (critElemMult - 1) * critRate);
                return {
                    label: p.label, hits: p.hits ?? 1,
                    motionText: isBow ? String(p.phy_mv) : `${p.phy_mv}%`,
                    elemText: isBow ? `속성 ×${partElemMv.toFixed(2)}` : (elemVal > 0 ? `속성 ${elemVal}` : ''),
                    pierceCount: pierce.active ? pierce.count : 0,
                    segments: pierce.segments && pierce.segments.map(seg => {
                        const segPhy = phy * seg.mult * (1 + (critMult - 1) * critRate);
                        const segElem = elem * seg.elemMult * (1 + (critElemMult - 1) * critRate);
                        return {
                            ...seg, count: seg.to - seg.from + 1,
                            phy: segPhy, elem: segElem,
                            nonCrit: phy * seg.mult + elem * seg.elemMult,
                            crit: phy * seg.mult * critMult + elem * seg.elemMult * critElemMult
                        };
                    }),
                    nonCrit: shotPhy + shotElem,
                    crit: shotPhy * critMult + shotElem * critElemMult,
                    expPhy, expElem, expected: expPhy + expElem
                };
            });
            const sumHits = (key) => hitResults.reduce((sum, h) => sum + h[key] * h.hits, 0);
            phy_dam = sumHits('expPhy');
            elem_dam = sumHits('expElem');
            expectedTotal = phy_dam + elem_dam;
            nonCritTotal = sumHits('nonCrit');
            critTotal = sumHits('crit');
            hitSummary = formatHitSummary(hitResults);
            renderHitRows(isBG ? 'bg' : 'bow', hitResults);

            if (isBow) {
                const pierceType = parts.map(p => p.pierceType).find(t => BOW_PIERCE_RULES[t]);
                getElement('bowPierceRow')?.classList.toggle('hidden', !pierceType);
                const maxHits = BOW_PIERCE_RULES[pierceType]?.maxHits;
                if (getElement('bowPierceNote')) getElement('bowPierceNote').textContent = maxHits ? `최대 ${maxHits}타` : '1발당';
            }

            if (isBG) {
                const pierceType = parts.map(p => p.pierceType).find(t => PIERCE_RULES[t]);
                getElement('bgPierceRow')?.classList.toggle('hidden', !pierceType);
                const maxHits = PIERCE_RULES[pierceType]?.maxHits;
                if (getElement('bgPierceNote')) getElement('bgPierceNote').textContent = maxHits ? `최대 ${maxHits}타` : '1발당';
            }
        }
        const csvMotion = (isBG || isBow) ? null : getCsvMotion(wType, STATE.context.motionPreset);
        const isManual = !isBG && !isBow && STATE.context.motionPreset === 'manual';

        // 직접 입력: 발사·히트 수만큼 합산
        if (isManual) {
            const manualHits = resolveShellHits({ id: 'manual', hits: 1, hitsMax: 100 });
            if (manualHits > 1) hitSummary = `1히트 ${expectedTotal.toFixed(1)} × ${manualHits}히트`;
            phy_dam *= manualHits;
            elem_dam *= manualHits;
            expectedTotal *= manualHits;
            nonCritTotal *= manualHits;
            critTotal *= manualHits;
        }

        // [motion.csv] 타격마다 따로 계산해 합산한다.
        const simpleRows = csvMotion ? getActiveMotionRows(csvMotion, wType) : [];
        const showDetail = simpleRows.length > 0 && !isSimpleMotion(simpleRows);
        if (csvMotion) {
            const hitsKey = `${wType}|${csvMotion.id}`;
            if (STATE.context.motionHitsKey !== hitsKey) {
                STATE.context.motionHitsKey = hitsKey;
                STATE.context.motionHits = {};
            }
            const shells = getGunlanceShellMotions(STATE.context.glShellType, STATE.context.glShellPower);
            const phialType = STATE.weaponBuff.value;
            // 방패: 속성 강화 (병폭발 전용 보정 = 공통 보정 × 병 종류별 보정)
            const shield = buffCfg?.extraGroups?.[0]?.options.find(o => o.value === STATE.weaponBuff.value2);
            const shieldMult = (key) => shield
                ? 1 + ((shield.phy_dam_mult || 1) * (shield[key] || 1) - 1) * (STATE.weaponBuff.uptime2 / 100)
                : 1;
            const weaponDmgType = getWeaponPhysicalDamageType(wType);
            const monsterHz = getSelectedMonsterEntry()?.parts?.[STATE.context.partName]?.[STATE.context.monsterState];
            const elemFrom = (val) => val > 0 ? val * elem_mult + elem_add : 0;

            const hitResults = [];
            simpleRows.forEach(r => {
                let phy = 0, elem = 0, noCrit = r.ignoreCrit, baseHits = r.hits ?? 1, hitsMax = r.hitsMax;
                let motionText = '', elemText = '';
                const atk = total_atk * r.atkMult;

                if (r.shellId) {
                    const shell = shells.find(x => x.id === r.shellId);
                    if (!shell) return;
                    const shellHz = (monsterHz && !STATE.context.hitzoneManualOverride)
                        ? sanitizeNumber(monsterHz[shell.elemType], 0, 0, 200) : elem_hz;
                    phy = atk * (shell.phy_mv / 100) * enrageMult;
                    elem = (elemFrom(shell.elemVal) / 10) * (shellHz / 100) * enrageMult;
                    noCrit = true;
                    baseHits = r.hits ?? shell.hits ?? 1;
                    hitsMax = r.hitsMax ?? shell.hitsMax;
                    motionText = `${shell.phy_mv}%`;
                    elemText = `속성치 ${shell.elemVal}`;
                } else if (r.phialId) {
                    const mv = CB_PHIAL_TABLE[r.phialId]?.[phialType] ?? 0;
                    noCrit = true;
                    if (phialType === 'element') {
                        elem = (total_elem / 10) * mv * shieldMult('elemPhialMult') * (elem_hz / 100) * enrageMult;
                        motionText = `강속성 ×${mv}`;
                    } else {
                        phy = atk * mv * shieldMult('impactMult') * enrageMult;
                        motionText = `유탄 ×${mv}`;
                    }
                } else {
                    const physMod = (r.ignoreSharp ? 1 : phy_sharp_mult) * phy_dam_mult;
                    const elemMod = (r.ignoreSharp ? 1 : elem_sharp_mult) * elem_dam_mult;
                    const hz = getPartPhysicalHitzone({ ignorePhyHz: r.ignorePhyHz, dmgType: r.dmgType || weaponDmgType });
                    phy = atk * physMod * (r.phy_mv / 100) * (hz / 100) * enrageMult;
                    elem = (total_elem / 10) * elemMod * r.elem_mv * (elem_hz / 100) * enrageMult;
                    motionText = `${r.phy_mv}%`;
                    elemText = `속성 ×${r.elem_mv}`;
                }

                const critMult = noCrit || isZero ? 1 : (isNegative ? 0.75 : critBaseMult);
                const critElemMult = noCrit || isZero || isNegative ? 1 : critElemBaseMult;
                const hits = hitsMax ? Math.min(hitsMax, STATE.context.motionHits[r.index] ?? baseHits) : baseHits;
                const make = (phyMult) => {
                    const p = phy * phyMult;
                    const expPhy = p * (1 + (critMult - 1) * critRate);
                    const expElem = elem * (1 + (critElemMult - 1) * critRate);
                    return { expPhy, expElem, expected: expPhy + expElem, nonCrit: p + elem, crit: p * critMult + elem * critElemMult };
                };
                const label = r.label || (r.order ? `${r.order}타` : '명중');
                const input = hitsMax ? { index: r.index, max: hitsMax, value: hits } : null;

                if (r.hitMults.length && hits > 0) {
                    // 히트가 쌓일수록 달라지는 배율(물리): 같은 배율끼리 묶어서 표시
                    const groups = [];
                    for (let i = 0; i < hits; i++) {
                        const mult = r.hitMults[Math.min(i, r.hitMults.length - 1)];
                        const last = groups[groups.length - 1];
                        if (last && last.mult === mult) last.hits++;
                        else groups.push({ mult, hits: 1, from: i + 1 });
                    }
                    groups.forEach((g, i) => hitResults.push({
                        ...make(g.mult), hits: g.hits,
                        label: `${label} · ${g.hits > 1 ? `${g.from}~${g.from + g.hits - 1}` : g.from}히트`,
                        motionText, elemText: `물리 ×${g.mult}`, input: i === 0 && input ? { ...input, isTotal: true } : null
                    }));
                } else {
                    hitResults.push({ ...make(1), hits, label, motionText, elemText, input });
                }
            });

            const sumHits = (key) => hitResults.reduce((sum, h) => sum + h[key] * h.hits, 0);
            phy_dam = sumHits('expPhy');
            elem_dam = sumHits('expElem');
            expectedTotal = phy_dam + elem_dam;
            nonCritTotal = sumHits('nonCrit');
            critTotal = sumHits('crit');
            const totalHits = hitResults.reduce((sum, h) => sum + h.hits, 0);
            hitSummary = showDetail || totalHits !== 1
                ? (showDetail ? `${totalHits}히트 합계` : `1히트 ${(expectedTotal / totalHits).toFixed(1)} × ${totalHits}히트`)
                : '';
            if (showDetail) renderHitRows('motion', hitResults);
        }
        getElement('section_motionDetail')?.classList.toggle('hidden', !showDetail);
        ['phy_mv', 'elem_mv'].forEach(id => getElement(id)?.closest('.sector-grid-row')?.classList.toggle('hidden', showDetail));

        // [건랜스 포격] CSV 값은 1히트 기준이므로 히트 수만큼 합산한다.
        if (glShellMotion) {
            const shellHits = resolveShellHits(glShellMotion);
            hitSummary = `1히트 ${expectedTotal.toFixed(1)} × ${shellHits}히트`;
            phy_dam *= shellHits;
            elem_dam *= shellHits;
            expectedTotal *= shellHits;
            nonCritTotal *= shellHits;
            critTotal *= shellHits;
        }
        const showHitsRow = Boolean(glShellMotion?.hitsMax) || isManual;
        getElement('glHitsRow')?.classList.toggle('hidden', !showHitsRow);
        if (!showHitsRow && getElement('glShellHits')) getElement('glShellHits').dataset.key = '';
        if (getElement('expectedHitNote')) {
            getElement('expectedHitNote').textContent = (isBG || isBow) ? `${hitSummary} 합계` : hitSummary;
        }

        if (getElement('expectedTotalDamage')) getElement('expectedTotalDamage').textContent = expectedTotal.toFixed(1);
        if (getElement('expectedPhysDamage')) getElement('expectedPhysDamage').textContent = phy_dam.toFixed(1);
        if (getElement('expectedElemDamage')) getElement('expectedElemDamage').textContent = elem_dam.toFixed(1);
        if (getElement('normalTotalDamage')) getElement('normalTotalDamage').textContent = nonCritTotal.toFixed(1);
        if (getElement('critTotalDamage')) getElement('critTotalDamage').textContent = critTotal.toFixed(1);

        if (getElement('efrValue')) getElement('efrValue').textContent = total_atk.toFixed(1);
        if (getElement('rawFormulaDetail')) getElement('rawFormulaDetail').textContent = `${weapon_atk} ×${atk_mult.toFixed(2)} +${atk_add.toFixed(1)}`;
        if (getElement('physValueDisplay')) getElement('physValueDisplay').textContent = physValue.toFixed(1);
        if (getElement('physModDetail')) getElement('physModDetail').textContent = glShellMotion ? '총 공격력 ×1.000' : `총 공격력 ×${physExpectedMod.toFixed(3)}`;

        if (getElement('efeValue')) getElement('efeValue').textContent = total_elem.toFixed(1);
        if (getElement('elemFormulaDetail')) getElement('elemFormulaDetail').textContent = `${weapon_elem} ×${elem_mult.toFixed(2)} +${elem_add.toFixed(1)}`;
        if (getElement('elemValueDisplay')) getElement('elemValueDisplay').textContent = elemValue.toFixed(1);
        if (getElement('elemModDetail')) getElement('elemModDetail').textContent = glShellMotion ? '(총 속성치/10) ×1.000' : `(총 속성치/10) ×${elemExpectedMod.toFixed(3)}`;

        if (getElement('finalAffinityValue')) getElement('finalAffinityValue').textContent = `${Number(cappedAff.toFixed(1))}%`;
        if (getElement('rawAffinityNote')) getElement('rawAffinityNote').textContent = rawTotalAff > 100 ? `(실제 ${rawTotalAff}%)` : '(상한 100%)';
        if (getElement('affinityBreakdownText')) getElement('affinityBreakdownText').textContent = `기본 ${weapon_aff}% + 스킬 ${skillAff >= 0 ? '+' : ''}${Math.round(skillAff)}%`;
        if (getElement('affinityProgressBar')) getElement('affinityProgressBar').style.width = `${Math.max(0, Math.min(100, cappedAff))}%`;

        appState.lastCalculatedResult = {
            expectedTotal, phy_dam, elem_dam, nonCritTotal, critTotal,
            total_atk, total_elem, phy_dam_mult: physExpectedMod, elem_dam_mult: elemExpectedMod,
            physValue, elemValue, cappedAff,
            weaponType: wType,
            weaponName: getElement('weaponPresetSelect')?.selectedOptions?.[0]?.textContent || '수동'
        };

        scheduleAutoSaveState();
    }

    const STATE_FIELDS = [
        { snap: 'weaponType', sec: 'weapon', prop: 'type', dom: 'weaponType', type: 'str', def: 'GS' },
        { snap: 'weaponPreset', sec: 'weapon', prop: 'presetId', dom: 'weaponPresetSelect', type: 'str', def: '' },
        { snap: 'weapon_atk', sec: 'weapon', prop: 'weapon_atk', dom: 'weapon_atk', type: 'num', def: 0, min: 0, max: 2000 },
        { snap: 'weapon_elem', sec: 'weapon', prop: 'weapon_elem', dom: 'weapon_elem', type: 'num', def: 0, min: 0, max: 2000 },
        { snap: 'elementType', sec: 'weapon', prop: 'elementType', dom: 'elementType', type: 'str', def: 'fire' },
        { snap: 'weapon_aff', sec: 'weapon', prop: 'weapon_aff', dom: 'weapon_aff', type: 'num', def: 0, min: -100, max: 100 },
        { snap: 'sharpness', sec: 'sharpness', prop: 'key', dom: 'sharpness', type: 'str', def: 'white' },
        { snap: 'weaponBuff', sec: 'weaponBuff', prop: 'value', dom: 'weaponBuffActive', type: 'str', def: '0' },
        { snap: 'weaponBuffUptime', sec: 'weaponBuff', prop: 'uptime', dom: 'weaponBuffUptime', type: 'num', def: 100, min: 0, max: 100 },
        { snap: 'weaponBuff2', sec: 'weaponBuff', prop: 'value2', dom: 'weaponBuffActive2', type: 'str', def: '0' },
        { snap: 'weaponBuffUptime2', sec: 'weaponBuff', prop: 'uptime2', dom: 'weaponBuffUptime2', type: 'num', def: 100, min: 0, max: 100 },
        { snap: 'bgRapidFire', sec: 'weaponBuff', prop: 'bgRapidFire', dom: 'bgRapidFire', type: 'int', def: 0 },
        { snap: 'bgChaseShot', sec: 'weaponBuff', prop: 'bgChaseShot', dom: 'bgChaseShot', type: 'int', def: 0 },
        { snap: 'bowCoating', sec: 'weaponBuff', prop: 'bowCoating', dom: 'bowCoating', type: 'str', def: 'power' },
        { snap: 'bowCoatingUptime', sec: 'weaponBuff', prop: 'bowCoatingUptime', dom: 'bowCoatingUptime', type: 'num', def: 100, min: 0, max: 100 },
        { snap: 'enrageMultiplier', sec: 'context', prop: 'enrageMultiplier', dom: 'enrageMultiplier', type: 'num', def: 1.00, min: 0.80, max: 1.20 },
        { snap: 'phy_hz', sec: 'context', prop: 'phy_hz', dom: 'phy_hz', type: 'num', def: 0, min: 0, max: 200 },
        { snap: 'elem_hz', sec: 'context', prop: 'elem_hz', dom: 'elem_hz', type: 'num', def: 0, min: 0, max: 200 },
        { snap: 'motionPreset', sec: 'context', prop: 'motionPreset', dom: 'motionPresetSelect', type: 'str', def: 'manual' },
        { snap: 'phy_mv', sec: 'context', prop: 'phy_mv', dom: 'phy_mv', type: 'num', def: 0, min: 0, max: 1000 },
        { snap: 'elem_mv', sec: 'context', prop: 'elem_mv', dom: 'elem_mv', type: 'num', def: 0, min: 0, max: 10 },
        { snap: 'glShellType', sec: 'context', prop: 'glShellType', dom: 'glShellType', type: 'str', def: 'normal' },
        { snap: 'glShellPower', sec: 'context', prop: 'glShellPower', dom: 'glShellPower', type: 'str', def: 'normal' },
        { snap: 'glShellHits', sec: 'context', prop: 'glShellHits', dom: 'glShellHits', type: 'num', def: 1, min: 1, max: 100 },
        { snap: 'bgAmmoType', sec: 'context', prop: 'bgAmmoType', dom: 'bgAmmoType', type: 'str', def: '' },
        { snap: 'bgAmmoLevel', sec: 'context', prop: 'bgAmmoLevel', dom: 'bgAmmoLevel', type: 'str', def: '' },
        { snap: 'bgPierceHits', sec: 'context', prop: 'bgPierceHits', dom: 'bgPierceHits', type: 'num', def: 1, min: 1, max: 30 },
        { snap: 'bowPierceHits', sec: 'context', prop: 'bowPierceHits', dom: 'bowPierceHits', type: 'num', def: 1, min: 1, max: 30 },
        { snap: 'bowArrowType', sec: 'context', prop: 'bowArrowType', dom: 'bowArrowType', type: 'str', def: '' },
        { snap: 'bowChargeLevel', sec: 'context', prop: 'bowChargeLevel', dom: 'bowChargeLevel', type: 'str', def: '' }
    ];

    function captureCurrentStateSnapshot() {
        syncStateFromDOM();
        const snap = {};
        STATE_FIELDS.forEach(f => {
            snap[f.snap] = STATE[f.sec][f.prop];
        });
        snap.monsterName = STATE.context.monsterName;
        snap.partName = STATE.context.partName;
        snap.monsterState = STATE.context.monsterState;
        snap.hitzoneManualOverride = STATE.context.hitzoneManualOverride;
        snap.skills = cloneData(STATE.skills);
        snap.motionHits = { ...STATE.context.motionHits };
        snap.result = appState.lastCalculatedResult ? { ...appState.lastCalculatedResult } : null;
        return snap;
    }

    function applyStateSnapshot(snap) {
        if (!snap || typeof snap !== 'object') return;
        const wType = WEAPON_TYPE_NAMES[snap.weaponType] ? snap.weaponType : 'GS';
        const wTypeEl = getElement('weaponType');
        if (wTypeEl) wTypeEl.value = wType;
        STATE.weapon.type = wType;
        initDefaultItemStates();
        if (snap.skills && typeof snap.skills === 'object') {
            Object.entries(snap.skills).forEach(([k, v]) => {
                if (v && typeof v === 'object') {
                    STATE.skills[k] = {
                        val: sanitizeNumber(v.val, 0, 0, 1000),
                        subVal: sanitizeNumber(v.subVal, 0, 0, 20),
                        uptime: sanitizeNumber(v.uptime, 100, 0, 100)
                    };
                }
            });
        }

        const titleEl = getElement('basicSectorTitle');
if (titleEl) titleEl.textContent = WEAPON_TYPE_NAMES[wType] || wType;

const setFields = () => STATE_FIELDS.forEach(f => {
    const el = getElement(f.dom);
    let v = snap[f.snap];
    if (f.snap === 'weaponType' || !el || v === undefined) return;
    if (f.snap === 'sharpness' && !SHARPNESS_DATA[v]) return;
    if (f.snap === 'weaponPreset' && ![...el.options].some(o => o.value === v)) v = 'manual';
    el.value = f.snap === 'enrageMultiplier' ? Number(v).toFixed(2) : v;
    if (f.snap === 'elementType') onElementTypeChange(false);
});

refreshWeaponSpecificUI();
// 상위 선택 → 하위 목록 갱신 → 하위 값 복원 (최대 2단계)
for (let i = 0; i < 3; i++) {
    setFields();
    refreshWeaponSpecificUI();
}

        populateMonsterSelect(snap.monsterName || '', snap.partName || '', snap.monsterState || '', Boolean(snap.hitzoneManualOverride));

        // 저장된 발사 수가 기본값으로 덮이지 않게, 저장 당시의 모션에 묶어 둔다.
        const shellHitsInput = getElement('glShellHits');
        if (shellHitsInput) {
            shellHitsInput.dataset.key = snap.glShellHits !== undefined
                ? getShellHitsKey(snap.glShellType, snap.glShellPower, snap.motionPreset)
                : '';
        }

        STATE.context.motionHits = {};
        Object.entries(snap.motionHits || {}).forEach(([k, v]) => {
            STATE.context.motionHits[k] = Math.max(0, Math.round(sanitizeNumber(v, 0, 0, 100)));
        });
        STATE.context.motionHitsKey = `${wType}|${snap.motionPreset}`;

        renderAllSectors();
        calculateDamage();
    }

    function saveSnapshot(slot) {
        appState.snapshots[slot] = captureCurrentStateSnapshot();
        renderSnapshots();
        saveAutoStateNow();
        showToast(`조건 ${slot}에 현재 세팅이 기록되었습니다.`);
    }

    function loadSnapshot(slot) {
        const snap = appState.snapshots[slot];
        if (!snap) return;
        applyStateSnapshot(snap);
        showToast(`조건 ${slot} 세팅을 복원했습니다.`);
    }

    function clearSnapshots() {
        appState.snapshots = { A: null, B: null };
        renderSnapshots();
        saveAutoStateNow();
        showToast('비교 슬롯이 초기화되었습니다.');
    }

    function renderSnapshots() {
        ['A', 'B'].forEach(slot => {
            const el = getElement(`slot${slot}Content`);
            const btn = getElement(`load${slot}Btn`);
            const snap = appState.snapshots[slot];
            if (!el) return;
            if (!snap || !snap.result) {
                el.innerHTML = `저장된 조건 ${slot} 없음`;
                btn?.classList.add('hidden');
                return;
            }
            btn?.classList.remove('hidden');

            const res = snap.result;
            const totalAtk = res.total_atk ?? 0;
            const totalElem = res.total_elem ?? 0;
            const physVal = res.physValue ?? (totalAtk * (res.phy_dam_mult ?? 1));
            const elemVal = res.elemValue ?? ((totalElem / 10) * (res.elem_dam_mult ?? 1));
            const wAtk = snap.weapon_atk ?? 0;
            const wElem = snap.weapon_elem ?? 0;
            const aff = res.cappedAff ?? 0;
            const phyMv = snap.phy_mv ?? 0;
            const elemMv = snap.elem_mv ?? 0;
            const phyHz = snap.phy_hz ?? 0;
            const elemHz = snap.elem_hz ?? 0;

            const skillBadges = getActiveSkillLabels(snap.weaponType, snap.skills, { includeUptime: true, detail: true });

            const badgesHtml = skillBadges.length > 0
                ? `<div class="flex flex-wrap gap-1.5 pt-2.5 border-t border-slate-200/80">
                    ${skillBadges.map(b => `<span class="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-800 shadow-sm">${escapeHtml(b)}</span>`).join('')}
                   </div>`
                : '';

            el.innerHTML = `
                <div class="text-left space-y-2.5">
                    <div class="space-y-0.5">
                        <div class="flex items-baseline gap-2">
                            <span class="text-xs font-bold text-slate-800">대미지 기대값</span>
                            <span class="text-xl font-black font-mono ${slot === 'A' ? 'text-mh-gold' : 'text-sky-700'}">${res.expectedTotal.toFixed(1)}</span>
                        </div>
                        <div class="flex items-center gap-2 text-[11px] font-semibold">
                            <span class="text-slate-700">물리 값 <strong class="text-red-600 font-mono">${physVal.toFixed(1)}</strong></span>
                            <span class="text-slate-300">|</span>
                            <span class="text-slate-700">속성 값 <strong class="text-cyan-800 font-mono">${elemVal.toFixed(1)}</strong></span>
                        </div>
                    </div>
                    <div class="pt-2.5 border-t border-slate-200/80 space-y-1 text-[11px] text-slate-700 font-semibold">
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>무기공 <strong class="text-slate-900 font-mono">${wAtk}</strong></span>
                            <span class="text-slate-300">|</span>
                            <span>무기속 <strong class="text-sky-700 font-mono">${wElem}</strong></span>
                            <span class="text-slate-300">|</span>
                            <span>회심률 <strong class="text-amber-700 font-mono">${aff}%</strong></span>
                        </div>
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>물리 모션 <strong class="text-slate-900 font-mono">${phyMv}</strong></span>
                            <span class="text-slate-300">|</span>
                            <span>속성 모션 <strong class="text-sky-700 font-mono">${elemMv}</strong></span>
                        </div>
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>물리 육질 <strong class="text-slate-900 font-mono">${phyHz}</strong></span>
                            <span class="text-slate-300">|</span>
                            <span>속성 육질 <strong class="text-sky-700 font-mono">${elemHz}</strong></span>
                        </div>
                    </div>
                    ${badgesHtml}
                </div>
            `;
        });

        const banner = getElement('comparisonResultBanner');
        if (!banner) return;
        const a = appState.snapshots.A?.result;
        const b = appState.snapshots.B?.result;
        if (!a || !b) {
            banner.classList.add('hidden');
            return;
        }
        banner.classList.remove('hidden');
        const diff = b.expectedTotal - a.expectedTotal;
        const pct = a.expectedTotal > 0 ? (diff / a.expectedTotal) * 100 : 0;
        const winner = diff > 0 ? 'B' : (diff < 0 ? 'A' : '동일');
        banner.innerHTML = winner === '동일'
            ? `<span class="font-bold text-slate-700">조건 A와 B의 기대 대미지가 동일합니다.</span>`
            : `<span class="font-bold ${winner === 'B' ? 'text-sky-700' : 'text-mh-gold'}">조건 ${winner}</span>가 <strong>${Math.abs(diff).toFixed(1)}</strong> (${Math.abs(pct).toFixed(2)}%) 더 높습니다.`;
    }

    function openShareModal() {
        const snap = captureCurrentStateSnapshot();
        const jsonStr = JSON.stringify(snap);
        const encoded = typeof LZString !== 'undefined'
            ? LZString.compressToEncodedURIComponent(jsonStr)
            : btoa(unescape(encodeURIComponent(jsonStr)));
        const shareUrl = `${location.origin}${location.pathname}#build=${encoded}`;

        const res = appState.lastCalculatedResult;
        const activeSkills = getActiveSkillLabels(snap.weaponType, snap.skills);
        const summary = [
            `[몬스터헌터 와일즈 대미지 계산기]`,
            `무기: ${WEAPON_TYPE_NAMES[snap.weaponType] || snap.weaponType} (${res?.weaponName || '수동'})`,
            `대미지 기대값: ${res ? res.expectedTotal.toFixed(1) : '0.0'} (물리 ${res ? res.phy_dam.toFixed(1) : '0.0'} / 속성 ${res ? res.elem_dam.toFixed(1) : '0.0'})`,
            `최종 회심률: ${res ? res.cappedAff : 0}% | 총 공격력: ${res ? res.total_atk.toFixed(1) : '0.0'}`,
            `활성 스킬: ${activeSkills.length > 0 ? activeSkills.join(', ') : '없음'}`
        ].join('\n');

        if (getElement('shareUrlOutput')) getElement('shareUrlOutput').value = shareUrl;
        if (getElement('shareSummaryText')) getElement('shareSummaryText').value = summary;
        if (getElement('shareJsonCode')) getElement('shareJsonCode').value = jsonStr;
        getElement('shareModal')?.classList.remove('hidden');
    }

    function closeShareModal() {
        getElement('shareModal')?.classList.add('hidden');
    }

    async function copyShareField(id, msg) {
        const el = getElement(id);
        if (!el) return;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(el.value);
            } else {
                el.select();
                document.execCommand('copy');
            }
            showToast(msg);
        } catch (e) {
            showToast('복사에 실패했습니다.');
        }
    }

    function importBuildFromJsonInput() {
        const el = getElement('shareJsonCode');
        if (!el || !el.value.trim()) {
            showToast('JSON 코드를 입력해 주세요.');
            return;
        }
        try {
            const parsed = JSON.parse(el.value.trim());
            applyStateSnapshot(parsed);
            closeShareModal();
            showToast('세팅 코드를 성공적으로 적용했습니다.');
        } catch (e) {
            showToast('올바른 JSON 형식이 아닙니다.');
        }
    }

    function loadSettingPresets() {
        try {
            const raw = localStorage.getItem(PRESETS_KEY);
            const list = raw ? JSON.parse(raw) : [];
            appState.settingPresets = Array.isArray(list) ? list : [];
        } catch (e) {
            appState.settingPresets = [];
        }
        updateSettingPresetUI();
    }

    function persistSettingPresets() {
        try {
            localStorage.setItem(PRESETS_KEY, JSON.stringify(appState.settingPresets));
        } catch (e) {}
        updateSettingPresetUI();
    }

    function updateSettingPresetUI() {
        const badge = getElement('presetCountBadge');
        if (badge) badge.textContent = String(appState.settingPresets.length);

        const sel = getElement('settingPresetSelect');
        if (sel) {
            sel.innerHTML = `<option value="">세팅 프리셋 선택</option>` +
                appState.settingPresets.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
        }

        const grid = getElement('settingPresetsGrid');
        if (!grid) return;
        if (appState.settingPresets.length === 0) {
            grid.innerHTML = `<div class="col-span-full sector-card p-8 text-center text-xs text-mh-muted">저장된 세팅 프리셋이 없습니다. 계산기 화면에서 <strong>프리셋 저장</strong> 버튼을 눌러 저장해 보세요.</div>`;
            return;
        }
        grid.innerHTML = appState.settingPresets.map(p => {
            const wName = WEAPON_TYPE_NAMES[p.data?.weaponType] || p.data?.weaponType || '-';
            const dmg = p.data?.result?.expectedTotal?.toFixed(1) ?? '-';
            return `
            <div class="sector-card p-4 flex flex-col justify-between gap-3">
                <div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(p.name)}</span>
                        <span class="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded shrink-0">${escapeHtml(wName)}</span>
                    </div>
                    <div class="mt-2 font-mono text-lg font-black text-mh-gold">${dmg}</div>
                </div>
                <div class="flex gap-2">
                    <button type="button" onclick="applySettingPresetById(${inlineStringArg(p.id)})" class="flex-1 py-1.5 bg-mh-gold hover:bg-mh-goldLight text-white text-xs font-bold rounded-lg transition">불러오기</button>
                    <button type="button" onclick="deleteSettingPreset(${inlineStringArg(p.id)})" class="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 text-xs font-bold rounded-lg transition">삭제</button>
                </div>
            </div>`;
        }).join('');
    }

    function openSavePresetModal() {
        getElement('savePresetModal')?.classList.remove('hidden');
        const input = getElement('presetSaveNameInput');
        if (input) {
            input.value = `${WEAPON_TYPE_NAMES[STATE.weapon.type] || STATE.weapon.type} 세팅`;
            input.focus();
        }
    }

    function closeSavePresetModal() {
        getElement('savePresetModal')?.classList.add('hidden');
    }

    function confirmSavePreset() {
        const name = getElement('presetSaveNameInput')?.value?.trim();
        if (!name) {
            showToast('프리셋 이름을 입력해 주세요.');
            return;
        }
        const id = `preset_${Date.now()}`;
        appState.settingPresets.unshift({
            id,
            name,
            createdAt: new Date().toISOString(),
            data: captureCurrentStateSnapshot()
        });
        persistSettingPresets();
        closeSavePresetModal();
        showToast(`"${name}" 프리셋이 저장되었습니다.`);
    }

    function onSettingPresetSelectChange() {
        const id = getElement('settingPresetSelect')?.value;
        if (!id) return;
        applySettingPresetById(id);
    }

    function applySettingPresetById(id) {
        const preset = appState.settingPresets.find(p => p.id === id);
        if (!preset) return;
        applyStateSnapshot(preset.data);
        switchMainTab('calc');
        showToast(`"${preset.name}" 프리셋을 적용했습니다.`);
    }

    function deleteSettingPreset(id) {
        appState.settingPresets = appState.settingPresets.filter(p => p.id !== id);
        persistSettingPresets();
        showToast('프리셋이 삭제되었습니다.');
    }

    function initArtianSelectors() {
        const slotsContainer = getElement('artianReinforceSlotsContainer');
        if (slotsContainer && slotsContainer.children.length === 0) {
            slotsContainer.innerHTML = Array.from({ length: 5 }, (_, idx) => {
                const i = idx + 1;
                return `
                    <div class="grid grid-cols-[54px_1fr_72px] items-center gap-2">
                        <span class="font-bold text-slate-700">슬롯 ${i}</span>
                        <select id="artianReinforce${i}" onchange="onArtianReinforceTypeChange(${i})" class="w-full bg-white border border-mh-border text-slate-800 font-semibold rounded-lg px-2.5 py-1.5 outline-none cursor-pointer"></select>
                        <select id="artianReinforceLv${i}" onchange="updateArtianPreview()" class="w-full bg-white border border-mh-border text-slate-900 font-bold rounded-lg px-2 py-1.5 text-center outline-none cursor-pointer"></select>
                    </div>`;
            }).join('');
        }

        const wType = getElement('artianWeaponType')?.value || 'GS';
        const available = [];
        const seen = new Set();
        ARTIAN_DB.reinforcements.forEach(r => {
            if (r.weapons === null || r.weapons.includes(wType)) {
                if (!seen.has(r.id)) {
                    seen.add(r.id);
                    available.push({ id: r.id, name: r.name });
                }
            }
        });

        for (let i = 1; i <= 5; i++) {
            const typeSel = getElement(`artianReinforce${i}`);
            if (!typeSel) continue;
            const prev = typeSel.value;
            typeSel.innerHTML = available.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('');
            typeSel.value = available.some(a => a.id === prev) ? prev : (available[0]?.id || '');
            onArtianReinforceTypeChange(i);
        }
    }

    function onArtianReinforceTypeChange(slot) {
        const wType = getElement('artianWeaponType')?.value || 'GS';
        const typeSel = getElement(`artianReinforce${slot}`);
        const lvSel = getElement(`artianReinforceLv${slot}`);
        if (!typeSel || !lvSel) return;

        const rId = typeSel.value;
        const levels = ARTIAN_DB.reinforcements
            .filter(r => r.id === rId && (r.weapons === null || r.weapons.includes(wType)))
            .map(r => r.level);

        if (levels.length > 0) {
            const prevLv = lvSel.value;
            lvSel.innerHTML = levels.map(lv => `<option value="${escapeHtml(lv)}">${escapeHtml(lv)}</option>`).join('');
            lvSel.value = levels.includes(prevLv) ? prevLv : levels[levels.length - 1];
        } else {
            lvSel.innerHTML = `<option value="1">1</option>`;
        }
        updateArtianPreview();
    }

    function computeArtianStats() {
        const wType = getElement('artianWeaponType')?.value || 'GS';
        const elemType = getElement('artianElementType')?.value || 'fire';
        const focusKey = document.querySelector('input[name="artianFocus"]:checked')?.value || 'normal';

        const normalEntry = ARTIAN_DB.focus?.[wType]?.normal;
        const focusEntry = ARTIAN_DB.focus?.[wType]?.[focusKey] || normalEntry;
        let weapon_atk = focusEntry ? focusEntry.weapon_atk : 190;
        let weapon_elem = focusEntry ? focusEntry.weapon_elem : 250;
        let weapon_aff = focusEntry ? focusEntry.weapon_aff : 5;
        let sharp = 'white';

        let partAtk = 0, partAff = 0;
        for (let i = 1; i <= 3; i++) {
            const p = getElement(`artianPart${i}`)?.value || 'atk';
            if (p === 'atk') { weapon_atk += 5; partAtk++; }
            else { weapon_aff += 5; partAff++; }
        }

        let rAtk = 0, rElem = 0, rAff = 0, rSharp = 0, rAmmo = 0;
        for (let i = 1; i <= 5; i++) {
            const rId = getElement(`artianReinforce${i}`)?.value || '';
            const rLv = getElement(`artianReinforceLv${i}`)?.value || '';
            const row = ARTIAN_DB.reinforcements.find(r =>
                r.id === rId && r.level === rLv && (r.weapons === null || r.weapons.includes(wType))
            );
            if (!row) continue;
            weapon_atk += row.atk_add;
            weapon_elem += row.elem_add;
            weapon_aff += row.affinity_pct;
            if (row.atk_add) rAtk++;
            else if (row.elem_add) rElem++;
            else if (row.affinity_pct) rAff++;
            else if (row.sharp_cap) rSharp++;
            else if (row.ammo_cap) rAmmo++;
        }

        const tagParts = [];
        if (rAtk) tagParts.push(`공${rAtk}`);
        if (rElem) tagParts.push(`속${rElem}`);
        if (rAff) tagParts.push(`회${rAff}`);
        if (rSharp) tagParts.push(`예${rSharp}`);
        if (rAmmo) tagParts.push(`장${rAmmo}`);

        const focusLabel = focusKey === 'normal' ? '기본' : (focusKey === 'attack' ? '공격 격화' : (focusKey === 'element' ? '속성 격화' : '회심 격화'));
        return { wType, elemType, focus: focusKey, focusLabel, normalEntry, focusEntry, weapon_atk, weapon_elem, weapon_aff, sharp, partAtk, partAff, tag: tagParts.join('') || '기본' };
    }

    function updateArtianPreview() {
        const st = computeArtianStats();
        applyElementSelectStyle(getElement('artianElementType'), st.elemType, 'w-full border font-bold rounded-lg px-2.5 py-1.5 outline-none cursor-pointer transition');
        if (getElement('artianSummaryTag')) getElement('artianSummaryTag').textContent = st.tag;
        if (getElement('artianResultRaw')) getElement('artianResultRaw').textContent = String(st.weapon_atk);
        if (getElement('artianResultElem')) getElement('artianResultElem').textContent = String(st.weapon_elem);
        if (getElement('artianResultAff')) getElement('artianResultAff').textContent = `${st.weapon_aff}%`;
        if (getElement('artianResultSharp')) getElement('artianResultSharp').textContent = SHARPNESS_DATA[st.sharp]?.name || '하양';
        if (getElement('artianBaseBreakdown')) {
            const base = st.normalEntry || { weapon_atk: 190, weapon_elem: 0, weapon_aff: 5 };
            getElement('artianBaseBreakdown').textContent = `공 ${base.weapon_atk} / 속 ${base.weapon_elem} / 회 ${base.weapon_aff}%`;
        }
        if (getElement('artianCraftBreakdown')) getElement('artianCraftBreakdown').textContent = `공격 ${st.partAtk} / 회심 ${st.partAff}`;
        if (getElement('artianFocusBreakdown')) getElement('artianFocusBreakdown').textContent = st.focusLabel;
        if (getElement('artianReinforceBreakdown')) getElement('artianReinforceBreakdown').textContent = st.tag;
    }

    function resetArtianConfig() {
        if (getElement('artianPart1')) getElement('artianPart1').value = 'atk';
        if (getElement('artianPart2')) getElement('artianPart2').value = 'atk';
        if (getElement('artianPart3')) getElement('artianPart3').value = 'atk';
        initArtianSelectors();
    }

    function applyArtianToCalculator() {
        const st = computeArtianStats();
        if (getElement('weaponType')) getElement('weaponType').value = st.wType;
        onWeaponChange(false);
        if (getElement('weaponPresetSelect')) getElement('weaponPresetSelect').value = 'manual';
        if (getElement('weapon_atk')) getElement('weapon_atk').value = st.weapon_atk;
        if (getElement('weapon_elem')) getElement('weapon_elem').value = st.weapon_elem;
        if (getElement('weapon_aff')) getElement('weapon_aff').value = st.weapon_aff;
        if (getElement('elementType')) {
            getElement('elementType').value = st.elemType;
            onElementTypeChange(false);
        }
        if (getElement('sharpness') && SHARPNESS_DATA[st.sharp]) {
            getElement('sharpness').value = st.sharp;
        }
        switchMainTab('calc');
        calculateDamage();
        showToast(`아티어(${st.tag}) 스탯이 계산기에 반영되었습니다.`);
    }

    function saveArtianAsWeaponPreset() {
        const st = computeArtianStats();
        const id = `art_${Date.now()}`;
        const name = `아티어 ${ELEMENT_STYLE_DATA[st.elemType]?.name || ''} (${st.tag})`;
        appState.gameDB.weapons.push({
            id, type: st.wType, name, weapon_atk: st.weapon_atk, weapon_aff: st.weapon_aff, sharp: st.sharp, elemType: st.elemType, weapon_elem: st.weapon_elem
        });
        persistCustomWeapons();
        refreshWeaponSpecificUI();
        showToast(`"${name}" 무기 프리셋이 저장되었습니다.`);
    }

    function switchMainTab(tab) {
        ['calc', 'artian', 'presets'].forEach(key => {
            const view = getElement(`view_${key}`);
            const btn = getElement(`navTab_${key}`);
            const active = key === tab;
            view?.classList.toggle('hidden', !active);
            if (btn) {
                btn.className = active
                    ? 'px-3.5 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap bg-mh-gold text-white shadow'
                    : 'px-3.5 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap text-mh-muted hover:text-slate-900';
            }
        });
    }

    function showToast(msg) {
        const box = getElement('toastBox');
        const text = getElement('toastMessage');
        if (!box || !text) return;
        text.textContent = msg;
        box.classList.remove('translate-y-20', 'opacity-0');
        if (appState.toastTimer) clearTimeout(appState.toastTimer);
        appState.toastTimer = setTimeout(() => {
            box.classList.add('translate-y-20', 'opacity-0');
        }, 2200);
    }

    document.addEventListener('DOMContentLoaded', async () => {
    appState.gameDB = cloneData(DB);
    loadCustomWeapons();
    initDefaultItemStates();
    populateWeaponTypeSelects();
    populateSharpnessSelect('white');
    updateSharpnessSelectStyle();
    syncThemeToggleUI();
    initArtianSelectors();
    loadSettingPresets();
    onWeaponChange(false);
    if (typeof lucide !== 'undefined') lucide.createIcons();
    await reloadAllExternalData(false).catch(console.error);
    if (!tryLoadFromShareHash() && !loadAutoSavedState()) calculateDamage();
});

    Object.assign(window, {
        toggleTheme, switchMainTab,
        onWeaponChange, applyWeaponPreset, onSettingPresetSelectChange,
        reloadAllExternalData, toggleAllSectorsNonMeta, resetAllConditions, resetAllUptimes,
        onElementTypeChange, onSharpnessChange, onGunlanceShellChange,
        onBowgunAmmoChange, onBowgunModeChange, onBowArrowChange, onBowCoatingChange,
        applyMotionPreset,
        onMonsterSelectChange, onMonsterPartSelectChange, applyMonsterPartHitzone, onManualHitzoneInput,
        normalizeEnrageMultiplier, onItemInput, calculateDamage,
        saveSnapshot, loadSnapshot, clearSnapshots,
        openShareModal, closeShareModal, copyShareField, importBuildFromJsonInput,
        openSavePresetModal, closeSavePresetModal, confirmSavePreset,
        applySettingPresetById, deleteSettingPreset, onMotionHitsInput,
        initArtianSelectors, onArtianReinforceTypeChange, updateArtianPreview, resetArtianConfig, applyArtianToCalculator, saveArtianAsWeaponPreset
    });
})()
