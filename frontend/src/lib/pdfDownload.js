export function base64ToBlob(base64) {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return new Blob([bytes], { type: "application/pdf" });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function downloadBase64Pdf(base64, filename) {
  downloadBlob(base64ToBlob(base64), filename);
}

export function downloadAllBase64(items) {
  items.forEach((item, index) => {
    setTimeout(() => {
      downloadBase64Pdf(item.pdf_base64, item.filename);
    }, index * 180);
  });
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

// Matches JS Date.getDay() (0 = Sunday .. 6 = Saturday)
const INDONESIAN_WEEKDAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatDatePreviews(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return { indonesian: "—", english: "—" };
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const localDate = new Date(year, month - 1, day);
  const weekday = INDONESIAN_WEEKDAYS[localDate.getDay()];
  const idMonth = INDONESIAN_MONTHS[month - 1];
  const enMonth = ENGLISH_MONTHS[month - 1];

  return {
    indonesian: `${weekday}, ${day} ${idMonth} ${year}`,
    english: `${day} ${enMonth} ${year}`,
  };
}
