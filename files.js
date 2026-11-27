// File validation, client-side image compression (saves mobile data) and Supabase Storage uploads.
import { supabase } from './supabase.js';

export const LIMITS = {
  image: { max: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  doc: { max: 8 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
};

export function validateFile(file, kind = 'image') {
  const l = LIMITS[kind];
  if (!l.types.includes(file.type)) return kind === 'doc' ? 'Use a JPG, PNG, WebP or PDF file.' : 'Use a JPG, PNG or WebP image.';
  if (file.size > l.max) return `File is too large. Maximum ${Math.round(l.max / 1048576)} MB.`;
  return null;
}

export async function compressImage(file, maxDim = 1280, quality = 0.8) {
  if (!file.type.startsWith('image/') || file.size < 150 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

const safeName = (n) => n.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-60) || 'file';

// Uploads into <bucket>/<userId>/<prefix>-<timestamp>-<name>. Returns { path, publicUrl? }.
export async function uploadFile(bucket, userId, prefix, file) {
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName(file.name)}`;
  let error;
  for (let attempt = 1; attempt <= 3; attempt++) { // weak phone data often drops one try; retry quietly
    ({ error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false }));
    if (!error || !/fetch|network|load failed|timeout/i.test(error.message || '')) break;
    await new Promise((r) => setTimeout(r, 1200 * attempt));
  }
  if (error) throw new Error(`Could not upload ${file.name} (${Math.round(file.size / 1024)} KB): ${error.message}`);
  const out = { path };
  if (bucket !== 'verification-docs') out.publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  return out;
}

// Turns every <input type="file"> into a large button + live preview. The native input stays in the DOM
// (visually hidden) and a <label for> opens it, which works in more mobile browsers/webviews than script clicks.
// Add data-capture to an image input to also offer a "Take photo" button that opens the phone camera.
export function enhanceFileInputs(root = document) {
  root.querySelectorAll('input[type=file]:not([data-enhanced])').forEach((input) => {
    input.dataset.enhanced = '1';
    input.classList.remove('input'); input.classList.add('file-native');
    const images = !(input.accept || '').includes('pdf');
    const ui = document.createElement('div'); ui.className = 'file-ui';
    const btns = document.createElement('div'); btns.className = 'file-ui__btns';
    const choose = document.createElement('label');
    choose.htmlFor = input.id; choose.className = 'btn btn--ghost file-btn';
    choose.textContent = input.multiple ? (images ? 'Choose photos' : 'Choose files') : (images ? 'Choose photo' : 'Choose file');
    btns.append(choose);
    if (input.dataset.capture && images) {
      const cam = document.createElement('input');
      cam.type = 'file'; cam.accept = 'image/*'; cam.setAttribute('capture', 'user'); cam.id = `${input.id}-cam`; cam.className = 'file-native'; cam.dataset.enhanced = '1';
      const camLabel = document.createElement('label'); camLabel.htmlFor = cam.id; camLabel.className = 'btn btn--ghost file-btn'; camLabel.textContent = 'Take photo';
      cam.addEventListener('change', () => {
        const f = cam.files && cam.files[0]; if (!f) return;
        try { const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* browser cannot copy files; ignore */ }
      });
      btns.append(camLabel, cam);
    }
    const list = document.createElement('div'); list.className = 'file-list'; list.setAttribute('aria-live', 'polite');
    ui.append(btns, list); input.after(ui);

    let urls = [];
    const render = () => {
      urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; list.textContent = '';
      const files = [...input.files];
      files.forEach((f) => {
        const row = document.createElement('div'); row.className = 'file-item';
        if (f.type.startsWith('image/')) {
          // Decode a tiny thumbnail, never the full photo: a 12 MP phone photo can exhaust memory on low-end phones and crash the browser.
          const img = document.createElement('img'); img.alt = ''; img.width = 56; img.height = 56; row.append(img);
          if (typeof createImageBitmap === 'function') {
            createImageBitmap(f, { resizeWidth: 112, resizeQuality: 'low' }).then((bmp) => {
              const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
              c.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
              img.src = c.toDataURL('image/jpeg', 0.7);
            }).catch(() => { img.remove(); });
          } else img.remove();
        }
        else { const ic = document.createElement('div'); ic.className = 'file-ico'; ic.textContent = '📄'; row.append(ic); }
        const txt = document.createElement('span'); txt.textContent = f.name;
        const size = document.createElement('small'); size.textContent = f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`;
        txt.append(size); row.append(txt); list.append(row);
      });
      if (files.length) {
        const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'btn btn--ghost btn--sm file-clear';
        clear.textContent = files.length > 1 ? 'Clear selection' : 'Remove';
        clear.addEventListener('click', () => { input.value = ''; render(); });
        list.append(clear);
      }
    };
    input.addEventListener('change', render);
  });
}
