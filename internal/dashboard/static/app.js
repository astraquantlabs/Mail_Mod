(() => {
  const panel = document.querySelector("[data-guild-settings]");
  if (!panel) return;
  const guildID = panel.dataset.guildId;
  const textarea = document.querySelector("#settings-json");
  const status = document.querySelector("#settings-status");
  const save = document.querySelector("#save-settings");
  const api = "/api/guilds/" + encodeURIComponent(guildID) + "/settings";
  const csrf = () => {
    const item = document.cookie.split("; ").find((part) => part.startsWith("pb_csrf="));
    return item ? decodeURIComponent(item.slice("pb_csrf=".length)) : "";
  };
  const report = (message) => { status.textContent = message; };
  fetch(api, { headers: { Accept: "application/json" }, credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) throw new Error("Unable to load settings (" + response.status + ").");
      return response.json();
    })
    .then((data) => { textarea.value = JSON.stringify(data.settings || {}, null, 2); report("Loaded revision " + data.revision + "."); })
    .catch((error) => report(error.message));
  save.addEventListener("click", async () => {
    let settings;
    try { settings = JSON.parse(textarea.value); }
    catch (_) { report("The settings editor contains invalid JSON."); return; }
    if (!settings || Array.isArray(settings) || typeof settings !== "object") { report("Settings must be a JSON object."); return; }
    save.disabled = true;
    try {
      const response = await fetch(api, {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf(), Accept: "application/json" },
        body: JSON.stringify({ settings })
      });
      if (!response.ok) throw new Error("Save rejected (" + response.status + ").");
      const data = await response.json();
      textarea.value = JSON.stringify(data.settings || {}, null, 2);
      report("Saved successfully. Revision " + data.revision + ".");
    } catch (error) { report(error.message); }
    finally { save.disabled = false; }
  });
})();