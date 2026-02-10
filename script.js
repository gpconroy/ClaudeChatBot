// ============================================================
// CONFIGURATION — Edit these values to connect your n8n chatbot
// ============================================================
//
// SETUP INSTRUCTIONS:
// 1. In n8n, create a Webhook node set to POST
// 2. Copy the "Production URL" from the webhook node
// 3. Paste it below as the N8N_WEBHOOK_URL value
// 4. Your webhook should accept { "message": "user text" }
//    and return { "message": "bot reply" }
//
// CORS NOTE: If calling from a file:// URL or different domain,
// you may need to add a "Respond to Webhook" node in n8n with
// the header Access-Control-Allow-Origin: *
//
const N8N_WEBHOOK_URL = '/api/chat';

const CHAT_CONFIG = {
    botName: 'SYSTEM',
    welcomeMessages: [
        'Initializing secure connection...',
        'Encryption protocols active.',
        'Welcome to the Matrix. Ask me anything.',
    ],
    errorMessage: 'Connection lost. Please try again.',
    placeholderResponse: 'I received your message. The system is currently in standalone mode. Connect an n8n webhook to enable full responses.',
    typewriterSpeed: 20, // milliseconds per character
};

// Command history storage
let commandHistory = [];
let historyIndex = -1;

// ============================================================
// MATRIX RAIN — Canvas background animation
// ============================================================

const canvas = document.getElementById('matrix-rain');
const ctx = canvas.getContext('2d');

const KATAKANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
const DIGITS = '0123456789';
const LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CHARS = KATAKANA + DIGITS + LATIN;

let columns = [];
let fontSize = 14;
let columnCount = 0;
let rainAnimationId = null;

function initRain() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    fontSize = 14;
    columnCount = Math.floor(canvas.width / fontSize);
    columns = new Array(columnCount).fill(0);
}

function drawRain() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = fontSize + 'px monospace';

    // Draw normal green characters first (the trail)
    ctx.fillStyle = '#00FF00';
    for (let i = 0; i < columnCount; i++) {
        const char = CHARS[Math.floor(Math.random() * CHARS.length)];
        const x = i * fontSize;
        const y = columns[i] * fontSize;

        ctx.fillText(char, x, y);
    }

    // Draw bright white lead characters on top
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < columnCount; i++) {
        const char = CHARS[Math.floor(Math.random() * CHARS.length)];
        const x = i * fontSize;
        const y = columns[i] * fontSize;

        // Only draw the lead character (current position)
        ctx.fillText(char, x, y);

        if (y > canvas.height && Math.random() > 0.975) {
            columns[i] = 0;
        }
        columns[i]++;
    }

    rainAnimationId = requestAnimationFrame(drawRain);
}

// Debounced resize handler
let resizeTimeout;
window.addEventListener('resize', function () {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(initRain, 150);
});

// Pause when tab is hidden
document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
        cancelAnimationFrame(rainAnimationId);
    } else {
        drawRain();
    }
});

initRain();
drawRain();

// ============================================================
// CHAT LOGIC
// ============================================================

const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');

let isWaiting = false;

function addMessage(text, type) {
    const msgEl = document.createElement('div');
    msgEl.classList.add('message', type);

    if (type === 'user') {
        const prefix = document.createElement('span');
        prefix.classList.add('message-prefix');
        prefix.textContent = '> ';
        msgEl.appendChild(prefix);
        msgEl.appendChild(document.createTextNode(text));
        messagesEl.appendChild(msgEl);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (type === 'bot') {
        const prefix = document.createElement('span');
        prefix.classList.add('message-prefix');
        prefix.textContent = '[' + CHAT_CONFIG.botName + '] ';
        msgEl.appendChild(prefix);
        messagesEl.appendChild(msgEl);

        // Typewriter effect for bot messages
        typewriteText(msgEl, text);
        return msgEl;
    } else {
        msgEl.textContent = text;
        messagesEl.appendChild(msgEl);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    return msgEl;
}

// Typewriter effect function
function typewriteText(element, text) {
    let index = 0;
    const textNode = document.createTextNode('');
    element.appendChild(textNode);

    function typeNextChar() {
        if (index < text.length) {
            textNode.textContent += text[index];
            index++;
            messagesEl.scrollTop = messagesEl.scrollHeight;
            setTimeout(typeNextChar, CHAT_CONFIG.typewriterSpeed);
        }
    }

    typeNextChar();
}

function showTyping() {
    const indicator = document.createElement('div');
    indicator.classList.add('typing-indicator');
    indicator.id = 'typing';
    for (let i = 0; i < 3; i++) {
        indicator.appendChild(document.createElement('span'));
    }
    messagesEl.appendChild(indicator);
    messagesEl.scrollTop = messagesEl.scrollHeight;
}

function removeTyping() {
    const indicator = document.getElementById('typing');
    if (indicator) indicator.remove();
}

async function callWebhook(message) {
    if (!N8N_WEBHOOK_URL) {
        await new Promise(function (resolve) { setTimeout(resolve, 800); });
        return CHAT_CONFIG.placeholderResponse;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(function () { controller.abort(); }, 30000);

    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: message }),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error('HTTP ' + response.status);
        }

        const data = await response.json();
        const text = data.message || data.response || data.output || data.text || data.reply || data.answer || data.content || '';
        return text || JSON.stringify(data);
    } catch (err) {
        clearTimeout(timeoutId);
        console.error('Webhook error:', err);
        return CHAT_CONFIG.errorMessage;
    }
}

async function handleSend() {
    const text = inputEl.value.trim();
    if (!text || isWaiting) return;

    isWaiting = true;

    // Add to command history
    commandHistory.push(text);
    historyIndex = commandHistory.length;

    inputEl.value = '';
    inputEl.disabled = true;
    sendBtn.disabled = true;

    addMessage(text, 'user');
    showTyping();

    const reply = await callWebhook(text);

    removeTyping();
    addMessage(reply, 'bot');

    isWaiting = false;
    inputEl.disabled = false;
    sendBtn.disabled = false;
    inputEl.focus();
}

// Input event listeners
sendBtn.addEventListener('click', handleSend);
inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        handleSend();
    } else if (e.key === 'ArrowUp') {
        // Navigate backward through command history
        e.preventDefault();
        if (commandHistory.length > 0 && historyIndex > 0) {
            historyIndex--;
            inputEl.value = commandHistory[historyIndex];
        }
    } else if (e.key === 'ArrowDown') {
        // Navigate forward through command history
        e.preventDefault();
        if (historyIndex < commandHistory.length - 1) {
            historyIndex++;
            inputEl.value = commandHistory[historyIndex];
        } else if (historyIndex === commandHistory.length - 1) {
            historyIndex = commandHistory.length;
            inputEl.value = '';
        }
    }
});

// ============================================================
// BOOT SEQUENCE — display before terminal appears
// ============================================================

const bootSequenceLines = [
    'BIOS Version 1.33.7 Matrix Edition',
    'Detecting hardware...',
    'CPU: Neural Processing Unit [OK]',
    'RAM: 16384 MB [OK]',
    'Loading kernel modules...',
    'Initializing neural interface drivers...',
    'Establishing encrypted connection...',
    'Matrix Protocol v3.0 [ACTIVE]',
    'Mounting reality filesystem...',
    'Starting system services...',
    'Connection secure. System ready.',
];

function showBootSequence() {
    const terminal = document.getElementById('terminal');
    terminal.style.opacity = '0';

    bootSequenceLines.forEach(function (line, i) {
        setTimeout(function () {
            addMessage(line, 'system');
        }, i * 180);
    });

    // Fade in terminal and show welcome messages
    setTimeout(function () {
        terminal.style.transition = 'opacity 0.8s ease';
        terminal.style.opacity = '1';
        setTimeout(showWelcome, 400);
    }, bootSequenceLines.length * 180 + 300);
}

function showWelcome() {
    CHAT_CONFIG.welcomeMessages.forEach(function (msg, i) {
        setTimeout(function () {
            addMessage(msg, 'system');
        }, i * 700);
    });

    // Focus input after welcome messages finish
    setTimeout(function () {
        inputEl.focus();
    }, CHAT_CONFIG.welcomeMessages.length * 700 + 200);
}

showBootSequence();

// ============================================================
// TERMINAL DOTS FUNCTIONALITY
// ============================================================

const terminal = document.getElementById('terminal');
const redDot = document.querySelector('.terminal-dot.red');
const yellowDot = document.querySelector('.terminal-dot.yellow');
const greenDot = document.querySelector('.terminal-dot.green');

let isMinimized = false;
let isFullscreen = false;
let originalStyles = {
    width: '',
    height: '',
    maxWidth: '',
    maxHeight: '',
    top: '',
    left: '',
    transform: '',
};

// Red dot: fade to black and reload
redDot.addEventListener('click', function () {
    terminal.style.transition = 'opacity 0.5s ease';
    terminal.style.opacity = '0';
    setTimeout(function () {
        location.reload();
    }, 500);
});

// Yellow dot: minimize/restore
yellowDot.addEventListener('click', function () {
    if (isMinimized) {
        // Restore
        terminal.style.transition = 'all 0.3s ease';
        terminal.style.transform = originalStyles.transform;
        terminal.style.width = originalStyles.width;
        terminal.style.height = originalStyles.height;
        terminal.style.opacity = '1';
        isMinimized = false;
    } else {
        // Save original styles
        originalStyles.transform = window.getComputedStyle(terminal).transform;
        originalStyles.width = window.getComputedStyle(terminal).width;
        originalStyles.height = window.getComputedStyle(terminal).height;

        // Minimize
        terminal.style.transition = 'all 0.3s ease';
        terminal.style.transform = 'translate(-50%, -50%) scale(0.1)';
        terminal.style.opacity = '0.3';
        isMinimized = true;
    }
});

// Green dot: fullscreen/restore
greenDot.addEventListener('click', function () {
    if (isFullscreen) {
        // Restore
        terminal.style.transition = 'all 0.3s ease';
        terminal.style.width = originalStyles.width;
        terminal.style.height = originalStyles.height;
        terminal.style.maxWidth = originalStyles.maxWidth;
        terminal.style.maxHeight = originalStyles.maxHeight;
        terminal.style.top = originalStyles.top;
        terminal.style.left = originalStyles.left;
        terminal.style.transform = originalStyles.transform;
        isFullscreen = false;
    } else {
        // Save original styles
        originalStyles.width = terminal.style.width || '';
        originalStyles.height = terminal.style.height || '';
        originalStyles.maxWidth = terminal.style.maxWidth || '';
        originalStyles.maxHeight = terminal.style.maxHeight || '';
        originalStyles.top = terminal.style.top || '';
        originalStyles.left = terminal.style.left || '';
        originalStyles.transform = terminal.style.transform || '';

        // Go fullscreen
        terminal.style.transition = 'all 0.3s ease';
        terminal.style.width = '100vw';
        terminal.style.height = '100vh';
        terminal.style.maxWidth = '100vw';
        terminal.style.maxHeight = '100vh';
        terminal.style.top = '50%';
        terminal.style.left = '50%';
        terminal.style.transform = 'translate(-50%, -50%)';
        isFullscreen = true;
    }
});

// ============================================================
// MOBILE — keep input visible when keyboard opens
// ============================================================

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
        if (terminal && !isFullscreen && !isMinimized) {
            terminal.style.height = window.visualViewport.height * 0.88 + 'px';
        }
    });
}
