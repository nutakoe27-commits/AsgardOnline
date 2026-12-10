const arrivalKey = 'asgard.first-landing.v1';
export const guideUrl = '/?training=guide';
export const storyKey = 'asgard.training.fjord.v1';
export function landingStatus() {
  try { return localStorage.getItem(arrivalKey); } catch { return null; }
}
export function setArrival(status) {
  try { localStorage.setItem(arrivalKey, status); } catch {}
}
export function firstArrival(location, account) {
  if (account || location.pathname !== '/' || location.hash) return false;
  const params = new URLSearchParams(location.search);
  if (['world','room','invite','training','mode','view'].some(k => params.has(k))) return false;
  try {
    const status = landingStatus();
    if (status) return status === 'active' || status === 'course';
    return !JSON.parse(localStorage.getItem('asgard.course.v1'))?.done?.length;
  } catch { return true; }
}
