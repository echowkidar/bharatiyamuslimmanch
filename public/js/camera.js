// Photo fields, shared by the website and the admin panel.
// On a phone, tapping a photo field opens the camera directly; a small button next to it still opens the gallery.
// Camera photos are far bigger than the upload limit, so they are made smaller here before they are sent.
(() => {
  const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const WIDTH = 1800; // the width the server stores; anything wider is thrown away there anyway

  async function shrink(file) {
    const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
    if (!heic && (file.type !== 'image/jpeg' || file.size < 1.5e6)) return file;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode(); // an <img> also applies the photo's own rotation
      const k = Math.min(1, WIDTH / img.naturalWidth), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
      return blob && (heic || blob.size < file.size) ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch (e) { return file; } finally { URL.revokeObjectURL(url); } // unreadable here: the server decides
  }

  // facing: 'user' = selfie camera, 'environment' = back camera
  function wire(input, { facing = 'environment', label, cls = 'btn', after = input }) {
    if (!PHONE || !input || input.dataset.cam) return;
    input.dataset.cam = '1'; input.setAttribute('capture', facing);
    let gallery = false, kept = [];
    input.addEventListener('click', () => { if (gallery) input.removeAttribute('capture'); else input.setAttribute('capture', facing); gallery = false; });
    // the camera gives one photo at a time: where several are allowed, each new one is added to the earlier ones
    if (input.multiple) input.addEventListener('change', () => {
      const dt = new DataTransfer(); kept = [...kept, ...input.files]; kept.forEach((f) => dt.items.add(f)); input.files = dt.files;
    });
    const b = document.createElement('button'); b.type = 'button'; b.className = cls + ' cam-gal'; b.textContent = label;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); gallery = true; input.click(); });
    after.after(b);
  }

  // the form's data, with its photos made smaller
  async function formData(form) {
    const fd = new FormData(form);
    for (const i of form.querySelectorAll('input[type=file][name]')) if (i.files[0]) { const f = await shrink(i.files[0]); fd.set(i.name, f, f.name); }
    return fd;
  }
  window.BMM_CAM = { PHONE, shrink, wire, formData };
})();
