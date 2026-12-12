const appShell = document.querySelector(".app-shell");
const aboutButton = document.querySelector("#about-button");
const aboutDialog = document.querySelector("#about-dialog");
const resetDialog = document.querySelector("#reset-dialog");
const confirmResetButton = document.querySelector("#confirm-reset-button");
const appErrorDialog = document.querySelector("#app-error-dialog");
const appErrorTitle = document.querySelector("#app-error-title");
const appErrorMessage = document.querySelector("#app-error-message");
const photoEditorDialog = document.querySelector("#photo-editor-dialog");
const photoEditorPreview = document.querySelector("#photo-editor-preview");
const photoEditorImage = document.querySelector("#photo-editor-image");
const photoEditorHeadGuide = document.querySelector("#photo-editor-head-guide");
const headGuideFigure = document.querySelector("#head-guide-figure");
const headGuideRulers = document.querySelector("#head-guide-rulers");
const headGuideButton = document.querySelector("#head-guide-button");
const photoZoomInput = document.querySelector("#photo-zoom");
const photoZoomValue = document.querySelector("#photo-zoom-value");
const savePhotoEditButton = document.querySelector("#save-photo-edit-button");
const aspectRatioSelect = document.querySelector("#aspect-ratio");
const gridSizeSelect = document.querySelector("#grid-size");
const gridPatternPicker = document.querySelector("#grid-pattern-picker");
const gridPatternDialog = document.querySelector("#grid-pattern-dialog");
const gridPatternTitle = document.querySelector("#grid-pattern-title");
const patternOptions = document.querySelector("#pattern-options");
const addPhotoDialog = document.querySelector("#add-photo-dialog");
const closeAddPhotoDialogButton = document.querySelector("#close-add-photo-dialog");
const choosePhotoButton = document.querySelector("#choose-photo-button");
const copyPhotosSection = document.querySelector("#copy-photos-section");
const copyPhotoOptions = document.querySelector("#copy-photo-options");
const borderSizeInput = document.querySelector("#border-size");
const borderSizeValue = document.querySelector("#border-size-value");
const borderColorInput = document.querySelector("#border-color");
const backgroundColorInput = document.querySelector("#background-color");
const cornerRadiusInput = document.querySelector("#corner-radius");
const cornerRadiusValue = document.querySelector("#corner-radius-value");
const gutterSizeInput = document.querySelector("#gutter-size");
const gutterSizeValue = document.querySelector("#gutter-size-value");
const gutterColorInput = document.querySelector("#gutter-color");
const photoGrid = document.querySelector("#photo-grid");
const photoPicker = document.querySelector("#photo-picker");
const addPhotosButton = document.querySelector("#add-photos-button");
const resetButton = document.querySelector("#reset-button");
const savePhotosButton = document.querySelector("#save-photos-button");

const databaseName = "photo-grid";
const databaseVersion = 1;
const stateStoreName = "app-state";
const savedStateKey = "current";
const supportedAspectRatios = ["1 / 1", "2 / 3", "3 / 2", "5 / 7", "7 / 5", "9 / 16", "16 / 9"];
function createPassportPreset(
  id, photoWidth, photoHeight, columns, portrait, guidance, headRange = null, headTopGap = null,
) {
  const borderSize = 20;
  const pixelsPerInch = 1000;
  const width = (portrait ? 4 : 6) * pixelsPerInch;
  const height = (portrait ? 6 : 4) * pixelsPerInch;
  const rows = 2;
  // Preserve the required photo area; the cutting guide surrounds it.
  const tileWidth = Math.round(photoWidth / 25.4 * pixelsPerInch) + borderSize * 2;
  const tileHeight = Math.round(photoHeight / 25.4 * pixelsPerInch) + borderSize * 2;
  const gutterX = (width - columns * tileWidth) / (columns + 1);
  const gutterY = (height - rows * tileHeight) / (rows + 1);
  return {
    width, height, columns, rows, tileWidth, tileHeight, gutterX, gutterY,
    photoWidth, photoHeight, portrait, guidance, headRange, headTopGap,
    settings: {
      preset: id,
      aspectRatio: `${photoWidth} / ${photoHeight}`,
      columns,
      pattern: "classic",
      borderSize,
      borderColor: "#ffffff",
      backgroundColor: "#000000",
      cornerRadius: 0,
      gutterSize: Math.round(gutterX),
      gutterColor: "#d3d3d3",
    },
  };
}

const passportPresets = {
  "4r-home-return-permit": createPassportPreset("4r-home-return-permit", 33, 48, 2, true,
    "Use a photo taken within six months against a pure white background. The printed photo is 33 × 48 mm, with a 30 × 40 mm effective area. A matching photo-validation receipt is required; this app does not provide one."),
  "4r-australia-passport": createPassportPreset("4r-australia-passport", 35, 45, 4, false,
    "Chin to crown: 32–36 mm. Use a photo taken against a white or light grey background.", [32, 36]),
  "4r-uk-passport": createPassportPreset("4r-uk-passport", 35, 45, 4, false,
    "Chin to crown: 29–34 mm. Use a photo taken against a cream or light grey background.", [29, 34]),
  "4r-hongkong-passport": createPassportPreset("4r-hongkong-passport", 40, 50, 2, true,
    "Chin to crown: 32–36 mm. Use a photo taken against a white background.", [35, 35], 5),
};
function getPassportPreset(id = settings.preset) {
  // Migrate the original single preset to Australia without losing photos.
  if (id === "4r-passport-landscape") id = "4r-australia-passport";
  return Object.hasOwn(passportPresets, id) ? passportPresets[id] : null;
}
const isPassportPreset = () => Boolean(getPassportPreset());
let previousCustomSettings = null;
const maximumPhotoZoom = 3;
const defaultSettings = {
  preset: null,
  aspectRatio: "1 / 1",
  columns: 2,
  pattern: "classic",
  borderSize: 2,
  borderColor: "#f1f3f7",
  backgroundColor: "#ffffff",
  cornerRadius: 10,
  gutterSize: 10,
  gutterColor: "#ffffff",
};
const settings = { ...defaultSettings };
const photos = Array(16).fill(null);
const photoEdits = Array.from({ length: 16 }, createDefaultPhotoEdit);
function settingsMatchDefaults() {
  return Object.keys(defaultSettings).every((key) => settings[key] === defaultSettings[key]);
}

function updateResetButton() {
  resetButton.disabled = !photos.some(Boolean) && settingsMatchDefaults();
}

function createPatternRegion(columns, column, row, columnSpan, rowSpan) {
  const cells = [];
  for (let currentRow = row; currentRow < row + rowSpan; currentRow += 1) {
    for (let currentColumn = column; currentColumn < column + columnSpan; currentColumn += 1) {
      cells.push(currentRow * columns + currentColumn);
    }
  }
  return { cells, column, row, columnSpan, rowSpan };
}

const gridPatterns3 = [
  { id: "classic", name: "Classic Grid", regions: [] },
  { id: "option-3", name: "Upper-left Block", regions: [
    { cells: [0, 1, 3, 4], column: 0, row: 0, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "top-right", name: "Upper-right Block", regions: [
    { cells: [1, 2, 4, 5], column: 1, row: 0, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "bottom-left", name: "Lower-left Block", regions: [
    { cells: [3, 4, 6, 7], column: 0, row: 1, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "option-2", name: "Lower-right Block", regions: [
    { cells: [4, 5, 7, 8], column: 1, row: 1, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "option-1", name: "Right + Bottom Pair", regions: [
    { cells: [2, 5], column: 2, row: 0, columnSpan: 1, rowSpan: 2 },
    { cells: [6, 7], column: 0, row: 2, columnSpan: 2, rowSpan: 1 },
  ] },
  { id: "top-row", name: "Top Row", regions: [
    { cells: [0, 1, 2], column: 0, row: 0, columnSpan: 3, rowSpan: 1 },
  ] },
  { id: "middle-row", name: "Middle Row", regions: [
    { cells: [3, 4, 5], column: 0, row: 1, columnSpan: 3, rowSpan: 1 },
  ] },
  { id: "bottom-row", name: "Bottom Row", regions: [
    { cells: [6, 7, 8], column: 0, row: 2, columnSpan: 3, rowSpan: 1 },
  ] },
  { id: "left-column", name: "Left Column", regions: [
    { cells: [0, 3, 6], column: 0, row: 0, columnSpan: 1, rowSpan: 3 },
  ] },
  { id: "middle-column", name: "Middle Column", regions: [
    { cells: [1, 4, 7], column: 1, row: 0, columnSpan: 1, rowSpan: 3 },
  ] },
  { id: "right-column", name: "Right Column", regions: [
    { cells: [2, 5, 8], column: 2, row: 0, columnSpan: 1, rowSpan: 3 },
  ] },
  { id: "top-bars", name: "Top + Right Pair", regions: [
    { cells: [0, 1], column: 0, row: 0, columnSpan: 2, rowSpan: 1 },
    { cells: [2, 5], column: 2, row: 0, columnSpan: 1, rowSpan: 2 },
  ] },
  { id: "bottom-bars", name: "Left + Lower Block", regions: [
    { cells: [3, 6], column: 0, row: 1, columnSpan: 1, rowSpan: 2 },
    { cells: [4, 5, 7, 8], column: 1, row: 1, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "left-bars", name: "Left + Upper Block", regions: [
    { cells: [0, 3], column: 0, row: 0, columnSpan: 1, rowSpan: 2 },
    { cells: [1, 2, 4, 5], column: 1, row: 0, columnSpan: 2, rowSpan: 2 },
  ] },
  { id: "right-bars", name: "Right + Lower Block", regions: [
    { cells: [2, 5], column: 2, row: 0, columnSpan: 1, rowSpan: 2 },
    { cells: [3, 4, 6, 7], column: 0, row: 1, columnSpan: 2, rowSpan: 2 },
  ] },
];
const gridPatterns4 = [
  { id: "classic", name: "Classic Grid", regions: [] },
  { id: "four-center", name: "Center Block", regions: [createPatternRegion(4, 1, 1, 2, 2)] },
  { id: "four-upper-left", name: "Upper-left Block", regions: [createPatternRegion(4, 0, 0, 2, 2)] },
  { id: "four-upper-right", name: "Upper-right Block", regions: [createPatternRegion(4, 2, 0, 2, 2)] },
  { id: "four-lower-left", name: "Lower-left Block", regions: [createPatternRegion(4, 0, 2, 2, 2)] },
  { id: "four-lower-right", name: "Lower-right Block", regions: [createPatternRegion(4, 2, 2, 2, 2)] },
  { id: "four-top-middle-block", name: "Top-center Block", regions: [createPatternRegion(4, 1, 0, 2, 2)] },
  { id: "four-bottom-middle-block", name: "Bottom-center Block", regions: [createPatternRegion(4, 1, 2, 2, 2)] },
  { id: "four-middle-left-block", name: "Middle-left Block", regions: [createPatternRegion(4, 0, 1, 2, 2)] },
  { id: "four-middle-right-block", name: "Middle-right Block", regions: [createPatternRegion(4, 2, 1, 2, 2)] },
  { id: "four-center-column", name: "Center Columns", regions: [createPatternRegion(4, 1, 0, 2, 4)] },
  { id: "four-center-row", name: "Center Rows", regions: [createPatternRegion(4, 0, 1, 4, 2)] },
  { id: "four-top-half", name: "Top Half", regions: [createPatternRegion(4, 0, 0, 4, 2)] },
  { id: "four-bottom-half", name: "Bottom Half", regions: [createPatternRegion(4, 0, 2, 4, 2)] },
  { id: "four-left-half", name: "Left Half", regions: [createPatternRegion(4, 0, 0, 2, 4)] },
  { id: "four-right-half", name: "Right Half", regions: [createPatternRegion(4, 2, 0, 2, 4)] },
  { id: "four-top-row", name: "Top Row", regions: [createPatternRegion(4, 0, 0, 4, 3)] },
  { id: "four-bottom-row", name: "Bottom Row", regions: [createPatternRegion(4, 0, 1, 4, 3)] },
  { id: "four-left-column", name: "Left Column", regions: [createPatternRegion(4, 0, 0, 3, 4)] },
  { id: "four-right-column", name: "Right Column", regions: [createPatternRegion(4, 1, 0, 3, 4)] },
  { id: "four-upper-left-wide", name: "Upper-left Wide Block", regions: [createPatternRegion(4, 0, 0, 3, 2)] },
  { id: "four-upper-right-wide", name: "Upper-right Wide Block", regions: [createPatternRegion(4, 1, 0, 3, 2)] },
  { id: "four-lower-left-wide", name: "Lower-left Wide Block", regions: [createPatternRegion(4, 0, 2, 3, 2)] },
  { id: "four-lower-right-wide", name: "Lower-right Wide Block", regions: [createPatternRegion(4, 1, 2, 3, 2)] },
  { id: "four-top-left-wide", name: "Top-left 3×3 Block", regions: [createPatternRegion(4, 0, 0, 3, 3)] },
  { id: "four-top-right-wide", name: "Top-right 3×3 Block", regions: [createPatternRegion(4, 1, 0, 3, 3)] },
  { id: "four-bottom-left-wide", name: "Bottom-left 3×3 Block", regions: [createPatternRegion(4, 0, 1, 3, 3)] },
  { id: "four-bottom-right-wide", name: "Bottom-right 3×3 Block", regions: [createPatternRegion(4, 1, 1, 3, 3)] },
  { id: "four-upper-left-lower-right", name: "Upper-left + Lower-right Blocks", regions: [
    createPatternRegion(4, 0, 0, 2, 2),
    createPatternRegion(4, 2, 2, 2, 2),
  ] },
  { id: "four-lower-left-upper-right", name: "Lower-left + Upper-right Blocks", regions: [
    createPatternRegion(4, 0, 2, 2, 2),
    createPatternRegion(4, 2, 0, 2, 2),
  ] },
  { id: "four-upper-blocks", name: "Upper-left + Upper-right Blocks", regions: [
    createPatternRegion(4, 0, 0, 2, 2),
    createPatternRegion(4, 2, 0, 2, 2),
  ] },
  { id: "four-lower-blocks", name: "Lower-left + Lower-right Blocks", regions: [
    createPatternRegion(4, 0, 2, 2, 2),
    createPatternRegion(4, 2, 2, 2, 2),
  ] },
  { id: "four-middle-left-middle-right", name: "Middle-left + Middle-right Blocks", regions: [
    createPatternRegion(4, 0, 1, 2, 2),
    createPatternRegion(4, 2, 1, 2, 2),
  ] },
  { id: "four-upper-center-lower-center", name: "Upper-center + Lower-center Blocks", regions: [
    createPatternRegion(4, 1, 0, 2, 2),
    createPatternRegion(4, 1, 2, 2, 2),
  ] },
  { id: "four-top-trio-bottom-half", name: "Top Trio + Bottom Half", regions: [
    createPatternRegion(4, 0, 0, 1, 2),
    createPatternRegion(4, 1, 0, 2, 2),
    createPatternRegion(4, 3, 0, 1, 2),
    createPatternRegion(4, 0, 2, 4, 2),
  ] },
];
const objectUrls = new Map();
let database;
let persistenceAvailable = true;
let persistenceQueue = Promise.resolve();
let activePhotoIndex = -1;
let draftPhotoEdit = null;
let pendingPhotoIndex = -1;
let pendingPhotoInput = null;
let copyPhotoObjectUrls = [];
let photoEditorObjectUrl = null;
let photoDragOrigin = null;
let lastPhotoTap = null;
const gridResizeObserver = new ResizeObserver((entries) => {
  entries.forEach(({ target }) => {
    if (target === photoGrid) {
      updateGridTrackSize();
      return;
    }
    const index = Number(target.dataset.photoIndex);
    const image = target.querySelector("img");
    if (image && Number.isInteger(index)) {
      layoutGridPhoto(target, image, index);
    }
  });
});
gridResizeObserver.observe(photoGrid);

function updateGridTrackSize() {
  const width = photoGrid.clientWidth;
  if (!width) {
    return;
  }
  const passportLayout = getPassportPreset();
  if (passportLayout) {
    const scale = width / passportLayout.width;
    photoGrid.style.columnGap = `${passportLayout.gutterX * scale}px`;
    photoGrid.style.rowGap = `${passportLayout.gutterY * scale}px`;
    photoGrid.style.padding = `${passportLayout.gutterY * scale}px ${passportLayout.gutterX * scale}px`;
    photoGrid.style.setProperty("--border-size", `${passportLayout.settings.borderSize * scale}px`);
    photoGrid.style.setProperty("--grid-row-height", `${passportLayout.tileHeight * scale}px`);
    return;
  }
  const style = getComputedStyle(photoGrid);
  const horizontalPadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const gap = parseFloat(style.columnGap);
  const [ratioWidth, ratioHeight] = settings.aspectRatio.split("/").map(Number);
  const tileWidth =
    (width - horizontalPadding - gap * (settings.columns - 1)) / settings.columns;
  photoGrid.style.setProperty(
    "--grid-row-height",
    `${tileWidth * (ratioHeight / ratioWidth)}px`,
  );
}

function updateGridStyles() {
  photoGrid.classList.toggle("passport-grid", isPassportPreset());
  ["column-gap", "row-gap", "padding"].forEach((property) => photoGrid.style.removeProperty(property));
  photoGrid.style.setProperty("--border-size", `${settings.borderSize}px`);
  photoGrid.style.setProperty("--border-color", settings.borderColor);
  photoGrid.style.setProperty("--background-color", settings.backgroundColor);
  photoGrid.style.setProperty("--corner-radius", `${settings.cornerRadius}px`);
  photoGrid.style.setProperty("--gutter-size", `${settings.gutterSize}px`);
  photoGrid.style.setProperty("--gutter-color", settings.gutterColor);
  photoGrid.style.setProperty("--grid-columns", settings.columns);
  updateGridTrackSize();
  updateResetButton();
}

function createDefaultPhotoEdit() {
  return { zoom: 1, positionX: 0.5, positionY: 0.5 };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(stateStoreName)) {
        request.result.createObjectStore(stateStoreName);
      }
    };
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Unable to open local app storage."));
    };
  });
}

function readSavedState() {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stateStoreName, "readonly");
    const request = transaction.objectStore(stateStoreName).get(savedStateKey);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => {
      reject(request.error ?? new Error("Unable to read saved app data."));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error("Reading saved app data was interrupted."));
    };
  });
}

function writeSavedState(state) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stateStoreName, "readwrite");
    transaction.objectStore(stateStoreName).put(state, savedStateKey);
    transaction.oncomplete = resolve;
    transaction.onerror = () => {
      reject(transaction.error ?? new Error("Unable to save app data."));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error("Saving app data was interrupted."));
    };
  });
}

function deleteSavedStateRecord() {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stateStoreName, "readwrite");
    transaction.objectStore(stateStoreName).delete(savedStateKey);
    transaction.oncomplete = resolve;
    transaction.onerror = () => {
      reject(transaction.error ?? new Error("Unable to clear saved app data."));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error("Clearing saved app data was interrupted."));
    };
  });
}

function deleteSavedStateDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => {
      reject(request.error ?? new Error("Unable to reset local app storage."));
    };
    request.onblocked = () => {
      reject(new Error("Resetting local app storage was blocked by another open PhotoGrid tab."));
    };
  });
}

async function clearSavedStateAfterRestoreError() {
  if (!database) {
    await deleteSavedStateDatabase();
    await openDatabase();
    return;
  }

  try {
    await deleteSavedStateRecord();
  } catch {
    database.close();
    database = null;
    await deleteSavedStateDatabase();
    await openDatabase();
  }
}

function restoreSavedState(state) {
  if (!state || state.version !== 1 || !state.settings || !Array.isArray(state.photos)) {
    throw new Error("The saved PhotoGrid data has an invalid format.");
  }

  const savedPreset = getPassportPreset(state.settings.preset ?? null);
  const restoredSettings = savedPreset ? savedPreset.settings : state.settings;
  const { aspectRatio, columns } = restoredSettings;
  const savedPattern = state.settings.pattern ?? "classic";
  const pattern = typeof savedPattern === "string" && savedPattern.startsWith("four-all-")
    ? "classic" : savedPattern;
  const borderSize = state.settings.borderSize ?? state.settings.edgeWidth;
  const borderColor = state.settings.borderColor ?? state.settings.edgeColor ?? defaultSettings.borderColor;
  const backgroundColor = state.settings.backgroundColor ?? defaultSettings.backgroundColor;
  const cornerRadius = state.settings.cornerRadius ?? defaultSettings.cornerRadius;
  const gutterSize = state.settings.gutterSize ?? defaultSettings.gutterSize;
  const gutterColor = state.settings.gutterColor ?? state.settings.gapColor ?? defaultSettings.gutterColor;
  if (
    !(supportedAspectRatios.includes(aspectRatio) ||
      (savedPreset && aspectRatio === savedPreset.settings.aspectRatio)) ||
    ![2, 3, 4].includes(columns) ||
    !getGridPatterns(columns).some((gridPattern) => gridPattern.id === pattern) ||
    !Number.isInteger(borderSize) ||
    borderSize < 0 ||
    borderSize > 24 ||
    !Number.isInteger(cornerRadius) ||
    cornerRadius < 0 ||
    cornerRadius > 32 ||
    !Number.isInteger(gutterSize) ||
    gutterSize < 0 ||
    gutterSize > (savedPreset ? 600 : 32) ||
    !/^#[\da-f]{6}$/i.test(borderColor) ||
    !/^#[\da-f]{6}$/i.test(backgroundColor) ||
    !/^#[\da-f]{6}$/i.test(gutterColor)
  ) {
    throw new Error("The saved PhotoGrid settings are invalid.");
  }

  const restoredPhotos = Array(16).fill(null);
  const restoredPhotoEdits = Array.from({ length: 16 }, createDefaultPhotoEdit);
  state.photos.slice(0, restoredPhotos.length).forEach((photo, index) => {
    if (!photo) {
      return;
    }
    if (!(photo.blob instanceof Blob)) {
      throw new Error("A saved photo could not be restored.");
    }
    const edit = {
      zoom: photo.zoom ?? 1,
      positionX: photo.positionX ?? 0.5,
      positionY: photo.positionY ?? 0.5,
    };
    if (
      !Number.isFinite(edit.zoom) ||
      edit.zoom < 1 ||
      edit.zoom > maximumPhotoZoom ||
      !Number.isFinite(edit.positionX) ||
      edit.positionX < 0 ||
      edit.positionX > 1 ||
      !Number.isFinite(edit.positionY) ||
      edit.positionY < 0 ||
      edit.positionY > 1
    ) {
      throw new Error("A saved photo adjustment is invalid.");
    }
    restoredPhotos[index] = new File([photo.blob], photo.name, {
      type: photo.type || photo.blob.type,
      lastModified: photo.lastModified,
    });
    restoredPhotoEdits[index] = edit;
  });

  Object.assign(settings, {
    aspectRatio,
    columns,
    pattern,
    borderSize,
    borderColor,
    backgroundColor,
    cornerRadius,
    gutterSize,
    gutterColor,
  });
  settings.preset = null;
  if (savedPreset) {
    Object.assign(settings, savedPreset.settings);
  }
  restoredPhotos.forEach((photo, index) => {
    photos[index] = photo;
    photoEdits[index] = restoredPhotoEdits[index];
  });
}

async function detachSavedPhotos(state) {
  if (!Array.isArray(state?.photos)) return state;
  // A File wrapping an IndexedDB Blob can still share its backing storage.
  // Read the bytes before a later save replaces that database record.
  const detachedPhotos = [];
  for (const photo of state.photos.slice(0, photos.length)) {
    detachedPhotos.push(photo?.blob instanceof Blob
      ? { ...photo, blob: new Blob([await photo.blob.arrayBuffer()], { type: photo.blob.type }) }
      : photo);
  }
  return { ...state, photos: detachedPhotos };
}

function showAppError(title, message) {
  appErrorTitle.textContent = t(title);
  appErrorMessage.textContent = t(message);
  if (!appErrorDialog.open) {
    appErrorDialog.showModal();
  }
}

function syncSettingsControls() {
  const passportLayout = getPassportPreset();
  const locked = Boolean(passportLayout);
  let passportGridOption = document.querySelector("#passport-grid-option");
  if (locked) {
    if (!passportGridOption) {
      passportGridOption = document.createElement("option");
      passportGridOption.id = "passport-grid-option";
      passportGridOption.value = "passport";
      if (typeof gridSizeSelect.insertBefore === "function") {
        gridSizeSelect.insertBefore(passportGridOption, gridSizeSelect.firstChild);
      }
    }
  } else if (passportGridOption) {
    if (typeof passportGridOption.remove === "function") {
      passportGridOption.remove();
    } else if (typeof passportGridOption.parentNode?.removeChild === "function") {
      passportGridOption.parentNode.removeChild(passportGridOption);
    }
  }
  document.querySelector(".settings-controls").classList.toggle("passport-settings", locked);
  aspectRatioSelect.value = locked ? settings.preset : settings.aspectRatio;
  gridSizeSelect.value = locked ? "passport" : String(settings.columns);
  document.querySelector("#passport-preset-note").hidden = !locked;
  [gridSizeSelect, gridPatternPicker, borderSizeInput, borderColorInput,
    backgroundColorInput, cornerRadiusInput, gutterSizeInput, gutterColorInput]
    .forEach((control) => { control.disabled = locked; });
  updatePatternPickerControl();
  borderSizeInput.value = String(settings.borderSize);
  borderSizeValue.value = `${settings.borderSize} px`;
  borderSizeValue.textContent = `${settings.borderSize} px`;
  borderColorInput.value = settings.borderColor;
  backgroundColorInput.value = settings.backgroundColor;
  cornerRadiusInput.value = String(settings.cornerRadius);
  cornerRadiusValue.value = `${settings.cornerRadius} px`;
  cornerRadiusValue.textContent = `${settings.cornerRadius} px`;
  gutterSizeInput.max = locked ? String(Math.max(32, settings.gutterSize)) : "32";
  gutterSizeInput.value = String(settings.gutterSize);
  gutterSizeValue.value = `${settings.gutterSize} px`;
  gutterSizeValue.textContent = `${settings.gutterSize} px`;
  gutterColorInput.value = settings.gutterColor;
  if (locked) {
    document.querySelector("#passport-grid-option").textContent =
      `${passportLayout.rows} × ${passportLayout.columns}`;
    document.querySelector("#passport-preset-note").textContent =
      t('Locked preset · {count} photos, each {w} × {h} mm, with white {border} px cutting guides outside the photo area. Cut away the guides. Export: {width} × {height} px. Print at {paper} inches with no scaling or cropping. {guidance} The app does not check head size or change the background in your photo. Select another photo shape to unlock settings.', {
        count: visibleCapacity(), w: passportLayout.photoWidth, h: passportLayout.photoHeight,
        border: passportLayout.settings.borderSize, width: passportLayout.width, height: passportLayout.height,
        paper: passportLayout.portrait ? '4 × 6' : '6 × 4', guidance: t(passportLayout.guidance),
      });
    gutterSizeValue.value = gutterSizeValue.textContent =
      t('{x} px H / {y} px V', { x: passportLayout.gutterX.toFixed(1), y: passportLayout.gutterY.toFixed(1) });
  }
}

function updatePatternPickerControl() {
  const canChoosePattern = !isPassportPreset() && (settings.columns === 3 || settings.columns === 4);
  const label = t('Choose {n} × {n} pattern', { n: settings.columns });
  gridPatternPicker.hidden = !canChoosePattern;
  gridPatternPicker.setAttribute("aria-label", label);
  gridPatternPicker.title = label;
}

function createPatternPreview(pattern) {
  const columns = settings.columns;
  const preview = document.createElement("span");
  preview.className = "pattern-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
  preview.style.gridTemplateRows = `repeat(${columns}, 1fr)`;

  const regionGrid = Array.from({ length: columns * columns }, () => null);
  pattern.regions.forEach((region) => {
    region.cells.forEach((cell) => {
      regionGrid[cell] = region;
    });
  });

  for (let index = 0; index < columns * columns; index += 1) {
    const region = regionGrid[index];
    const cell = document.createElement("span");
    cell.className = "pattern-cell";
    if (region) {
      const topLeft = region.cells[0];
      if (topLeft !== index) {
        continue;
      }
      cell.style.gridColumn = `${region.column + 1} / span ${region.columnSpan}`;
      cell.style.gridRow = `${region.row + 1} / span ${region.rowSpan}`;
      preview.append(cell);
    } else {
      preview.append(cell);
    }
  }
  return preview;
}

function getGridPatterns(columns = settings.columns) {
  if (columns === 3) {
    return gridPatterns3;
  }
  if (columns === 4) {
    return gridPatterns4;
  }
  return [gridPatterns3[0]];
}

function getSelectedGridPattern() {
  const patterns = getGridPatterns();
  return patterns.find((gridPattern) => gridPattern.id === settings.pattern) ?? patterns[0];
}

function renderPatternOptions() {
  patternOptions.replaceChildren();
  patternOptions.classList.toggle("five-column-patterns", settings.columns === 4);
  gridPatternTitle.textContent = t('Choose a {n} × {n} pattern', { n: settings.columns });
  getGridPatterns().forEach((pattern) => {
    const button = document.createElement("button");
    button.type = "submit";
    button.className = "pattern-option";
    button.classList.toggle("selected", pattern.id === settings.pattern);
    button.setAttribute("aria-label", t('Choose {name} pattern', { name: t(pattern.name) }));
    button.append(createPatternPreview(pattern));
    const name = document.createElement("span");
    name.className = "pattern-option-name";
    name.textContent = t(pattern.name);
    button.append(name);
    button.addEventListener("click", () => {
      settings.pattern = pattern.id;
      persistState();
      renderGrid();
    });
    patternOptions.append(button);
  });
}

function persistState() {
  if (!persistenceAvailable) {
    return;
  }

  const state = {
    version: 1,
    settings: { ...settings },
    photos: photos.map((photo, index) =>
      photo
        ? {
            blob: photo,
            name: photo.name,
            type: photo.type,
            lastModified: photo.lastModified,
            ...photoEdits[index],
          }
        : null,
    ),
  };

  persistenceQueue = persistenceQueue
    .then(() => (persistenceAvailable ? writeSavedState(state) : undefined))
    .catch((error) => {
      persistenceAvailable = false;
      console.error("Unable to persist PhotoGrid state.", error);
      showAppError(
        "Unable to remember this grid",
        "PhotoGrid could not save your changes on this device. They will be lost when you close the app.",
      );
    });
}

async function initializeApp() {
  initializeLanguage();
  try {
    await openDatabase();
    const savedState = await readSavedState();
    if (savedState) {
      restoreSavedState(await detachSavedPhotos(savedState));
    }
  } catch (error) {
    console.error("Unable to restore PhotoGrid state.", error);
    try {
      await clearSavedStateAfterRestoreError();
      persistenceAvailable = true;
      showAppError(
        "Saved data was cleared",
        "Saved data could not be restored and was cleared. PhotoGrid started with an empty grid; future changes will be saved on this device.",
      );
    } catch (recoveryError) {
      persistenceAvailable = false;
      console.error("Unable to clear unrecoverable PhotoGrid state.", recoveryError);
      showAppError(
        "Unable to restore this grid",
        "PhotoGrid could not access saved data on this device. New changes will not be remembered.",
      );
    }
  }

  syncSettingsControls();
  renderGrid();
  appShell.inert = false;
}

function renderGridKeepingSettingsInView() {
  const settingsPanel = document.querySelector(".settings-panel");
  if (!settingsPanel.getBoundingClientRect || typeof window === "undefined") {
    renderGrid();
    return;
  }

  const activeElement = document.activeElement;
  const anchor = settingsPanel.contains?.(activeElement) ? activeElement : settingsPanel;
  const anchorTop = anchor.getBoundingClientRect().top;
  renderGrid();
  const scrollAdjustment = anchor.getBoundingClientRect().top - anchorTop;
  if (scrollAdjustment) {
    window.scrollBy(0, scrollAdjustment);
  }
}

function getGridRegions() {
  const columns = settings.columns;
  if ((columns !== 3 && columns !== 4) || settings.pattern === "classic") {
    return Array.from({ length: visibleCapacity() }, (_, index) => ({
      index,
      column: index % columns,
      row: Math.floor(index / columns),
      columnSpan: 1,
      rowSpan: 1,
      cells: [index],
    }));
  }

  const pattern = getSelectedGridPattern();
  const mergedRegions = pattern.regions;

  const mergedCells = new Set(mergedRegions.flatMap((region) => region.cells));
  const regions = [];
  mergedRegions.forEach((region) => {
    regions.push({ ...region, index: region.cells[0] });
  });
  for (let index = 0; index < columns * columns; index += 1) {
    if (!mergedCells.has(index)) {
      regions.push({
        index,
        column: index % columns,
        row: Math.floor(index / columns),
        columnSpan: 1,
        rowSpan: 1,
        cells: [index],
      });
    }
  }
  return regions;
}

function visibleCapacity() {
  const preset = getPassportPreset();
  return preset ? preset.columns * preset.rows : settings.columns * settings.columns;
}

function layoutGridPhoto(card, image, index) {
  if (!image.naturalWidth || !image.naturalHeight) {
    return;
  }
  const width = card.clientWidth;
  const height = card.clientHeight;
  if (!width || !height) {
    return;
  }

  const edit = photoEdits[index];
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * edit.zoom;
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  image.style.width = `${imageWidth}px`;
  image.style.height = `${imageHeight}px`;
  image.style.left = `${(width - imageWidth) * edit.positionX}px`;
  image.style.top = `${(height - imageHeight) * edit.positionY}px`;
}

function handlePhotoTouch(event, index) {
  if (
    event.pointerType !== "touch" ||
    (event.target instanceof Element && event.target.closest(".remove-photo"))
  ) {
    return;
  }
  const now = Date.now();
  const isSecondTap =
    lastPhotoTap &&
    lastPhotoTap.index === index &&
    now - lastPhotoTap.time < 450 &&
    Math.hypot(event.clientX - lastPhotoTap.x, event.clientY - lastPhotoTap.y) < 40;
  if (isSecondTap) {
    lastPhotoTap = null;
    openPhotoEditor(index);
    return;
  }
  lastPhotoTap = { index, time: now, x: event.clientX, y: event.clientY };
}

function renderGrid() {
  gridResizeObserver.disconnect();
  gridResizeObserver.observe(photoGrid);
  photoGrid.replaceChildren();
  // Keep URLs for unchanged photos, including copies and temporarily hidden slots.
  // Revoke only after their old image elements have been removed.
  const retainedPhotos = new Set(photos.filter(Boolean));
  for (const [photo, url] of objectUrls) {
    if (!retainedPhotos.has(photo)) {
      URL.revokeObjectURL(url);
      objectUrls.delete(photo);
    }
  }
  updateGridStyles();
  updatePatternPickerControl();
  photoGrid.setAttribute("aria-label", t('{rows} rows by {columns} columns photo grid', { rows: isPassportPreset() ? 2 : settings.columns, columns: settings.columns }));
  const regions = getGridRegions();
  const visiblePhotos = regions.map((region) => photos[region.index]);
  const hasVisiblePhotos = visiblePhotos.some(Boolean);
  addPhotosButton.disabled = visiblePhotos.every(Boolean);
  savePhotosButton.disabled = !hasVisiblePhotos;

  for (const region of regions) {
    const index = region.index;
    const card = document.createElement("div");
    card.className = "photo-card";
    card.dataset.photoIndex = String(index);
    card.style.gridColumn = `${region.column + 1} / span ${region.columnSpan}`;
    card.style.gridRow = `${region.row + 1} / span ${region.rowSpan}`;

    if (photos[index]) {
      card.tabIndex = 0;
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", t('Photo {n}. Double-click or double-tap to adjust.', { n: index + 1 }));
      card.addEventListener("dblclick", (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(".remove-photo")) {
          openPhotoEditor(index);
        }
      });
      card.addEventListener("pointerup", (event) => handlePhotoTouch(event, index));
      card.addEventListener("keydown", (event) => {
        if (event.target === card && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          openPhotoEditor(index);
        }
      });

      const image = document.createElement("img");
      image.alt = t('Photo {n}', { n: index + 1 });
      image.draggable = false;
      image.onload = () => layoutGridPhoto(card, image, index);
      if (!objectUrls.has(photos[index])) {
        objectUrls.set(photos[index], URL.createObjectURL(photos[index]));
      }
      image.src = objectUrls.get(photos[index]);
      card.append(image);

      const removeButton = document.createElement("button");
      removeButton.className = "remove-photo";
      removeButton.type = "button";
      removeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>';
      removeButton.setAttribute("aria-label", t('Remove photo {n}', { n: index + 1 }));
      removeButton.addEventListener("click", () => {
        photos[index] = null;
        photoEdits[index] = createDefaultPhotoEdit();
        persistState();
        renderGrid();
      });
      card.append(removeButton);
    } else {
      const button = document.createElement("button");
      button.className = "photo-card-empty";
      button.type = "button";
      button.setAttribute("aria-label", t('Add photo to position {n}', { n: index + 1 }));
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>';
      const label = document.createElement('span');
      label.textContent = t('Add a photo');
      button.append(label);

      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.hidden = true;
      input.setAttribute("aria-label", t('Choose photo for position {n}', { n: index + 1 }));
      input.addEventListener("change", () => {
        const [file] = input.files;
        if (file && file.type.startsWith("image/")) {
          photos[index] = file;
          photoEdits[index] = createDefaultPhotoEdit();
          persistState();
          addPhotoDialog.close();
          renderGrid();
        }
      });
      button.addEventListener("click", () => openAddPhotoDialog(index, input));
      card.append(button, input);
    }

    photoGrid.append(card);
    if (photos[index]) {
      gridResizeObserver.observe(card);
    }
  }
}

function getEditorImageLayout() {
  const bounds = photoEditorPreview.getBoundingClientRect();
  if (!draftPhotoEdit || !photoEditorImage.naturalWidth || !photoEditorImage.naturalHeight) {
    return null;
  }
  const scale =
    Math.max(
      bounds.width / photoEditorImage.naturalWidth,
      bounds.height / photoEditorImage.naturalHeight,
    ) * draftPhotoEdit.zoom;
  const width = photoEditorImage.naturalWidth * scale;
  const height = photoEditorImage.naturalHeight * scale;
  return {
    bounds,
    width,
    height,
    overflowX: Math.max(0, width - bounds.width),
    overflowY: Math.max(0, height - bounds.height),
  };
}

function updateEditorPreview() {
  const layout = getEditorImageLayout();
  if (!layout || !draftPhotoEdit) {
    return;
  }
  photoEditorImage.style.width = `${layout.width}px`;
  photoEditorImage.style.height = `${layout.height}px`;
  photoEditorImage.style.left = `${(layout.bounds.width - layout.width) * draftPhotoEdit.positionX}px`;
  photoEditorImage.style.top = `${(layout.bounds.height - layout.height) * draftPhotoEdit.positionY}px`;
}

function openPhotoEditor(index) {
  if (!photos[index] || photoEditorDialog.open) {
    return;
  }
  activePhotoIndex = index;
  draftPhotoEdit = { ...photoEdits[index] };
  photoEditorPreview.style.setProperty("--editor-photo-ratio", settings.aspectRatio);
  photoEditorPreview.style.setProperty("--editor-corner-radius", `${settings.cornerRadius}px`);
  const passportPreset = getPassportPreset();
  headGuideButton.hidden = !passportPreset;
  if (passportPreset) updateHeadGuide(passportPreset);
  setHeadGuideEnabled(false);
  photoZoomInput.value = String(Math.round(draftPhotoEdit.zoom * 100));
  photoZoomValue.value = `${photoZoomInput.value}%`;
  photoZoomValue.textContent = `${photoZoomInput.value}%`;
  photoEditorObjectUrl = URL.createObjectURL(photos[index]);
  photoEditorImage.src = photoEditorObjectUrl;
  photoEditorDialog.showModal();
  requestAnimationFrame(updateEditorPreview);
}

function closePhotoEditor() {
  setHeadGuideEnabled(false);
  headGuideButton.hidden = true;
  if (photoEditorObjectUrl) {
    URL.revokeObjectURL(photoEditorObjectUrl);
    photoEditorObjectUrl = null;
  }
  photoEditorImage.removeAttribute("src");
  photoEditorImage.style.removeProperty("width");
  photoEditorImage.style.removeProperty("height");
  photoEditorImage.style.removeProperty("left");
  photoEditorImage.style.removeProperty("top");
  activePhotoIndex = -1;
  draftPhotoEdit = null;
  photoDragOrigin = null;
}

function addGuideSvgElement(tagName, attributes, text = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tagName);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  if (text) element.textContent = text;
  return element;
}

function updateHeadGuide(preset) {
  const { photoWidth, photoHeight, headRange, headTopGap } = preset;
  const headHeight = headRange
    ? (headRange[0] + headRange[1]) / 2
    : photoHeight * 0.7;
  const topGap = headTopGap ?? (photoHeight - headHeight) / 2;
  const scale = headHeight / 100;
  const centerX = photoWidth / 2;

  photoEditorHeadGuide.setAttribute("viewBox", `0 0 ${photoWidth} ${photoHeight}`);
  headGuideFigure.setAttribute(
    "transform",
    `translate(${centerX} ${topGap}) scale(${scale}) translate(-50 0)`,
  );
  headGuideRulers.replaceChildren();

  const color = "#16803c";
  const addLine = (x1, y1, x2, y2) => {
    headGuideRulers.append(addGuideSvgElement("line", {
      x1, y1, x2, y2, stroke: color, "stroke-width": 1.1, "vector-effect": "non-scaling-stroke",
    }));
  };
  const addText = (x, y, label, options = {}) => {
    headGuideRulers.append(addGuideSvgElement("text", {
      x, y, fill: color, "font-size": 1, "font-family": "Arial, sans-serif",
      "text-anchor": "middle", "dominant-baseline": "middle", ...options,
    }, label));
  };
  const addVerticalDimension = (x, y1, y2, label, labelX, rotate = true) => {
    addLine(x, y1, x, y2);
    const arrow = 0.7;
    addLine(x - arrow, y1 + arrow, x, y1);
    addLine(x + arrow, y1 + arrow, x, y1);
    addLine(x - arrow, y2 - arrow, x, y2);
    addLine(x + arrow, y2 - arrow, x, y2);
    addText(labelX, (y1 + y2) / 2, label, rotate ? {
      transform: `rotate(-90 ${labelX} ${(y1 + y2) / 2})`,
    } : {});
  };
  const heightLineX = 1.4;
  const headLineX = photoWidth - 1.4;
  const crownY = topGap;
  const chinY = topGap + headHeight;

  addVerticalDimension(heightLineX, 0, photoHeight, `${photoHeight} mm`, 3.8);
  if (headRange) {
    addVerticalDimension(
      headLineX, crownY, chinY,
      `${headRange[0] === headRange[1] ? headRange[0] : `${headRange[0]}–${headRange[1]}`} mm`,
      photoWidth - 3.8,
    );
    const headWidth = headHeight * 0.36;
    addLine(centerX + headWidth, crownY, headLineX, crownY);
    addLine(centerX + headWidth, chinY, headLineX, chinY);
  }
  if (headTopGap !== null) {
    addVerticalDimension(headLineX, 0, crownY, `${topGap} mm`, photoWidth - 7, false);
  }

  const widthLineY = photoHeight - 1.4;
  addLine(0, widthLineY, photoWidth, widthLineY);
  addLine(0.7, widthLineY - 0.7, 0, widthLineY);
  addLine(0.7, widthLineY + 0.7, 0, widthLineY);
  addLine(photoWidth - 0.7, widthLineY - 0.7, photoWidth, widthLineY);
  addLine(photoWidth - 0.7, widthLineY + 0.7, photoWidth, widthLineY);
  addText(centerX, widthLineY - 1.6, `${photoWidth} mm`);
}

function setHeadGuideEnabled(enabled) {
  photoEditorHeadGuide.toggleAttribute("hidden", !enabled);
  headGuideButton.setAttribute("aria-pressed", String(enabled));
  headGuideButton.textContent = t(enabled ? "Hide head guide and ruler" : "Show head guide and ruler");
}

function moveEditorPhoto(direction) {
  if (!draftPhotoEdit) {
    return;
  }
  const amount = 0.02;
  if (direction === "ArrowLeft") {
    draftPhotoEdit.positionX = Math.min(1, draftPhotoEdit.positionX + amount);
  } else if (direction === "ArrowRight") {
    draftPhotoEdit.positionX = Math.max(0, draftPhotoEdit.positionX - amount);
  } else if (direction === "ArrowUp") {
    draftPhotoEdit.positionY = Math.min(1, draftPhotoEdit.positionY + amount);
  } else if (direction === "ArrowDown") {
    draftPhotoEdit.positionY = Math.max(0, draftPhotoEdit.positionY - amount);
  } else {
    return;
  }
  updateEditorPreview();
}

function clearCopyPhotoOptions() {
  copyPhotoObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  copyPhotoObjectUrls = [];
  copyPhotoOptions.replaceChildren();
}

function renderCopyPhotoOptions(targetIndex) {
  clearCopyPhotoOptions();
  const sourceRegions = getGridRegions().filter(
    (region) => region.index !== targetIndex && photos[region.index],
  );
  copyPhotosSection.hidden = sourceRegions.length === 0;

  sourceRegions.forEach(({ index }) => {
    const option = document.createElement("button");
    option.className = "copy-photo-option";
    option.type = "button";
    option.setAttribute("aria-label", t('Copy photo {n}', { n: index + 1 }));

    const preview = document.createElement("span");
    preview.className = "copy-photo-preview";
    const image = document.createElement("img");
    image.alt = "";
    image.draggable = false;
    image.onload = () => layoutGridPhoto(preview, image, index);
    image.src = URL.createObjectURL(photos[index]);
    copyPhotoObjectUrls.push(image.src);
    preview.append(image);

    const label = document.createElement("span");
    label.textContent = t('Photo {n}', { n: index + 1 });
    option.append(preview, label);
    option.addEventListener("click", () => {
      if (pendingPhotoIndex < 0 || !photos[index]) {
        return;
      }
      photos[pendingPhotoIndex] = photos[index];
      photoEdits[pendingPhotoIndex] = { ...photoEdits[index] };
      persistState();
      addPhotoDialog.close();
      renderGrid();
    });
    copyPhotoOptions.append(option);
  });
}

function openAddPhotoDialog(index, input) {
  pendingPhotoIndex = index;
  pendingPhotoInput = input;
  renderCopyPhotoOptions(index);
  addPhotoDialog.showModal();
}

function addSelectedPhotos(files) {
  const availableSlots = getGridRegions()
    .map((region) => region.index)
    .filter((index) => !photos[index]);
  const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
  const filesToAdd = imageFiles.slice(0, availableSlots.length);

  filesToAdd.forEach((file, index) => {
    photos[availableSlots[index]] = file;
    photoEdits[availableSlots[index]] = createDefaultPhotoEdit();
  });

  persistState();
  renderGrid();
}

function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to open ${file.name}.`));
    };
    image.src = url;
  });
}

function getExportFileName(savedAt = new Date()) {
  const timestamp =
    String(savedAt.getFullYear()) +
    [
      savedAt.getMonth() + 1,
      savedAt.getDate(),
      savedAt.getHours(),
      savedAt.getMinutes(),
      savedAt.getSeconds(),
    ]
      .map((value) => String(value).padStart(2, "0"))
      .join("") +
    String(savedAt.getMilliseconds()).padStart(3, "0");
  return `photo-grid-${timestamp}.png`;
}

function traceRoundedRect(context, x, y, width, height, radius) {
  const corner = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + corner, y);
  context.arcTo(x + width, y, x + width, y + height, corner);
  context.arcTo(x + width, y + height, x, y + height, corner);
  context.arcTo(x, y + height, x, y, corner);
  context.arcTo(x, y, x + width, y, corner);
  context.closePath();
}

async function createGridImage() {
  const [ratioWidth, ratioHeight] = settings.aspectRatio.split("/").map(Number);
  const columns = settings.columns;
  const passportLayout = getPassportPreset();
  const passport = Boolean(passportLayout);
  const tileWidth = passport ? passportLayout.tileWidth : 800;
  const tileHeight = passport ? passportLayout.tileHeight : Math.round((tileWidth * ratioHeight) / ratioWidth);
  const gutter = passport ? passportLayout.gutterX : settings.gutterSize * 2;
  const gutterY = passport ? passportLayout.gutterY : gutter;
  const borderSize = Math.min(
    settings.borderSize * (passport ? 1 : 2),
    Math.floor(Math.min(tileWidth, tileHeight) / 2),
  );
  const cornerRadius = Math.min(settings.cornerRadius * 2, tileWidth / 2, tileHeight / 2);
  const innerCornerRadius = Math.max(0, cornerRadius - borderSize);
  const canvas = document.createElement("canvas");
  canvas.width = passport ? passportLayout.width : columns * tileWidth + (columns + 1) * gutter;
  canvas.height = passport ? passportLayout.height : columns * tileHeight + (columns + 1) * gutter;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the photo grid image.");
  }

  context.fillStyle = settings.gutterColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (const region of getGridRegions()) {
    const index = region.index;
    const x =
      gutter +
      region.column * (tileWidth + gutter);
    const y =
      gutterY +
      region.row * (tileHeight + gutterY);
    const regionWidth =
      region.columnSpan * tileWidth +
      (region.columnSpan - 1) * gutter;
    const regionHeight =
      region.rowSpan * tileHeight +
      (region.rowSpan - 1) * gutterY;
    traceRoundedRect(context, x, y, regionWidth, regionHeight, cornerRadius);
    context.fillStyle = settings.borderColor;
    context.fill();

    const innerWidth = regionWidth - borderSize * 2;
    const innerHeight = regionHeight - borderSize * 2;
    traceRoundedRect(
      context,
      x + borderSize,
      y + borderSize,
      innerWidth,
      innerHeight,
      innerCornerRadius,
    );
    context.fillStyle = settings.backgroundColor;
    context.fill();

    const file = photos[index];
    if (!file) {
      continue;
    }

    const image = await loadPhoto(file);
    const photoEdit = photoEdits[index];
    context.save();
    traceRoundedRect(
      context,
      x + borderSize,
      y + borderSize,
      innerWidth,
      innerHeight,
      innerCornerRadius,
    );
    context.clip();
    const scale =
      Math.max(innerWidth / image.naturalWidth, innerHeight / image.naturalHeight) * photoEdit.zoom;
    const sourceWidth = innerWidth / scale;
    const sourceHeight = innerHeight / scale;
    const sourceX = (image.naturalWidth - sourceWidth) * photoEdit.positionX;
    const sourceY = (image.naturalHeight - sourceHeight) * photoEdit.positionY;
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      x + borderSize,
      y + borderSize,
      innerWidth,
      innerHeight,
    );
    context.restore();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Unable to export the photo grid."));
      }
    }, "image/png");
  });
}

async function saveGridToPhotos() {
  const blob = await createGridImage();
  const file = new File([blob], getExportFileName(), { type: "image/png" });

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "PhotoGrid" });
    return;
  }

  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = file.name;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateSettingsFromControls(persist = true, rebuildGrid = true) {
  const selectedPreset = getPassportPreset(aspectRatioSelect.value);
  if (selectedPreset) {
    if (!isPassportPreset()) previousCustomSettings = { ...settings };
    Object.assign(settings, selectedPreset.settings);
    syncSettingsControls();
    renderGridKeepingSettingsInView();
    if (persist) persistState();
    return;
  }
  if (isPassportPreset()) {
    const aspectRatio = aspectRatioSelect.value;
    Object.assign(settings, previousCustomSettings ?? defaultSettings, { aspectRatio, preset: null });
    syncSettingsControls();
  }
  settings.aspectRatio = aspectRatioSelect.value;
  settings.columns = Number(gridSizeSelect.value);
  if (!getGridPatterns(settings.columns).some((pattern) => pattern.id === settings.pattern)) {
    settings.pattern = "classic";
  }
  settings.borderSize = Number(borderSizeInput.value);
  settings.borderColor = borderColorInput.value;
  settings.backgroundColor = backgroundColorInput.value;
  settings.cornerRadius = Number(cornerRadiusInput.value);
  settings.gutterSize = Number(gutterSizeInput.value);
  settings.gutterColor = gutterColorInput.value;
  if (rebuildGrid) {
    renderGridKeepingSettingsInView();
  } else {
    updateGridStyles();
  }
  if (persist) {
    persistState();
  }
}

function resetEmptyGridToDefaults() {
  Object.assign(settings, defaultSettings);
  previousCustomSettings = null;
  syncSettingsControls();
  renderGridKeepingSettingsInView();
  persistState();
}

// A backdrop tap dismisses a dialog; a drag that starts inside does not.
function dismissOnBackdrop(dialog) {
  let startedOutside = false;
  const isOutside = (event) => {
    const bounds = dialog.getBoundingClientRect();
    return event.target === dialog && (
      event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom
    );
  };
  dialog.addEventListener("pointerdown", (event) => {
    startedOutside = isOutside(event);
  });
  dialog.addEventListener("pointercancel", () => { startedOutside = false; });
  dialog.addEventListener("close", () => { startedOutside = false; });
  dialog.addEventListener("click", (event) => {
    if (startedOutside && isOutside(event)) dialog.close();
    startedOutside = false;
  });
}

[aboutDialog, resetDialog, appErrorDialog, photoEditorDialog, gridPatternDialog, addPhotoDialog]
  .forEach(dismissOnBackdrop);

aspectRatioSelect.addEventListener("change", () => updateSettingsFromControls());
gridSizeSelect.addEventListener("change", () => {
  updateSettingsFromControls();
});
gridPatternPicker.addEventListener("click", () => {
  renderPatternOptions();
  gridPatternDialog.showModal();
});

closeAddPhotoDialogButton.addEventListener("click", () => addPhotoDialog.close());
choosePhotoButton.addEventListener("click", () => {
  const input = pendingPhotoInput;
  addPhotoDialog.close();
  input?.click();
});
addPhotoDialog.addEventListener("close", () => {
  clearCopyPhotoOptions();
  pendingPhotoIndex = -1;
  pendingPhotoInput = null;
});

borderSizeInput.addEventListener("input", () => {
  borderSizeValue.value = `${borderSizeInput.value} px`;
  borderSizeValue.textContent = `${borderSizeInput.value} px`;
  updateSettingsFromControls(false, false);
});

borderSizeInput.addEventListener("change", () => persistState());

borderColorInput.addEventListener("input", () => updateSettingsFromControls(false, false));
borderColorInput.addEventListener("change", () => persistState());

backgroundColorInput.addEventListener("input", () => updateSettingsFromControls(false, false));
backgroundColorInput.addEventListener("change", () => persistState());

cornerRadiusInput.addEventListener("input", () => {
  cornerRadiusValue.value = `${cornerRadiusInput.value} px`;
  cornerRadiusValue.textContent = `${cornerRadiusInput.value} px`;
  updateSettingsFromControls(false, false);
});

cornerRadiusInput.addEventListener("change", () => persistState());

gutterSizeInput.addEventListener("input", () => {
  gutterSizeValue.value = `${gutterSizeInput.value} px`;
  gutterSizeValue.textContent = `${gutterSizeInput.value} px`;
  updateSettingsFromControls(false, false);
});

gutterSizeInput.addEventListener("change", () => persistState());

gutterColorInput.addEventListener("input", () => updateSettingsFromControls(false, false));
gutterColorInput.addEventListener("change", () => persistState());

addPhotosButton.addEventListener("click", () => {
  const hasSpace = getGridRegions().some((region) => !photos[region.index]);
  if (!hasSpace) {
    return;
  }
  photoPicker.click();
});

photoPicker.addEventListener("change", () => {
  addSelectedPhotos(photoPicker.files);
  photoPicker.value = "";
});

photoEditorImage.addEventListener("load", updateEditorPreview);
photoEditorDialog.addEventListener("close", closePhotoEditor);
headGuideButton.addEventListener("click", () => {
  setHeadGuideEnabled(photoEditorHeadGuide.hasAttribute("hidden"));
});

photoZoomInput.addEventListener("input", () => {
  if (!draftPhotoEdit) {
    return;
  }
  draftPhotoEdit.zoom = Number(photoZoomInput.value) / 100;
  photoZoomValue.value = `${photoZoomInput.value}%`;
  photoZoomValue.textContent = `${photoZoomInput.value}%`;
  updateEditorPreview();
});

photoEditorPreview.addEventListener("pointerdown", (event) => {
  if (!draftPhotoEdit || (event.button !== 0 && event.pointerType !== "touch")) {
    return;
  }
  const layout = getEditorImageLayout();
  if (!layout) {
    return;
  }
  photoDragOrigin = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    positionX: draftPhotoEdit.positionX,
    positionY: draftPhotoEdit.positionY,
    overflowX: layout.overflowX,
    overflowY: layout.overflowY,
  };
  photoEditorPreview.setPointerCapture(event.pointerId);
  event.preventDefault();
});

photoEditorPreview.addEventListener("pointermove", (event) => {
  if (!photoDragOrigin || !draftPhotoEdit || event.pointerId !== photoDragOrigin.pointerId) {
    return;
  }
  if (photoDragOrigin.overflowX > 0) {
    draftPhotoEdit.positionX = Math.max(
      0,
      Math.min(
        1,
        photoDragOrigin.positionX -
          (event.clientX - photoDragOrigin.clientX) / photoDragOrigin.overflowX,
      ),
    );
  }
  if (photoDragOrigin.overflowY > 0) {
    draftPhotoEdit.positionY = Math.max(
      0,
      Math.min(
        1,
        photoDragOrigin.positionY -
          (event.clientY - photoDragOrigin.clientY) / photoDragOrigin.overflowY,
      ),
    );
  }
  updateEditorPreview();
});

photoEditorPreview.addEventListener("pointerup", (event) => {
  if (photoDragOrigin?.pointerId === event.pointerId) {
    photoDragOrigin = null;
  }
});

photoEditorPreview.addEventListener("pointercancel", () => {
  photoDragOrigin = null;
});

photoEditorPreview.addEventListener("keydown", (event) => {
  if (event.key.startsWith("Arrow")) {
    event.preventDefault();
    moveEditorPhoto(event.key);
  }
});

savePhotoEditButton.addEventListener("click", () => {
  if (activePhotoIndex < 0 || !draftPhotoEdit) {
    return;
  }
  photoEdits[activePhotoIndex] = { ...draftPhotoEdit };
  persistState();
  photoEditorDialog.close();
  renderGrid();
});

document.querySelector('#language-button').addEventListener('click', () => {
  currentLanguage = currentLanguage === 'en' ? 'zh-Hant' : 'en';
  try { localStorage.setItem('photo-grid-language', currentLanguage); } catch { /* Optional preference storage. */ }
  applyLanguage();
  syncSettingsControls();
  renderGrid();
});

let shareAppResetTimer;
function resetShareAppLabel() {
  clearTimeout(shareAppResetTimer);
  document.querySelector("#share-app-label").firstChild.nodeValue = t("Share this app");
}

aboutButton.addEventListener("click", () => {
  resetShareAppLabel();
  document.querySelector("#share-app-status").textContent = "";
  document.querySelector("#share-app-link").hidden = true;
  aboutDialog.showModal();
});

document.querySelector("#share-app-button").addEventListener("click", async () => {
  const button = document.querySelector("#share-app-button");
  const status = document.querySelector("#share-app-status");
  const link = document.querySelector("#share-app-link");
  const url = location.href;
  resetShareAppLabel();
  button.disabled = true;
  status.textContent = "";
  link.hidden = true;
  try {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isMobile && navigator.share) {
      try {
        await navigator.share({ title: "PhotoGrid", url });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
        // If native sharing fails, offer the same copy-link flow as desktop.
      }
    }
    await navigator.clipboard.writeText(url);
    document.querySelector("#share-app-label").firstChild.nodeValue = t("Link Copied");
    shareAppResetTimer = setTimeout(resetShareAppLabel, 1000);
  } catch {
    status.textContent = t("Please copy the link below.");
    link.value = url;
    link.hidden = false;
    link.focus();
    link.select();
  } finally {
    button.disabled = false;
  }
});

resetButton.addEventListener("click", () => {
  if (!photos.some(Boolean)) {
    resetEmptyGridToDefaults();
    return;
  }
  resetDialog.showModal();
});

confirmResetButton.addEventListener("click", () => {
  photos.fill(null);
  photoEdits.forEach((_, index) => {
    photoEdits[index] = createDefaultPhotoEdit();
  });
  persistState();
  renderGrid();
  resetDialog.close();
});

savePhotosButton.addEventListener("click", async () => {
  try {
    await saveGridToPhotos();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }
    console.error("Unable to save the photo grid.", error);
    showAppError("Unable to save", "Unable to save the photo grid. Please try again.");
  }
});

initializeApp();
