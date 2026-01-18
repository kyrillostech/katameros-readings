
/**
 * Katameros Pro - Application Logic
 * Fetches daily readings from API and renders them with animations.
 */

// Configuration
const CONFIG = {
    // apiUrl: 'http://localhost:5241', // Local (if running)
    apiUrl: 'https://api.katameros.app', // Public Production API
    languageId: 3, // Arabic
    calendar: 'gregorian'
};

// State
let currentState = {
    data: null, // Full API response
    activeTab: 'vespers', // vespers, matins, liturgy
    loading: false
};

// DOM Elements
const ui = {
    copticDate: document.getElementById('coptic-date'),
    gregorianDate: document.getElementById('gregorian-date'),
    container: document.getElementById('readings-container'),
    tabs: document.querySelectorAll('.nav-btn'),
    template: document.getElementById('reading-card-template')
};

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    setupEventListeners();
    await fetchDailyReadings();
}

function setupEventListeners() {
    ui.tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabId = tab.dataset.tab;
            setActiveTab(tabId);
        });
    });
}

// ------ API Interaction ------

async function fetchDailyReadings() {
    setLoading(true);

    try {
        const today = new Date();
        const dateStr = formatDate(today); // dd-mm-yyyy

        console.log(`Fetching readings for: ${dateStr}`);

        const response = await fetch(`${CONFIG.apiUrl}/readings/${CONFIG.calendar}/${dateStr}?languageId=${CONFIG.languageId}`);

        if (!response.ok) {
            throw new Error('Failed to fetch readings');
        }

        const data = await response.json();
        currentState.data = data;

        updateHeaderDates(data);
        renderReadings();

    } catch (error) {
        console.error(error);
        ui.container.innerHTML = `
            <div class="glass-panel" style="padding: 2rem; text-align: center; color: #ef4444;">
                <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 1rem;"></i>
                <h3>حدث خطأ أثناء تحميل القراءات</h3>
                <p>يرجى التحقق من الاتصال بالإنترنت والمحاولة مرة أخرى.</p>
                <div style="margin-top: 1rem; font-size: 0.8rem; opacity: 0.7;">${error.message}</div>
                <button onclick="fetchDailyReadings()" class="action-btn" style="margin-top: 1rem;">إعادة المحاولة</button>
            </div>
        `;
    } finally {
        setLoading(false);
    }
}

// ------ Date Utilities ------

function formatDate(date) {
    const d = date.getDate().toString().padStart(2, '0');
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const y = date.getFullYear();
    return `${d}-${m}-${y}`;
}

// Helper: Robust Gregorian to Coptic Converter
function convertToCoptic(date) {
    let d = new Date(date);
    try {
        const copticDateString = new Intl.DateTimeFormat('ar-EG-u-ca-coptic', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }).format(d);

        return copticDateString.replace(' ERA1', '').trim();
    } catch (e) {
        console.error("Intl Coptic not supported", e);
        return "تاريخ قبطي";
    }
}

function updateHeaderDates(data) {
    const today = new Date();

    // Format Gregorian: 18 يناير 2026
    const gregOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    ui.gregorianDate.textContent = today.toLocaleDateString('ar-EG', gregOptions);

    // --- Coptic Date Logic ---
    let copticDateText = "";

    // 1. Try built-in Intl API (Most Reliable)
    copticDateText = convertToCoptic(today);

    ui.copticDate.textContent = copticDateText;
}

// ------ Rendering ------

function renderReadings() {
    if (!currentState.data || !currentState.data.sections) return;

    ui.container.innerHTML = '';

    // Identify the target section based on tab
    const currentTab = currentState.activeTab;
    let targetSectionTitleKeyword = "";

    if (currentTab === 'vespers') targetSectionTitleKeyword = "عشية";
    else if (currentTab === 'matins') targetSectionTitleKeyword = "باكر";
    else if (currentTab === 'liturgy') targetSectionTitleKeyword = "قداس"; // Includes "القداس"

    // Find the section
    const section = currentState.data.sections.find(s => s.title && s.title.includes(targetSectionTitleKeyword));

    if (!section) {
        ui.container.innerHTML = `
            <div class="glass-panel" style="padding: 2rem; text-align: center;">
                <p>لا توجد قراءات متاحة لهذا القسم اليوم.</p>
            </div>
        `;
        return;
    }

    // Iterate through subsections and readings
    let readingIndex = 0;
    section.subSections.forEach(sub => {
        sub.readings.forEach(reading => {
            // Some readings need a fallback title if null
            let displayTitle = reading.title;
            if (!displayTitle) {
                // Infer from subsection title or context
                displayTitle = sub.title || "قراءة";
            }

            // Special handling for "Synaxarium" if it's just a container
            if (displayTitle === "السنكسار" && (!reading.html && !reading.passages)) {
                // Skip container headers if they are empty
            }

            const card = createReadingCard(reading, displayTitle, readingIndex++);
            ui.container.appendChild(card);
        });
    });
}

function createReadingCard(reading, defaultTitle, index) {
    const clone = ui.template.content.cloneNode(true);
    const article = clone.querySelector('article');

    article.style.animationDelay = `${index * 0.1}s`;

    // --- Header ---
    const titleEl = clone.querySelector('.reading-title');
    titleEl.textContent = defaultTitle;

    // --- Reference ---
    const refContainer = clone.querySelector('.reading-reference');
    const refTextEl = clone.querySelector('.ref-text');

    let referenceText = "";

    if (reading.passages && reading.passages.length > 0) {
        // Collect references
        const refs = reading.passages.map(p => {
            // Combine book name and ref: "مزامير 42:2,5"
            return `${p.bookTranslation} ${p.ref}`;
        });
        referenceText = refs.join(' | ');
    } else if (reading.title) {
        // For Synaxarium entries, maybe date or simple text
        // referenceText = "السنكسار"; 
    }

    if (referenceText) {
        refTextEl.textContent = referenceText;
    } else {
        refContainer.style.display = 'none';
    }

    // --- Body Content ---
    const bodyContainer = clone.querySelector('.reading-body');
    let contentHtml = "";

    // 1. Introduction
    if (reading.introduction) {
        contentHtml += `<div class="reading-intro">${reading.introduction}</div>`;
    }

    // 2. Main Content (HTML or Passages)
    if (reading.html) {
        // Direct HTML (e.g. Synaxarium)
        contentHtml += reading.html;
    } else if (reading.passages) {
        // Bible Passages
        reading.passages.forEach(passage => {
            if (passage.verses) {
                passage.verses.forEach(verse => {
                    // Check if it's a Psalm vs Gospel style (Psalms often just text, Gospel might need numbers)
                    // Usually we just show text. Add verse number if needed.
                    contentHtml += `<span class="verse"><span class="verse-num">${verse.number}</span> ${verse.text} </span>`;
                });
            }
        });
    }

    // 3. Conclusion
    if (reading.conclusion) {
        contentHtml += `<div class="reading-conclusion">${reading.conclusion}</div>`;
    }

    bodyContainer.innerHTML = contentHtml;

    return clone;
}

// ------ Tab Management ------

function setActiveTab(tabId) {
    currentState.activeTab = tabId;

    // Update UI
    ui.tabs.forEach(t => {
        t.classList.toggle('active', t.dataset.tab === tabId);
    });

    renderReadings();
}

function setLoading(isLoading) {
    currentState.loading = isLoading;
    if (isLoading) {
        ui.container.innerHTML = `
            <div class="loading-state glass-panel">
                <div class="spinner"></div>
                <p>جاري تحميل القراءات...</p>
            </div>
        `;
    }
}
