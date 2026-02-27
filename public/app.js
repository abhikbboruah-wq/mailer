// ── DOM refs ──
const form = document.getElementById('fact-form');
const factInput = document.getElementById('fact');
const recipientInput = document.getElementById('recipient-email');
const sendBtn = document.getElementById('send-btn');
const factsList = document.getElementById('facts-list');
const factsCount = document.getElementById('facts-count');
const emptyState = document.getElementById('empty-state');
const toast = document.getElementById('toast');
const toastIcon = document.getElementById('toast-icon');
const toastMessage = document.getElementById('toast-message');

// Image upload refs
const uploadArea = document.getElementById('upload-area');
const imageInput = document.getElementById('image-input');
const uploadPlaceholder = document.getElementById('upload-placeholder');
const uploadPreview = document.getElementById('upload-preview');
const previewImg = document.getElementById('preview-img');
const removeImageBtn = document.getElementById('remove-image-btn');

// ── Toast ──
let toastTimeout;
function showToast(message, isError = false) {
    clearTimeout(toastTimeout);
    toastIcon.textContent = isError ? '❌' : '✅';
    toastMessage.textContent = message;
    toast.classList.toggle('toast--error', isError);
    toast.classList.add('show');
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ── Image Upload ──
let selectedFile = null;

uploadArea.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
        handleImageSelect(e.target.files[0]);
    }
});

// Drag and drop
// Drag and drop
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('drag-over');
});

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/')) {
            handleImageSelect(file);
        } else {
            showToast('Please drop an image file', true);
        }
    }
});

// Clipboard Paste
window.addEventListener('paste', async (e) => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    let imageItem = null;
    let textUrl = null;

    for (const item of items) {
        if (item.type.indexOf('image') !== -1) {
            imageItem = item;
            break;
        }
        if (item.type === 'text/plain') {
            const text = await new Promise(resolve => item.getAsString(resolve));
            if (text.match(/\.(jpeg|jpg|gif|png|webp|svg)(\?.*)?$/i) || text.startsWith('data:image/')) {
                textUrl = text;
            }
        }
    }

    if (imageItem) {
        const file = imageItem.getAsFile();
        handleImageSelect(file);
        showToast('Image pasted from clipboard! 📋');
    } else if (textUrl) {
        try {
            showToast('Fetching image from URL... ⏳');
            const res = await fetch(textUrl);
            const blob = await res.blob();
            if (!blob.type.startsWith('image/')) throw new Error('Not an image');

            const filename = textUrl.split('/').pop().split('?')[0] || 'pasted-image';
            const file = new File([blob], filename, { type: blob.type });
            handleImageSelect(file);
            showToast('Image URL captured! 🔗');
        } catch (err) {
            console.error('URL paste error:', err);
            showToast('Could not fetch image from URL (CORS or Invalid Link)', true);
        }
    }
});

function handleImageSelect(file) {
    if (file.size > 10 * 1024 * 1024) {
        showToast('Image must be under 10 MB', true);
        return;
    }
    selectedFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
        previewImg.src = e.target.result;
        uploadPlaceholder.style.display = 'none';
        uploadPreview.style.display = 'inline-block';
    };
    reader.readAsDataURL(file);
}

removeImageBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    clearImage();
});

function clearImage() {
    selectedFile = null;
    imageInput.value = '';
    previewImg.src = '';
    uploadPlaceholder.style.display = 'flex';
    uploadPreview.style.display = 'none';
}

// ── Render facts ──
function renderFacts(facts) {
    factsCount.textContent = facts.length;

    if (facts.length === 0) {
        emptyState.style.display = 'block';
        const items = factsList.querySelectorAll('.fact-item');
        items.forEach(item => item.remove());
        return;
    }

    emptyState.style.display = 'none';
    factsList.innerHTML = '';

    facts.forEach((f) => {
        const el = document.createElement('div');
        el.className = 'fact-item';

        const date = new Date(f.sentAt);
        const formattedDate = date.toLocaleDateString('en-AU', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });

        const imageThumb = f.image
            ? `<div class="fact-item__image"><img src="/uploads/${escapeHTML(f.image)}" alt="Attached" /></div>`
            : '';

        el.innerHTML = `
      <div class="fact-item__header">
        <span class="fact-item__subject">${escapeHTML(f.subject)}</span>
        <span class="fact-item__date">${formattedDate}</span>
      </div>
      <div class="fact-item__body">${escapeHTML(f.fact)}</div>
      ${imageThumb}
      <div class="fact-item__recipient">📧 ${escapeHTML(f.recipient)}</div>
    `;
        factsList.appendChild(el);
    });
}

function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ── Load history ──
async function loadFacts() {
    try {
        const res = await fetch('/api/facts');
        const facts = await res.json();
        renderFacts(facts);
    } catch (err) {
        console.error('Failed to load facts:', err);
    }
}

// ── Send fact ──
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fact = factInput.value.trim();
    if (!fact) {
        showToast('Please enter an amazing fact!', true);
        factInput.focus();
        return;
    }

    sendBtn.classList.add('loading');

    try {
        const formData = new FormData();
        formData.append('fact', fact);
        if (recipientInput.value.trim()) formData.append('recipientEmail', recipientInput.value.trim());
        if (selectedFile) formData.append('image', selectedFile);

        const res = await fetch('/api/send', {
            method: 'POST',
            body: formData,
        });

        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.error || 'Something went wrong');
        }

        showToast('Fact sent successfully! 🎉');
        factInput.value = '';
        clearImage();

        await loadFacts();
    } catch (err) {
        showToast(err.message, true);
    } finally {
        sendBtn.classList.remove('loading');
    }
});

// ── Init ──
loadFacts();
