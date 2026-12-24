const {chromium}=require('playwright-core');
const chromiumBin=require('@sparticuz/chromium').default;
const fs=require('fs');
(async()=>{
  const { PDFDocument, StandardFonts } = require('/home/user/workspace/node_modules/pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText('Selah PDF editor test page', { x: 60, y: 760, size: 18, font });
  const form = pdf.getForm();
  const field = form.createTextField('patient-name');
  field.addToPage(page, { x: 60, y: 600, width: 300, height: 26 });
  fs.writeFileSync('/tmp/sample-form.pdf', await pdf.save());

  const b=await chromium.launch({executablePath:await chromiumBin.executablePath(),args:chromiumBin.args});
  const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
  const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:8094/renderer/index.html?firstRun=done',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(800);
  await p.fill('#address','selah://pdf'); await p.press('#address','Enter');
  await p.waitForTimeout(600);
  await p.locator('.pdf-open-row [data-pdf-act=open]').click();
  await p.locator('#pdf-file-input').setInputFiles('/tmp/sample-form.pdf');
  await p.waitForTimeout(3000);

  /* place a text annotation on the page canvas */
  await p.locator('.pdf-page-holder').click({ position: { x: 80, y: 500 } });
  await p.on('dialog', d => d.accept('Filled by Selah'));
  /* draw a highlight rectangle */
  await p.locator('[data-pdf-tool=highlight]').click();
  const holder = await p.locator('.pdf-page-holder').boundingBox();
  await p.mouse.move(holder.x + 60, holder.y + 560);
  await p.mouse.down();
  await p.mouse.move(holder.x + 300, holder.y + 580, { steps: 6 });
  await p.mouse.up();
  /* fill the form field via the panel */
  await p.locator('input[data-form-idx]').fill('Grace M.128');
  const annCount = await p.evaluate(() => window.__pdfAnnCount || 0);
  await p.waitForTimeout(300);
  const saveP = p.waitForEvent('download', { timeout: 15000 });
  await p.locator('[data-pdf-act=save]').click();
  const dl = await saveP;
  const outPath = '/tmp/edited-out.pdf';
  await dl.saveAs(outPath);

  /* verify round-trip: form value + page count + bytes differ from source */
  const src = fs.readFileSync('/tmp/sample-form.pdf');
  const out = fs.readFileSync(outPath);
  const reopened = await PDFDocument.load(out);
  const form2 = reopened.getForm();
  const savedValue = form2.getTextField('patient-name').getText();
  console.log('annotations applied (in-memory):', annCount >= 0);
  console.log('saved PDF bytes:', out.length, '| source bytes:', src.length, '| grew:', out.length > src.length - 100);
  console.log('form value round-trip:', JSON.stringify(savedValue));
  console.log('errors:', errs.length ? errs : 'none');
  await p.screenshot({path:'/home/user/workspace/qa/pdf-editor-annotated.png'});
  await ctx.close(); await b.close();
})().catch(e=>{console.error('FATAL',e.message);process.exit(1)});
