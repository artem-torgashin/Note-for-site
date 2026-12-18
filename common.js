// Общие функции для popup и content script.
// Ключ заметки — URL без #якоря (origin + path + query).
function nfsNormalizeUrl(href) {
  try {
    const u = new URL(href);
    return u.origin + u.pathname + u.search;
  } catch (e) {
    return href;
  }
}

function nfsKey(href) {
  return "note:" + nfsNormalizeUrl(href);
}
