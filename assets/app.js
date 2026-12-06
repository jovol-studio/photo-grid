const appShell = document.querySelector(".app-shell");
const resetDialog = document.querySelector("#reset-dialog");
const confirmResetButton = document.querySelector("#confirm-reset-button");
const appErrorDialog = document.querySelector("#app-error-dialog");
const appErrorTitle = document.querySelector("#app-error-title");
const appErrorMessage = document.querySelector("#app-error-message");
const photoEditorDialog = document.querySelector("#photo-editor-dialog");
const photoEditorPreview = document.querySelector("#photo-editor-preview");
const photoEditorImage = document.querySelector("#photo-editor-image");
const photoZoomInput = document.querySelector("#photo-zoom");
const photoZoomValue = document.querySelector("#photo-zoom-value");
const savePhotoEditButton = document.querySelector("#save-photo-edit-button");
const aspectRatioSelect = document.querySelector("#aspect-ratio");
const gridSizeSelect = document.querySelector("#grid-size");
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
const maximumPhotoZoom = 3;
const defaultSettings = {
  aspectRatio: "1 / 1",
  columns: 2,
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
let objectUrls = [];
let database;
let persistenceAvailable = true;
let persistenceQueue = Promise.resolve();
let activePhotoIndex = -1;
let draftPhotoEdit = null;
let photoEditorObjectUrl = null;
let photoDragOrigin = null;
let lastPhotoTap = null;
const gridResizeObserver = new ResizeObserver((entries) => {
  entries.forEach(({ target }) => {
    const index = Number(target.dataset.photoIndex);
    const image = target.querySelector("img");
    if (image && Number.isInteger(index)) {
      layoutGridPhoto(target, image, index);
    }
  });
});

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

function restoreSavedState(state) {
  if (!state || state.version !== 1 || !state.settings || !Array.isArray(state.photos)) {
    throw new Error("The saved PhotoGrid data has an invalid format.");
  }

  const { aspectRatio, columns } = state.settings;
  const borderSize = state.settings.borderSize ?? state.settings.edgeWidth;
  const borderColor = state.settings.borderColor ?? state.settings.edgeColor ?? defaultSettings.borderColor;
  const backgroundColor = state.settings.backgroundColor ?? defaultSettings.backgroundColor;
  const cornerRadius = state.settings.cornerRadius ?? defaultSettings.cornerRadius;
  const gutterSize = state.settings.gutterSize ?? defaultSettings.gutterSize;
  const gutterColor = state.settings.gutterColor ?? state.settings.gapColor ?? defaultSettings.gutterColor;
  if (
    !supportedAspectRatios.includes(aspectRatio) ||
    ![2, 3, 4].includes(columns) ||
    !Number.isInteger(borderSize) ||
    borderSize < 0 ||
    borderSize > 24 ||
    !Number.isInteger(cornerRadius) ||
    cornerRadius < 0 ||
    cornerRadius > 32 ||
    !Number.isInteger(gutterSize) ||
    gutterSize < 0 ||
    gutterSize > 32 ||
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
    borderSize,
    borderColor,
    backgroundColor,
    cornerRadius,
    gutterSize,
    gutterColor,
  });
  restoredPhotos.forEach((photo, index) => {
    photos[index] = photo;
    photoEdits[index] = restoredPhotoEdits[index];
  });
}

function showAppError(title, message) {
  appErrorTitle.textContent = title;
  appErrorMessage.textContent = message;
  if (!appErrorDialog.open) {
    appErrorDialog.showModal();
  }
}

function syncSettingsControls() {
  aspectRatioSelect.value = settings.aspectRatio;
  gridSizeSelect.value = String(settings.columns);
  borderSizeInput.value = String(settings.borderSize);
  borderSizeValue.value = `${settings.borderSize} px`;
  borderSizeValue.textContent = `${settings.borderSize} px`;
  borderColorInput.value = settings.borderColor;
  backgroundColorInput.value = settings.backgroundColor;
  cornerRadiusInput.value = String(settings.cornerRadius);
  cornerRadiusValue.value = `${settings.cornerRadius} px`;
  cornerRadiusValue.textContent = `${settings.cornerRadius} px`;
  gutterSizeInput.value = String(settings.gutterSize);
  gutterSizeValue.value = `${settings.gutterSize} px`;
  gutterSizeValue.textContent = `${settings.gutterSize} px`;
  gutterColorInput.value = settings.gutterColor;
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
  try {
    await openDatabase();
    const savedState = await readSavedState();
    if (savedState) {
      restoreSavedState(savedState);
    }
  } catch (error) {
    persistenceAvailable = false;
    console.error("Unable to restore PhotoGrid state.", error);
    showAppError(
      "Unable to restore this grid",
      "PhotoGrid could not access saved data on this device. New changes will not be remembered.",
    );
  }

  syncSettingsControls();
  renderGrid();
  appShell.inert = false;
}

function visibleCapacity() {
  return settings.columns * settings.columns;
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
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls = [];
  photoGrid.replaceChildren();
  photoGrid.style.setProperty("--photo-ratio", settings.aspectRatio);
  photoGrid.style.setProperty("--border-size", `${settings.borderSize}px`);
  photoGrid.style.setProperty("--border-color", settings.borderColor);
  photoGrid.style.setProperty("--background-color", settings.backgroundColor);
  photoGrid.style.setProperty("--corner-radius", `${settings.cornerRadius}px`);
  photoGrid.style.setProperty("--gutter-size", `${settings.gutterSize}px`);
  photoGrid.style.setProperty("--gutter-color", settings.gutterColor);
  photoGrid.style.setProperty("--grid-columns", settings.columns);
  photoGrid.setAttribute("aria-label", `${settings.columns} by ${settings.columns} photo grid`);
  const visiblePhotos = photos.slice(0, visibleCapacity());
  const hasVisiblePhotos = visiblePhotos.some(Boolean);
  addPhotosButton.disabled = visiblePhotos.every(Boolean);
  savePhotosButton.disabled = !hasVisiblePhotos;
  resetButton.disabled = !photos.some(Boolean);

  for (let index = 0; index < visibleCapacity(); index += 1) {
    const card = document.createElement("div");
    card.className = "photo-card";
    card.dataset.photoIndex = String(index);

    if (photos[index]) {
      card.tabIndex = 0;
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", `Photo ${index + 1}. Double-click or double-tap to adjust.`);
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
      image.alt = `Photo ${index + 1}`;
      image.draggable = false;
      image.onload = () => layoutGridPhoto(card, image, index);
      image.src = URL.createObjectURL(photos[index]);
      objectUrls.push(image.src);
      card.append(image);

      const removeButton = document.createElement("button");
      removeButton.className = "remove-photo";
      removeButton.type = "button";
      removeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>';
      removeButton.setAttribute("aria-label", `Remove photo ${index + 1}`);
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
      button.setAttribute("aria-label", `Add photo to position ${index + 1}`);
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg><span>Add a photo</span>';

      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.hidden = true;
      input.setAttribute("aria-label", `Choose photo for position ${index + 1}`);
      input.addEventListener("change", () => {
        const [file] = input.files;
        if (file && file.type.startsWith("image/")) {
          photos[index] = file;
          photoEdits[index] = createDefaultPhotoEdit();
          persistState();
          renderGrid();
        }
      });
      button.addEventListener("click", () => input.click());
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
  photoZoomInput.value = String(Math.round(draftPhotoEdit.zoom * 100));
  photoZoomValue.value = `${photoZoomInput.value}%`;
  photoZoomValue.textContent = `${photoZoomInput.value}%`;
  photoEditorObjectUrl = URL.createObjectURL(photos[index]);
  photoEditorImage.src = photoEditorObjectUrl;
  photoEditorDialog.showModal();
  requestAnimationFrame(updateEditorPreview);
}

function closePhotoEditor() {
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

function addSelectedPhotos(files) {
  const availableSlots = photos
    .slice(0, visibleCapacity())
    .map((photo, index) => (photo ? -1 : index))
    .filter((index) => index >= 0);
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
  const tileWidth = 800;
  const tileHeight = Math.round((tileWidth * ratioHeight) / ratioWidth);
  const gutter = settings.gutterSize * 2;
  const borderSize = Math.min(
    settings.borderSize * 2,
    Math.floor(Math.min(tileWidth, tileHeight) / 2),
  );
  const cornerRadius = Math.min(settings.cornerRadius * 2, tileWidth / 2, tileHeight / 2);
  const innerCornerRadius = Math.max(0, cornerRadius - borderSize);
  const canvas = document.createElement("canvas");
  canvas.width = columns * tileWidth + (columns + 1) * gutter;
  canvas.height = columns * tileHeight + (columns + 1) * gutter;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the photo grid image.");
  }

  context.fillStyle = settings.gutterColor;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let index = 0; index < visibleCapacity(); index += 1) {
    const x = gutter + (index % columns) * (tileWidth + gutter);
    const y = gutter + Math.floor(index / columns) * (tileHeight + gutter);
    traceRoundedRect(context, x, y, tileWidth, tileHeight, cornerRadius);
    context.fillStyle = settings.borderColor;
    context.fill();

    const innerWidth = tileWidth - borderSize * 2;
    const innerHeight = tileHeight - borderSize * 2;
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

function updateSettingsFromControls(persist = true) {
  settings.aspectRatio = aspectRatioSelect.value;
  settings.columns = Number(gridSizeSelect.value);
  settings.borderSize = Number(borderSizeInput.value);
  settings.borderColor = borderColorInput.value;
  settings.backgroundColor = backgroundColorInput.value;
  settings.cornerRadius = Number(cornerRadiusInput.value);
  settings.gutterSize = Number(gutterSizeInput.value);
  settings.gutterColor = gutterColorInput.value;
  renderGrid();
  if (persist) {
    persistState();
  }
}

aspectRatioSelect.addEventListener("change", () => updateSettingsFromControls());
gridSizeSelect.addEventListener("change", () => updateSettingsFromControls());

borderSizeInput.addEventListener("input", () => {
  borderSizeValue.value = `${borderSizeInput.value} px`;
  borderSizeValue.textContent = `${borderSizeInput.value} px`;
  updateSettingsFromControls(false);
});

borderSizeInput.addEventListener("change", () => persistState());

borderColorInput.addEventListener("input", () => updateSettingsFromControls(false));
borderColorInput.addEventListener("change", () => persistState());

backgroundColorInput.addEventListener("input", () => updateSettingsFromControls(false));
backgroundColorInput.addEventListener("change", () => persistState());

cornerRadiusInput.addEventListener("input", () => {
  cornerRadiusValue.value = `${cornerRadiusInput.value} px`;
  cornerRadiusValue.textContent = `${cornerRadiusInput.value} px`;
  updateSettingsFromControls(false);
});

cornerRadiusInput.addEventListener("change", () => persistState());

gutterSizeInput.addEventListener("input", () => {
  gutterSizeValue.value = `${gutterSizeInput.value} px`;
  gutterSizeValue.textContent = `${gutterSizeInput.value} px`;
  updateSettingsFromControls(false);
});

gutterSizeInput.addEventListener("change", () => persistState());

gutterColorInput.addEventListener("input", () => updateSettingsFromControls(false));
gutterColorInput.addEventListener("change", () => persistState());

addPhotosButton.addEventListener("click", () => {
  const hasSpace = photos.slice(0, visibleCapacity()).some((photo) => !photo);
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

resetButton.addEventListener("click", () => {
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
