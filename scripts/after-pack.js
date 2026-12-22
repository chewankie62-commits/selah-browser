'use strict';
/* Patches the Windows executable icon & version metadata using pure-JS resedit
 * (no Wine required) and Authenticode-signs the inner Selah.exe with jsign
 * when a signing PFX is supplied. A local self-signed certificate is a build
 * test, not a verified publisher identity.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ResEdit = require('resedit');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const root = path.join(__dirname, '..');
  const pkg = require(path.join(root, 'package.json'));
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(root, 'build', 'icon.ico');

  if (!fs.existsSync(exePath)) {
    throw new Error('Expected packaged executable not found: ' + exePath);
  }

  console.log('[afterPack] Patching icon and version metadata on', exePath);
  const exeData = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(exeData, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  if (fs.existsSync(icoPath)) {
    const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      1,
      1033,
      iconFile.icons.map(item => item.data)
    );
  }

  const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (viList.length > 0) {
    const vi = viList[0];
    const parts = pkg.version.split('.').map(n => Number(n) || 0);
    vi.setFileVersion(parts[0] || 1, parts[1] || 0, parts[2] || 0, 0, 1033);
    vi.setProductVersion(parts[0] || 1, parts[1] || 0, parts[2] || 0, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      ProductName: 'Selah',
      FileDescription: 'Selah Browser — Chromium web browser',
      CompanyName: 'Selah Browser Project',
      LegalCopyright: pkg.copyright,
      OriginalFilename: 'Selah.exe',
      InternalName: 'Selah',
      FileVersion: pkg.version,
      ProductVersion: pkg.version
    });
    vi.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));

  const jsignJar = path.join(root, 'build', 'tools', 'jsign-6.0.jar');
  const pfx = process.env.SELAH_SIGN_PFX || process.env.CSC_LINK;
  const pass = process.env.SELAH_SIGN_PASS || process.env.CSC_KEY_PASSWORD || '';
  if (pfx && fs.existsSync(pfx) && fs.existsSync(jsignJar)) {
    console.log('[afterPack] Authenticode-signing inner executable with jsign...');
    const args = [
      '-jar', jsignJar,
      '--keystore', pfx,
      '--storetype', 'PKCS12',
      '--storepass', pass,
      '--alg', 'SHA-256',
      '--name', process.env.SELAH_SIGN_NAME || 'Selah Browser Project'
    ];
    if (process.env.SELAH_TIMESTAMP_URL) args.push('--tsaurl', process.env.SELAH_TIMESTAMP_URL, '--tsmode', 'RFC3161');
    if (process.env.SELAH_PUBLISHER_URL) args.push('--url', process.env.SELAH_PUBLISHER_URL);
    args.push(exePath);
    execFileSync('java', args, { stdio: 'inherit' });
  }
};
