import fetchOrThrow from './fetchOrThrow.js';

export const deviceImageAttribute = 'deviceImage';

export const versionDeviceImage = (fileName, version = Date.now()) => `${fileName}?v=${version}`;

export const removeDeviceImage = (attributes = {}) => {
  const remainingAttributes = { ...attributes };
  delete remainingAttributes[deviceImageAttribute];
  return remainingAttributes;
};

export const getDeviceImageUrl = (device) => {
  const image = device?.attributes?.[deviceImageAttribute];
  if (!image || !device.uniqueId) {
    return null;
  }
  const [fileName, query] = image.split('?');
  const suffix = query ? `?${query}` : '';
  return `/api/media/${encodeURIComponent(device.uniqueId)}/${encodeURIComponent(fileName)}${suffix}`;
};

const appearancePayload = (device, cardImage) => ({
  cardImage,
  mapMarker: device.attributes?.mapMarker || null,
  marker3d: device.attributes?.mapMarker3d || null,
  markerCategory: device.attributes?.mapMarker3dCategory || null,
  markerModel: device.attributes?.mapMarker3dModel || null,
  markerColor: device.attributes?.mapMarker3dColor || null,
});

export const uploadDeviceImage = async (
  device,
  file,
  request = fetchOrThrow,
  version = Date.now(),
) => {
  const uploadResponse = await request(`/api/devices/${device.id}/image`, {
    method: 'POST',
    body: file,
  });
  const image = versionDeviceImage(await uploadResponse.text(), version);
  await request(`/api/devices/${device.id}/appearance`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(appearancePayload(device, image)),
  });
  return {
    ...device,
    attributes: { ...device.attributes, [deviceImageAttribute]: image },
  };
};

export const deleteDeviceImage = async (device, request = fetchOrThrow) => {
  await request(`/api/devices/${device.id}/image`, { method: 'DELETE' });
  await request(`/api/devices/${device.id}/appearance`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(appearancePayload(device, null)),
  });
  return { ...device, attributes: removeDeviceImage(device.attributes) };
};
