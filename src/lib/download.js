/* Safari and Firefox can cancel the download if the object URL is revoked
   immediately after click(), and want the link attached to the DOM. */
export function downloadBlob(blob, name, { doc = document, url = URL } = {}) {
  const a = doc.createElement("a");
  a.href = url.createObjectURL(blob);
  a.download = name;
  doc.body.appendChild(a);
  a.click();
  doc.body.removeChild(a);
  const href = a.href;
  setTimeout(() => url.revokeObjectURL(href), 1000);
}
