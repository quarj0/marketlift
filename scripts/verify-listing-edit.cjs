/* No API mocks: invoked by Django's opt-in live-server test against its isolated PostGIS DB. */
const { chromium, expect, devices } = require('@playwright/test'); // eslint-disable-line @typescript-eslint/no-require-imports -- Node CommonJS Playwright harness.
const fs = require('fs'); // eslint-disable-line @typescript-eslint/no-require-imports -- Node CommonJS script.
const artifactDir = process.env.MARKETLIFT_EDIT_TEST_ARTIFACTS || '/tmp/marketlift-edit-artifacts';
fs.mkdirSync(artifactDir,{recursive:true});
const fixture = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext(process.env.MARKETLIFT_EDIT_DEVICE === 'desktop' ? {viewport:{width:1280,height:900}} : {...devices['Pixel 7']});
  await context.addCookies([{name:fixture.sessionName,value:fixture.session,domain:'127.0.0.1',path:'/'}]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('crash', () => errors.push('Browser renderer crashed'));
  page.on('pageerror', error => errors.push(error.message));
  const route = 'http://127.0.0.1:3101/selling/listings/'+fixture.id+'/edit';
  const title = () => page.getByRole('textbox',{name:/^(Título|Title)$/});
  const save = () => page.getByRole('button',{name:/Salvar alterações|Save changes/});
  async function open() { await page.goto(route); await expect(title()).toBeVisible({timeout:60000}); await expect(page.locator('#category-field-capacity')).toBeVisible(); }
  async function persist(name, edit, check, reload = true) {
    fs.appendFileSync(artifactDir+'/progress.log','START '+name+'\n');
    const optional = page.locator('summary').filter({hasText:/Mais detalhes|More details/});
    if (await optional.count() && await optional.locator('..').getAttribute('open') === null) await optional.click();
    await edit();
    const responsePromise = page.waitForResponse(r => r.url().includes('/graphql/') && (r.request().postData() || '').includes('mutation UpdateListing'), {timeout:20000});
    if (process.env.MARKETLIFT_EDIT_SIMULATE_TRANSLATION === '1') {
      await save().evaluate(button => {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) nodes.push(walker.currentNode);
        for (const node of nodes) {
          const translated = document.createElement('font');
          translated.textContent = node.textContent;
          node.replaceWith(translated);
        }
      });
    }
    await save().click();
    const response = await responsePromise;
    const payload = await response.json();
    if (!response.ok() || payload.errors?.length) throw Error(name+': '+JSON.stringify(payload));
    await expect(page).toHaveURL(route);
    await expect(page.getByText(/Alterações salvas|Changes saved/, {exact:false})).toBeVisible();
    if (reload) await page.reload();
    await expect(title()).toBeVisible();
    await expect(page.locator('#category-field-capacity')).toBeVisible();
    if (await optional.count() && await optional.locator('..').getAttribute('open') === null) await optional.click();
    await check();
    console.log('PASS '+name+(reload ? ' persisted after reload' : ' saved without navigation'));
    fs.appendFileSync(artifactDir+'/progress.log',name+' passed\n');
    if (errors.length) throw Error(errors.join('\n'));
  }
  try {
    await open();
    await persist('title',()=>title().fill('Flash drive title changed'),()=>expect(title()).toHaveValue('Flash drive title changed'));
    const description=()=>page.getByRole('textbox',{name:/^(Descrição|Description)$/});
    await persist('description',()=>description().fill('Updated description through the real browser and API, with persistent database verification.'),()=>expect(description()).toHaveValue(/Updated description/));
    const price=()=>page.getByRole('spinbutton',{name:/Price|Preço/});
    await persist('price',()=>price().fill('35.5'),()=>expect(price()).toHaveValue('35.5'));
    const condition=()=>page.getByRole('combobox',{name:/Condição|Condition/});
    await persist('condition',()=>condition().selectOption('Like New'),()=>expect(condition()).toHaveValue('Like New'));
    const negotiable=()=>page.getByRole('checkbox',{name:/negociável|negotiable/});
    await persist('negotiable',()=>negotiable().check(),()=>expect(negotiable()).toBeChecked());
    const district=()=>page.getByRole('textbox',{name:/Bairro|Neighborhood/});
    await persist('neighborhood',()=>district().fill('Bela Vista'),()=>expect(district()).toHaveValue('Bela Vista'));
    const region=()=>page.getByRole('combobox',{name:/^(Região|Region)$/});
    const state=()=>page.getByRole('combobox',{name:/^(Estado|State)$/});
    const city=()=>page.getByRole('textbox',{name:/^(Cidade|City)$/});
    await persist('region, state and city',async()=>{await region().selectOption('S');await state().selectOption('RS');await city().fill('Porto Alegre');await district().fill('Centro');},async()=>{await expect(state()).toHaveValue('RS');await expect(city()).toHaveValue('Porto Alegre');});
    await persist('restore location',async()=>{await region().selectOption('SE');await state().selectOption('SP');await city().fill('São Paulo');await district().fill('Bela Vista');},()=>expect(city()).toHaveValue('São Paulo'));
    const brand=()=>page.locator('#category-field-brand');
    const setBrand = async value => {const input=brand();if(await input.evaluate(el=>el.tagName)==='SELECT')await input.selectOption(value);else await input.fill(value);};
    await persist('brand',()=>setBrand('Kingston'),()=>expect(brand()).toHaveValue('Kingston'));
    const capacity=()=>page.getByLabel(/Capacity test/);
    await persist('capacity',()=>capacity().fill('128'),()=>expect(capacity()).toHaveValue('128'));
    await persist('photo replacement',()=>page.locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]').setInputFiles(fixture.image),async()=>{const img=page.locator('img[alt="Flash drive title changed 1"]');await expect(img).toBeVisible();const src=new URL(await img.getAttribute('src'),'http://127.0.0.1:3101');const original=src.searchParams.get('url') || src.href;const result=await context.request.get(original);expect(result.ok()).toBeTruthy();expect(result.headers()['content-type']).toMatch(/image/);});
    await persist('video upload',()=>page.locator('input[type="file"][accept*="video"]').setInputFiles(fixture.video),()=>expect(page.locator('video')).toBeVisible());
    await persist('video removal',()=>page.getByRole('button',{name:/Remover vídeo|Remove video/}).click(),()=>expect(page.locator('video')).toHaveCount(0));
    await persist('category',async()=>{
      await page.getByRole('button',{name:'Other test',exact:true}).click();
      await page.getByRole('button',{name:'Electronics test',exact:true}).click();
      await page.getByRole('button',{name:'Flash Drives test',exact:true}).click();
      await page.getByRole('checkbox',{name:/corrigindo|correcting/}).check();
      await capacity().fill('128');
      await page.locator('#category-field-capacity_gb').selectOption('128');
      await setBrand('Kingston');
    },()=>expect(page.getByRole('button',{name:/Electronics test.*Flash Drives test/})).toBeVisible());
    await persist('flash-drive brand selection',()=>setBrand('Samsung'),()=>expect(brand()).toHaveValue('Samsung'));
    await persist('flash-drive storage selection',()=>page.locator('#category-field-capacity_gb').selectOption('256'),()=>expect(page.locator('#category-field-capacity_gb')).toHaveValue('256'));
    await persist('flash-drive model',()=>page.locator('#category-field-model').fill('Ultra'),()=>expect(page.locator('#category-field-model')).toHaveValue('Ultra'));
    await persist('flash-drive interface',()=>page.locator('#category-field-interface').selectOption('USB-C'),()=>expect(page.locator('#category-field-interface')).toHaveValue('USB-C'));
    await persist('flash-drive USB version',()=>page.locator('#category-field-usb_version').selectOption('USB 3.2'),()=>expect(page.locator('#category-field-usb_version')).toHaveValue('USB 3.2'));
    await persist('flash-drive read speed',()=>page.locator('#category-field-read_speed').fill('120'),()=>expect(page.locator('#category-field-read_speed')).toHaveValue('120'));
    await persist('flash-drive write speed',()=>page.locator('#category-field-write_speed').fill('60'),()=>expect(page.locator('#category-field-write_speed')).toHaveValue('60'));
    await persist('flash-drive multiple features',async()=>{await page.getByRole('checkbox',{name:'OTG',exact:true}).check();await page.getByRole('checkbox',{name:/Password protection|senha/i}).check();},()=>expect(page.getByRole('checkbox',{name:'OTG',exact:true})).toBeChecked());
    await persist('all text and category fields together' ,async()=>{
      await title().fill('Flash drive all fields');
      await description().fill('All editable text fields saved together through the real application and API.');
      await page.locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]').setInputFiles(fixture.image2);await page.locator('input[type="file"][accept*="video"]').setInputFiles(fixture.video);await price().fill('45.5');await condition().selectOption('Brand New');await negotiable().check();await district().fill('Bela Vista');await setBrand('SanDisk');await capacity().fill('256');await page.locator('#category-field-capacity_gb').selectOption('256');await page.locator('#category-field-model').fill('Ultra USB');await page.locator('#category-field-interface').selectOption('USB-A / USB-C');await page.locator('#category-field-usb_version').selectOption('USB 3.1');await page.locator('#category-field-read_speed').fill('180');await page.locator('#category-field-write_speed').fill('90');
    },async()=>{await expect(title()).toHaveValue('Flash drive all fields');await expect(capacity()).toHaveValue('256');});
    for (const amount of ['46.5','47.5','45.5']) await persist('consecutive save '+amount+' without reload',()=>price().fill(amount),()=>expect(price()).toHaveValue(amount),false);
    console.log('ALL REAL API EDIT CHECKS PASSED');
  } catch(error) { await page.screenshot({path:artifactDir+'/failure.png',fullPage:true}).catch(()=>{}); console.error(error); process.exitCode=1; }
  await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
