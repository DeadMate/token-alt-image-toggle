const MODULE_ID = "token-alt-image-toggle";

Hooks.once("init", () => {});

function injectAltImageField(app, html) {
  const doc = app.object;
  if (!doc) return;

  const altImage = doc.getFlag(MODULE_ID, "altImage") ?? "";

  const $html = (() => {
    if (html && typeof html.find === "function") return html;
    if (html instanceof HTMLElement) return $(html);
    const el = app?.element?.[0] ?? app?.element;
    if (el) return $(el);
    return $();
  })();
  if ($html.find(`input[name="flags.${MODULE_ID}.altImage"]`).length) return;
  const fieldHtml = `
    <div class="form-group">
      <label>Alt Image</label>
      <div class="form-fields">
        <input class="file-picker-target" type="text" name="flags.${MODULE_ID}.altImage" value="${altImage}">
        <button type="button" class="file-picker" data-type="imagevideo" data-target="flags.${MODULE_ID}.altImage" title="Browse">
          <i class="fas fa-file-import"></i>
        </button>
      </div>
      <p class="notes">Optional second image for this token.</p>
    </div>
  `;

  const $textureGroup = (() => {
    const $input = $html.find(
      'input[name="texture.src"], input[name$=".texture.src"], input[name$="texture.src"]'
    );
    if ($input.length) {
      return $input.first().closest(".form-group, .form-group-inline, .form-fields");
    }
    const $btn = $html.find(
      'button.file-picker[data-target="texture.src"], button.file-picker[data-target$=".texture.src"], button.file-picker[data-target$="texture.src"]'
    );
    if ($btn.length) {
      return $btn.first().closest(".form-group, .form-group-inline, .form-fields");
    }
    return $();
  })();
  if ($textureGroup.length === 0) {
    try {
      const inputNames = $html
        .find("input[name]")
        .map((_, el) => el.getAttribute("name"))
        .get();
      const pickerTargets = $html
        .find("button.file-picker[data-target]")
        .map((_, el) => el.getAttribute("data-target"))
        .get();
      console.warn(`${MODULE_ID} | TokenConfig texture field not found`, {
        inputNames,
        pickerTargets
      });
    } catch (_) {}
    // Fallback: try to inject into the Appearance tab container
    const $appearanceTab = $html.find(
      '.tab[data-tab="appearance"], .tab.appearance, [data-tab="appearance"]'
    );
    if ($appearanceTab.length) {
      $appearanceTab.append(fieldHtml);
    }
    return;
  }

  $textureGroup.after(fieldHtml);
}

Hooks.on("renderTokenConfig", (app, html) => {
  setTimeout(() => injectAltImageField(app, html), 0);
});

// Prototype token config (actor sheet)
Hooks.on("renderPrototypeTokenConfig", (app, html) => {
  setTimeout(() => injectAltImageField(app, html), 0);
});

// v13 ApplicationV2 hooks
Hooks.on("renderTokenConfigV2", (app, html) => {
  setTimeout(() => injectAltImageField(app, html), 0);
});
Hooks.on("renderPrototypeTokenConfigV2", (app, html) => {
  setTimeout(() => injectAltImageField(app, html), 0);
});

Hooks.on("renderTokenHUD", (hud, html) => {
  const token = hud.object;
  if (!token?.isOwner) return;

  const $html = html instanceof HTMLElement ? $(html) : html;

  const altImage = token.document.getFlag(MODULE_ID, "altImage");
  const isAlt = token.document.getFlag(MODULE_ID, "isAlt");
  const hasAlt = Boolean(altImage);

  const toggleTitle = hasAlt
    ? (isAlt ? "Switch to base image" : "Switch to alt image")
    : "Alt image not set";
  const toggleIcon = hasAlt
    ? (isAlt ? "fa-user" : "fa-mask")
    : "fa-mask";

  const toggleButton = $(`
    <div class="control-icon" data-action="alt-image-toggle" title="${toggleTitle}">
      <i class="fas ${toggleIcon}"></i>
    </div>
  `);

  const onToggle = async () => {
    if (hasAlt) {
      await toggleTokenImage(token);
    } else {
      ui.notifications?.warn("Alt image not set for this token.");
    }
  };
  // Prefer direct + pointer events for v13 HUD behavior
  toggleButton.on("click pointerdown mousedown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onToggle();
  });

  const setButton = $(`
    <div class="control-icon" data-action="alt-image-set" title="Set or replace alt image">
      <i class="fas fa-image"></i>
    </div>
  `);

  const onSet = async () => {
    await pickAltImage(token);
  };
  setButton.on("click pointerdown mousedown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onSet();
  });

  const rightCol = $html.find(".col.right");
  rightCol.append(toggleButton, setButton);

  // Delegated handlers in case direct bindings get lost in v13
  rightCol.on("click", '[data-action="alt-image-toggle"]', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onToggle();
  });
  rightCol.on("click", '[data-action="alt-image-set"]', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onSet();
  });
});

Hooks.on("updateToken", async (doc, changes) => {
  const flagChanges = changes.flags?.[MODULE_ID];
  if (!flagChanges || !("altImage" in flagChanges)) return;

  const baseImage = doc.getFlag(MODULE_ID, "baseImage");
  if (!baseImage) {
    await doc.setFlag(MODULE_ID, "baseImage", doc.texture.src);
  }
});

async function toggleTokenImage(token) {
  const doc = token.document;
  const altImage = doc.getFlag(MODULE_ID, "altImage");
  if (!altImage) return;

  let baseImage = doc.getFlag(MODULE_ID, "baseImage");
  const isAlt = doc.getFlag(MODULE_ID, "isAlt") === true;

  if (!baseImage) {
    baseImage = doc.texture.src;
    await doc.setFlag(MODULE_ID, "baseImage", baseImage);
  }

  const nextImage = isAlt ? baseImage : altImage;

  await doc.update({
    texture: { src: nextImage }
  });

  await doc.setFlag(MODULE_ID, "isAlt", !isAlt);
}

async function pickAltImage(token) {
  const doc = token.document;
  const fp = new FilePicker({
    type: "imagevideo",
    current: doc.texture.src,
    callback: async (path) => {
      if (!path) return;
      let baseImage = doc.getFlag(MODULE_ID, "baseImage");
      if (!baseImage) {
        baseImage = doc.texture.src;
        await doc.setFlag(MODULE_ID, "baseImage", baseImage);
      }
      await doc.setFlag(MODULE_ID, "altImage", path);
      ui.notifications?.info("Alt image set for token.");
    }
  });
  fp.browse();
}
