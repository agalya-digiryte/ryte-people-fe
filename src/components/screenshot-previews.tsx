"use client";

export function ScreenshotPreviews({ files, label = "Selected screenshots" }: { files: File[]; label?: string }) {
  if (!files.length) return null;
  function preview(file: File) {
    const url = URL.createObjectURL(file);
    const tab = window.open(url, "_blank");
    if (!tab) URL.revokeObjectURL(url);
    else { tab.opener = null; window.setTimeout(() => URL.revokeObjectURL(url), 60000); }
  }
  return <div className="screenshot-previews" aria-label={label}>{files.map((file, index) => <button className="button button-secondary" type="button" key={`${file.name}-${index}`} onClick={() => preview(file)}>View {file.name}</button>)}</div>;
}
