const manifest = new URL('manifest.json', document.baseURI);
const installLink = document.querySelector('#install-link');
const manifestInput = document.querySelector('#manifest-url');
const copyButton = document.querySelector('#copy-button');
const status = document.querySelector('#copy-status');

manifestInput.value = manifest.href;

if (manifest.protocol === 'https:') {
  installLink.href = 'stremio://' + manifest.host + manifest.pathname;
} else {
  installLink.href = '#instalacao';
  installLink.addEventListener('click', () => {
    status.textContent = 'A instalação pelo Stremio precisa do endereço público HTTPS.';
  });
}

copyButton.hidden = false;
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(manifest.href);
    status.textContent = 'URL do manifesto copiada.';
  } catch {
    manifestInput.focus();
    manifestInput.select();
    let copied = false;
    try { copied = document.execCommand?.('copy'); } catch { /* Keep the URL selected. */ }
    status.textContent = copied ? 'URL do manifesto copiada.' : 'A URL foi selecionada. Copie-a pelo menu do dispositivo.';
  }
});

manifestInput.addEventListener('focus', () => manifestInput.select());
