const appShell = document.querySelector(".app-shell");
const resetDialog = document.querySelector("#reset-dialog");
const confirmResetButton = document.querySelector("#confirm-reset-button");
const appErrorDialog = document.querySelector("#app-error-dialog");
const appErrorTitle = document.querySelector("#app-error-title");
const appErrorMessage = document.querySelector("#app-error-message");
const aspectRatioSelect = document.querySelector("#aspect-ratio");
const gridSizeSelect = document.querySelector("#grid-size");
const edgeWidthInput = document.querySelector("#edge-width");
const edgeWidthValue = document.querySelector("#edge-width-value");
const edgeColorInput = document.querySelector("#edge-color");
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
const defaultSettings = {
  aspectRatio: "1 / 1",
  columns: 2,
  edgeWidth: 8,
  edgeColor: "#f1f3f7",
};
const settings = { ...defaultSettings };
const photos = Array(16).fill(null);
let objectUrls = [];
let database;
let persistenceAvailable = true;
let persistenceQueue = Promise.resolve();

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

  const { aspectRatio, columns, edgeWidth } = state.settings;
  const edgeColor = state.settings.edgeColor ?? defaultSettings.edgeColor;
  if (
    !supportedAspectRatios.includes(aspectRatio) ||
    ![2, 3, 4].includes(columns) ||
    !Number.isInteger(edgeWidth) ||
    edgeWidth < 0 ||
    edgeWidth > 24 ||
    !/^#[\da-f]{6}$/i.test(edgeColor)
  ) {
    throw new Error("The saved PhotoGrid settings are invalid.");
  }

  const restoredPhotos = Array(16).fill(null);
  state.photos.slice(0, restoredPhotos.length).forEach((photo, index) => {
    if (!photo) {
      return;
    }
    if (!(photo.blob instanceof Blob)) {
      throw new Error("A saved photo could not be restored.");
    }
    restoredPhotos[index] = new File([photo.blob], photo.name, {
      type: photo.type || photo.blob.type,
      lastModified: photo.lastModified,
    });
  });

  Object.assign(settings, { aspectRatio, columns, edgeWidth, edgeColor });
  restoredPhotos.forEach((photo, index) => {
    photos[index] = photo;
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
  edgeWidthInput.value = String(settings.edgeWidth);
  edgeWidthValue.value = `${settings.edgeWidth} px`;
  edgeWidthValue.textContent = `${settings.edgeWidth} px`;
  edgeColorInput.value = settings.edgeColor;
}

function persistState() {
  if (!persistenceAvailable) {
    return;
  }

  const state = {
    version: 1,
    settings: { ...settings },
    photos: photos.map((photo) =>
      photo
        ? {
            blob: photo,
            name: photo.name,
            type: photo.type,
            lastModified: photo.lastModified,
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

function renderGrid() {
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls = [];
  photoGrid.replaceChildren();
  photoGrid.style.setProperty("--photo-ratio", settings.aspectRatio);
  photoGrid.style.setProperty("--edge-width", `${settings.edgeWidth}px`);
  photoGrid.style.setProperty("--edge-color", settings.edgeColor);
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

    if (photos[index]) {
      const image = document.createElement("img");
      image.src = URL.createObjectURL(photos[index]);
      image.alt = `Photo ${index + 1}`;
      objectUrls.push(image.src);
      card.append(image);

      const removeButton = document.createElement("button");
      removeButton.className = "remove-photo";
      removeButton.type = "button";
      removeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>';
      removeButton.setAttribute("aria-label", `Remove photo ${index + 1}`);
      removeButton.addEventListener("click", () => {
        photos[index] = null;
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
          persistState();
          renderGrid();
        }
      });
      button.addEventListener("click", () => input.click());
      card.append(button, input);
    }

    photoGrid.append(card);
  }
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

function getExportFileName(date = new Date()) {
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  const timePart = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  return `photo-grid-${datePart}_${timePart}.png`;
}

async function createGridImage() {
  const [ratioWidth, ratioHeight] = settings.aspectRatio.split("/").map(Number);
  const columns = settings.columns;
  const tileWidth = 800;
  const tileHeight = Math.round((tileWidth * ratioHeight) / ratioWidth);
  const gap = 24;
  const edge = Math.min(settings.edgeWidth * 2, Math.floor(Math.min(tileWidth, tileHeight) / 2));
  const canvas = document.createElement("canvas");
  canvas.width = columns * tileWidth + (columns + 1) * gap;
  canvas.height = columns * tileHeight + (columns + 1) * gap;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the photo grid image.");
  }

  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let index = 0; index < visibleCapacity(); index += 1) {
    const x = gap + (index % columns) * (tileWidth + gap);
    const y = gap + Math.floor(index / columns) * (tileHeight + gap);
    context.fillStyle = settings.edgeColor;
    context.fillRect(x, y, tileWidth, tileHeight);

    const file = photos[index];
    if (!file) {
      continue;
    }

    const image = await loadPhoto(file);
    const innerWidth = tileWidth - edge * 2;
    const innerHeight = tileHeight - edge * 2;
    const scale = Math.max(innerWidth / image.naturalWidth, innerHeight / image.naturalHeight);
    const sourceWidth = innerWidth / scale;
    const sourceHeight = innerHeight / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const sourceY = (image.naturalHeight - sourceHeight) / 2;
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      x + edge,
      y + edge,
      innerWidth,
      innerHeight,
    );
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
  settings.edgeWidth = Number(edgeWidthInput.value);
  settings.edgeColor = edgeColorInput.value;
  renderGrid();
  if (persist) {
    persistState();
  }
}

aspectRatioSelect.addEventListener("change", () => updateSettingsFromControls());
gridSizeSelect.addEventListener("change", () => updateSettingsFromControls());

edgeWidthInput.addEventListener("input", () => {
  edgeWidthValue.value = `${edgeWidthInput.value} px`;
  edgeWidthValue.textContent = `${edgeWidthInput.value} px`;
  updateSettingsFromControls(false);
});

edgeWidthInput.addEventListener("change", () => persistState());

edgeColorInput.addEventListener("input", () => updateSettingsFromControls(false));
edgeColorInput.addEventListener("change", () => persistState());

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

resetButton.addEventListener("click", () => {
  resetDialog.showModal();
});

confirmResetButton.addEventListener("click", () => {
  photos.fill(null);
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
