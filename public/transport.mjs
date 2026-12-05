export const offline = false;
export function requestData(mode, kind, order) {
  return fetch('/api/campaign/' + kind + '?mode=' + mode, {
    method: kind === 'state' ? 'GET' : 'POST',
    headers: kind === 'state' ? {} : { 'content-type': 'application/json' },
    body: kind === 'state' ? undefined : JSON.stringify(order ?? {}),
    cache: 'no-store'
  }).then(async (r) => {
    const data = await r.json();
    if (!r.ok) throw Error(data.error ?? 'Не удалось загрузить мир.');
    return data;
  });
}
