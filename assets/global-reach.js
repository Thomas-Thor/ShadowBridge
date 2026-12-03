const metrics = ["profiles", "companies", "countries", "industries", "functions"];
const dimensions = ["countries", "industries", "functions"];
const isCount = (value, minimum = 1) => Number.isSafeInteger(value) && value >= minimum;
const snapshotUrl = new URL("./global-reach.json", import.meta.url);
const numberFormat = new Intl.NumberFormat(document.documentElement.lang || "en");
const dateFormat = new Intl.DateTimeFormat(document.documentElement.lang || "en", {
  dateStyle: "long",
  timeZone: "UTC",
});

function readDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : parsed;
}

function validGroups(groups, total, profiles) {
  if (!Array.isArray(groups) || groups.length !== Math.min(total, 12)) return false;
  return groups.every((entry, index) => Array.isArray(entry) && entry.length === 2 &&
    typeof entry[0] === "string" && /^[\p{L}][\p{L}\p{M} ,.()'’&/-]{0,79}$/u.test(entry[0]) &&
    isCount(entry[1]) && entry[1] >= 25 && entry[1] <= profiles &&
    (index === 0 || entry[1] <= groups[index - 1][1])) &&
    new Set(groups.map(([label]) => label)).size === groups.length;
}

export async function loadGlobalReach(section) {
  if (!section) return;

  try {
    const response = await fetch(snapshotUrl, {
      cache: "no-cache",
      credentials: "omit",
      mode: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return;

    const snapshot = await response.json();
    const date = readDate(snapshot?.asOf);
    if (
      snapshot?.schemaVersion !== 1 ||
      Object.keys(snapshot).length !== metrics.length + 3 ||
      !date ||
      date.getTime() > Date.now() ||
      !metrics.every((key) => isCount(snapshot[key], key === "industries" ? 0 : 1)) ||
      !snapshot.breakdowns || Object.keys(snapshot.breakdowns).length !== dimensions.length ||
      !dimensions.every((key) => validGroups(snapshot.breakdowns[key], snapshot[key], snapshot.profiles))
    ) return;

    for (const key of metrics) {
      section.querySelector(`[data-reach-count="${key}"]`).textContent = numberFormat.format(snapshot[key]);
    }
    for (const key of dimensions) {
      const list = section.querySelector(`[data-reach-breakdown="${key}"]`);
      list.replaceChildren(...snapshot.breakdowns[key].map(([label, count]) => {
        const item = document.createElement("li");
        const name = document.createElement("span");
        const value = document.createElement("span");
        name.textContent = label;
        value.textContent = numberFormat.format(count);
        item.append(name, value);
        return item;
      }));
    }
    const hasIndustries = snapshot.industries > 0;
    section.querySelector('[data-reach-breakdown="industries"]').hidden = !hasIndustries;
    section.querySelector("[data-reach-industry-empty]").hidden = hasIndustries;
    const time = section.querySelector("[data-reach-date]");
    time.dateTime = snapshot.asOf;
    time.textContent = dateFormat.format(date);
    section.hidden = false;
  } catch {
    // Keep the original section visible when the statistics cannot be loaded.
  }
}
