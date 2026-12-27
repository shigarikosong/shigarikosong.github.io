(() => {
  const platform = "有料";

  function normalizeUrl(value) {
    const text = String(value ?? "").trim();
    if (!/^https:\/\//i.test(text) || /\s/.test(text)) return "";
    try {
      const url = new URL(text);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  function getLinks(row) {
    const url = normalizeUrl(row.external_url);
    const label = String(row.link_text ?? "").trim() || "配信サービスで聴く";
    return url ? [{ url, label }] : [];
  }

  const api = Object.freeze({ platform, normalizeUrl, getLinks });
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.ExternalMusicLinks = api;
})();
