const LOCAL_VERSION_URL = 'version.txt';
const REMOTE_VERSION_URL =
  'https://raw.githubusercontent.com/Tommy0412/slavid_app/refs/heads/main/version.txt';

const DOWNLOAD_URL =
  'https://github.com/Tommy0412/slavid_app/releases/latest';

function withTimestamp(url) {
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + 'v=' + Date.now();
}

async function fetchVersion(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load ${url}`);
  return (await res.text()).trim();
}

function showUpdate(local, remote) {
  document.getElementById('localVer').textContent = local;
  document.getElementById('remoteVer').textContent = remote;
  document.getElementById('downloadLink').href = DOWNLOAD_URL;
  document.getElementById('updateBox').style.display = 'block';
}

(async function checkVersion() {
  try {
    const [localVer, remoteVer] = await Promise.all([
	  fetchVersion(withTimestamp(LOCAL_VERSION_URL)),
	  fetchVersion(withTimestamp(REMOTE_VERSION_URL))
    ]);

    if (localVer !== remoteVer) {
      showUpdate(localVer, remoteVer);
    }
  } catch (err) {
    console.error('Version check failed:', err);
  }
})();
