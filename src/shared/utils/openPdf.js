/**
 * Opens a PDF that needs a request header to download, which a plain link can't send.
 *
 * `request` must resolve to an axios response with `responseType: 'blob'`. The tab
 * is opened before the request so the browser still ties it to the click; if it is
 * blocked anyway, the file is saved instead.
 */
export async function openPdf(request, fileName) {
  const tab = window.open('', '_blank');
  try {
    const { data } = await request();
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
    }
    // Long enough for the tab to load the file before it is released.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}
