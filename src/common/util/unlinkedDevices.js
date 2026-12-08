export default function unlinkedDevices(available, linked) {
  const seen = new Set(linked.map(({ id }) => id));
  return available.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
