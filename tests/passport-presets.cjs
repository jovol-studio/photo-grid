// Run with: node --test tests/passport-presets.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function app() {
  const elements = new Map();
  const element = () => ({
    dataset: {}, value: '', clientWidth: 900,
    style: { setProperty() {}, removeProperty() {} },
    classList: { toggle() {} }, setAttribute() {}, addEventListener() {},
    replaceChildren() {}, append() {},
  });
  let canvas;
  const sandbox = {
    Blob, File: require('node:buffer').File, URL, console, setTimeout,
    ResizeObserver: class { observe() {} disconnect() {} },
    getComputedStyle: () => ({ paddingLeft: '10', paddingRight: '10', columnGap: '10' }),
    document: {
      querySelector(id) {
        if (!elements.has(id)) elements.set(id, element());
        return elements.get(id);
      },
      createElement(tag) {
        if (tag !== 'canvas') return element();
        return canvas = {
          getContext: () => ({ fillRect() {} }),
          toBlob: (callback) => callback(new Blob(['png'])),
        };
      },
    },
  };
  vm.createContext(sandbox);
  const run = (code) => vm.runInContext(code, sandbox);
  run(fs.readFileSync(require.resolve('../assets/i18n.js'), 'utf8'));
  run(fs.readFileSync(require.resolve('../assets/app.js'), 'utf8')
    .replace(/initializeApp\(\);\s*$/, ''));
  run(`persistenceAvailable = false;
    const rectangles = [];
    traceRoundedRect = (context, x, y, width, height, radius) => {
      rectangles.push({x, y, width, height, radius});
      context.fill = () => {};
    };`);
  return { run, elements, canvas: () => canvas };
}

for (const [country, width, height, count, photoWidth, photoHeight] of [
  ['home-return-permit', 4000, 6000, 4, 1299, 1890],
  ['australia', 6000, 4000, 8, 1378, 1772],
  ['uk', 6000, 4000, 8, 1378, 1772],
  ['hongkong', 4000, 6000, 4, 1575, 1969],
]) {
  test(`${country}: locked layout, external cutting guides, export and persistence`, async () => {
    const { run, elements, canvas } = app();
    run(`aspectRatioSelect.value = '${country === 'home-return-permit' ? '4r-home-return-permit' : `4r-${country}-passport`}'; updateSettingsFromControls();`);
    assert.equal(run('getGridRegions().length'), count);
    assert.equal(run('getGridRegions().at(-1).row'), 1);
    for (const id of ['grid-size', 'grid-pattern-picker', 'border-size', 'border-color',
      'background-color', 'corner-radius', 'gutter-size', 'gutter-color']) {
      assert.equal(elements.get(`#${id}`).disabled, true, id);
    }
    assert.equal(elements.get('#aspect-ratio').disabled, undefined);
    assert.equal(Boolean(elements.get('#passport-grid-option')), true);
    await run('createGridImage()');
    assert.equal(canvas().width, width);
    assert.equal(canvas().height, height);
    const rectangles = JSON.parse(run('JSON.stringify(rectangles)'));
    assert.equal(rectangles.length, count * 2);
    rectangles.forEach((rect, index) => {
      assert.equal(rect.radius, 0);
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
      assert.ok(rect.y >= 0 && rect.y + rect.height <= height);
      assert.equal(rect.width, photoWidth + (index % 2 ? 0 : 40));
      assert.equal(rect.height, photoHeight + (index % 2 ? 0 : 40));
      if (index % 2) {
        assert.ok(Math.abs(rect.x - rectangles[index - 1].x - 20) < 1e-9);
        assert.ok(Math.abs(rect.y - rectangles[index - 1].y - 20) < 1e-9);
      }
    });
    run(`restoreSavedState({version:1, settings:{...settings, borderColor:'#ff0000'}, photos:[]}); syncSettingsControls();`);
    assert.equal(elements.get('#border-color').value, '#ffffff');
    assert.equal(run('visibleCapacity()'), count);
  });
}

test('switching presets restores custom settings and old preset migrates to Australia', async () => {
  const { run, elements, canvas } = app();
  run(`settings.columns = 3; settings.cornerRadius = 17;
    aspectRatioSelect.value = '4r-uk-passport'; updateSettingsFromControls();
    aspectRatioSelect.value = '4r-hongkong-passport'; updateSettingsFromControls();
    aspectRatioSelect.value = '3 / 2'; updateSettingsFromControls();`);
  assert.equal(elements.get('#grid-size').disabled, false);
  assert.equal(run('settings.columns'), 3);
  assert.equal(run('settings.cornerRadius'), 17);
  assert.equal(run('getGridRegions().length'), 9);
  await run('createGridImage()');
  assert.equal(canvas().width, 2480);
  assert.equal(canvas().height, 1679);
  run(`restoreSavedState({version:1, settings:{...settings, preset:'4r-passport-landscape', aspectRatio:'7 / 9', columns:4}, photos:[]}); syncSettingsControls();`);
  assert.equal(run('settings.preset'), '4r-australia-passport');
  assert.equal(run('visibleCapacity()'), 8);
});

test('startup recovery clears an unreadable saved grid record', async () => {
  const { run } = app();
  run(`let deletedSavedKey;
    const cleanupTransaction = {
      objectStore: () => ({ delete: (key) => {
        deletedSavedKey = key;
        setTimeout(() => cleanupTransaction.oncomplete(), 0);
      } }),
    };
    database = {
      transaction: (store, mode) => {
        if (store !== stateStoreName || mode !== 'readwrite') throw new Error('Unexpected transaction');
        return cleanupTransaction;
      },
      close() {},
    };`);
  await run('clearSavedStateAfterRestoreError()');
  assert.equal(run('deletedSavedKey'), 'current');
});

test('style-only setting updates preserve the existing grid elements', () => {
  const { run } = app();
  run(`let gridRebuilds = 0;
    let borderCssValue;
    photoGrid.replaceChildren = () => { gridRebuilds += 1; };
    photoGrid.style.setProperty = (name, value) => {
      if (name === '--border-size') borderCssValue = value;
    };
    aspectRatioSelect.value = '1 / 1';
    gridSizeSelect.value = '2';
    borderSizeInput.value = '12';
    borderColorInput.value = '#112233';
    backgroundColorInput.value = '#ffffff';
    cornerRadiusInput.value = '10';
    gutterSizeInput.value = '10';
    gutterColorInput.value = '#ffffff';
    updateSettingsFromControls(false, false);`);
  assert.equal(run('settings.borderSize'), 12);
  assert.equal(run('borderCssValue'), '12px');
  assert.equal(run('gridRebuilds'), 0);
});

test('empty-grid reset restores defaults and disables again', () => {
  const { run, elements } = app();
  run(`settings.aspectRatio = '3 / 2';
    settings.columns = 4;
    renderGrid();`);
  assert.equal(elements.get('#reset-button').disabled, false);

  run('resetEmptyGridToDefaults()');
  assert.equal(run('settings.aspectRatio'), '1 / 1');
  assert.equal(run('settings.columns'), 2);
  assert.equal(elements.get('#aspect-ratio').value, '1 / 1');
  assert.equal(elements.get('#grid-size').value, '2');
  assert.equal(elements.get('#reset-button').disabled, true);
});

test('restored photo bytes and edits survive saving and restoring again', async () => {
  const { run } = app();
  run(`const originalBlob = new Blob(['original photo bytes'], { type: 'image/png' });
    const saved = { version: 1, settings: { ...settings }, photos: [
      { blob: originalBlob, name: 'first.png', type: 'image/png', lastModified: 123,
        zoom: 1.5, positionX: 0.2, positionY: 0.8 },
      { blob: originalBlob, name: 'copy.png', type: 'image/png', lastModified: 123 },
    ] };`);
  await run(`(async () => {
    const detached = await detachSavedPhotos(saved);
    if (detached.photos[0].blob === originalBlob) throw Error('Still using stored blob');
    restoreSavedState(detached);
  })()`);
  assert.equal(await run('photos[0].text()'), 'original photo bytes');
  assert.equal(run('photos[0].name'), 'first.png');
  assert.equal(run('photos[0].lastModified'), 123);
  assert.equal(run('photoEdits[0].zoom'), 1.5);
  assert.equal(run('photoEdits[0].positionX'), 0.2);
  assert.equal(run('photoEdits[0].positionY'), 0.8);
  run(`let writtenState;
    writeSavedState = async (state) => { writtenState = state; };
    persistenceAvailable = true;
    photoEdits[0].zoom = 2;
    photos[1] = new File(['replacement'], 'replacement.png', { type: 'image/png' });
    persistState();`);
  await run('persistenceQueue');
  await run('(async () => restoreSavedState(await detachSavedPhotos(writtenState)))()');
  assert.equal(await run('photos[0].text()'), 'original photo bytes');
  assert.equal(await run('photos[1].text()'), 'replacement');
  assert.equal(run('photoEdits[0].zoom'), 2);
});

test('editing and replacing a photo retains other URLs, including hidden and copied photos', async () => {
  const { run } = app();
  run(`photos[0] = new Blob(['first']);
    photos[1] = new Blob(['second']);
    photos[2] = photos[0];
    renderGrid();
    const firstUrl = objectUrls.get(photos[0]);
    const secondPhoto = photos[1];
    const secondUrl = objectUrls.get(secondPhoto);
    photoEdits[0].zoom = 2;
    renderGrid();`);
  assert.equal(run('objectUrls.get(photos[0]) === firstUrl'), true);
  assert.equal(run('objectUrls.get(photos[1]) === secondUrl'), true);
  assert.equal(run('objectUrls.size'), 2);
  run(`photos[0] = new Blob(['replacement']); renderGrid();`);
  assert.equal(run('objectUrls.get(photos[2]) === firstUrl'), true);
  assert.equal(run('objectUrls.get(photos[1]) === secondUrl'), true);
  run(`photos[15] = photos[1]; photos[1] = null; renderGrid();`);
  assert.equal(run('objectUrls.get(photos[15]) === secondUrl'), true);
  run('photos[15] = null; renderGrid();');
  assert.equal(run('objectUrls.has(secondPhoto)'), false);
  await assert.rejects(fetch(run('secondUrl')));
  run('photos.fill(null); renderGrid();');
  assert.equal(run('objectUrls.size'), 0);
  await assert.rejects(fetch(run('firstUrl')));
});
