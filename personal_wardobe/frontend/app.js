/**
 * Personal Wardrobe — Frontend Application
 *
 * Handles:
 * - Image upload with drag & drop
 * - Wardrobe browsing with filters
 * - Item editing/correction
 * - User profile management
 * - Chat with AI stylist
 */

const API_BASE = 'http://localhost:8000';

// ===================================
// STATE
// ===================================

let currentItems = [];
let constants = { categories: [], patterns: [], vibes: [], seasons: [] };
let profileConstants = {
    genders: [], skin_tones: [], skin_tone_colors: {},
    undertones: [], body_types: [], preferred_fits: [],
    style_options: [], common_colors: []
};
let currentProfile = {};
let selectedStyles = new Set();
let favoriteColors = [];
let avoidColors = [];
let heightUnit = 'cm'; // 'cm' or 'ft'

// ===================================
// INITIALIZATION
// ===================================

document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    initUpload();
    initFilters();
    initChat();
    initModal();

    loadConstants();
    loadItems();
    loadProfileConstants().then(() => loadProfile());
});

// ===================================
// TAB NAVIGATION
// ===================================

function initTabs() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const tabId = tab.dataset.tab;
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(`${tabId}-tab`).classList.add('active');

            if (tabId === 'wardrobe') loadItems();
        });
    });
}

// ===================================
// FILE UPLOAD
// ===================================

function initUpload() {
    const zone = document.getElementById('upload-zone');
    const input = document.getElementById('file-input');

    zone.addEventListener('click', () => input.click());
    input.addEventListener('change', (e) => handleFiles(Array.from(e.target.files)));

    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
        handleFiles(files);
    });
}

async function handleFiles(files) {
    const queue = document.getElementById('upload-queue');

    for (const file of files) {
        const item = document.createElement('div');
        item.className = 'upload-item';
        item.innerHTML = `
            <img src="${URL.createObjectURL(file)}" alt="${file.name}">
            <div class="upload-item-info">
                <div class="upload-status processing">
                    <span class="loading"></span>
                    <span>Analyzing...</span>
                </div>
            </div>
        `;
        queue.appendChild(item);

        try {
            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch(`${API_BASE}/api/upload/`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) throw new Error('Upload failed');
            const result = await response.json();

            item.querySelector('.upload-status').className = 'upload-status done';
            item.querySelector('.upload-status').innerHTML = `
                <span>✅</span>
                <span>${result.item.category}</span>
            `;
            item.style.cursor = 'pointer';
            item.addEventListener('click', () => openEditModal(result.item));

        } catch (error) {
            console.error('Upload error:', error);
            item.querySelector('.upload-status').className = 'upload-status error';
            item.querySelector('.upload-status').innerHTML = `<span>❌</span><span>Failed</span>`;
        }
    }
}

// ===================================
// WARDROBE ITEMS
// ===================================

async function loadConstants() {
    try {
        const response = await fetch(`${API_BASE}/api/items/constants`);
        if (response.ok) {
            constants = await response.json();
            populateFilters();
        }
    } catch (error) {
        console.error('Failed to load constants:', error);
    }
}

function populateFilters() {
    const categorySelect = document.getElementById('filter-category');
    constants.categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat.charAt(0).toUpperCase() + cat.slice(1);
        categorySelect.appendChild(option);
    });

    const seasonSelect = document.getElementById('filter-season');
    constants.seasons.forEach(season => {
        const option = document.createElement('option');
        option.value = season;
        option.textContent = season.charAt(0).toUpperCase() + season.slice(1);
        seasonSelect.appendChild(option);
    });
}

function initFilters() {
    document.getElementById('filter-category').addEventListener('change', loadItems);
    document.getElementById('filter-season').addEventListener('change', loadItems);
    document.getElementById('filter-unverified').addEventListener('change', loadItems);
}

async function loadItems() {
    const grid = document.getElementById('items-grid');
    grid.innerHTML = '<div class="loading-spinner"><div class="loading"></div><p>Loading wardrobe...</p></div>';

    try {
        const params = new URLSearchParams();
        const category = document.getElementById('filter-category').value;
        if (category) params.append('category', category);
        const season = document.getElementById('filter-season').value;
        if (season) params.append('season', season);
        const unverifiedOnly = document.getElementById('filter-unverified').checked;
        if (unverifiedOnly) params.append('verified_only', 'false');

        const response = await fetch(`${API_BASE}/api/items/?${params}`);
        if (!response.ok) throw new Error('Failed to load items');

        currentItems = await response.json();
        renderItems();

    } catch (error) {
        console.error('Failed to load items:', error);
        grid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📭</div>
                <p>Could not load items. Is the server running?</p>
            </div>
        `;
    }
}

function renderItems() {
    const grid = document.getElementById('items-grid');

    if (currentItems.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">👔</div>
                <p>No items yet. Upload some clothes!</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = currentItems.map(item => `
        <div class="item-card" data-id="${item.id}">
            <img src="${API_BASE}${item.image_path}" alt="${item.category}" loading="lazy">
            <span class="item-badge ${item.is_verified ? 'verified' : 'unverified'}">
                ${item.is_verified ? '✓ Verified' : '⚠ Review'}
            </span>
            <div class="item-card-info">
                <div class="item-category">${item.category}</div>
                <div class="item-color">${item.primary_color || 'Unknown color'}</div>
            </div>
        </div>
    `).join('');

    grid.querySelectorAll('.item-card').forEach(card => {
        card.addEventListener('click', () => {
            const item = currentItems.find(i => i.id === card.dataset.id);
            if (item) openEditModal(item);
        });
    });
}

// ===================================
// EDIT MODAL (HUMAN CORRECTION)
// ===================================

let currentEditItem = null;

function initModal() {
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('edit-modal').addEventListener('click', (e) => {
        if (e.target.id === 'edit-modal') closeModal();
    });
}

function openEditModal(item) {
    currentEditItem = item;
    const modal = document.getElementById('edit-modal');
    const body = document.getElementById('modal-body');

    body.innerHTML = `
        <div class="edit-layout">
            <img src="${API_BASE}${item.image_path}" alt="${item.category}" class="edit-image">
            
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Category</label>
                    <select class="form-select" id="edit-category">
                        ${constants.categories.map(c =>
        `<option value="${c}" ${c === item.category ? 'selected' : ''}>${c}</option>`
    ).join('')}
                    </select>
                </div>
                
                <div class="form-group">
                    <label class="form-label">Primary Color</label>
                    <input type="text" class="form-input" id="edit-color" value="${item.primary_color || ''}">
                </div>
                
                <div class="form-group">
                    <label class="form-label">Pattern</label>
                    <select class="form-select" id="edit-pattern">
                        <option value="">Unknown</option>
                        ${constants.patterns.map(p =>
        `<option value="${p}" ${p === item.pattern ? 'selected' : ''}>${p}</option>`
    ).join('')}
                    </select>
                </div>
                
                <div class="form-group">
                    <label class="form-label">Fabric</label>
                    <input type="text" class="form-input" id="edit-fabric" value="${item.fabric || ''}">
                </div>
                
                <div class="form-group">
                    <label class="form-label">Fit</label>
                    <select class="form-select" id="edit-fit">
                        <option value="">Unknown</option>
                        <option value="slim" ${item.fit === 'slim' ? 'selected' : ''}>Slim</option>
                        <option value="regular" ${item.fit === 'regular' ? 'selected' : ''}>Regular</option>
                        <option value="loose" ${item.fit === 'loose' ? 'selected' : ''}>Loose</option>
                        <option value="oversized" ${item.fit === 'oversized' ? 'selected' : ''}>Oversized</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label class="form-label">Formality (0–1)</label>
                    <input type="number" class="form-input" id="edit-formality" 
                           min="0" max="1" step="0.1" value="${item.formality || 0.5}">
                </div>
                
                <div class="form-group full-width">
                    <label class="form-label">Seasons (comma separated)</label>
                    <input type="text" class="form-input" id="edit-seasons" 
                           value="${(item.seasons || []).join(', ')}">
                </div>
                
                <div class="form-group full-width">
                    <label class="form-label">Vibes (comma separated)</label>
                    <input type="text" class="form-input" id="edit-vibes" 
                           value="${(item.vibes || []).join(', ')}">
                </div>
                
                <div class="form-group full-width">
                    <label class="form-label">Pairs well with (comma separated)</label>
                    <input type="text" class="form-input" id="edit-pairs" 
                           value="${(item.pairs_with || []).join(', ')}">
                </div>
                
                <div class="form-actions">
                    <button class="btn-secondary" onclick="closeModal()">Cancel</button>
                    <button class="btn-success" onclick="saveItem()">✓ Save & Verify</button>
                </div>
            </div>
        </div>
    `;

    modal.classList.add('active');
}

function closeModal() {
    document.getElementById('edit-modal').classList.remove('active');
    currentEditItem = null;
}

async function saveItem() {
    if (!currentEditItem) return;

    const updates = {
        category: document.getElementById('edit-category').value,
        primary_color: document.getElementById('edit-color').value || null,
        pattern: document.getElementById('edit-pattern').value || null,
        fabric: document.getElementById('edit-fabric').value || null,
        fit: document.getElementById('edit-fit').value || null,
        formality: parseFloat(document.getElementById('edit-formality').value) || null,
        seasons: document.getElementById('edit-seasons').value.split(',').map(s => s.trim()).filter(Boolean),
        vibes: document.getElementById('edit-vibes').value.split(',').map(s => s.trim()).filter(Boolean),
        pairs_with: document.getElementById('edit-pairs').value.split(',').map(s => s.trim()).filter(Boolean),
        is_verified: true
    };

    try {
        const response = await fetch(`${API_BASE}/api/items/${currentEditItem.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates)
        });

        if (!response.ok) throw new Error('Failed to save');
        closeModal();
        loadItems();

    } catch (error) {
        console.error('Failed to save item:', error);
        alert('Failed to save. Please try again.');
    }
}

// ===================================
// USER PROFILE
// ===================================

async function loadProfileConstants() {
    try {
        const response = await fetch(`${API_BASE}/api/profile/constants`);
        if (response.ok) {
            profileConstants = await response.json();
            buildProfileUI();
        }
    } catch (error) {
        console.error('Failed to load profile constants:', error);
    }
}

function buildProfileUI() {
    // Populate gender dropdown
    const genderSelect = document.getElementById('p-gender');
    profileConstants.genders.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = g.charAt(0).toUpperCase() + g.slice(1).replace(/-/g, ' ');
        genderSelect.appendChild(opt);
    });

    // Populate body type dropdown
    const bodySelect = document.getElementById('p-body-type');
    profileConstants.body_types.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = b.charAt(0).toUpperCase() + b.slice(1);
        bodySelect.appendChild(opt);
    });

    // Populate preferred fit dropdown
    const fitSelect = document.getElementById('p-preferred-fit');
    profileConstants.preferred_fits.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f;
        opt.textContent = f.charAt(0).toUpperCase() + f.slice(1);
        fitSelect.appendChild(opt);
    });

    // Build skin tone picker
    const skinPicker = document.getElementById('skin-tone-picker');
    profileConstants.skin_tones.forEach(tone => {
        const color = profileConstants.skin_tone_colors[tone] || '#ccc';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skin-tone-btn';
        btn.dataset.value = tone;
        btn.title = tone.charAt(0).toUpperCase() + tone.slice(1);
        btn.style.background = color;
        btn.onclick = () => selectSkinTone(tone);
        btn.innerHTML = `<span class="skin-tone-label">${tone}</span>`;
        skinPicker.appendChild(btn);
    });

    // Build style tags
    const styleTags = document.getElementById('style-tags');
    profileConstants.style_options.forEach(style => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'style-tag';
        btn.dataset.value = style;
        btn.textContent = style.charAt(0).toUpperCase() + style.slice(1).replace(/-/g, ' ');
        btn.onclick = () => toggleStyle(style, btn);
        styleTags.appendChild(btn);
    });

    // Populate color selects
    const favColorSelect = document.getElementById('fav-color-select');
    const avoidColorSelect = document.getElementById('avoid-color-select');
    profileConstants.common_colors.forEach(color => {
        [favColorSelect, avoidColorSelect].forEach(sel => {
            const opt = document.createElement('option');
            opt.value = color;
            opt.textContent = color.charAt(0).toUpperCase() + color.slice(1);
            sel.appendChild(opt);
        });
    });
}

async function loadProfile() {
    try {
        const response = await fetch(`${API_BASE}/api/profile/`);
        if (!response.ok) return;
        currentProfile = await response.json();
        populateProfileForm(currentProfile);
        updateProfileCompletion(currentProfile);
        updateProfileDot(currentProfile);
    } catch (error) {
        console.error('Failed to load profile:', error);
    }
}

function populateProfileForm(profile) {
    if (!profile) return;

    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && val !== null && val !== undefined) el.value = val;
    };

    setVal('p-name', profile.name);
    setVal('p-age', profile.age);
    setVal('p-gender', profile.gender);
    setVal('p-height-cm', profile.height_cm);
    setVal('p-weight', profile.weight_kg);
    setVal('p-shoe-us', profile.shoe_size_us);
    setVal('p-shoe-uk', profile.shoe_size_uk);
    setVal('p-shoe-eu', profile.shoe_size_eu);
    setVal('p-body-type', profile.body_type);
    setVal('p-preferred-fit', profile.preferred_fit);
    setVal('p-notes', profile.notes);

    if (profile.height_cm) updateHeightHint(profile.height_cm);

    if (profile.skin_tone) selectSkinTone(profile.skin_tone);
    if (profile.undertone) selectUndertone(profile.undertone);

    // Restore style tags
    selectedStyles = new Set(profile.preferred_styles || []);
    document.querySelectorAll('.style-tag').forEach(btn => {
        if (selectedStyles.has(btn.dataset.value)) btn.classList.add('active');
    });
    document.getElementById('p-preferred-styles').value = JSON.stringify([...selectedStyles]);

    // Restore colors
    favoriteColors = [...(profile.favorite_colors || [])];
    avoidColors = [...(profile.avoid_colors || [])];
    renderColorTags('favorite');
    renderColorTags('avoid');
}

function selectSkinTone(tone) {
    document.querySelectorAll('.skin-tone-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === tone);
    });
    document.getElementById('p-skin-tone').value = tone;
}

function selectUndertone(tone) {
    document.querySelectorAll('.undertone-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === tone);
    });
    document.getElementById('p-undertone').value = tone;
}

function toggleStyle(style, btn) {
    if (selectedStyles.has(style)) {
        selectedStyles.delete(style);
        btn.classList.remove('active');
    } else {
        selectedStyles.add(style);
        btn.classList.add('active');
    }
    document.getElementById('p-preferred-styles').value = JSON.stringify([...selectedStyles]);
}

function addColor(type) {
    const selectId = type === 'favorite' ? 'fav-color-select' : 'avoid-color-select';
    const select = document.getElementById(selectId);
    const color = select.value;
    if (!color) return;

    if (type === 'favorite' && !favoriteColors.includes(color)) {
        favoriteColors.push(color);
        renderColorTags('favorite');
    } else if (type === 'avoid' && !avoidColors.includes(color)) {
        avoidColors.push(color);
        renderColorTags('avoid');
    }
    select.value = '';
}

function removeColor(type, color) {
    if (type === 'favorite') {
        favoriteColors = favoriteColors.filter(c => c !== color);
        renderColorTags('favorite');
    } else {
        avoidColors = avoidColors.filter(c => c !== color);
        renderColorTags('avoid');
    }
}

function renderColorTags(type) {
    const containerId = type === 'favorite' ? 'favorite-colors-tags' : 'avoid-colors-tags';
    const hiddenId = type === 'favorite' ? 'p-favorite-colors' : 'p-avoid-colors';
    const colors = type === 'favorite' ? favoriteColors : avoidColors;
    const container = document.getElementById(containerId);

    container.innerHTML = colors.map(color => `
        <span class="color-tag">
            ${color}
            <button type="button" class="color-tag-remove" onclick="removeColor('${type}', '${color}')">&times;</button>
        </span>
    `).join('');

    document.getElementById(hiddenId).value = JSON.stringify(colors);
}

// Height unit toggle
function setHeightUnit(unit) {
    heightUnit = unit;
    document.getElementById('unit-cm').classList.toggle('active', unit === 'cm');
    document.getElementById('unit-ft').classList.toggle('active', unit === 'ft');

    const input = document.getElementById('p-height-cm');
    const currentVal = parseFloat(input.value);
    if (!currentVal) return;

    if (unit === 'ft') {
        // Display as feet decimal (e.g. 6.0 = 6ft)
        const totalInches = currentVal / 2.54;
        const feet = Math.floor(totalInches / 12);
        const inches = Math.round(totalInches % 12);
        input.placeholder = `${feet}'${inches}"`;
        input.value = '';
        input.placeholder = `${feet}'${inches}" (${currentVal}cm)`;
    } else {
        input.placeholder = '183';
    }
}

function updateHeightHint(cm) {
    const totalInches = cm / 2.54;
    const feet = Math.floor(totalInches / 12);
    const inches = Math.round(totalInches % 12);
    const hint = document.getElementById('height-hint');
    if (hint) hint.textContent = `≈ ${feet}'${inches}"`;
}

document.addEventListener('DOMContentLoaded', () => {
    const heightInput = document.getElementById('p-height-cm');
    if (heightInput) {
        heightInput.addEventListener('input', () => {
            const val = parseFloat(heightInput.value);
            if (val) updateHeightHint(val);
        });
    }

    // Shoe size auto-convert
    ['p-shoe-us', 'p-shoe-uk', 'p-shoe-eu'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
            const type = id.includes('us') ? 'us' : id.includes('uk') ? 'uk' : 'eu';
            convertShoeSize(type);
        });
    });
});

function convertShoeSize(fromUnit) {
    const us = document.getElementById('p-shoe-us');
    const uk = document.getElementById('p-shoe-uk');
    const eu = document.getElementById('p-shoe-eu');

    const val = parseFloat(fromUnit === 'us' ? us.value : fromUnit === 'uk' ? uk.value : eu.value);
    if (!val || isNaN(val)) return;

    if (fromUnit === 'us') {
        uk.value = Math.round((val - 0.5) * 2) / 2;
        eu.value = Math.round((val + 33) * 2) / 2;
    } else if (fromUnit === 'uk') {
        us.value = Math.round((val + 0.5) * 2) / 2;
        eu.value = Math.round((val + 33.5) * 2) / 2;
    } else if (fromUnit === 'eu') {
        us.value = Math.round((val - 33) * 2) / 2;
        uk.value = Math.round((val - 33.5) * 2) / 2;
    }
}

async function saveProfile() {
    const btn = document.getElementById('save-profile-btn');
    const statusEl = document.getElementById('save-status');
    const btnText = document.getElementById('save-btn-text');

    btnText.textContent = '⏳ Saving...';
    btn.disabled = true;

    const getVal = (id) => {
        const el = document.getElementById(id);
        return el ? (el.value.trim() || null) : null;
    };
    const getNum = (id) => {
        const v = getVal(id);
        return v ? parseFloat(v) : null;
    };
    const getInt = (id) => {
        const v = getVal(id);
        return v ? parseInt(v, 10) : null;
    };
    const getJSON = (id) => {
        const v = getVal(id);
        try { return v ? JSON.parse(v) : []; } catch { return []; }
    };

    const payload = {
        name: getVal('p-name'),
        age: getInt('p-age'),
        gender: getVal('p-gender'),
        height_cm: getNum('p-height-cm'),
        weight_kg: getNum('p-weight'),
        shoe_size_us: getNum('p-shoe-us'),
        shoe_size_uk: getNum('p-shoe-uk'),
        shoe_size_eu: getNum('p-shoe-eu'),
        skin_tone: getVal('p-skin-tone'),
        undertone: getVal('p-undertone'),
        body_type: getVal('p-body-type'),
        preferred_fit: getVal('p-preferred-fit'),
        preferred_styles: getJSON('p-preferred-styles'),
        favorite_colors: favoriteColors,
        avoid_colors: avoidColors,
        notes: getVal('p-notes'),
    };

    // Remove null values
    Object.keys(payload).forEach(k => {
        if (payload[k] === null || payload[k] === '') delete payload[k];
    });

    try {
        const response = await fetch(`${API_BASE}/api/profile/`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) throw new Error('Failed to save profile');

        currentProfile = await response.json();
        updateProfileCompletion(currentProfile);
        updateProfileDot(currentProfile);

        btnText.textContent = '✅ Saved!';
        statusEl.textContent = 'Profile saved successfully';
        statusEl.className = 'save-status success';

        setTimeout(() => {
            btnText.textContent = '💾 Save Profile';
            statusEl.textContent = '';
            btn.disabled = false;
        }, 2500);

    } catch (error) {
        console.error('Save profile error:', error);
        btnText.textContent = '❌ Failed';
        statusEl.textContent = 'Could not save. Is the server running?';
        statusEl.className = 'save-status error';
        setTimeout(() => {
            btnText.textContent = '💾 Save Profile';
            statusEl.textContent = '';
            btn.disabled = false;
        }, 3000);
    }
}

function updateProfileCompletion(profile) {
    const fields = [
        profile.name, profile.age, profile.gender,
        profile.height_cm, profile.shoe_size_us,
        profile.skin_tone, profile.undertone,
        profile.body_type, profile.preferred_fit,
        (profile.preferred_styles || []).length > 0 ? true : null,
    ];
    const filled = fields.filter(f => f !== null && f !== undefined && f !== '').length;
    const percent = Math.round((filled / fields.length) * 100);

    document.getElementById('completion-percent').textContent = `${percent}%`;
    document.getElementById('progress-bar-fill').style.width = `${percent}%`;

    const hint = document.getElementById('completion-hint');
    if (percent === 100) {
        hint.textContent = '🎉 Profile complete! Your stylist knows you well.';
    } else if (percent >= 60) {
        hint.textContent = `Almost there! Fill in a few more details for better recommendations.`;
    } else {
        hint.textContent = `Fill in your details to get personalized style recommendations`;
    }
}

function updateProfileDot(profile) {
    const dot = document.getElementById('profile-dot');
    if (dot) dot.hidden = profile.is_complete;
}

// ===================================
// AI STYLIST CHAT
// ===================================

function initChat() {
    const input = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send');

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
}

async function sendMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message) return;

    appendMessage('user', message);
    input.value = '';

    const thinkingId = appendMessage('assistant', '<span class="loading"></span> Checking your wardrobe...');

    try {
        const weatherData = parseWeatherIntent(message);

        const response = await fetch(`${API_BASE}/api/mcp/get_items_for_weather`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(weatherData)
        });

        if (!response.ok) throw new Error('Failed to get suggestions');
        const result = await response.json();

        document.getElementById(thinkingId)?.remove();

        // Build personalized context from profile
        let profileContext = '';
        if (currentProfile && currentProfile.name) {
            profileContext = `For ${currentProfile.name}`;
            if (currentProfile.body_type) profileContext += ` (${currentProfile.body_type} build)`;
            if (currentProfile.preferred_fit) profileContext += `, preferring ${currentProfile.preferred_fit} fit`;
            profileContext += ': ';
        }

        let responseHtml = `${profileContext}Based on ${result.weather.temperature}°C weather, here are suggestions from your wardrobe:`;

        const allItems = Object.values(result.items_by_category).flat();
        if (allItems.length > 0) {
            responseHtml += '<div class="outfit-suggestion">';
            for (const item of allItems.slice(0, 4)) {
                const itemResponse = await fetch(`${API_BASE}/api/mcp/get_image/${item.id}`);
                if (itemResponse.ok) {
                    const itemData = await itemResponse.json();
                    responseHtml += `<img src="${API_BASE}${itemData.image_url}" class="outfit-item" alt="${itemData.description}" title="${itemData.description}">`;
                }
            }
            responseHtml += '</div>';
        } else {
            responseHtml += '<br><br>No matching items found. Try uploading more clothes!';
        }

        appendMessage('assistant', responseHtml);

    } catch (error) {
        console.error('Stylist error:', error);
        document.getElementById(thinkingId)?.remove();
        appendMessage('assistant', 'Sorry, I had trouble accessing your wardrobe. Please try again.');
    }
}

function parseWeatherIntent(message) {
    const msg = message.toLowerCase();

    let temperature = 22;
    if (msg.includes('cold') || msg.includes('winter')) temperature = 10;
    else if (msg.includes('cool') || msg.includes('bit cold')) temperature = 18;
    else if (msg.includes('hot') || msg.includes('summer')) temperature = 32;

    const is_raining = msg.includes('rain');

    let time_of_day = 'day';
    if (msg.includes('evening') || msg.includes('dinner') || msg.includes('night')) {
        time_of_day = 'evening';
    } else if (msg.includes('morning')) {
        time_of_day = 'morning';
    }

    return { temperature, is_raining, time_of_day };
}

function appendMessage(role, content) {
    const container = document.getElementById('chat-messages');
    const id = 'msg-' + Date.now();
    const div = document.createElement('div');
    div.id = id;
    div.className = `message ${role}`;

    const avatar = role === 'assistant' ? '✨' : (currentProfile?.name?.[0]?.toUpperCase() || '👤');
    div.innerHTML = `
        <div class="message-avatar">${avatar}</div>
        <div class="message-content">${content}</div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return id;
}

// ===================================
// GLOBAL EXPORTS
// ===================================

window.saveItem = saveItem;
window.closeModal = closeModal;
window.saveProfile = saveProfile;
window.selectSkinTone = selectSkinTone;
window.selectUndertone = selectUndertone;
window.toggleStyle = toggleStyle;
window.addColor = addColor;
window.removeColor = removeColor;
window.setHeightUnit = setHeightUnit;
window.convertShoeSize = convertShoeSize;
